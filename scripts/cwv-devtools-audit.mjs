/**
 * Chrome DevTools-style CWV audit via Playwright CDP:
 * - Performance trace (Main thread / long tasks)
 * - CPU profile during load
 * - Heap snapshots + forced GC (leak check)
 * - JS coverage
 *
 * Usage: node scripts/cwv-devtools-audit.mjs
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { createGzip } from "node:zlib";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";

const OUT = "/opt/cursor/artifacts/cwv-devtools";
const URLS = [
  {
    name: "trains",
    url: "https://lastberth.com/trains/12816-nandankanan-exp",
    click:
      'button:has-text("Timeline"), [role="tab"]:has-text("Timeline"), button:has-text("Schedule")',
  },
  {
    name: "chart-times",
    url: "https://lastberth.com/chart-times/12925-paschim-express-chart-times",
    click: 'button:has-text("Set Alert"), a:has-text("Set Alert")',
  },
];

fs.mkdirSync(OUT, { recursive: true });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function withCdpSession(page, fn) {
  const client = await page.context().newCDPSession(page);
  try {
    return await fn(client);
  } finally {
    await client.detach().catch(() => {});
  }
}

async function forceGc(client) {
  await client.send("HeapProfiler.enable").catch(() => {});
  // Chromium exposes GC via Memory / HeapProfiler; call multiple times.
  for (let i = 0; i < 3; i++) {
    try {
      await client.send("HeapProfiler.collectGarbage");
    } catch {
      /* ignore */
    }
    await sleep(200);
  }
}

async function takeHeapSnapshot(client, filePath) {
  await client.send("HeapProfiler.enable");
  const chunks = [];
  const onChunk = (evt) => {
    chunks.push(evt.chunk);
  };
  client.on("HeapProfiler.addHeapSnapshotChunk", onChunk);
  await client.send("HeapProfiler.takeHeapSnapshot", {
    reportProgress: false,
    captureNumericValue: true,
  });
  client.off("HeapProfiler.addHeapSnapshotChunk", onChunk);
  const raw = chunks.join("");
  fs.writeFileSync(filePath, raw);
  // Parse lightweight stats without loading full graph into memory heavily
  const bytes = Buffer.byteLength(raw);
  let nodeCount = 0;
  let stringCount = 0;
  try {
    // heapsnapshot is JSON with snapshot.meta + nodes array length
    const metaMatch = raw.match(/"node_count":(\d+)/);
    const edgeMatch = raw.match(/"edge_count":(\d+)/);
    nodeCount = metaMatch ? Number(metaMatch[1]) : 0;
    const edgeCount = edgeMatch ? Number(edgeMatch[1]) : 0;
    // count sampler of constructor names from strings section is expensive;
    // instead grep common retainers in the raw text
    const suspects = {};
    for (const name of [
      "Window",
      "HTMLDocument",
      "HTMLBodyElement",
      "HTMLScriptElement",
      "PerformanceObserver",
      "MutationObserver",
      "IntersectionObserver",
      "Array",
      "Object",
      "Map",
      "Set",
      "Promise",
      "FiberNode",
      "Detached",
    ]) {
      const re = new RegExp(name, "g");
      const m = raw.match(re);
      suspects[name] = m ? m.length : 0;
    }
    stringCount = edgeCount;
    return { bytes, nodeCount, edgeCount, suspects };
  } catch (e) {
    return { bytes, nodeCount, error: String(e) };
  }
}

async function startJsCoverage(client) {
  await client.send("Profiler.enable");
  await client.send("Profiler.startPreciseCoverage", {
    callCount: true,
    detailed: true,
  });
}

async function stopJsCoverage(client) {
  const { result } = await client.send("Profiler.takePreciseCoverage");
  await client.send("Profiler.stopPreciseCoverage").catch(() => {});
  return result || [];
}

function summarizeCoverage(entries) {
  const byOrigin = new Map();
  let totalBytes = 0;
  let usedBytes = 0;
  for (const entry of entries) {
    const url = entry.url || "";
    if (!url || url.startsWith("chrome-extension:")) continue;
    let size = 0;
    let used = 0;
    for (const fn of entry.functions || []) {
      const len = (fn.endOffset || 0) - (fn.startOffset || 0);
      size += len;
      if (fn.count > 0) used += len;
    }
    totalBytes += size;
    usedBytes += used;
    let host = "first-party";
    try {
      const u = new URL(url);
      host = u.hostname.includes("lastberth.com")
        ? "lastberth.com"
        : u.hostname;
    } catch {
      host = url.slice(0, 40);
    }
    const prev = byOrigin.get(host) || { size: 0, used: 0, files: 0 };
    prev.size += size;
    prev.used += used;
    prev.files += 1;
    byOrigin.set(host, prev);
  }
  const origins = [...byOrigin.entries()]
    .map(([host, v]) => ({
      host,
      sizeKb: Math.round(v.size / 1024),
      usedKb: Math.round(v.used / 1024),
      unusedKb: Math.round((v.size - v.used) / 1024),
      unusedPct: v.size ? Math.round((1 - v.used / v.size) * 100) : 0,
      files: v.files,
    }))
    .sort((a, b) => b.unusedKb - a.unusedKb);
  return {
    totalKb: Math.round(totalBytes / 1024),
    usedKb: Math.round(usedBytes / 1024),
    unusedKb: Math.round((totalBytes - usedBytes) / 1024),
    unusedPct: totalBytes ? Math.round((1 - usedBytes / totalBytes) * 100) : 0,
    origins: origins.slice(0, 15),
  };
}

async function recordCpuProfile(client, durationMs) {
  await client.send("Profiler.enable");
  await client.send("Profiler.setSamplingInterval", { interval: 100 });
  await client.send("Profiler.start");
  await sleep(durationMs);
  const { profile } = await client.send("Profiler.stop");
  return profile;
}

function topCpuNodes(profile, limit = 20) {
  if (!profile?.nodes) return [];
  const nodes = profile.nodes;
  const idToNode = new Map(nodes.map((n) => [n.id, n]));
  // hitCount on samples
  const hits = new Map();
  for (const id of profile.samples || []) {
    hits.set(id, (hits.get(id) || 0) + 1);
  }
  // attribute self hits; also roll idle out
  const rows = [];
  for (const [id, count] of hits) {
    const node = idToNode.get(id);
    if (!node) continue;
    const fn = node.callFrame || {};
    const url = fn.url || "";
    if (!url && (fn.functionName === "(idle)" || fn.functionName === "(root)"))
      continue;
    let host = "";
    try {
      host = url ? new URL(url).hostname : "";
    } catch {
      host = url.slice(0, 48);
    }
    rows.push({
      hits: count,
      name: fn.functionName || "(anonymous)",
      url: url.slice(0, 120),
      host,
      line: fn.lineNumber,
    });
  }
  rows.sort((a, b) => b.hits - a.hits);
  // aggregate by host
  const byHost = new Map();
  for (const r of rows) {
    const h = r.host || "(inline)";
    byHost.set(h, (byHost.get(h) || 0) + r.hits);
  }
  const hosts = [...byHost.entries()]
    .map(([host, hits]) => ({ host, hits }))
    .sort((a, b) => b.hits - a.hits);
  return { topFunctions: rows.slice(0, limit), byHost: hosts.slice(0, 15) };
}

async function gzipJson(obj, filePath) {
  const tmp = filePath.replace(/\.gz$/, "");
  fs.writeFileSync(tmp, JSON.stringify(obj));
  await pipeline(
    fs.createReadStream(tmp),
    createGzip(),
    fs.createWriteStream(filePath),
  );
  fs.unlinkSync(tmp);
}

async function auditPage(browser, spec) {
  const dir = path.join(OUT, spec.name);
  fs.mkdirSync(dir, { recursive: true });
  const summary = { name: spec.name, url: spec.url };

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  });
  const page = await context.newPage();

  // Inject long-task + paint observers before any document scripts
  await page.addInitScript(() => {
    window.__cwv = {
      longTasks: [],
      paints: [],
      lcp: null,
      resources: [],
    };
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          window.__cwv.longTasks.push({
            start: e.startTime,
            dur: e.duration,
            name: e.name,
          });
        }
      }).observe({ type: "longtask", buffered: true });
    } catch {}
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          window.__cwv.paints.push({ name: e.name, start: e.startTime });
        }
      }).observe({ type: "paint", buffered: true });
    } catch {}
    try {
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (!last) return;
        let el = "";
        try {
          const node = last.element;
          if (node) {
            el = `${node.tagName}.${(node.className || "").toString().slice(0, 80)}:${(node.textContent || "").trim().slice(0, 60)}`;
          }
        } catch {}
        window.__cwv.lcp = {
          start: last.startTime,
          size: last.size,
          url: last.url || "",
          el,
        };
      }).observe({ type: "largest-contentful-paint", buffered: true });
    } catch {}
  });

  await withCdpSession(page, async (client) => {
    // --- Tracing (Performance panel equivalent) ---
    await client.send("Tracing.start", {
      categories: [
        "devtools.timeline",
        "v8.execute",
        "disabled-by-default-devtools.timeline",
        "disabled-by-default-devtools.timeline.frame",
        "disabled-by-default-v8.cpu_profiler",
        "disabled-by-default-devtools.timeline.stack",
        "blink.user_timing",
        "loading",
      ].join(","),
      options: "record-as-much-as-possible",
      transferMode: "ReportEvents",
    });
    const traceEvents = [];
    client.on("Tracing.dataCollected", (evt) => {
      if (Array.isArray(evt.value)) traceEvents.push(...evt.value);
    });

    await startJsCoverage(client);

    const navStart = Date.now();
    await page.goto(spec.url, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    // CPU profile overlapping load + hydration
    const cpuPromise = recordCpuProfile(client, 4000);
    await page
      .waitForLoadState("networkidle", { timeout: 30000 })
      .catch(() => {});
    await sleep(1500);
    const cpuProfile = await cpuPromise;

    // Page metrics from Performance API
    const perf = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      const resources = performance.getEntriesByType("resource").map((r) => ({
        name: r.name,
        dur: r.duration,
        transfer: r.transferSize,
        initiator: r.initiatorType,
      }));
      return {
        ttfb: nav ? nav.responseStart : null,
        dcl: nav ? nav.domContentLoadedEventEnd : null,
        load: nav ? nav.loadEventEnd : null,
        cwv: window.__cwv,
        resourceCount: resources.length,
        thirdParty: resources
          .filter((r) => {
            try {
              return !new URL(r.name).hostname.includes("lastberth.com");
            } catch {
              return false;
            }
          })
          .map((r) => r.name)
          .slice(0, 40),
      };
    });
    summary.perf = perf;
    summary.navMs = Date.now() - navStart;

    // Screenshot first viewport
    await page.screenshot({
      path: path.join(dir, "viewport.png"),
      fullPage: false,
    });

    // Heap: after load
    await forceGc(client);
    summary.heapAfterLoad = await takeHeapSnapshot(
      client,
      path.join(dir, "heap-after-load.heapsnapshot"),
    );

    // Interact
    let interacted = false;
    try {
      const loc = page.locator(spec.click).first();
      if (await loc.count()) {
        await loc.click({ timeout: 5000 });
        interacted = true;
        await sleep(1500);
      }
    } catch {
      interacted = false;
    }
    summary.interacted = interacted;
    if (interacted) {
      await page.screenshot({
        path: path.join(dir, "after-click.png"),
        fullPage: false,
      });
    }

    // Heap after interaction + GC (leak signal if grows a lot and stays)
    await forceGc(client);
    summary.heapAfterClickGc = await takeHeapSnapshot(
      client,
      path.join(dir, "heap-after-click-gc.heapsnapshot"),
    );

    // Reload once and compare heap (detached growth)
    await page
      .reload({ waitUntil: "networkidle", timeout: 60000 })
      .catch(() => {});
    await sleep(2000);
    await forceGc(client);
    summary.heapAfterReloadGc = await takeHeapSnapshot(
      client,
      path.join(dir, "heap-after-reload-gc.heapsnapshot"),
    );

    // Coverage
    const coverageEntries = await stopJsCoverage(client);
    summary.coverage = summarizeCoverage(coverageEntries);
    fs.writeFileSync(
      path.join(dir, "js-coverage-raw.json"),
      JSON.stringify(
        coverageEntries.map((e) => ({
          url: e.url,
          functions: (e.functions || []).length,
        })),
      ),
    );

    // CPU profile summary
    summary.cpu = topCpuNodes(cpuProfile);
    await gzipJson(cpuProfile, path.join(dir, "cpu-profile.json.gz"));

    // Stop tracing
    const tracingComplete = new Promise((resolve) => {
      client.once("Tracing.tracingComplete", resolve);
    });
    await client.send("Tracing.end");
    await tracingComplete;
    // Filter long tasks / EvaluateScript from timeline
    const longTasks = [];
    const evaluateScripts = [];
    const functionCalls = [];
    for (const ev of traceEvents) {
      const name = ev.name;
      const dur = (ev.dur || 0) / 1000; // us -> ms
      if (name === "RunTask" && dur >= 50) {
        longTasks.push({
          ts: ev.ts,
          durMs: Math.round(dur * 10) / 10,
          cat: ev.cat,
        });
      }
      if (name === "EvaluateScript" && dur >= 20) {
        evaluateScripts.push({
          durMs: Math.round(dur * 10) / 10,
          url: ev.args?.data?.url || ev.args?.url || "",
        });
      }
      if (name === "FunctionCall" && dur >= 30) {
        functionCalls.push({
          durMs: Math.round(dur * 10) / 10,
          url: ev.args?.data?.url || "",
          fn: ev.args?.data?.functionName || "",
        });
      }
    }
    longTasks.sort((a, b) => b.durMs - a.durMs);
    evaluateScripts.sort((a, b) => b.durMs - a.durMs);
    functionCalls.sort((a, b) => b.durMs - a.durMs);
    summary.trace = {
      eventCount: traceEvents.length,
      longTasksTop: longTasks.slice(0, 15),
      evaluateScriptsTop: evaluateScripts.slice(0, 15),
      functionCallsTop: functionCalls.slice(0, 15),
      longTaskCount: longTasks.length,
      longTaskTotalMs: Math.round(longTasks.reduce((s, t) => s + t.durMs, 0)),
    };
    // write compressed trace (can be large)
    await gzipJson(
      { traceEvents: traceEvents.slice(0, 200000) },
      path.join(dir, "perf-trace.json.gz"),
    );
  });

  // Final long tasks from page observer (first navigation may be lost after reload —
  // re-goto for observer snapshot)
  // Keep summary as-is; observer data captured before reload is in summary.perf.cwv

  await context.close();
  fs.writeFileSync(
    path.join(dir, "summary.json"),
    JSON.stringify(summary, null, 2),
  );
  return summary;
}

const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const results = [];
for (const spec of URLS) {
  console.log("Auditing", spec.name, spec.url);
  try {
    const s = await auditPage(browser, spec);
    results.push(s);
    console.log(
      JSON.stringify(
        {
          name: s.name,
          lcp: s.perf?.cwv?.lcp,
          longTasksObserver: s.perf?.cwv?.longTasks?.length,
          traceLongTasks: s.trace?.longTaskCount,
          coverageUnusedPct: s.coverage?.unusedPct,
          heapLoadMb: s.heapAfterLoad
            ? Math.round(s.heapAfterLoad.bytes / 1e6)
            : null,
          topCpuHosts: s.cpu?.byHost?.slice(0, 5),
        },
        null,
        2,
      ),
    );
  } catch (err) {
    console.error("FAILED", spec.name, err);
    results.push({ name: spec.name, error: String(err) });
  }
}

await browser.close();
fs.writeFileSync(
  path.join(OUT, "all-summaries.json"),
  JSON.stringify(results, null, 2),
);
console.log("Wrote", path.join(OUT, "all-summaries.json"));
