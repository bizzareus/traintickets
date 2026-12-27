import test from "node:test";
import assert from "node:assert/strict";
import { applySorankHtmlOverrides } from "./sorank-html";

const page = `<!doctype html><html><head><title>Old</title><meta name="description" content="Old desc"/><script type="application/ld+json">{"@type":"WebPage"}</script></head><body><header>Site header</header><main><h1>Old heading</h1><p>Old body</p><img src="https://lastberth.com/hero.jpg" alt="Old alt"/></main><footer>Site footer</footer></body></html>`;

test("audit fix updates title, description, image alt, and JSON-LD", () => {
  const html = applySorankHtmlOverrides(page, {
    title: "New title",
    meta_description: "New desc",
    images: [{ src: "https://lastberth.com/hero.jpg", alt: "New alt" }],
    json_ld: { "@type": "AboutPage", name: "Fixed" },
  });
  assert.match(html, /<title>New title<\/title>/);
  assert.match(html, /content="New desc"/);
  assert.match(html, /alt="New alt"/);
  assert.match(html, /"AboutPage"/);
  assert.doesNotMatch(html, /"WebPage"/);
});

test("content rewrite keeps header and footer", () => {
  const html = applySorankHtmlOverrides(page, {
    content: "<p>Rewritten body</p>",
  });
  assert.match(html, /Site header/);
  assert.match(html, /Site footer/);
  assert.match(html, /Rewritten body/);
  assert.doesNotMatch(html, /Old body/);
  assert.match(html, /<h1>Old heading<\/h1>/);
});
