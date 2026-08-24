# Content Radar: standalone plugin design

## Outcome

Content Radar is a public Codex plugin that lets any user build a personal editorial radar across X, public Telegram channels, ordinary YouTube videos, and news sites. It is copied from the current Profitable Radar working tree, but it has no Obsidian or personal-path dependency and never modifies the source repository.

## Package

The plugin contains three related skills:

- `content-radar`: collect, normalize, score, checkpoint, and present candidates.
- `content-radar-setup`: guide first-run installation and personalization.
- `content-radar-sources`: show, add, remove, enable, disable, and validate sources.

`ego-browser` remains external. Setup checks whether it is callable, provides installation instructions when absent, and repeats the check. SocialFetch remains the metered provider for X, Telegram, and YouTube. Secrets are stored only in `~/.config/content-radar/.env`.

## Local data

Versioned defaults, schemas, scripts, references, and bootstrap templates stay in the plugin. Mutable user data lives under `~/.config/content-radar/` so plugin updates cannot overwrite it:

```text
~/.config/content-radar/
├── .env
├── config.json
├── profile.json
├── sources.json
├── checkpoints/
└── data/
    ├── current/
    ├── archive/
    ├── runs/
    ├── decisions/
    ├── reviews/
    └── state/
```

`profile.json` records the user's answer to “What topics are you interested in receiving content about?” plus positive signals, exclusions, and optional scoring overrides. `sources.json` stores normalized sources per platform with stable IDs and `active` flags. A skipped platform is represented by an empty list and does not block other platforms.

## Setup flow

The setup skill proceeds in order:

1. Check `ego-browser`; if missing, show its installation instructions and wait for the user to install it before rechecking.
2. Request the SocialFetch key for X, Telegram, and YouTube, store it without echoing it, and protect the file with mode `600`.
3. Ask one simple personalization question: “What topics are you interested in receiving content about?” Derive a reviewable scoring profile and let the user amend it.
4. Ask for X, Telegram, YouTube, and site sources one platform at a time. Every prompt explicitly says the user may answer “Skip”.
5. Normalize and show the resulting source list. Run free validation and dry-runs first; any metered test still requires an exact credit confirmation.
6. Ask for the first run period, offering seven days by default, then offer to run the radar.

## Date windows

A run accepts either a rolling window (`--days N`) or an explicit UTC interval (`--start ISO --end ISO`). The default is seven days. Natural-language requests are resolved to concrete `start` and `end` timestamps before the dry-run, then the same interval is passed through fetch, normalize, browser fallback, checkpoint, coverage, state, archive, and run logs. Values above 30 days require an additional explicit confirmation because pagination and credit use may grow.

## Safety and verification

Dry-runs never read the API key. Metered calls never retry automatically and require the configured credit cap to be repeated exactly. Checkpoints remain private and expire after 24 hours. Tests cover date parsing, source normalization and skipping, local profile/config creation, retained platform collection contracts, and the absence of Obsidian/Vault dependencies.
