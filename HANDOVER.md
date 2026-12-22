# Handover, 22 December 2026

Branch `feat/agent-cli`, PR #25. `CLAUDE.md` and `AGENT_MAP.md` say where things live; this is only what they do not.

## Waiting on the owner
1. **Database and API.** `supabase/migrations/20261222120000_agent_reports.sql` has run on a local database only. Until it and the API are
   live, `blooby report` keeps reports on the computer they came from and sends them later. Order: migration, API, website, merge.
2. **npm: 0.1.0 is out** (23 December 2026) as `@divyanshu-patil/blooby`, under the owner's own account; the command is `blooby`. (npm refuses `blooby` as too
   close to `globby`, and `blooby-cli` is someone else's.) For the next one: raise `version` in `packages/cli/package.json`, `cd packages/cli && npm pack`,
   then the owner runs `npm publish <full path of that .tgz>` and confirms it. npm shows it a few minutes later.
3. Pushing and merging.

## Good to know
- README pictures: `pnpm --filter @blooby/api readme:films [name] [--sheet x.png] [--mp4 folder]`. Look at the sheet before rendering.
  Classic presets that bring SVG layers draw as blobs there; the ones in the script are fine.
- `docs/readme/agent-test.webp` is the one real recording. It and `film-tokens` show round 1 only (the owner's choice); all three rounds are in `docs/agent-test` and its `tokens.json`: add a round there, whichever way it went.
- A soft arm or leg (anything alive): a `hose` with `thick=`, and `side=2` or `-2` for an arm. A hard one, with joints that show: `ik=hand` on the lower bone; which way it bends is chosen for its most bent pose (`references/motion.md`).
- Wings and ears are one piece. No mouths on the flat Blooby.
- Node 22 for the web, admin and API tests; Node 26 breaks them.
