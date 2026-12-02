-- Defense in depth: explicit deny policies for all browser roles.
-- Table privileges are already revoked; these policies also prevent accidental future grants.
create policy bwg_group_config_deny_clients
    on public.bwg_group_access_config
    for all
    to anon, authenticated
    using (false)
    with check (false);

create policy bwg_group_attempts_deny_clients
    on public.bwg_group_access_attempts
    for all
    to anon, authenticated
    using (false)
    with check (false);

delete from public.bwg_group_access_attempts where subject_hash = 'final-test-hash-1';
