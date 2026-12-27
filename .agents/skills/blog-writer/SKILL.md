---
name: blog-writer
description: Researches, writes, and continuously publishes new SEO and AEO Indian Railways blog content for LastBerth using the Sorank keyword agenda, Google Search Console uncovered keyword gaps, breaking Indian Railways / PIB news, PostHog funnel metrics, and official IRCTC rules. Use when user asks to "write a blog post", "write more Indian Railways content", "run SEO triage", "optimize SEO", "analyze GSC keywords", "find search headroom", "expand blog post for queries", "refurbish low CTR articles", "fix conversion bleeders", "translate blog", "publish train travel content", or "write the next Sorank keyword".
license: MIT
metadata:
  author: LastBerth Engineering
  version: 2.1.0
  category: seo-automation
  tags: [seo, content-generation, indian-railways, irctc, gsc, news, aeo, translation]
---

# LastBerth Blog Writing & SEO Automation Skill

An autonomous, signal-driven SEO and AEO (Answer Engine Optimization) content engine for **lastberth.com**. It automates search signal extraction, Headroom Opportunity Scoring, editorial drafting, deterministic quality audits, and 7-language localization.

---

## Overview & Operational Philosophy

Every action taken by this skill is driven by **real search and conversion demand**, not guesswork or calendar cadences. Content is calibrated for dual-engine discovery: ranking on traditional Google SERPs and earning direct citation in Google AI Overviews, Perplexity, and LLM search engines.

### Core Personas Served:
1. **The Stressed Commuter:** Holding a high waitlist ticket, racing Tatkal deadlines, or needing instant clarity on charting rules. Requires direct answers and immediate decision paths.
2. **The Confused Tourist / Beginner:** Needs technical acronyms (WL, RAC, PNR, TTE) clearly defined on first mention and transparent explanation of booking procedures.
3. **The Researcher / Optimizer:** Demands exact numbers, fare comparison tables, refund timelines, and official Railway Board rules.

### Non-Negotiables:
* **Information Tool Disclaimer:** LastBerth is an independent search and discovery tool, **NOT IRCTC and NOT Indian Railways**. Never imply official status or ticket issuance.
* **Markdown Only:** Modify files strictly under `content/blog/` and `memory/`. Never alter application source code (`.ts`, `.tsx`, `.prisma`).
* **Factual Rigor:** Hallucinated fees, timings, or policies destroy E-E-A-T. Always cross-verify breaking news claims against primary sources (PIB, Railway Board circulars, IRCTC, NTES) and `memory/lastberth-railway-canonical-facts.md`. Reject unverified aggregator claims (e.g., blog-spam extending G.S.R. 41(E) 72/8 cancellation rules to ordinary Mail/Express trains).
* **Always Ship New Content (Dual-Track Cadence):** Never let optimization of existing CTR bleeders starve new content growth. Every run must reserve dedicated slots for **new articles** sourced from uncovered GSC demand and breaking Indian Railways news (see Step 2).
* **All 7 Languages Required:** An article is not complete until it ships in English and all 6 regional locales (`hi`, `mr`, `bn`, `ta`, `te`, `ml`).

---

## Progressive Disclosure Reference Map

Detailed schemas, rulebooks, and templates are bundled within this skill directory and loaded as needed:
* **Headroom Scoring Model:** [references/headroom-scoring.md](references/headroom-scoring.md) — Mathematical formulas for `recover`, `ctr`, `rank`, and `cvr` headroom.
* **Quality Gates & Humanization:** [references/quality-gates.md](references/quality-gates.md) — The 4 Automated Quality Gates and anti-AI-detection rubric.
* **Canonical IRCTC Rules:** [references/canonical-railway-facts.md](references/canonical-railway-facts.md) — Ground-truth waitlist progressions, timings, fines, and account caps.
* **Internal Linking & CTAs:** [references/internal-linking-and-ctas.md](references/internal-linking-and-ctas.md) — Pre-filled route parameter syntax and conversion cards.
* **FAQ Schema Specification:** [references/faq-schema-contract.md](references/faq-schema-contract.md) — Frontend regex and structural contract for JSON-LD generation.
* **Production Template:** [templates/blog-post-template.md](templates/blog-post-template.md) — Canonical frontmatter and section skeleton.

---

## Instructions & Execution Workflow

Execute tasks through this 5-step sequential pipeline:

```
[ Step 1: Signals ] ──► [ Step 2: Triage ] ──► [ Step 3: Author ] ──► [ Step 4: Audit ] ──► [ Step 5: Localize & Ship ]
  • GSC API               • Headroom Math        • Template             • Quality Script       • 7 Locales
  • Trends & News         • Playbook Select      • AEO Direct Answers   • 4 Quality Gates      • Memory Commit
  • PostHog Funnels       • Disk Dedup           • Route CTAs           • Anti-AI Scrub        • Git Sync
```

---

### Step 1: Telemetry & Signal Extraction

Gather real search demand and behavioral conversion data before selecting any topic:

1. **Google Search Console Automated Extract & Query Extraction (Mandatory Step 0):**
   ```bash
   npm run gsc:fetch
   python3 scripts/seo-weekly-intent-matcher.py --min-imp 150
   ```
   *Exports un-truncated 28-day performance data into `data/gsc/latest/` (`Queries.csv`, `Pages.csv`, `Pages_and_Queries.csv`, and `summary.json`), executes the SEO Intent Matcher CLI, automatically calculates Headroom Opportunity Scores across positions 1–20, matches queries to existing pages, and flags top CTR bleeders and new keyword candidates.*
2. **PostHog Funnel & Behavioral Telemetry:**
   ```bash
   posthog-cli api --agent-help
   ```
   *Query 30-day blog traffic, conversion rates (`$pageview` on `/blog/*` to route search navigation or `blog_route_cta_clicked`), and median conversion times. Flag high-traffic posts (>500 visitors) converting at <1.0%.*
3. **Google Trends & Breaking Indian Railways News Scan (Mandatory Every Run):**
   * Search recent **Indian Railways, IRCTC, and PIB (`pib.gov.in`)** announcements for the past 7–14 days covering:
     - New train launches, inaugurations, and route extensions (Vande Bharat / Vande Bharat Sleeper, Amrit Bharat, Namo Bharat, Jan Shatabdi, festive/holiday `0xxxx` specials)
     - Policy and fare changes (Commercial Circulars, cancellation/refund updates, RailOne/UTS migration, Aadhaar/Tatkal rules, catering opt-in/opt-out changes, Jan Vishwas Act penalties)
     - Major timetable shifts, terminal changes, corridor suspensions/resumptions, station renamings, or fog/maintenance disruptions
   * Inspect Google Trends IRCTC explore stream (`https://trends.google.com/explore?date=now%201-d&geo=IN&q=%2Fg%2F1q62dgcv2`) for breakout keywords.
   * Review Google News Indian Railways search (`https://news.google.com/search?q=indian+railways&hl=en-IN&gl=IN&ceid=IN:en`) or IRCTC Official Alerts (`https://www.irctc.co.in/nget/enquiry/alerts`) for breaking circulars.
   * **Verify Before Publishing:** Never copy viral news/aggregator headlines without confirming against official Railway Board/PIB/IRCTC notices and checking `memory/lastberth-railway-canonical-facts.md`. If a rule changes, update `memory/lastberth-railway-canonical-facts.md` first.
4. **New Train, Route & Database Grounding Intelligence:**
   * Monitor zonal press releases (CR, WR, SR, SWR, NR, ER, SCR, ECR, SECR), BEML/ICF production rollouts, and the local IRCTC food menu registry (`content/irctc-train-food-menu/`).
   * Query PostgreSQL (`TrainScheduleCache`, `train_composition_cache`, `TrainStationChartTime`) to ground train/route guides in real station stops, distances, coach layouts, and cascading chart windows.
   * **Frequency Caveat:** Always cross-verify `train_runs_on` running days from `TrainScheduleCache` against official schedules or web search before publishing, because cached JSON can occasionally mark weekly trains as daily.
   * Also check `memory/new-keyword-candidates.md` for queued `⏳ Queued` GSC gaps and promote newly uncovered high-impression train/rule queries (`Imp ≥ 150`, overlap `< 50%`).

---

### Step 1b: Sorank Keyword Agenda Queue (Mandatory When Present)

When `memory/sorank-keyword-agenda.json` exists, it is the source of truth for new-article keywords.

1. Load the JSON and select the **first** keyword whose `writer_status` is `pending`, in agenda order.
2. Write **one** article for that keyword only, unless the user explicitly asks for a larger batch. Then continue one keyword at a time.
3. Use the keyword, intent, priority, and `scheduled_for` date from that row. Set the article `date` to the scheduled calendar date.
4. Follow Steps 3–5 for drafting, validation, and localization.
5. After the English post and all 6 regional files pass validation, update that keyword in `memory/sorank-keyword-agenda.json`:
   - `writer_status`: `"done"`
   - `slug`: the published slug
   - `written_at`: today's `YYYY-MM-DD`
6. Do not rewrite a keyword already marked `done`. Do not skip ahead while an earlier pending keyword remains.
7. If every keyword is `done`, report that the agenda queue is complete and fall back to the normal GSC/news triage.

### Step 2: Dual-Track Triage (New Content Quota + Headroom Optimization)

Pure `max(recover, ctr, rank, cvr)` scoring favors existing high-impression pages and stalls new Indian Railways coverage. Use a **dual-track batch strategy** on every run:

1. **Track 1 — New Content Quota (Default: 2–3 New Articles per Run):**
   * **Priority 1 (News / New Train Launches — Playbook G / H):** Any breaking, confirmed Indian Railways policy, rule, seasonal special train batch, or newly launched train pair with zero dedicated guide on disk.
   * **Priority 2 (Uncovered GSC Demand — Playbook E):** Top `⏳ Queued` candidates from `scripts/seo-weekly-intent-matcher.py --min-imp 150` and `memory/new-keyword-candidates.md` with `< 50%` overlap against `content/blog/*.md` (e.g., named express trains, train categories like Humsafar/Antyodaya, ticket codes, quotas, or passenger rules).
   * *Even when a programmatic `/trains/*` or `/chart-times/*` page already ranks, write a standalone `/blog/` editorial guide when the keyword has strong search demand (`Imp ≥ 250`) and zero blog post on disk, then link internally to the programmatic page.*
   * Update `memory/new-keyword-candidates.md` with newly discovered GSC/news topics and mark published entries `✅ Published (<slug>)`.
   * If `memory/sorank-keyword-agenda.json` has any `pending` keyword, write that queue first (Step 1b) before GSC topic selection.
2. **Track 2 — Existing Page Optimization (Default: 2–3 Existing Articles per Run, or 0 during New-Content-Only Runs):**
   * Score existing articles using [references/headroom-scoring.md](references/headroom-scoring.md):
     $$\text{Headroom} = \max(\text{recover}, \text{ctr}, \text{rank}, \text{cvr})$$
   * When the user explicitly asks to write more new Indian Railways content, allocate **100% of the batch to Track 1** (and list top Track 2 CTR/refresh opportunities in the summary).

Assign each selected topic to its playbook:
* **Playbook A (EXPAND):** High `rank` headroom (Position 11–20, Imp ≥ 150) on an existing thin article. Add question-based H2s, comparison tables, and new FAQ entries.
* **Playbook B (CTR REWRITE):** High `ctr` headroom (Position 1–10, Imp ≥ 150, below CTR curve). Retitle frontmatter to lead with exact query (≤60ch), rewrite meta description (≤160ch), and add a top-of-page blockquote hook.
* **Playbook C (REFRESH):** High `recover` headroom (period-over-period click loss or stale railway rules/timings). Update figures, verify Jan Vishwas Act rules, bump `updated`, and regenerate translations.
* **Playbook D (CONVERT / CTA OVERHAUL):** High `cvr` headroom (visitors ≥ 500, CVR < 1.0%). Inject pre-filled route search links (`/?from=...&to=...`), corridor chips, and chart alert CTAs.
* **Playbook E (WRITE NEW — GSC Demand Gap):** High search demand (`Imp ≥ 150`, prioritized at `Imp ≥ 250`) with **zero existing blog coverage on disk**. Covers uncovered named trains, train classes, quotas, rules, stations, and booking questions. Verify against `content/blog/*.md` and `memory/blog-topics-written.md`.
* **Playbook F (CONSOLIDATE):** Multiple LastBerth blog URLs compete for the same query. Merge unique insights into the primary canonical slug and cross-link.
* **Playbook G (NEW TRAIN MASTER GUIDE):** High-priority standalone guides for newly launched, commercialized, or upcoming premier passenger train services (e.g. Vande Bharat Sleeper routes, Amrit Bharat corridors, high-density trunk flagships). When a new train service launches or gains emerging search demand, **never leave it buried solely inside a multi-train network summary**. Author an authoritative standalone master guide for that specific corridor pair covering complete station timetable, coach layout, class-wise itemized fare breakdown, catering inclusions, Tatkal timings, charting windows, terminal station gotchas (e.g., SMVB vs SBC, CSMT vs MMCT), and 1-click corridor search chips.
* **Playbook H (NEWS / RULE EXPLAINER — NEW OR REFRESH):** Triggered by confirmed Railway Board Commercial Circulars, PIB releases, seasonal `0xxxx` special train rollouts, fare/refund policy revisions, or app migrations (e.g., UTS → RailOne). If an existing canonical post covers the rule, **REFRESH** it and update `memory/lastberth-railway-canonical-facts.md`; if no canonical post exists, **WRITE NEW** immediately while search demand is rising.

---

### Step 3: Content Drafting & AI Overview (AEO) Optimization

Draft or edit the markdown post using [templates/blog-post-template.md](templates/blog-post-template.md) adhering to these strict layout rules:

1. **Frontmatter Specification:**
   ```yaml
   ---
   title: "Primary Query Leading Title — Hook | LastBerth"  # <= 60 chars
   description: "Targeted summary with secondary keywords."  # <= 160 chars
   date: "YYYY-MM-DD"        # Set once at first publication
   updated: "YYYY-MM-DD"     # Bump on every edit/expansion
   tags:
     - train booking
     - irctc
     - [topic-tag]
   ---
   ```
2. **Top TL;DR:** Place `## TL;DR` immediately under frontmatter with 2–4 concise sentences answering the search query outright.
3. **Question-Based H2s:** Mirror conversational search phrasing (`## Can Waitlisted Passengers Travel in Sleeper Coach?`).
4. **The 40–60 Word Direct Answer Rule:** The first paragraph immediately below every H2 must state the core answer factually in **40 to 60 words**, with **key terms bolded**. No lead-in fluff.
5. **Scannability:** Maximum 3 sentences per paragraph. Present comparative data (fares, timings, cancellation refund slabs, class differences) in Markdown tables.
6. **FAQ Section (`## Common Booking Questions (FAQ)`):** Include 6–10 H3 questions ending in `?`. Maintain strict compliance with [references/faq-schema-contract.md](references/faq-schema-contract.md).
7. **Intent-Driven CTAs:** Embed pre-filled route parameters following [references/internal-linking-and-ctas.md](references/internal-linking-and-ctas.md):
   ```markdown
   [Check Delhi to Patna Confirmed Seats](/?from=NDLS&to=PNBE&fromName=New%20Delhi&toName=Patna%20Jn&src=blog_delhi_patna)
   ```

---

### Step 4: Quality Gate Audit & Refinement Loop

Run the deterministic validator before finalizing any draft:

```bash
npx tsx .agents/skills/blog-writer/scripts/validate-blog.ts content/blog/<slug>.md
```

Verify compliance across all 4 Automated Quality Gates ([references/quality-gates.md](references/quality-gates.md)):
* [ ] **Strategy Gate:** Persona defined, zero banned corporate fluff ("In this article", "When it comes to").
* [ ] **Structure & AEO Gate:** Valid TL;DR, question H2s, 40–60 word bold direct answers, 6+ FAQ questions.
* [ ] **Provenance Gate:** Grounded in official facts from [references/canonical-railway-facts.md](references/canonical-railway-facts.md) (₹500 Section 138 fine, 11:45 PM–12:20 AM maintenance, ~8h first chart).
* [ ] **Cannibalization Gate:** Checked against `content/blog/*.md` and `memory/blog-topics-written.md`.
* [ ] **Anti-AI Humanization:** Em-dash count under 5; varied sentence cadence; contractions used naturally.

---

### Step 5: Multilingual Localization & Social Distribution

1. **Multilingual Localization (7 Locales):**
   * **Preferred (when `OPENAI_API_KEY` is configured in `backend/.env`):** Run single-language translation scripts across all 6 regional locales:
     ```bash
     npx tsx scripts/translate_single_lang.ts hi
     npx tsx scripts/translate_single_lang.ts mr
     npx tsx scripts/translate_single_lang.ts bn
     npx tsx scripts/translate_single_lang.ts ta
     npx tsx scripts/translate_single_lang.ts te
     npx tsx scripts/translate_single_lang.ts ml
     ```
   * **Fallback (when `OPENAI_API_KEY` is missing):** Translate directly across all 6 regional locales (or fan out 6 parallel translation subagents, one per locale). Keep YAML frontmatter keys/dates identical, `## TL;DR` literal, `(FAQ)` inside the FAQ H2 heading (for `/faq/i` JSON-LD parsing), English railway acronyms/codes/URLs/`₹` amounts verbatim, and `0` em-dashes.
   * **CRITICAL RULE For EXPAND / REFRESH Edits:** The translator skips files that already exist on disk. When updating an existing English post, **you must delete the 6 stale regional files first**, then re-run the translator commands:
     ```bash
     rm content/blog/{hi,mr,bn,ta,te,ml}/<slug>.md
     npx tsx scripts/translate_single_lang.ts hi  # repeat for mr, bn, ta, te, ml
     ```
   * **Post-Translation Parity Check:** Verify every translated file passes `validate-blog.ts` (`0` errors), `isLowQualityTranslation(slug, lang) === false`, and `parseFaqFromMarkdown` count parity across all 7 locales.
2. **Memory & Commit:**
   * Update `memory/blog-topics-written.md` with slug, topic description, signal source (GSC / PIB / news / Sorank agenda), and date.
   * Update `memory/new-keyword-candidates.md` (mark newly published slugs `✅ Published (<slug>)` and queue newly spotted GSC/news topics for the next run).
   * If the article came from `memory/sorank-keyword-agenda.json`, mark that keyword `writer_status: "done"` with its `slug` and `written_at`.
   * If a Railway rule or circular changed, update `memory/lastberth-railway-canonical-facts.md`.
   * Stage only markdown and memory files:
     ```bash
     git add content/blog/<slug>.md content/blog/*/<slug>.md memory/blog-topics-written.md memory/new-keyword-candidates.md
     git commit -m "docs: publish/update blog on <topic>"
     ```

---

## Concrete Scenarios & Examples

### Example 1: Expanding a Page-2 Near-Miss Query (Playbook EXPAND)
* **User Request:** "Our GSC performance shows 'tatkal waiting list confirmation chances' sitting at position 13.4 with 1,800 impressions. Let's optimize it."
* **Execution Actions:**
  1. Inspect `data/gsc/latest/Pages_and_Queries.csv` to find the ranking slug (`tatkal-ticket-booking-rules-timings-charges.md`).
  2. Read [references/headroom-scoring.md](references/headroom-scoring.md): Calculate $\text{Rank Headroom} = 1800 \times (0.05 - 0.011) = 70.2$ clicks.
  3. Edit `content/blog/tatkal-ticket-booking-rules-timings-charges.md`:
     - Add `## What Are Tatkal Waiting List Confirmation Chances?`
     - Insert a 52-word bold direct answer explaining TQWL mechanics and why Tatkal WL rarely confirms.
     - Insert a Markdown comparison table contrasting GNWL vs RLWL vs TQWL confirmation odds.
     - Add 2 new FAQ entries addressing Tatkal cancellation refund policies.
     - Bump `updated: "YYYY-MM-DD"`.
  4. Run validation: `npx tsx .agents/skills/blog-writer/scripts/validate-blog.ts content/blog/tatkal-ticket-booking-rules-timings-charges.md`.
  5. Delete the 6 stale regional files and regenerate translations.
* **Result:** Page-2 near-miss expanded with direct AEO answers; all 7 locales updated.

### Example 2: Refurbishing a Page-1 CTR Bleeder (Playbook CTR REWRITE)
* **User Request:** "We rank at position 2.8 for 'current availability in irctc' but CTR is only 4.2%."
* **Execution Actions:**
  1. Benchmark check: Position 2–3 expected CTR is 10.0%–15.0%. Bleeder confirmed.
  2. Update frontmatter `title`: Change from generic `"IRCTC Booking Guide | LastBerth"` to `"Current Availability in IRCTC: Meaning, Rules & 10% Discount"`.
  3. Rewrite `description`: `"Current availability (CURR_AVBL) in IRCTC means 100% confirmed berths released after chart preparation at a 10% discount. Learn timings and booking rules."`
  4. Inject top TL;DR blockquote and bump `updated`.
  5. Validate and synchronize translations.
* **Result:** Title and snippet optimized for SERP click-through; effective length kept under 60 characters.

### Example 3: Overhauling a High-Traffic Conversion Bleeder (Playbook CONVERT)
* **User Request:** "PostHog telemetry shows our Chhath Puja special train guide had 3,200 visitors this month, but only 4 users navigated to the seat finder."
* **Execution Actions:**
  1. Diagnosis: High information readership with severe CTA disconnect (<0.15% CVR).
  2. Read [references/internal-linking-and-ctas.md](references/internal-linking-and-ctas.md).
  3. Inject high-intent corridor search links directly into route sections:
     - `[Check Delhi to Patna Puja Special Seats](/?from=NDLS&to=PNBE&fromName=New%20Delhi&toName=Patna%20Jn&src=blog_chhath)`
     - `[Search Mumbai to Danapur Berths](/?from=MMCT&to=DNR&fromName=Mumbai%20Central&toName=Danapur&src=blog_chhath)`
  4. Embed high-visibility chart tracking CTA for `/chart-times`.
  5. Validate, regenerate translations, and commit.
* **Result:** Post converted into a high-intent booking funnel asset.

---

## Troubleshooting & Edge Cases

| Error / Symptom | Root Cause | Actionable Solution |
| :--- | :--- | :--- |
| **GSC API Fetch Fails** (`npm run gsc:fetch` error) | Missing or expired Google service account credentials. | Verify `gsc-service-account.json` exists in project root. If unavailable, fall back to analyzing exported GSC CSVs in `data/gsc/latest/` or inspecting via browser. |
| **Translation Staleness / Missing Content** | Running translation without deleting existing regional files. | The translation script skips existing files by design. **Always delete `content/blog/<lang>/<slug>.md` before regenerating** when modifying an existing English post. |
| **FAQ Schema Omission in Google SERP** | FAQ headings or question syntax broken. | Review [references/faq-schema-contract.md](references/faq-schema-contract.md). Ensure trigger H2 matches `/faq/i` or `/common.*question/i`, questions are H3s ending in `?`, and no normal content H2s interrupt the FAQ section. |
| **OPENAI_API_KEY Missing** (translator script exits) | Key not present in `backend/.env`. | Translate directly or via 6 parallel subagents (one per locale: `hi`, `mr`, `bn`, `ta`, `te`, `ml`), keeping `## TL;DR`, `(FAQ)` in FAQ H2, Latin acronyms/URLs, and verifying `isLowQualityTranslation === false`. |
| **PostHog Telemetry Unavailable** | `posthog-cli` authentication, scoped-project mismatch, or network timeout. | Run `posthog-cli api --agent-help` to verify CLI status. Fall back to GSC impression trends, uncovered gaps, and Indian Railways news if PostHog queries cannot be reached. |
| **Cached `train_runs_on` Shows All `Y`** | Stale/defaulted weekly flags inside `TrainScheduleCache`. | Always cross-verify running days against official Railway timetables or web search before publishing train schedules. |
| **Topic Cannibalization Warning** | Target keyword closely mirrors an existing article. | If intent overlap is ≥50%, **never publish a second post**. Route as an EXPAND or CTR REWRITE edit on the existing slug. |
| **Validation Script Fails on AI Filler** | Stock conversational transition phrases detected. | Run `npx tsx .agents/skills/blog-writer/scripts/validate-blog.ts <file>`. Read flagged lines and rewrite sentences in direct, active voice. |

---

### Example 4: Continuous New Content from GSC & News (Playbooks E / G / H)
* **User Request:** "Run the SEO skill and write more Indian Railways content."
* **Execution Actions:**
  1. Run `npm run gsc:fetch && python3 scripts/seo-weekly-intent-matcher.py --min-imp 150`.
  2. Scan recent Indian Railways / PIB / IRCTC news (past 7–14 days) for new train launches, circulars, fare/refund revisions, or seasonal specials; verify against `memory/lastberth-railway-canonical-facts.md`.
  3. Pick 2–3 **new** topics (prioritizing verified news/new trains under Playbooks G/H, then top uncovered GSC clusters from `seo-weekly-intent-matcher.py` and `memory/new-keyword-candidates.md` under Playbook E, confirming zero blog slug overlap).
  4. Ground train guides in Postgres (`TrainScheduleCache`, `train_composition_cache`, `TrainStationChartTime`) and cross-verify running days before drafting.
  5. Validate all English posts with `validate-blog.ts` (`0` errors), ship all 6 regional locales (via script or parallel subagents), verify `isLowQualityTranslation === false` and FAQ count parity, and update both `memory/blog-topics-written.md` and `memory/new-keyword-candidates.md`.
* **Result:** Fresh, evergreen and news-responsive Indian Railways articles continuously expand LastBerth's organic footprint without cannibalizing existing posts.

---

## Definition of Done (Final Verification Checklist)

Before declaring any SEO content task complete, ensure all verification items pass:

- [ ] Dual-track check completed: breaking Indian Railways / PIB news scanned AND `seo-weekly-intent-matcher.py` reviewed for uncovered GSC gaps (`Imp ≥ 150`), ensuring new content is continuously shipped rather than starved by CTR edits alone.
- [ ] Target query selected using quantitative headroom scoring, uncovered GSC demand, or verified breaking news/new-train launches.
- [ ] Checked against `content/blog/*.md` and `memory/blog-topics-written.md` for zero duplicate blog topics.
- [ ] Breaking news and cached `train_runs_on` running days cross-verified against official sources (rejecting unverified aggregator rumors).
- [ ] English article follows template structure with `## TL;DR`, question H2s, and 40–60 word bold direct answers.
- [ ] Valid FAQ section obeying parser contract with 6–10 H3 questions ending in `?`.
- [ ] Exact IRCTC rules, fines, and timings grounded in [references/canonical-railway-facts.md](references/canonical-railway-facts.md) and `memory/lastberth-railway-canonical-facts.md`.
- [ ] For new train master guides (Playbook G): both directional train numbers covered, satellite terminal station gotchas highlighted, full class breakdown provided (including Sleeper/AC mixes or catering/GST where applicable), and pre-filled corridor search chips included.
- [ ] LastBerth tools interlinked with pre-filled route parameters (`/?from=...&to=...`), real internal URLs (`/trains/*`, `/chart-times`, `/chart-vacancy`, `/routes/*`), and mandatory independent platform disclaimer.
- [ ] Deterministic validation script executed with **0 errors**: `npx tsx .agents/skills/blog-writer/scripts/validate-blog.ts content/blog/<slug>.md` (and across all 6 regional files).
- [ ] All 6 regional translations exist, reflect the latest English content (stale files deleted and regenerated on edit), pass `isLowQualityTranslation === false`, and match FAQ count via `parseFaqFromMarkdown`.
- [ ] `memory/blog-topics-written.md` and `memory/new-keyword-candidates.md` updated (plus `memory/lastberth-railway-canonical-facts.md` if any official policy changed).
- [ ] If the topic came from `memory/sorank-keyword-agenda.json`, that keyword is marked `writer_status: "done"` with `slug` and `written_at`.
- [ ] Only markdown files and memory logs staged for commit; zero application code files touched.
