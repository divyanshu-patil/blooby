# Handover, 22 December 2026

Branch `feat/agent-cli`, PR #25. `CLAUDE.md` and `AGENT_MAP.md` say where things live; this is only what they do not.

## Waiting on the owner
1. **Database and API.** `supabase/migrations/20261222120000_agent_reports.sql` has run on a local database only. Until it and the API are
   live, `blooby report` keeps reports on the computer they came from and sends them later. Order: migration, API, website, merge.
2. **npm.** The package is `@divyanshu-patil/blooby`, under the owner's own account; the command stays `blooby`. (npm refuses `blooby` as too close to
   `globby`, `blooby-cli` is someone else's, and `@blooby/…` would need an npm organization.) Pack with `cd packages/cli && npm pack`, then the owner
   runs `npm publish <full path of that .tgz> --access public`: it asks for a code from their authenticator. Afterwards take "It is not on npm yet"
   and the build lines out of the root README.
3. Pushing and merging.

## Good to know
- README pictures: `pnpm --filter @blooby/api readme:films [name] [--sheet x.png] [--mp4 folder]`. Look at the sheet before rendering.
  Classic presets that bring SVG layers draw as blobs there; the ones in the script are fine.
- `docs/readme/agent-test.webp` is the one real recording. `docs/agent-test` has the brief and both results. `film-tokens` is drawn from `docs/agent-test/tokens.json`: add a round there, whichever way it went.
- A soft arm or leg (anything alive): a `hose` with `thick=`, and `side=2` or `-2` for an arm. A hard one, with joints that show: `ik=hand` on the lower bone; which way it bends is chosen for its most bent pose (`references/motion.md`).
- Wings and ears are one piece. No mouths on the flat Blooby.
- Node 22 for the web, admin and API tests; Node 26 breaks them.
