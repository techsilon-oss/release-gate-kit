# Local Release Gate (CI-fallback)

A single local command that **reproduces your CI checks**, so you can keep shipping
to `dev`/`main` at the same quality bar **when CI can't run** — most commonly the
GitHub Free Actions cap (**2,000 minutes/month**, resets on the 1st) or an outage.

When Actions is unavailable, the "CI must pass" merge gate can't run. This gate is
its **substitute** — not a way around it: run it, require a **GREEN** verdict,
attach the evidence to the PR, then merge. Vercel/Netlify deploys and most CLIs
(supabase, etc.) are independent of Actions, so releases still complete.

- **Verify-only** — runs checks, prints a scorecard, writes an evidence file, optionally posts it to a PR. It never merges or deploys.
- **Stack-agnostic** — checks come from `release-gate.config.json`; works with any toolchain.
- **Zero runtime deps** — Node built-ins only; runs via `tsx`. `gh` only needed for `--pr`.
- **Scriptable** — exit 0 iff all run checks pass (skips don't count).

---

## Standalone by design — and where it fits if you want more

**This kit is deliberately its own repo.** It solves exactly one problem, and that problem exists for people who want nothing to do with a governance methodology. Copy two files in, and you are done — no adoption, no conventions, no buy-in.

If you *do* want the surrounding guardrails, this is the bottom layer of three:

```
  release-gate-kit          ONE capability, standalone   ← you are here
         ▲ vendored by
  govkit                    The transferable guardrail spine (Claude Code plugin):
                            /govkit-init, /sdlc, /govkit-doctor, pre-push hook,
                            doc-sync runners, tracker convention
         ▲ consumed by
  <your house layer>        Org-specific delta: stack runbooks, profiles, cheatsheets
```

[**govkit**](https://github.com/techsilon-oss/govkit) **vendors a copy of `release-gate.ts`** so its one-command scaffolding works offline. That copy records the version it was vendored at, and `/govkit-doctor` reports it.

### This repo stays canonical

**Fix bugs and add features here**, then re-vendor downstream. Patching a vendored copy forks it, and the fix never reaches anyone else.

If you are reading a `release-gate.ts` inside another project and it carries a "VENDORED FILE" banner, that is a copy — bring the change back here.

> Downstream copies will differ cosmetically: every project runs its own formatter, so line counts and wrapping drift immediately. Compare **behaviour and version**, not bytes — a byte-level drift check reports a diff on every Prettier repo and gets ignored within a week.

---

## Quick start (drop into an existing project)

1. Copy **`release-gate.ts`** into your repo (e.g. `scripts/release-gate.ts`).
2. Copy **`release-gate.config.json`** to your repo root and edit the `checks` to match your project (see schema below).
3. Add npm scripts:
   ```json
   "scripts": {
     "release-gate": "tsx scripts/release-gate.ts",
     "release-gate:full": "tsx scripts/release-gate.ts --full"
   }
   ```
   (If you don't already use `tsx`, `npm i -D tsx`.)
4. Gitignore the evidence: add `test-results/` (or your `reportPath`) to `.gitignore`.
5. (Optional) Paste the [CLAUDE.md snippet](#claudemd-guardrail-snippet) so your AI agent / team treats the gate as the mandatory CI substitute.

Then, whenever CI is unavailable:
```bash
npm run release-gate                 # core checks
npm run release-gate:full            # also run checks marked "full" (E2E, Lighthouse, …)
npm run release-gate -- --pr 123     # also post the evidence as a comment on PR #123
```

## Or run this repo directly (demo / self-test)

```bash
npm install
npm test            # unit tests for the pure helpers
npm run release-gate # gates this repo itself (type check + unit tests) → GREEN
```

---

## CLI

```
npx tsx release-gate.ts [--full] [--pr <number>] [--base <ref>] [--config <path>]
```

| Flag | Effect |
|---|---|
| `--full` | Also run checks marked `"full": true` (browser-heavy suites you don't want every run). |
| `--pr <number>` | Post the evidence report as a comment on that PR via `gh pr comment`. |
| `--base <ref>` | Value substituted for `{{base}}` in any check `cmd` (default `origin/main`). |
| `--config <path>` | Config file path (default `release-gate.config.json`). |

**Exit code:** `0` if every run check passed; `1` if any failed. `SKIPPED` ≠ fail.

---

## Config schema (`release-gate.config.json`)

```jsonc
{
  "junitPath": "test-results/junit.xml",            // optional; for parseJunit checks
  "reportPath": "test-results/release-gate-report.md", // optional; default shown
  "checks": [
    { "label": "Lint",        "ciJob": "Lint",  "cmd": "npm run lint" },
    { "label": "Type check",  "ciJob": "Lint",  "cmd": "npx tsc --noEmit" },
    { "label": "Unit tests",  "ciJob": "Tests", "cmd": "npm test", "parseJunit": true },
    { "label": "Build",       "ciJob": "Build", "cmd": "npm run build" },
    { "label": "E2E",         "ciJob": "E2E",   "cmd": "npm run test:e2e", "full": true },
    { "label": "Doc gate",    "ciJob": "Docs",  "cmd": "npm run docs:check -- --base {{base}}" }
  ]
}
```

| Field | Required | Meaning |
|---|---|---|
| `label` | yes | Display name in the scorecard. |
| `cmd` | yes | Shell command. Passes if it exits 0. `{{base}}` → the `--base` value. |
| `ciJob` | no | The CI job this stands in for (scorecard column; defaults to `label`). |
| `full` | no | Only run under `--full`; otherwise shown as `SKIPPED`. |
| `parseJunit` | no | After running, append `"N tests, M failures"` read from `junitPath`. |

> **`parseJunit` note:** your test runner must emit junit to `junitPath`. For Vitest: `vitest run --reporter=junit --outputFile=test-results/junit.xml` (or configure it in `vitest.config`). If the file isn't found, the check still runs — the detail just stays generic.

**Tip — mirror your CI:** list exactly the jobs your CI workflow runs, in the same order. Put fast/deterministic checks as core and browser-heavy ones behind `full`.

---

## CLAUDE.md guardrail snippet

Paste into your project's `CLAUDE.md` (or team README) so the gate is used consistently:

```markdown
## Local Release Gate — CI-fallback (MANDATORY when CI is unavailable)

CI runs on metered GitHub Actions (Free: 2,000 min/month, resets on the 1st). When
minutes are exhausted — or during an outage — jobs fail to start and the "CI passing"
merge gate can't run. The local release gate is its substitute, not a way around it.

**While CI is unavailable, before any merge to `dev` or `main`:**
1. Run `npm run release-gate` (use `release-gate:full` before a production release) and require a **GREEN** verdict.
2. Attach the evidence to the PR: `npm run release-gate -- --pr <number>` (the green checkmarks won't appear otherwise).
3. **Never merge on RED.** Fix it first, exactly as for failing CI.

Deploys are independent of Actions (Vercel/Netlify on push; CLI-based DB/function
deploys), so releases still complete — but any prod-deploy approval rule still applies.
```

---

## How it relates to CI

The gate maps 1:1 to your CI jobs — it's the same commands, run locally, with a
combined scorecard + evidence artifact instead of green checkmarks. It does **not**
replace CI; it's the fallback for when CI literally cannot run. When Actions is back,
go back to relying on CI.

## License

CC0-1.0 (public domain). Copy, adapt, and reuse freely.
