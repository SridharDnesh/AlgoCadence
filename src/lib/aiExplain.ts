import { supabase } from '@/lib/supabase';
import type {
  CodeChatMessage,
  Difficulty,
  ProgrammingLanguage,
} from '@/types/domain';

const GEMINI_STORAGE_KEY = 'algocadence-gemini-key';
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;

export function getSavedGeminiKey(): string {
  try {
    return window.localStorage.getItem(GEMINI_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setSavedGeminiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      window.localStorage.setItem(GEMINI_STORAGE_KEY, trimmed);
    } else {
      window.localStorage.removeItem(GEMINI_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

function getExplainEndpoint(): string {
  if (!SUPABASE_URL) {
    throw new Error('Cloud backend URL is not configured.');
  }
  return `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/explain-code`;
}

async function buildAiHeaders(): Promise<Record<string, string>> {
  const localKey = getSavedGeminiKey().trim();
  let accessToken = '';
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    accessToken = data.session?.access_token ?? '';
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  if (localKey) {
    headers['x-gemini-key'] = localKey;
  }
  return headers;
}

export async function checkAiExplainerStatus(): Promise<{
  serverConfigured: boolean;
  hasLocalKey: boolean;
  model: string;
}> {
  const hasLocalKey = Boolean(getSavedGeminiKey().trim());
  if (!SUPABASE_URL) {
    return { serverConfigured: false, hasLocalKey, model: 'gemini-3.5-flash-lite' };
  }

  try {
    const res = await fetch(getExplainEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'status' }),
    });
    if (!res.ok) {
      return { serverConfigured: false, hasLocalKey, model: 'gemini-3.5-flash-lite' };
    }
    const data = (await res.json()) as {
      serverConfigured?: boolean;
      model?: string;
    };
    return {
      serverConfigured: Boolean(data.serverConfigured),
      hasLocalKey,
      model: data.model ?? 'gemini-3.5-flash-lite',
    };
  } catch {
    return { serverConfigured: false, hasLocalKey, model: 'gemini-3.5-flash-lite' };
  }
}

export async function generateCodeExplanation(params: {
  problemTitle: string;
  difficulty?: Difficulty;
  language?: ProgrammingLanguage;
  solutionCode: string;
  attemptId?: string;
  mode?: 'summary' | 'full';
}): Promise<{
  shortDescription: string;
  explanation: string;
  model: string;
}> {
  const headers = await buildAiHeaders();
  const res = await fetch(getExplainEndpoint(), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'explain',
      mode: params.mode ?? 'full',
      problemTitle: params.problemTitle,
      difficulty: params.difficulty,
      language: params.language ?? 'javascript',
      solutionCode: params.solutionCode,
      attemptId: params.attemptId,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    shortDescription?: string;
    explanation?: string;
    model?: string;
    error?: string;
  };

  if (!res.ok) {
    throw new Error(payload.error || `AI explanation failed (${res.status})`);
  }

  return {
    shortDescription: payload.shortDescription ?? '',
    explanation: payload.explanation ?? '',
    model: payload.model ?? 'gemini-3.5-flash-lite',
  };
}

export async function askCodeFollowUp(params: {
  problemTitle: string;
  difficulty?: Difficulty;
  language?: ProgrammingLanguage;
  solutionCode: string;
  attemptId?: string;
  aiSummary?: string;
  codeExplanation?: string;
  history: CodeChatMessage[];
  question: string;
}): Promise<{
  reply: string;
  history: CodeChatMessage[];
  model: string;
}> {
  const headers = await buildAiHeaders();
  const res = await fetch(getExplainEndpoint(), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'chat',
      problemTitle: params.problemTitle,
      difficulty: params.difficulty,
      language: params.language ?? 'javascript',
      solutionCode: params.solutionCode,
      attemptId: params.attemptId,
      aiSummary: params.aiSummary,
      codeExplanation: params.codeExplanation,
      history: params.history,
      question: params.question,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    reply?: string;
    history?: CodeChatMessage[];
    model?: string;
    error?: string;
  };

  if (!res.ok) {
    throw new Error(payload.error || `AI chat failed (${res.status})`);
  }

  return {
    reply: payload.reply ?? '',
    history: payload.history ?? params.history,
    model: payload.model ?? 'gemini-3.5-flash-lite',
  };
}
