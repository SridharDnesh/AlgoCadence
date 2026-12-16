import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-sync-token",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

type SupportedLang =
  | "javascript"
  | "typescript"
  | "python"
  | "java"
  | "cpp"
  | "go";

interface IncomingSubmission {
  externalSubmissionId: string;
  problemSlug: string;
  attemptedAt?: string;
  localDate?: string;
  statusDisplay?: string;
  outcome?: "Solved" | "Partially solved" | "Could not solve";
  lang?: string;
  solutionCode?: string;
  runtime?: string;
  memory?: string;
  note?: string;
  timeSpentMinutes?: number;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function sha256Hex(raw: string): Promise<string> {
  const encoded = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function normalizeLanguage(raw?: string): SupportedLang {
  const s = (raw ?? "").trim().toLowerCase();
  if (s === "python3" || s === "python") return "python";
  if (s === "typescript" || s === "ts") return "typescript";
  if (s === "java") return "java";
  if (s === "cpp" || s === "c++" || s === "c") return "cpp";
  if (s === "golang" || s === "go") return "go";
  return "javascript";
}

function normalizeOutcome(
  item: IncomingSubmission,
): "Solved" | "Partially solved" | "Could not solve" {
  if (
    item.outcome === "Solved" ||
    item.outcome === "Partially solved" ||
    item.outcome === "Could not solve"
  ) {
    return item.outcome;
  }
  const s = (item.statusDisplay ?? "").trim().toLowerCase();
  if (s === "accepted") return "Solved";
  if (s.includes("wrong answer") || s.includes("time limit")) {
    return "Partially solved";
  }
  return "Could not solve";
}

function formatUtcLocalDate(isoStr: string, explicitLocalDate?: string): string {
  if (explicitLocalDate && /^\d{4}-\d{2}-\d{2}$/.test(explicitLocalDate)) {
    return explicitLocalDate;
  }
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
}

function diffDays(fromDate: string, toDate: string): number {
  const [fy, fm, fd] = fromDate.split("-").map(Number);
  const [ty, tm, td] = toDate.split("-").map(Number);
  const fromUtc = Date.UTC(fy ?? 1970, (fm ?? 1) - 1, fd ?? 1);
  const toUtc = Date.UTC(ty ?? 1970, (tm ?? 1) - 1, td ?? 1);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + delta));
  return dt.toISOString().slice(0, 10);
}

function computeProfileStats(
  attempts: Array<{
    problem_slug: string;
    local_date: string;
    outcome: string;
    assistance_level: string;
    confidence: number;
    is_revision_attempt: boolean;
  }>,
  todayStr: string,
) {
  const uniqueDates = Array.from(new Set(attempts.map((a) => a.local_date))).sort();
  const dateSet = new Set(uniqueDates);
  const activeToday = dateSet.has(todayStr);

  let longestStreak = 0;
  let running = 0;
  let prev: string | null = null;
  for (const dt of uniqueDates) {
    if (prev && diffDays(prev, dt) === 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    prev = dt;
  }

  let currentStreak = 0;
  let cursor = activeToday ? todayStr : addDays(todayStr, -1);
  if (dateSet.has(cursor)) {
    while (dateSet.has(cursor)) {
      currentStreak += 1;
      cursor = addDays(cursor, -1);
    }
  }

  const solvedSlugs = new Set<string>();
  let xp = 0;
  for (const a of attempts) {
    if (a.outcome === "Solved") {
      solvedSlugs.add(a.problem_slug);
      xp += a.assistance_level === "Completely independent" ? 25 : 15;
    } else if (a.outcome === "Partially solved") {
      xp += 10;
    } else {
      xp += 5;
    }
    if (a.is_revision_attempt) xp += 5;
    if (a.confidence >= 4) xp += 5;
  }

  const lastActiveDate =
    uniqueDates.length > 0 ? uniqueDates[uniqueDates.length - 1]! : null;

  return {
    currentStreak,
    longestStreak,
    solvedCount: solvedSlugs.size,
    xp,
    lastActiveDate,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ error: "Server configuration missing" }, 500);
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const headerToken = req.headers.get("x-sync-token") ?? "";
  const rawToken = (
    headerToken ||
    (authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7) : "")
  ).trim();

  if (!rawToken || !rawToken.startsWith("ac_sync_")) {
    return jsonResponse({ error: "Missing or invalid sync token" }, 401);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  const tokenHash = await sha256Hex(rawToken);
  const { data: tokenRow, error: tokenErr } = await admin
    .from("sync_tokens")
    .select("user_id")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (tokenErr) {
    return jsonResponse({ error: tokenErr.message }, 500);
  }
  if (!tokenRow?.user_id) {
    return jsonResponse({ error: "Invalid or revoked sync token" }, 401);
  }

  const userId = tokenRow.user_id as string;
  const nowIso = new Date().toISOString();
  await admin
    .from("sync_tokens")
    .update({ last_used_at: nowIso })
    .eq("user_id", userId);

  let body: { action?: string; submissions?: IncomingSubmission[]; clientToday?: string } = {};
  if (req.method === "POST") {
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }
  }

  const action = body.action ?? "status";

  if (action === "status") {
    const [profileRes, existingSyncedRes] = await Promise.all([
      admin
        .from("profiles")
        .select("display_name, preferred_language, solved_count, current_streak, xp")
        .eq("id", userId)
        .maybeSingle(),
      admin
        .from("problem_attempts")
        .select("external_submission_id")
        .eq("user_id", userId)
        .eq("external_source", "leetcode")
        .not("external_submission_id", "is", null),
    ]);

    if (profileRes.error) return jsonResponse({ error: profileRes.error.message }, 500);
    if (existingSyncedRes.error) {
      return jsonResponse({ error: existingSyncedRes.error.message }, 500);
    }

    const syncedIds = (existingSyncedRes.data ?? [])
      .map((r) => r.external_submission_id as string)
      .filter(Boolean);

    return jsonResponse({
      connected: true,
      displayName: profileRes.data?.display_name ?? "Learner",
      preferredLanguage: profileRes.data?.preferred_language ?? "javascript",
      solvedCount: profileRes.data?.solved_count ?? 0,
      syncedCount: syncedIds.length,
      syncedSubmissionIds: syncedIds,
    });
  }

  if (action === "import") {
    const incoming = Array.isArray(body.submissions) ? body.submissions : [];
    if (incoming.length === 0) {
      return jsonResponse({ importedCount: 0, skippedCount: 0 });
    }
    if (incoming.length > 100) {
      return jsonResponse({ error: "Max 100 submissions per request" }, 400);
    }

    const validItems = incoming.filter(
      (s) =>
        typeof s.externalSubmissionId === "string" &&
        s.externalSubmissionId.trim().length > 0 &&
        typeof s.problemSlug === "string" &&
        s.problemSlug.trim().length > 0,
    );

    const extIds = validItems.map((s) => s.externalSubmissionId.trim());
    const { data: existingRows, error: existErr } = await admin
      .from("problem_attempts")
      .select("external_submission_id")
      .eq("user_id", userId)
      .eq("external_source", "leetcode")
      .in("external_submission_id", extIds);

    if (existErr) return jsonResponse({ error: existErr.message }, 500);

    const alreadySynced = new Set(
      (existingRows ?? []).map((r) => r.external_submission_id as string),
    );

    const toInsert = validItems
      .filter((item) => !alreadySynced.has(item.externalSubmissionId.trim()))
      .map((item) => {
        const attemptedAt = item.attemptedAt ?? nowIso;
        const localDate = formatUtcLocalDate(attemptedAt, item.localDate);
        const outcome = normalizeOutcome(item);
        const lang = normalizeLanguage(item.lang);
        const perfParts = [
          item.runtime ? `Runtime: ${item.runtime}` : null,
          item.memory ? `Memory: ${item.memory}` : null,
        ].filter(Boolean);
        const defaultNote =
          item.note?.trim() ||
          (perfParts.length > 0
            ? `Synced from LeetCode (${perfParts.join(" • ")})`
            : "Synced from LeetCode");

        return {
          user_id: userId,
          problem_slug: item.problemSlug.trim().toLowerCase(),
          attempted_at: attemptedAt,
          local_date: localDate,
          time_spent_minutes: Math.max(
            0,
            Math.min(1440, Math.round(item.timeSpentMinutes ?? 20)),
          ),
          outcome,
          assistance_level: "Completely independent",
          confidence: outcome === "Solved" ? 4 : 2,
          short_note: defaultNote,
          solution_code: item.solutionCode?.trim() ? item.solutionCode : null,
          language: lang,
          reference_links: [],
          is_revision_attempt: false,
          revealed_previous_solution: false,
          external_source: "leetcode",
          external_submission_id: item.externalSubmissionId.trim(),
        };
      });

    if (toInsert.length > 0) {
      const { error: insErr } = await admin.from("problem_attempts").insert(toInsert);
      if (insErr) return jsonResponse({ error: insErr.message }, 500);
    }

    const { data: allAttempts, error: allErr } = await admin
      .from("problem_attempts")
      .select(
        "problem_slug, local_date, outcome, assistance_level, confidence, is_revision_attempt",
      )
      .eq("user_id", userId);

    if (allErr) return jsonResponse({ error: allErr.message }, 500);

    const todayStr =
      body.clientToday && /^\d{4}-\d{2}-\d{2}$/.test(body.clientToday)
        ? body.clientToday
        : nowIso.slice(0, 10);

    const stats = computeProfileStats(allAttempts ?? [], todayStr);
    const { error: profErr } = await admin
      .from("profiles")
      .update({
        current_streak: stats.currentStreak,
        longest_streak: stats.longestStreak,
        solved_count: stats.solvedCount,
        xp: stats.xp,
        last_active_date: stats.lastActiveDate,
        updated_at: nowIso,
      })
      .eq("id", userId);

    if (profErr) return jsonResponse({ error: profErr.message }, 500);

    return jsonResponse({
      importedCount: toInsert.length,
      skippedCount: validItems.length - toInsert.length,
      solvedCount: stats.solvedCount,
      currentStreak: stats.currentStreak,
      xp: stats.xp,
    });
  }

  return jsonResponse({ error: "Unsupported action" }, 400);
});
