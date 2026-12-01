import {
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    isSupabaseConfigured
} from "./cloud-config.js";

export { isSupabaseConfigured };

export async function createBwgCloudClient() {
    if (!isSupabaseConfigured()) throw new Error("Supabase ist noch nicht konfiguriert.");

    // Load the SDK only when Feature 04 needs cloud storage. Other features remain usable
    // even if the CDN or database is temporarily unavailable.
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: {
            flowType: "pkce",
            autoRefreshToken: true,
            persistSession: true,
            detectSessionInUrl: true
        }
    });
}

export async function sendBwgMagicLink(client, email) {
    const redirectUrl = new URL(window.location.href);
    redirectUrl.hash = "";
    redirectUrl.search = "";
    return client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: redirectUrl.toString() }
    });
}

export async function loadBwgCloudData(client, userId) {
    const [settingsResponse, runsResponse] = await Promise.all([
        client.from("bwg_training_settings")
            .select("payload")
            .eq("user_id", userId)
            .maybeSingle(),
        client.from("bwg_training_runs")
            .select("id,payload,run_date,updated_at")
            .eq("user_id", userId)
            .order("run_date", { ascending: true })
    ]);
    if (settingsResponse.error) throw settingsResponse.error;
    if (runsResponse.error) throw runsResponse.error;
    return {
        settings: settingsResponse.data?.payload || null,
        runs: (runsResponse.data || []).map((row) => row.payload).filter(Boolean)
    };
}

export async function saveBwgCloudData(client, userId, data) {
    const settingsResult = await client.from("bwg_training_settings").upsert({
        user_id: userId,
        payload: data.settings,
        updated_at: new Date().toISOString()
    }, { onConflict: "user_id" });
    if (settingsResult.error) throw settingsResult.error;

    if (data.runs.length) {
        const rows = data.runs.map((run) => ({
            user_id: userId,
            id: run.id,
            run_date: run.date,
            payload: run,
            created_at: new Date(run.createdAt).toISOString(),
            updated_at: new Date(run.updatedAt).toISOString()
        }));
        const runsResult = await client.from("bwg_training_runs")
            .upsert(rows, { onConflict: "user_id,id" });
        if (runsResult.error) throw runsResult.error;
    }
}

export async function deleteBwgCloudRun(client, userId, runId) {
    const result = await client.from("bwg_training_runs")
        .delete()
        .eq("user_id", userId)
        .eq("id", runId);
    if (result.error) throw result.error;
}

export async function signOutBwgCloud(client) {
    return client.auth.signOut();
}
