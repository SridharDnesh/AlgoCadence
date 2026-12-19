import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-gemini-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

interface ExplainRequestBody {
  action?: "status" | "explain";
  problemTitle?: string;
  difficulty?: string;
  language?: string;
  solutionCode?: string;
  attemptId?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  let body: ExplainRequestBody = {};
  try {
    body = (await req.json()) as ExplainRequestBody;
  } catch {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  const primaryModel = (Deno.env.get("GEMINI_MODEL") ?? "").trim() || "gemini-3.5-flash-lite";
  const serverKey = (Deno.env.get("GEMINI_API_KEY") ?? "").trim();
  const customKey = (req.headers.get("x-gemini-key") ?? "").trim();

  if (body.action === "status") {
    return jsonResponse({
      serverConfigured: Boolean(serverKey),
      model: primaryModel,
    });
  }

  const solutionCode = (body.solutionCode ?? "").trim();
  if (!solutionCode) {
    return jsonResponse({ error: "Solution code is required" }, 400);
  }
  if (solutionCode.length > 25000) {
    return jsonResponse({ error: "Solution code exceeds 25,000 characters" }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const authHeader = req.headers.get("authorization") ?? "";
  const jwt = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";

  let authenticatedUserId: string | null = null;
  if (jwt && supabaseUrl && (anonKey || serviceKey)) {
    const authClient = createClient(supabaseUrl, anonKey || serviceKey, {
      auth: { persistSession: false },
    });
    const { data, error } = await authClient.auth.getUser(jwt);
    if (!error && data.user) {
      authenticatedUserId = data.user.id;
    }
  }

  // Only allow server GEMINI_API_KEY for signed-in AlgoCadence users
  const activeKey = customKey || (authenticatedUserId ? serverKey : "");
  if (!activeKey) {
    if (!serverKey && !customKey) {
      return jsonResponse(
        {
          error:
            "Gemini API key not configured yet. Add GEMINI_API_KEY in Supabase Secrets or paste your free Google AI Studio key in Account.",
          code: "GEMINI_KEY_MISSING",
        },
        400,
      );
    }
    return jsonResponse(
      {
        error:
          "Sign in with Google/Email to use the shared AI explainer, or add your own Gemini API key in Account.",
        code: "AUTH_REQUIRED",
      },
      401,
    );
  }

  const problemTitle = (body.problemTitle ?? "DSA Problem").trim();
  const language = (body.language ?? "javascript").trim();
  const difficulty = (body.difficulty ?? "").trim();

  const prompt = [
    `You are a concise senior Google interview coach reviewing a learner's actual ${language} solution for "${problemTitle}"${difficulty ? ` (${difficulty})` : ""}.`,
    `Explain THEIR exact implementation (reference the variable names, data structures, and logic they actually wrote — do not invent a completely different solution unless noting an issue).`,
    `Return strict JSON with two keys:`,
    `1. "shortDescription": 1 to 2 crisp sentences summarizing the core approach and why it works.`,
    `2. "explanation": Rich Markdown formatted walkthrough with short sections:`,
    `   - **How Your Code Works**: 2-4 concise bullet points walking through the steps/variables in their code`,
    `   - **Complexity**: \`Time: O(...)\` · \`Space: O(...)\` with 1 short line explaining why`,
    `   - **Revision Cue**: 1 bold/highlighted tip (use \`==...==\` around the key invariant to remember 5 days later)`,
    ``,
    `Code (${language}):`,
    "```" + language,
    solutionCode,
    "```",
  ].join("\n");

  const modelCandidates = Array.from(
    new Set([primaryModel, "gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-2.5-flash"]),
  );

  let usedModel = primaryModel;
  let geminiRes: Response | null = null;
  let lastErrorStatus = 502;
  let lastErrorBody = "";

  for (const candidateModel of modelCandidates) {
    usedModel = candidateModel;
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(activeKey)}`;
    const res = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              shortDescription: { type: "STRING" },
              explanation: { type: "STRING" },
            },
            required: ["shortDescription", "explanation"],
          },
        },
      }),
    });

    if (res.ok) {
      geminiRes = res;
      break;
    }

    lastErrorStatus = res.status;
    lastErrorBody = await res.text().catch(() => "");
    // Retry on 404 (model unavailable for account/region); stop immediately on auth/quota errors
    if (res.status !== 404) {
      break;
    }
  }

  if (!geminiRes) {
    return jsonResponse(
      {
        error: `Gemini (${usedModel}) request failed (${lastErrorStatus}). ${lastErrorBody.slice(0, 180)}`,
      },
      lastErrorStatus === 400 || lastErrorStatus === 403 ? 400 : 502,
    );
  }

  const geminiJson = (await geminiRes.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText =
    geminiJson.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";

  if (!rawText) {
    return jsonResponse({ error: "Gemini returned an empty response" }, 502);
  }

  let parsed: { shortDescription?: string; explanation?: string };
  try {
    parsed = JSON.parse(rawText) as {
      shortDescription?: string;
      explanation?: string;
    };
  } catch {
    parsed = {
      shortDescription: rawText.slice(0, 220),
      explanation: rawText,
    };
  }

  const shortDescription = (parsed.shortDescription ?? "").trim();
  const codeExplanation = (parsed.explanation ?? "").trim();

  // Persist directly if attemptId & signed-in cloud user provided
  if (body.attemptId && authenticatedUserId && supabaseUrl && serviceKey) {
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });
    await admin
      .from("problem_attempts")
      .update({
        ai_summary: shortDescription,
        code_explanation: codeExplanation,
      })
      .eq("id", body.attemptId)
      .eq("user_id", authenticatedUserId);
  }

  return jsonResponse({
    shortDescription,
    explanation: codeExplanation,
    model: usedModel,
  });
});
