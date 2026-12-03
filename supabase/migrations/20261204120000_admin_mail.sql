-- Update emails: an admin links their own Gmail and sends product news from it, as
-- "<name> via Blooby".

-- Everyone gets updates until they unsubscribe; the unsubscribe link in every email flips this.
alter table public.profiles add column email_updates boolean not null default true;

-- One linked Gmail per admin. The refresh token lets the server send as that address, so it
-- is stored ENCRYPTED (AES-256-GCM, key derived on the server) and never selected by any
-- read path that reaches a client.
create table public.admin_mailers (
  admin_id      uuid        primary key references public.profiles (id) on delete cascade,
  email         text        not null,
  refresh_token text        not null,
  connected_at  timestamptz not null default now()
);

-- RLS on with no policies: service role only, i.e. only apps/api behind requireAdmin.
alter table public.admin_mailers enable row level security;

comment on table public.admin_mailers is
  'Gmail accounts admins send update emails from. Service role only — no RLS policies by design.';
