-- MyStash / Feature 04: shared cloud storage
-- Run this once in the Supabase SQL Editor for your project.
-- Every row is private to the authenticated user who owns it.

create table if not exists public.bwg_training_settings (
    user_id uuid primary key references auth.users (id) on delete cascade,
    payload jsonb not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

create table if not exists public.bwg_training_runs (
    user_id uuid not null references auth.users (id) on delete cascade,
    id text not null,
    run_date date not null,
    payload jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (user_id, id)
);

create index if not exists bwg_training_runs_user_date_idx
    on public.bwg_training_runs (user_id, run_date);

alter table public.bwg_training_settings enable row level security;
alter table public.bwg_training_runs enable row level security;

revoke all on table public.bwg_training_settings from anon, authenticated;
revoke all on table public.bwg_training_runs from anon, authenticated;
grant select, insert, update, delete on table public.bwg_training_settings to authenticated;
grant select, insert, update, delete on table public.bwg_training_runs to authenticated;
grant usage on schema public to authenticated;

drop policy if exists "bwg_settings_select_own" on public.bwg_training_settings;
create policy "bwg_settings_select_own" on public.bwg_training_settings
    for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "bwg_settings_insert_own" on public.bwg_training_settings;
create policy "bwg_settings_insert_own" on public.bwg_training_settings
    for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "bwg_settings_update_own" on public.bwg_training_settings;
create policy "bwg_settings_update_own" on public.bwg_training_settings
    for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "bwg_settings_delete_own" on public.bwg_training_settings;
create policy "bwg_settings_delete_own" on public.bwg_training_settings
    for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "bwg_runs_select_own" on public.bwg_training_runs;
create policy "bwg_runs_select_own" on public.bwg_training_runs
    for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "bwg_runs_insert_own" on public.bwg_training_runs;
create policy "bwg_runs_insert_own" on public.bwg_training_runs
    for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "bwg_runs_update_own" on public.bwg_training_runs;
create policy "bwg_runs_update_own" on public.bwg_training_runs
    for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "bwg_runs_delete_own" on public.bwg_training_runs;
create policy "bwg_runs_delete_own" on public.bwg_training_runs
    for delete to authenticated using ((select auth.uid()) = user_id);
