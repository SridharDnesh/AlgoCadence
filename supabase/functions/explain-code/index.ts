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

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  createdAt?: string;
}

interface ExplainRequestBody {
  action?: "status" | "explain" | "chat";
  mode?: "summary" | "full";
  problemTitle?: string;
  difficulty?: string;
  language?: string;
  solutionCode?: string;
  attemptId?: string;
  aiSummary?: string;
  codeExplanation?: string;
  history?: ChatMessage[];
  question?: string;
}

async function callGeminiWithFallback(params: {
  primaryModel: string;
  apiKey: string;
  body: Record<string, unknown>;
}): Promise<
  | { ok: true; usedModel: string; rawText: string }
  | { ok: false; usedModel: string; status: number; errorBody: string }
> {
  const modelCandidates = Array.from(
    new Set([
      params.primaryModel,
      "gemini-3.5-flash-lite",
      "gemini-2.5-flash-lite",
      "gemini-2.5-flash",
    ]),
  );

  let usedModel = params.primaryModel;
  let lastErrorStatus = 502;
  let lastErrorBody = "";

  for (const candidateModel of modelCandidates) {
    usedModel = candidateModel;
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(params.apiKey)}`;
    const res = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params.body),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const rawText =
        json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";
      if (!rawText) {
        return {
          ok: false,
          usedModel,
          status: 502,
          errorBody: "Gemini returned an empty response",
        };
      }
      return { ok: true, usedModel, rawText };
    }

    lastErrorStatus = res.status;
    lastErrorBody = await res.text().catch(() => "");
    if (res.status !== 404) {
      break;
    }
  }

  return {
    ok: false,
    usedModel,
    status: lastErrorStatus,
    errorBody: lastErrorBody,
  };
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

  const primaryModel =
    (Deno.env.get("GEMINI_MODEL") ?? "").trim() || "gemini-3.5-flash-lite";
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
    return jsonResponse(
      { error: "Solution code exceeds 25,000 characters" },
      400,
    );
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

  // Mode 1: Conversational follow-up chat
  if (body.action === "chat") {
    const question = (body.question ?? "").trim();
    if (!question) {
      return jsonResponse({ error: "Follow-up question is required" }, 400);
    }

    const priorHistory = Array.isArray(body.history)
      ? body.history.slice(-10)
      : [];

    const contextHeader = [
      `You are a concise, sharp senior Google engineer helping the learner revise their ${language} solution for "${problemTitle}"${difficulty ? ` (${difficulty})` : ""}.`,
      `Always anchor answers to their actual code below. Use crisp Markdown, inline code backticks, and ==highlights== for key takeaways. Keep replies focused and easy to scan.`,
      body.aiSummary ? `Saved Summary: ${body.aiSummary}` : "",
      body.codeExplanation
        ? `Saved Walkthrough:\n${body.codeExplanation}`
        : "",
      `Code (${language}):\n\`\`\`${language}\n${solutionCode}\n\`\`\``,
    ]
      .filter(Boolean)
      .join("\n\n");

    const contents = [
      {
        role: "user",
        parts: [{ text: `${contextHeader}\n\nLet's discuss this solution.` }],
      },
      {
        role: "model",
        parts: [
          {
            text: "Got it — I have your exact code and notes. What would you like to clarify or explore?",
          },
        ],
      },
      ...priorHistory.map((msg) => ({
        role: msg.role === "assistant" ? "model" : "user",
        parts: [{ text: msg.content }],
      })),
      {
        role: "user",
        parts: [{ text: question }],
      },
    ];

    const chatResult = await callGeminiWithFallback({
      primaryModel,
      apiKey: activeKey,
      body: {
        contents,
        generationConfig: {
          temperature: 0.25,
          maxOutputTokens: 900,
        },
      },
    });

    if (!chatResult.ok) {
      return jsonResponse(
        {
          error: `Gemini (${chatResult.usedModel}) chat failed (${chatResult.status}). ${chatResult.errorBody.slice(0, 180)}`,
        },
        chatResult.status === 400 || chatResult.status === 403 ? 400 : 502,
      );
    }

    const nowIso = new Date().toISOString();
    const nextHistory: ChatMessage[] = [
      ...(Array.isArray(body.history) ? body.history : []),
      { role: "user", content: question, createdAt: nowIso },
      { role: "assistant", content: chatResult.rawText, createdAt: nowIso },
    ];

    if (body.attemptId && authenticatedUserId && supabaseUrl && serviceKey) {
      const admin = createClient(supabaseUrl, serviceKey, {
        auth: { persistSession: false },
      });
      await admin
        .from("problem_attempts")
        .update({ ai_chat: nextHistory })
        .eq("id", body.attemptId)
        .eq("user_id", authenticatedUserId);
    }

    return jsonResponse({
      reply: chatResult.rawText,
      history: nextHistory,
      model: chatResult.usedModel,
    });
  }

  // Mode 2: Summary-only (minimal tokens) OR Full Breakdown
  const summaryOnly = body.mode === "summary";
  const prompt = summaryOnly
    ? [
        `Summarize this ${language} solution for "${problemTitle}"${difficulty ? ` (${difficulty})` : ""} in 1–2 crisp sentences (core pattern, why it works, Time & Space complexity).`,
        `Return strict JSON with one key: "shortDescription".`,
        `Code (${language}):`,
        "```" + language,
        solutionCode,
        "```",
      ].join("\n")
    : [
        `You are a concise senior Google interview coach reviewing a learner's actual ${language} solution for "${problemTitle}"${difficulty ? ` (${difficulty})` : ""}.`,
        `Explain THEIR exact implementation (reference variable names, data structures, and logic they actually wrote).`,
        `Return strict JSON with two keys:`,
        `1. "shortDescription": 1 to 2 crisp sentences summarizing the core approach and Time/Space.`,
        `2. "explanation": Rich Markdown walkthrough with short sections:`,
        `   - **How Your Code Works**: 2-4 concise bullet points walking through the steps/variables in their code`,
        `   - **Complexity**: \`Time: O(...)\` · \`Space: O(...)\` with 1 short reason`,
        `   - **Revision Cue**: 1 tip using \`==...==\` around the key invariant to remember 5 days later`,
        ``,
        `Code (${language}):`,
        "```" + language,
        solutionCode,
        "```",
      ].join("\n");

  const schemaProperties = summaryOnly
    ? { shortDescription: { type: "STRING" } }
    : {
        shortDescription: { type: "STRING" },
        explanation: { type: "STRING" },
      };

  const result = await callGeminiWithFallback({
    primaryModel,
    apiKey: activeKey,
    body: {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: summaryOnly ? 160 : 900,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: schemaProperties,
          required: summaryOnly
            ? ["shortDescription"]
            : ["shortDescription", "explanation"],
        },
      },
    },
  });

  if (!result.ok) {
    return jsonResponse(
      {
        error: `Gemini (${result.usedModel}) request failed (${result.status}). ${result.errorBody.slice(0, 180)}`,
      },
      result.status === 400 || result.status === 403 ? 400 : 502,
    );
  }

  let parsed: { shortDescription?: string; explanation?: string };
  try {
    parsed = JSON.parse(result.rawText) as {
      shortDescription?: string;
      explanation?: string;
    };
  } catch {
    parsed = {
      shortDescription: result.rawText.slice(0, 220),
      explanation: summaryOnly ? undefined : result.rawText,
    };
  }

  const shortDescription = (parsed.shortDescription ?? "").trim();
  const codeExplanation = (parsed.explanation ?? "").trim();

  if (body.attemptId && authenticatedUserId && supabaseUrl && serviceKey) {
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });
    const updateCols: Record<string, string> = {
      ai_summary: shortDescription,
    };
    if (!summaryOnly && codeExplanation) {
      updateCols.code_explanation = codeExplanation;
    }
    await admin
      .from("problem_attempts")
      .update(updateCols)
      .eq("id", body.attemptId)
      .eq("user_id", authenticatedUserId);
  }

  return jsonResponse({
    shortDescription,
    explanation: codeExplanation,
    model: result.usedModel,
  });
});
