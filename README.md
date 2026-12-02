# release-gate-kit

release-gate-kit runs your CI checks on your own machine when GitHub Actions can't run, and gives you a GREEN or RED verdict to attach to the pull request.

## What you get

- **One command runs the same checks as your CI.** The checks come from `release-gate.config.json`, so it works with any toolchain.
- **A scorecard with a verdict.** Each check shows PASS, FAIL or SKIPPED, next to the CI job it stands in for. The verdict is GREEN only when every check that ran passed.
- **Evidence in a file.** The scorecard, with the commit, branch and time, goes to `test-results/release-gate-report.md`.
- **The evidence on the pull request.** With `--pr <number>`, the scorecard is posted as a comment on that pull request.
- **An exit code scripts can use.** `0` when every check that ran passed, `1` when one failed. A skipped check is not a failure.

## Quick start

From the root of your repo, in a terminal:

```bash
curl -fsSL --create-dirs -o scripts/release-gate.ts https://raw.githubusercontent.com/techsilon-oss/release-gate-kit/main/release-gate.ts
curl -fsSL -o release-gate.config.json https://raw.githubusercontent.com/techsilon-oss/release-gate-kit/main/release-gate.config.json
npx tsx scripts/release-gate.ts
```

The first two commands copy the two files. The third runs the checks in the config. The example checks expect TypeScript and Vitest, so the verdict can be RED until you change them: see [Set it up](#set-it-up).

## What it does on your machine

| | |
|---|---|
| **Reads** | `release-gate.config.json` (or the file you give with `--config`), and the junit file at `junitPath` for a check with `parseJunit` |
| **Writes** | The report at `reportPath` (default `test-results/release-gate-report.md`), and its folder if it is missing. The checks you list write what they write |
| **Runs** | Each check's `cmd`, in your shell, in the order of the config. `git` for the branch and commit. `gh pr comment` when you give `--pr` |
| **Network** | release-gate-kit makes one call of its own: `gh pr comment`, only with `--pr`. Your checks make their own calls. `npx tsx` downloads `tsx` when it is not installed |
| **Never** | Merges, deploys, commits or pushes. It only runs checks and reports |
| **Depends on** | Node 18 or later, and `tsx` (or compile the file to JavaScript). `gh`, logged in, for `--pr`. No runtime dependencies: Node built-ins only |

**Pin a release.** No release is tagged yet. Pin by commit: in the quick start, replace `main` in both URLs with a commit SHA from this repo. Write the SHA down in your repo, for example in a comment at the top of the copied file.

**Vendor it.** The quick start already vendors it: the two files live in your repo. Fix bugs and add features here, never in your copy, or the fix never reaches anyone else. A copy with a "VENDORED FILE" banner is govkit's copy; bring a change to it back here too.

## Uninstall

1. Delete `scripts/release-gate.ts` and `release-gate.config.json`.
2. Remove the `release-gate` scripts from `package.json`, if you added them.
3. Delete `test-results/release-gate-report.md`.
4. If you added `tsx` only for the gate, run `npm uninstall tsx`.

## Set it up

1. Copy the two files, as in the [quick start](#quick-start).
2. Open `release-gate.config.json`. List the jobs your CI workflow runs, in the same order. Each check is a `label` and a `cmd` (see [Config](#config-release-gateconfigjson)).
3. Mark the slow checks, such as browser tests, with `"full": true`.
4. Add the scripts to `package.json`:

   ```json
   "scripts": {
     "release-gate": "tsx scripts/release-gate.ts",
     "release-gate:full": "tsx scripts/release-gate.ts --full"
   }
   ```

5. If your repo does not use `tsx` yet, run `npm i -D tsx`.
6. Add `test-results/` (or your `reportPath`) to `.gitignore`.
7. Optional: paste the [CLAUDE.md snippet](#claudemd-snippet) into your project, so your team and your AI agent use the gate the same way.

## Use it when CI can't run

1. Run `npm run release-gate`.
2. Before a production release, run `npm run release-gate:full` instead.
3. If the verdict is RED, fix the failing check, exactly as for a failing CI run. Never merge on RED.
4. If the verdict is GREEN, run `npm run release-gate -- --pr <number>` to post the evidence on the pull request.

When GitHub Actions runs again, go back to CI. The gate is the fallback for when CI cannot run, not a second CI. Deploys that do not run in Actions (Vercel or Netlify on push, a CLI deploy) still work while Actions is down.

## Fix common problems

| If you see | Do this |
|---|---|
| `Config not found: release-gate.config.json` | Run the gate from the repo root, or give the path with `--config <path>`. The exit code is `2` |
| `has no "checks" array` | Add at least one check to `checks` in the config. The exit code is `2` |
| `Failed to post PR comment` | Run `gh auth status`. If `gh` is not logged in, run `gh auth login` |
| A `parseJunit` check shows `ok` instead of test counts | Make your test runner write junit to `junitPath`. For Vitest: `vitest run --reporter=junit --outputFile=test-results/junit.xml` |
| A check passes in CI but fails here | The gate runs in your shell, with your tools and environment. Install the tool versions your CI uses |
| A check compares against the wrong branch | `{{base}}` in a `cmd` is `origin/main` unless you give `--base <ref>`, for example `--base origin/dev` |

## Reference

### Command line

```
npx tsx release-gate.ts [--full] [--pr <number>] [--base <ref>] [--config <path>]
```

| Flag | Effect |
|---|---|
| `--full` | Also run the checks marked `"full": true` |
| `--pr <number>` | Post the report as a comment on that pull request, with `gh pr comment` |
| `--base <ref>` | The value for `{{base}}` in any check `cmd`. Default: `origin/main` |
| `--config <path>` | The config file. Default: `release-gate.config.json` |

Exit code: `0` when every check that ran passed, `1` when one failed, `2` when the config is missing or has no checks.

### Config (`release-gate.config.json`)

```jsonc
{
  "junitPath": "test-results/junit.xml",               // optional; for parseJunit checks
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
| `label` | yes | The name in the scorecard |
| `cmd` | yes | A shell command. The check passes when it exits 0. `{{base}}` becomes the `--base` value |
| `ciJob` | no | The CI job this check stands in for. Default: the `label` |
| `full` | no | Run only with `--full`. Otherwise the check shows as SKIPPED |
| `parseJunit` | no | After the check runs, show "N tests, M failures" from the file at `junitPath` |

### CLAUDE.md snippet

Paste this into your project's `CLAUDE.md` or team README:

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

## The kit family

These kits work alone. Each one solves one problem. [govkit](https://github.com/techsilon-oss/govkit) connects them when you use it.

| Kit | What you get | Use it alone | With govkit |
|---|---|---|---|
| [govkit](https://github.com/techsilon-oss/govkit) | Guardrails for a repo: a protected branch flow, a doc-sync check, a status report, a decision register, and session rules for Claude Code. | Yes. | It is the hub. |
| [release-gate-kit](https://github.com/techsilon-oss/release-gate-kit) | Your CI checks, run on your own machine when GitHub Actions can't run. It can post the result on the pull request. | Yes. Copy two files. | govkit installs a copy as its release-gate module. |
| [docs-kit](https://github.com/techsilon-oss/docs-kit) | One place for every doc. A test fails when a doc is in the wrong place. Moving a doc fixes every link to it. | Yes. | govkit finds `docs-kit.json`. `/govkit-doctor` reports whether docs-kit is installed, and its version. `/govkit-session` lists the waiting pins and the how-tos due for review. |
| [qa-kit](https://github.com/techsilon-oss/qa-kit) | A record for each feature and its test cases. A check fails when the code, the record and the tests disagree. Pre-release. | Yes. | Not connected yet ([govkit#65](https://github.com/techsilon-oss/govkit/issues/65)). |
| [gh-runner-kit](https://github.com/techsilon-oss/gh-runner-kit) | GitHub Actions jobs on your own machines. A job moves to a GitHub-hosted runner when yours are off. | Yes. | Not connected. It works with any private repo in a GitHub organization. |

## Docs

- This README is the whole manual: [set it up](#set-it-up), [use it](#use-it-when-ci-cant-run), [fix problems](#fix-common-problems), and the [reference](#reference).
- [govkit's release-gate module](https://github.com/techsilon-oss/govkit/blob/main/docs/modules/release-gate.md): how govkit installs and checks its copy.

## Develop

From a clone of this repo:

```bash
npm install
npm test
npm run release-gate
```

`npm test` runs the unit tests for the helpers. `npm run release-gate` runs the gate on this repo itself: a type check and the unit tests.

release-gate-kit follows the [techsilon-oss kit standard](https://github.com/techsilon-oss/.github/blob/main/KIT-STANDARD.md).

## License

CC0-1.0 (public domain). Copy, adapt and reuse it freely.

---

Published by Techsilon LLC. Maintained by [@jisujit](https://github.com/jisujit). "release-gate-kit" and "Techsilon" are trademarks of Techsilon LLC: see [TRADEMARKS](https://github.com/techsilon-oss/.github/blob/main/TRADEMARKS.md).
