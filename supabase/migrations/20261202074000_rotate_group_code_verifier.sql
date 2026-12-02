-- Remove the initial verifier seed from the already deployed schema.
-- The verifier is recreated with a fresh salt/hash through privileged SQL, not source control.
delete from public.bwg_group_access_config where singleton = true;
