/**
 * Public browser configuration for the MyStash Supabase project.
 * The publishable key is intended for browser use. NEVER put a service_role or secret key here.
 */
export const SUPABASE_URL = "";
export const SUPABASE_PUBLISHABLE_KEY = "";

export function isSupabaseConfigured() {
    return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(SUPABASE_URL)
        && /^sb_publishable_[A-Za-z0-9_-]+$/.test(SUPABASE_PUBLISHABLE_KEY);
}
