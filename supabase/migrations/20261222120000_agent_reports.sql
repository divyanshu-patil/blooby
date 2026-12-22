-- What an AI agent could not do with Blooby, in its own words: `blooby report`, and the
-- report_issue tool of both MCP servers. Read in the admin panel under Reports.
--
-- Anyone may send one, with no account, so nothing here says who it was: no address, no user.
create table public.agent_reports (
  id          uuid        primary key default gen_random_uuid(),
  kind        text        not null check (kind in ('failed', 'missing', 'confusing')),
  title       text        not null,
  -- what it was trying to do, and what happened instead
  goal        text        not null,
  description text        not null,
  source      text        not null default 'cli' check (source in ('cli', 'mcp')),
  agent       text,
  version     text,
  system      text,
  status      text        not null default 'open' check (status in ('open', 'done')),
  created_at  timestamptz not null default now()
);

create index agent_reports_status_idx on public.agent_reports (status, created_at desc);

-- RLS on with no policies: service role only, i.e. apps/api
alter table public.agent_reports enable row level security;

comment on table public.agent_reports is
  'Problems AI agents ran into, sent without an account. Service role only — no RLS policies by design.';
