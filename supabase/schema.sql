-- Run this once in Supabase → SQL Editor → New query → Run.

create table if not exists public.days (
  user_id    uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  date       date        not null,
  type       text,                               -- Push, Pull, Legs, Upper, Lower, Full body, Cardio, Rest
  exercises  jsonb       not null default '[]',  -- [{ "name": "...", "sets": "4", "reps": "8", "kg": "60" }]
  duration   int,                                -- minutes
  notes      text        not null default '',
  water      int         not null default 0,     -- ml
  done       boolean     not null default false, -- true when a (non-rest) workout is logged
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

create table if not exists public.settings (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  water_goal int  not null default 3000          -- ml
);

-- Row-level security: each signed-in user sees and changes only their own rows.
-- The public anon/publishable key in config.js can do nothing without a sign-in.
alter table public.days     enable row level security;
alter table public.settings enable row level security;

drop policy if exists "own days" on public.days;
create policy "own days" on public.days
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
