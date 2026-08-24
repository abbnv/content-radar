# Content Radar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Package the current Profitable Radar working tree as a standalone public Content Radar plugin with guided setup, source management, personal scoring, and configurable date windows.

**Architecture:** Keep collection and checkpoint mechanics inside the main skill, add focused setup and source-management skills, and store mutable user data under `~/.config/content-radar/`. Treat `ego-browser` as an externally checked dependency and SocialFetch as a metered provider guarded by dry-runs and explicit credit confirmation.

**Tech Stack:** Codex plugin manifest, Markdown skills and references, TypeScript scripts executed with `tsx`, Node.js built-in test runner.

**Spec:** `docs/plans/2026-08-24-content-radar-design.md`

## Global Constraints

- Work only in `/Users/aleksandrbubnov/plugins/content-radar`; never modify `/Users/aleksandrbubnov/plugins/skill-profitable-radar`.
- Plugin and skill display name is `Content Radar`; normalized identifiers use `content-radar`.
- No Obsidian, Vault, database, cron, automatic publication, or secrets in Git.
- Default period is exactly seven rolling days; explicit ranges are supported; over 30 days requires explicit confirmation.
- X, Telegram, YouTube, and Sites are independently skippable.
- `ego-browser` is external and checked during setup.

---

### Task 1: Copy and rebrand the plugin

**Files:**
- Modify: `plugins/content-radar/.codex-plugin/plugin.json`
- Create: `plugins/content-radar/skills/content-radar/**`
- Create: `tests/**`

**Interfaces:**
- Consumes: source working tree at `/Users/aleksandrbubnov/plugins/skill-profitable-radar`.
- Produces: isolated plugin tree named `content-radar` with no source-repo mutations.

- [ ] Copy the current source skill, tests, and relevant documentation without `.git`.
- [ ] Rename the skill directory and all runtime config prefixes to `content-radar`.
- [ ] Update the plugin manifest to strict semver, repository metadata, and UI prompts.
- [ ] Run the original test suite and record only failures caused by intentional contract changes.

### Task 2: Add the local configuration and source contract with TDD

**Files:**
- Create: `plugins/content-radar/skills/content-radar/scripts/config.ts`
- Create: `plugins/content-radar/skills/content-radar/scripts/sources.ts`
- Create: `tests/config-content-radar.test.mjs`
- Create: `tests/sources-content-radar.test.mjs`

**Interfaces:**
- Produces: `config.ts init|check|show` and `sources.ts list|add|remove|enable|disable|validate` commands.
- Persists: `config.json`, `profile.json`, `sources.json`, `.env`, and data directories under a configurable home directory.

- [ ] Write failing tests for secure bootstrap files, no-secret output, empty/skipped platforms, normalization, duplicate rejection, and state changes.
- [ ] Run the focused tests and confirm they fail because commands do not exist.
- [ ] Implement the smallest scripts satisfying the tested CLI contracts.
- [ ] Run focused and existing tests until green.

### Task 3: Add configurable date windows with TDD

**Files:**
- Create: `plugins/content-radar/skills/content-radar/scripts/period.ts`
- Modify: `plugins/content-radar/skills/content-radar/scripts/x/fetch.ts`
- Modify: `plugins/content-radar/skills/content-radar/scripts/telegram/fetch.ts`
- Modify: `plugins/content-radar/skills/content-radar/scripts/youtube/fetch.ts`
- Test: `tests/period-content-radar.test.mjs`
- Modify: existing SocialFetch tests.

**Interfaces:**
- Produces: `resolvePeriod({ now, days, start, end, confirmLongPeriod }): { start, end, days }`.
- Fetch CLIs accept `--days`, or both `--start` and `--end`; dry-run prints the resolved interval.

- [ ] Write failing tests for seven-day default, custom days, explicit dates, mutually exclusive arguments, inverted ranges, future endpoints, and confirmation above 30 days.
- [ ] Run focused tests and confirm expected failures.
- [ ] Implement `period.ts` and wire all three fetch scripts to it.
- [ ] Update browser references and coverage language to use the resolved interval.
- [ ] Run focused and full tests until green.

### Task 4: Remove Vault storage and add personal scoring

**Files:**
- Modify: `plugins/content-radar/skills/content-radar/SKILL.md`
- Modify: `plugins/content-radar/skills/content-radar/references/output-format.md`
- Modify: `plugins/content-radar/skills/content-radar/references/editorial-scoring.md`
- Modify: templates under `plugins/content-radar/skills/content-radar/assets/templates/`
- Modify: collection script config types and paths.

**Interfaces:**
- Consumes: `profile.json` and `sources.json` from Task 2.
- Produces: platform artifacts below `~/.config/content-radar/data/` and scoring based on the user's topics.

- [ ] Write a failing contract test rejecting Obsidian/Vault references and requiring profile-driven scoring and local output paths.
- [ ] Run it and verify the copied skill fails.
- [ ] Rewrite the main workflow and references around local JSON sources and data directories.
- [ ] Replace `vault_path` validation with `data_dir` and profile/source validation.
- [ ] Run contract and full tests until green.

### Task 5: Add setup and source-management skills

**Files:**
- Create: `plugins/content-radar/skills/content-radar-setup/SKILL.md`
- Create: `plugins/content-radar/skills/content-radar-setup/agents/openai.yaml`
- Create: `plugins/content-radar/skills/content-radar-setup/references/setup-flow.md`
- Create: `plugins/content-radar/skills/content-radar-sources/SKILL.md`
- Create: `plugins/content-radar/skills/content-radar-sources/agents/openai.yaml`
- Modify: `plugins/content-radar/.codex-plugin/plugin.json`

**Interfaces:**
- Setup invokes the config/source CLIs and checks the external `ego-browser` command.
- Source management invokes `sources.ts` without directly editing JSON.

- [ ] Write failing contract tests for exact setup order, the simple topics question, all four “Skip” prompts, browser dependency checks, dry-run tests, and source-management prompts.
- [ ] Run and confirm the contract fails.
- [x] Create the skills and focused references.
- [ ] Run skill validation and contract tests until green.

### Task 6: Installation documentation, validation, and publication

**Files:**
- Create: `README.md`
- Create: `LICENSE`
- Modify: `.gitignore`
- Modify: `plugins/content-radar/.codex-plugin/plugin.json`

**Interfaces:**
- Produces: a public GitHub repository at `https://github.com/abbnv/content-radar`.

- [ ] Document clone/plugin installation, Node/tsx, external ego-browser setup, SocialFetch key setup, tests, onboarding, starter prompts, and updates.
- [ ] Run all Node tests, skill quick validators, plugin validator, secret scan, and Obsidian/Vault scan.
- [ ] Initialize Git, commit the verified tree, create the public GitHub repository, and push `main`.
- [ ] Re-read the design and verify every requirement against files and executable tests.
