-- MyStash / Feature 04: code-gated shared group access
-- A hashed group code is verified by an Edge Function. The plaintext code is never shipped to browsers.
-- The existing workspace owner UUID is retained so current training data does not need to be rewritten.

create table if not exists public.bwg_group_access_config (
    singleton boolean primary key default true check (singleton),
    workspace_id uuid not null references auth.users (id) on delete restrict,
    code_salt bytea not null,
    code_hash bytea not null,
    code_iterations integer not null check (code_iterations >= 100000),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- Seed the code hash out-of-band with a privileged SQL operation after migration.
-- Do not put even a password hash for the short group code in public source control.

create table if not exists public.bwg_group_access_attempts (
    subject_hash text primary key,
    attempts integer not null default 0,
    window_started_at timestamptz not null default now(),
    locked_until timestamptz,
    updated_at timestamptz not null default now()
);

alter table public.bwg_group_access_config enable row level security;
alter table public.bwg_group_access_attempts enable row level security;

revoke all on table public.bwg_group_access_config from public, anon, authenticated;
revoke all on table public.bwg_group_access_attempts from public, anon, authenticated;
grant select on table public.bwg_group_access_config to service_role;
grant select, insert, update, delete on table public.bwg_group_access_attempts to service_role;
grant usage on schema public to service_role;

-- Failed code attempts are incremented atomically by the server-side Edge Function only.
create or replace function public.bwg_record_group_access_attempt(p_subject_hash text)
returns table (attempts integer, locked_until timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
begin
    return query
    insert into public.bwg_group_access_attempts as stored (
        subject_hash, attempts, window_started_at, locked_until, updated_at
    )
    values (p_subject_hash, 1, now(), null, now())
    on conflict (subject_hash) do update
    set
        attempts = case
            when stored.window_started_at <= now() - interval '15 minutes' then 1
            else stored.attempts + 1
        end,
        window_started_at = case
            when stored.window_started_at <= now() - interval '15 minutes' then now()
            else stored.window_started_at
        end,
        locked_until = case
            when (case
                when stored.window_started_at <= now() - interval '15 minutes' then 1
                else stored.attempts + 1
            end) >= 5 then now() + interval '15 minutes'
            else null
        end,
        updated_at = now()
    returning stored.attempts, stored.locked_until;
end;
$$;

revoke all on function public.bwg_record_group_access_attempt(text) from public, anon, authenticated;
grant execute on function public.bwg_record_group_access_attempt(text) to service_role;

-- Replace per-user policies with a server-issued app_metadata workspace claim.
-- auth.uid() is intentionally not used: all group members share one workspace.
drop policy if exists bwg_settings_select_own on public.bwg_training_settings;
drop policy if exists bwg_settings_insert_own on public.bwg_training_settings;
drop policy if exists bwg_settings_update_own on public.bwg_training_settings;
drop policy if exists bwg_settings_delete_own on public.bwg_training_settings;
drop policy if exists bwg_runs_select_own on public.bwg_training_runs;
drop policy if exists bwg_runs_insert_own on public.bwg_training_runs;
drop policy if exists bwg_runs_update_own on public.bwg_training_runs;
drop policy if exists bwg_runs_delete_own on public.bwg_training_runs;

create policy bwg_settings_select_group on public.bwg_training_settings
    for select to authenticated
    using (user_id = nullif(auth.jwt() -> 'app_metadata' ->> 'bwg_workspace_id', '')::uuid);
create policy bwg_settings_insert_group on public.bwg_training_settings
    for insert to authenticated
    with check (user_id = nullif(auth.jwt() -> 'app_metadata' ->> 'bwg_workspace_id', '')::uuid);
create policy bwg_settings_update_group on public.bwg_training_settings
    for update to authenticated
    using (user_id = nullif(auth.jwt() -> 'app_metadata' ->> 'bwg_workspace_id', '')::uuid)
    with check (user_id = nullif(auth.jwt() -> 'app_metadata' ->> 'bwg_workspace_id', '')::uuid);
create policy bwg_settings_delete_group on public.bwg_training_settings
    for delete to authenticated
    using (user_id = nullif(auth.jwt() -> 'app_metadata' ->> 'bwg_workspace_id', '')::uuid);

create policy bwg_runs_select_group on public.bwg_training_runs
    for select to authenticated
    using (user_id = nullif(auth.jwt() -> 'app_metadata' ->> 'bwg_workspace_id', '')::uuid);
create policy bwg_runs_insert_group on public.bwg_training_runs
    for insert to authenticated
    with check (user_id = nullif(auth.jwt() -> 'app_metadata' ->> 'bwg_workspace_id', '')::uuid);
create policy bwg_runs_update_group on public.bwg_training_runs
    for update to authenticated
    using (user_id = nullif(auth.jwt() -> 'app_metadata' ->> 'bwg_workspace_id', '')::uuid)
    with check (user_id = nullif(auth.jwt() -> 'app_metadata' ->> 'bwg_workspace_id', '')::uuid);
create policy bwg_runs_delete_group on public.bwg_training_runs
    for delete to authenticated
    using (user_id = nullif(auth.jwt() -> 'app_metadata' ->> 'bwg_workspace_id', '')::uuid);

comment on table public.bwg_group_access_config is
    'Private group access configuration. Client roles have no table privileges; only server-side Edge Functions can read it.';
comment on table public.bwg_group_access_attempts is
    'Private hashed rate-limit subjects for the group access code. Client roles have no table privileges.';
