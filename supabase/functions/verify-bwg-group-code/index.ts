import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://lollywa.github.io",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function corsHeaders(origin) {
  const safeOrigin = allowedOrigins.has(origin || "") ? origin : "https://lollywa.github.io";
  return {
    "Access-Control-Allow-Origin": safeOrigin,
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function jsonResponse(body, status, cors) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function hexToBytes(value) {
  const hex = String(value || "").replace(/^\\x/i, "");
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) throw new Error("Ungültige Gruppen-Code-Konfiguration.");
  return Uint8Array.from(hex.match(/.{2}/g), (part) => Number.parseInt(part, 16));
}

async function hashText(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (part) => part.toString(16).padStart(2, "0")).join("");
}

async function verifyCode(code, config) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(code),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const salt = hexToBytes(config.code_salt);
  const expected = hexToBytes(config.code_hash);
  const derived = new Uint8Array(await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt,
    iterations: Number(config.code_iterations),
    hash: "SHA-256",
  }, key, expected.length * 8));
  if (derived.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < derived.length; index += 1) {
    difference |= derived[index] ^ expected[index];
  }
  return difference === 0;
}

Deno.serve(async (request) => {
  const cors = corsHeaders(request.headers.get("Origin"));
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return jsonResponse({ error: "Methode nicht erlaubt." }, 405, cors);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    const serviceKey = secretKeys.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) throw new Error("Server-Konfiguration unvollständig.");

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });

    const authorization = request.headers.get("Authorization") || "";
    const accessToken = authorization.replace(/^Bearer\s+/i, "");
    if (!accessToken || accessToken === authorization) {
      return jsonResponse({ error: "Bitte zuerst eine sichere Sitzung aufbauen." }, 401, cors);
    }

    const { data: userData, error: userError } = await admin.auth.getUser(accessToken);
    if (userError || !userData?.user) return jsonResponse({ error: "Sitzung ungültig. Bitte neu laden." }, 401, cors);
    const user = userData.user;

    let payload;
    try { payload = await request.json(); } catch { payload = null; }
    const code = typeof payload?.code === "string" ? payload.code.trim() : "";
    if (!/^\d{4,12}$/.test(code)) {
      return jsonResponse({ error: "Bitte den Gruppencode eingeben." }, 400, cors);
    }

    const { data: config, error: configError } = await admin
      .from("bwg_group_access_config")
      .select("workspace_id,code_salt,code_hash,code_iterations")
      .eq("singleton", true)
      .maybeSingle();
    if (configError) throw configError;
    if (!config) throw new Error("Gruppenzugang ist nicht eingerichtet.");

    const subjectHashes = [await hashText("user:" + user.id)];
    const ip = request.headers.get("cf-connecting-ip")
      || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      || request.headers.get("x-real-ip");
    if (ip) subjectHashes.push(await hashText("ip:" + ip));

    const { data: attempts, error: attemptsError } = await admin
      .from("bwg_group_access_attempts")
      .select("subject_hash,attempts,window_started_at,locked_until")
      .in("subject_hash", subjectHashes);
    if (attemptsError) throw attemptsError;
    const now = Date.now();
    const isLocked = (attempts || []).some((attempt) =>
      attempt.locked_until && new Date(attempt.locked_until).getTime() > now
    );
    if (isLocked) {
      return jsonResponse({ error: "Zu viele Versuche. Bitte warte 15 Minuten und versuche es erneut." }, 429, cors);
    }

    const valid = await verifyCode(code, config);
    if (!valid) {
      let locked = false;
      for (const subjectHash of subjectHashes) {
        const { data, error } = await admin.rpc("bwg_record_group_access_attempt", {
          p_subject_hash: subjectHash,
        });
        if (error) throw error;
        const attempt = Array.isArray(data) ? data[0] : data;
        if (attempt?.locked_until && new Date(attempt.locked_until).getTime() > Date.now()) locked = true;
      }
      return jsonResponse({
        error: locked
          ? "Zu viele Versuche. Der Gruppenzugang ist für 15 Minuten gesperrt."
          : "Der Gruppencode ist nicht korrekt.",
      }, locked ? 429 : 401, cors);
    }

    const { error: clearError } = await admin
      .from("bwg_group_access_attempts")
      .delete()
      .in("subject_hash", subjectHashes);
    if (clearError) throw clearError;

    const appMetadata = {
      ...(user.app_metadata || {}),
      bwg_group_access: true,
      bwg_workspace_id: config.workspace_id,
    };
    const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
      app_metadata: appMetadata,
    });
    if (updateError) throw updateError;

    return jsonResponse({ ok: true }, 200, cors);
  } catch (error) {
    console.error("Group access verification failed:", error?.message || "unknown error");
    return jsonResponse({ error: "Der Gruppenzugang konnte gerade nicht geprüft werden. Bitte versuche es erneut." }, 500, cors);
  }
});
