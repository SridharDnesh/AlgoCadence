import type { User } from '@supabase/supabase-js';
import type { ManualRevisionPlan } from '@/db/repository';
import { getTodayLocalDate } from '@/domain/dates';
import { computeNextRevision, deriveProblemStatus } from '@/domain/srs';
import { computeStreaks } from '@/domain/streaks';
import { computeTotalXp } from '@/domain/xp';
import { supabase } from '@/lib/supabase';
import type {
  AssistanceLevel,
  AttemptOutcome,
  ConfidenceRating,
  ProblemAttempt,
  ProgrammingLanguage,
  ReferenceLink,
  RevisionSchedule,
} from '@/types/domain';

export interface CloudProfile {
  id: string;
  displayName: string;
  friendCode: string;
  dailyGoal: number;
  showOnLeaderboard: boolean;
  preferredLanguage: ProgrammingLanguage;
  currentStreak: number;
  longestStreak: number;
  solvedCount: number;
  masteredCount: number;
  xp: number;
  lastActiveDate: string | null;
  revisionIntervals: number[];
}

export interface FriendConnection {
  userId: string;
  displayName: string;
  friendCode: string;
  iFollow: boolean;
  followsMe: boolean;
  isMutual: boolean;
}

export interface LeaderboardEntry {
  id: string;
  displayName: string;
  currentStreak: number;
  longestStreak: number;
  solvedCount: number;
  masteredCount: number;
  xp: number;
}

interface DbProfileRow {
  id: string;
  display_name: string;
  friend_code?: string;
  daily_goal: number;
  show_on_leaderboard: boolean;
  preferred_language?: ProgrammingLanguage;
  current_streak: number;
  longest_streak: number;
  solved_count: number;
  mastered_count: number;
  xp: number;
  last_active_date: string | null;
  revision_intervals: number[];
}

interface DbAttemptRow {
  id: string;
  user_id: string;
  problem_slug: string;
  attempted_at: string;
  local_date: string;
  time_spent_minutes: number;
  outcome: AttemptOutcome;
  assistance_level: AssistanceLevel;
  confidence: ConfidenceRating;
  short_note: string;
  solution_code: string | null;
  language: ProgrammingLanguage | null;
  reference_links: ReferenceLink[] | null;
  custom_tags?: string[] | null;
  ai_summary?: string | null;
  code_explanation?: string | null;
  ai_chat?: import('@/types/domain').CodeChatMessage[] | null;
  hidden_in_codebook?: boolean | null;
  is_revision_attempt: boolean;
  revealed_previous_solution: boolean;
}

interface DbScheduleRow {
  id: string;
  user_id: string;
  problem_slug: string;
  status: 'active' | 'mastered_maintenance' | 'paused';
  interval_index: number;
  current_interval_days: number;
  next_revision_date: string | null;
  last_reviewed_date: string;
  consecutive_success_count: number;
  reset_count: number;
  updated_at: string;
}

function mapProfile(row: DbProfileRow): CloudProfile {
  return {
    id: row.id,
    displayName: row.display_name,
    friendCode: row.friend_code ?? '',
    dailyGoal: row.daily_goal,
    showOnLeaderboard: row.show_on_leaderboard,
    preferredLanguage: row.preferred_language ?? 'javascript',
    currentStreak: row.current_streak,
    longestStreak: row.longest_streak,
    solvedCount: row.solved_count,
    masteredCount: row.mastered_count,
    xp: row.xp,
    lastActiveDate: row.last_active_date,
    revisionIntervals:
      row.revision_intervals?.length > 0 ? row.revision_intervals : [1, 3, 7, 14, 30],
  };
}

function mapAttempt(row: DbAttemptRow): ProblemAttempt {
  return {
    id: row.id,
    problemId: `prob-${row.problem_slug}`,
    attemptedAt: row.attempted_at,
    localDate: row.local_date,
    timeSpentMinutes: row.time_spent_minutes,
    outcome: row.outcome,
    assistanceLevel: row.assistance_level,
    confidence: row.confidence,
    weaknessTagIds: [],
    shortNote: row.short_note ?? '',
    referenceLinks:
      Array.isArray(row.reference_links) && row.reference_links.length > 0
        ? row.reference_links
        : undefined,
    solutionCode: row.solution_code ?? undefined,
    language: row.language ?? 'javascript',
    customTags:
      Array.isArray(row.custom_tags) && row.custom_tags.length > 0
        ? row.custom_tags
        : undefined,
    aiSummary: row.ai_summary ?? undefined,
    codeExplanation: row.code_explanation ?? undefined,
    aiChat:
      Array.isArray(row.ai_chat) && row.ai_chat.length > 0
        ? row.ai_chat
        : undefined,
    hiddenInCodebook: Boolean(row.hidden_in_codebook),
    isRevisionAttempt: row.is_revision_attempt,
    revealedPreviousSolution: row.revealed_previous_solution,
  };
}

function mapSchedule(row: DbScheduleRow): RevisionSchedule {
  return {
    id: row.id,
    problemId: `prob-${row.problem_slug}`,
    status: row.status,
    intervalIndex: row.interval_index,
    currentIntervalDays: row.current_interval_days,
    nextRevisionDate: row.next_revision_date,
    lastReviewedDate: row.last_reviewed_date,
    consecutiveSuccessCount: row.consecutive_success_count,
    resetCount: row.reset_count,
    updatedAt: row.updated_at,
  };
}

export async function ensureCloudProfile(user: User): Promise<CloudProfile> {
  if (!supabase) throw new Error('Supabase is not configured');

  const { data: existing, error: fetchError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (fetchError) throw fetchError;
  if (existing) return mapProfile(existing as DbProfileRow);

  const metaName =
    typeof user.user_metadata?.display_name === 'string'
      ? user.user_metadata.display_name.trim()
      : '';
  const fallbackName = metaName || user.email?.split('@')[0] || 'Learner';

  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .insert({
      id: user.id,
      display_name: fallbackName,
      daily_goal: 1,
      show_on_leaderboard: true,
      preferred_language: 'javascript',
      revision_intervals: [1, 3, 7, 14, 30],
    })
    .select('*')
    .single();

  if (insertError) throw insertError;
  return mapProfile(created as DbProfileRow);
}

export async function fetchCloudSnapshot(user: User): Promise<{
  profile: CloudProfile;
  attempts: ProblemAttempt[];
  schedules: RevisionSchedule[];
}> {
  if (!supabase) throw new Error('Supabase is not configured');

  const profile = await ensureCloudProfile(user);

  const [attemptsRes, schedulesRes] = await Promise.all([
    supabase
      .from('problem_attempts')
      .select('*')
      .eq('user_id', user.id)
      .order('attempted_at', { ascending: true }),
    supabase.from('revision_schedules').select('*').eq('user_id', user.id),
  ]);

  if (attemptsRes.error) throw attemptsRes.error;
  if (schedulesRes.error) throw schedulesRes.error;

  return {
    profile,
    attempts: (attemptsRes.data as DbAttemptRow[]).map(mapAttempt),
    schedules: (schedulesRes.data as DbScheduleRow[]).map(mapSchedule),
  };
}

export function computeSummaryStatsForProfile(
  attempts: ProblemAttempt[],
  schedules: RevisionSchedule[],
  todayLocalDate: string,
): {
  currentStreak: number;
  longestStreak: number;
  solvedCount: number;
  masteredCount: number;
  xp: number;
  lastActiveDate: string | null;
} {
  const streaks = computeStreaks(attempts, todayLocalDate);
  const xp = computeTotalXp(attempts);

  const byProblem = new Map<string, ProblemAttempt[]>();
  for (const a of attempts) {
    const arr = byProblem.get(a.problemId) ?? [];
    arr.push(a);
    byProblem.set(a.problemId, arr);
  }
  const schedByProblem = new Map(schedules.map((s) => [s.problemId, s]));

  let solvedCount = 0;
  let masteredCount = 0;
  for (const [problemId, probAttempts] of byProblem.entries()) {
    const { status } = deriveProblemStatus(
      probAttempts,
      schedByProblem.get(problemId) ?? null,
    );
    if (status === 'Mastered') {
      masteredCount += 1;
      solvedCount += 1;
    } else if (status === 'Solved' || status === 'Learning') {
      solvedCount += 1;
    }
  }

  const lastActiveDate =
    attempts.length > 0
      ? [...attempts]
          .map((a) => a.localDate)
          .sort()
          .pop() ?? null
      : null;

  return {
    currentStreak: streaks.currentStreak,
    longestStreak: streaks.longestStreak,
    solvedCount,
    masteredCount,
    xp,
    lastActiveDate,
  };
}

export async function recordCloudAttempt(params: {
  userId: string;
  problemSlug: string;
  timeSpentMinutes: number;
  outcome: AttemptOutcome;
  assistanceLevel: AssistanceLevel;
  confidence: ConfidenceRating;
  shortNote: string;
  referenceLinks?: ReferenceLink[];
  solutionCode?: string;
  language?: ProgrammingLanguage;
  customTags?: string[];
  aiSummary?: string;
  codeExplanation?: string;
  isRevisionAttempt: boolean;
  revealedPreviousSolution: boolean;
  manualRevision?: ManualRevisionPlan;
  currentSchedule: RevisionSchedule | null;
  revisionIntervals: number[];
  existingAttempts: ProblemAttempt[];
  existingSchedules: RevisionSchedule[];
}): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');

  const now = new Date();
  const nowIso = now.toISOString();
  const localDate = getTodayLocalDate(now);
  const problemId = `prob-${params.problemSlug}`;

  const { nextSchedule } = computeNextRevision({
    problemId,
    localDate,
    outcome: params.outcome,
    assistanceLevel: params.assistanceLevel,
    confidence: params.confidence,
    currentSchedule: params.currentSchedule,
    intervalsDays: params.revisionIntervals,
    masteryCriteria: {
      minConfidence: 4,
      requireIndependent: true,
      maintenanceIntervalDays: 30,
    },
    nowIso,
    shortNote: params.shortNote,
  });

  const { data: insertedAttempt, error: attErr } = await supabase
    .from('problem_attempts')
    .insert({
      user_id: params.userId,
      problem_slug: params.problemSlug,
      attempted_at: nowIso,
      local_date: localDate,
      time_spent_minutes: Math.max(0, Math.round(params.timeSpentMinutes)),
      outcome: params.outcome,
      assistance_level: params.assistanceLevel,
      confidence: params.confidence,
      short_note: params.shortNote.trim(),
      solution_code: params.solutionCode?.trim() ? params.solutionCode : null,
      language: params.language ?? 'javascript',
      reference_links: params.referenceLinks ?? [],
      custom_tags: params.customTags ?? [],
      ai_summary: params.aiSummary?.trim() ? params.aiSummary.trim() : null,
      code_explanation: params.codeExplanation?.trim()
        ? params.codeExplanation.trim()
        : null,
      is_revision_attempt: params.isRevisionAttempt,
      revealed_previous_solution: params.revealedPreviousSolution,
    })
    .select('*')
    .single();

  if (attErr) throw attErr;

  const newAttempts = [
    ...params.existingAttempts,
    mapAttempt(insertedAttempt as DbAttemptRow),
  ];
  let newSchedules = [...params.existingSchedules];

  if (params.manualRevision) {
    if (params.manualRevision.mode === 'off') {
      const { error: delErr } = await supabase
        .from('revision_schedules')
        .delete()
        .eq('user_id', params.userId)
        .eq('problem_slug', params.problemSlug);
      if (delErr) throw delErr;
      newSchedules = newSchedules.filter((s) => s.problemId !== problemId);
    } else if (
      params.manualRevision.mode === 'pinned' ||
      params.manualRevision.mode === 'date'
    ) {
      const targetDate =
        params.manualRevision.mode === 'date' ? params.manualRevision.date : null;
      const { data: upsertedSchedule, error: schedErr } = await supabase
        .from('revision_schedules')
        .upsert(
          {
            user_id: params.userId,
            problem_slug: params.problemSlug,
            status: 'active',
            interval_index: params.currentSchedule?.intervalIndex ?? 0,
            current_interval_days: params.currentSchedule?.currentIntervalDays ?? 1,
            next_revision_date: targetDate,
            last_reviewed_date: localDate,
            consecutive_success_count:
              params.currentSchedule?.consecutiveSuccessCount ?? 0,
            reset_count: params.currentSchedule?.resetCount ?? 0,
            updated_at: nowIso,
          },
          { onConflict: 'user_id,problem_slug' },
        )
        .select('*')
        .single();
      if (schedErr) throw schedErr;
      const mappedSched = mapSchedule(upsertedSchedule as DbScheduleRow);
      newSchedules = [
        ...newSchedules.filter((s) => s.problemId !== problemId),
        mappedSched,
      ];
    }
    // 'keep' leaves revision_schedules unchanged
  } else {
    const { data: upsertedSchedule, error: schedErr } = await supabase
      .from('revision_schedules')
      .upsert(
        {
          user_id: params.userId,
          problem_slug: params.problemSlug,
          status: nextSchedule.status,
          interval_index: nextSchedule.intervalIndex,
          current_interval_days: nextSchedule.currentIntervalDays,
          next_revision_date: nextSchedule.nextRevisionDate,
          last_reviewed_date: nextSchedule.lastReviewedDate,
          consecutive_success_count: nextSchedule.consecutiveSuccessCount,
          reset_count: nextSchedule.resetCount,
          updated_at: nowIso,
        },
        { onConflict: 'user_id,problem_slug' },
      )
      .select('*')
      .single();

    if (schedErr) throw schedErr;
    const mappedSched = mapSchedule(upsertedSchedule as DbScheduleRow);
    newSchedules = [
      ...newSchedules.filter((s) => s.problemId !== problemId),
      mappedSched,
    ];
  }

  const stats = computeSummaryStatsForProfile(newAttempts, newSchedules, localDate);

  const { error: profErr } = await supabase
    .from('profiles')
    .update({
      current_streak: stats.currentStreak,
      longest_streak: stats.longestStreak,
      solved_count: stats.solvedCount,
      mastered_count: stats.masteredCount,
      xp: stats.xp,
      last_active_date: stats.lastActiveDate,
      updated_at: nowIso,
    })
    .eq('id', params.userId);

  if (profErr) throw profErr;
}

export async function updateCloudAttemptAnnotations(
  userId: string,
  attemptId: string,
  patch: {
    shortNote?: string;
    customTags?: string[];
    aiSummary?: string;
    codeExplanation?: string;
    aiChat?: import('@/types/domain').CodeChatMessage[];
    hiddenInCodebook?: boolean;
  },
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');

  const payload: Record<string, unknown> = {};
  if (patch.shortNote !== undefined) payload.short_note = patch.shortNote.trim();
  if (patch.customTags !== undefined) {
    payload.custom_tags = Array.from(
      new Set(patch.customTags.map((t) => t.trim()).filter(Boolean)),
    );
  }
  if (patch.aiSummary !== undefined) {
    payload.ai_summary = patch.aiSummary.trim() || null;
  }
  if (patch.codeExplanation !== undefined) {
    payload.code_explanation = patch.codeExplanation.trim() || null;
  }
  if (patch.aiChat !== undefined) {
    payload.ai_chat = patch.aiChat;
  }
  if (patch.hiddenInCodebook !== undefined) {
    payload.hidden_in_codebook = patch.hiddenInCodebook;
  }

  const { error } = await supabase
    .from('problem_attempts')
    .update(payload)
    .eq('id', attemptId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function setCloudManualRevision(
  userId: string,
  problemSlug: string,
  plan: { mode: 'off' | 'pinned' | 'date'; date?: string },
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');

  if (plan.mode === 'off') {
    const { error } = await supabase
      .from('revision_schedules')
      .delete()
      .eq('user_id', userId)
      .eq('problem_slug', problemSlug);
    if (error) throw error;
    return;
  }

  const nowIso = new Date().toISOString();
  const nextDate = plan.mode === 'date' && plan.date ? plan.date : null;
  const { error } = await supabase.from('revision_schedules').upsert(
    {
      user_id: userId,
      problem_slug: problemSlug,
      status: 'active',
      interval_index: 0,
      current_interval_days: 1,
      next_revision_date: nextDate,
      last_reviewed_date: getTodayLocalDate(),
      updated_at: nowIso,
    },
    { onConflict: 'user_id,problem_slug' },
  );
  if (error) throw error;
}

export async function rescheduleCloudRevision(
  userId: string,
  problemSlug: string,
  newDate: string,
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');

  const nowIso = new Date().toISOString();
  const { error } = await supabase.from('revision_schedules').upsert(
    {
      user_id: userId,
      problem_slug: problemSlug,
      status: 'active',
      interval_index: 0,
      current_interval_days: 1,
      next_revision_date: newDate,
      last_reviewed_date: getTodayLocalDate(),
      updated_at: nowIso,
    },
    { onConflict: 'user_id,problem_slug' },
  );
  if (error) throw error;
}

export async function updateCloudProfile(
  userId: string,
  patch: Partial<{
    displayName: string;
    dailyGoal: number;
    showOnLeaderboard: boolean;
    preferredLanguage: ProgrammingLanguage;
    revisionIntervals: number[];
  }>,
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');

  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.displayName !== undefined) payload.display_name = patch.displayName.trim() || 'Learner';
  if (patch.dailyGoal !== undefined) payload.daily_goal = patch.dailyGoal;
  if (patch.showOnLeaderboard !== undefined)
    payload.show_on_leaderboard = patch.showOnLeaderboard;
  if (patch.preferredLanguage !== undefined)
    payload.preferred_language = patch.preferredLanguage;
  if (patch.revisionIntervals !== undefined)
    payload.revision_intervals = patch.revisionIntervals;

  const { error } = await supabase.from('profiles').update(payload).eq('id', userId);
  if (error) throw error;
}

export async function fetchFriendsLeaderboard(): Promise<LeaderboardEntry[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id, display_name, current_streak, longest_streak, solved_count, mastered_count, xp',
    )
    .eq('show_on_leaderboard', true)
    .order('xp', { ascending: false })
    .order('current_streak', { ascending: false })
    .limit(50);

  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id as string,
    displayName: r.display_name as string,
    currentStreak: r.current_streak as number,
    longestStreak: r.longest_streak as number,
    solvedCount: r.solved_count as number,
    masteredCount: r.mastered_count as number,
    xp: r.xp as number,
  }));
}

export async function fetchFriendConnections(): Promise<FriendConnection[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('get_friend_connections');
  if (error) throw error;
  return ((data ?? []) as Array<{
    user_id: string;
    display_name: string;
    friend_code: string;
    i_follow: boolean;
    follows_me: boolean;
    is_mutual: boolean;
  }>).map((row) => ({
    userId: row.user_id,
    displayName: row.display_name,
    friendCode: row.friend_code,
    iFollow: row.i_follow,
    followsMe: row.follows_me,
    isMutual: row.is_mutual,
  }));
}

export async function followFriendByCode(code: string): Promise<{
  targetId: string;
  displayName: string;
  isMutual: boolean;
}> {
  if (!supabase) throw new Error('Supabase is not configured');
  const { data, error } = await supabase.rpc('follow_by_friend_code', {
    code_input: code.trim(),
  });
  if (error) throw error;
  const parsed = data as {
    target_id: string;
    display_name: string;
    is_mutual: boolean;
  };
  return {
    targetId: parsed.target_id,
    displayName: parsed.display_name,
    isMutual: parsed.is_mutual,
  };
}

export async function unfollowFriend(
  userId: string,
  targetUserId: string,
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');
  const { error } = await supabase
    .from('friend_follows')
    .delete()
    .eq('follower_id', userId)
    .eq('following_id', targetUserId);
  if (error) throw error;
}

export async function resetCloudProgress(userId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');

  const [attErrRes, schedErrRes] = await Promise.all([
    supabase.from('problem_attempts').delete().eq('user_id', userId),
    supabase.from('revision_schedules').delete().eq('user_id', userId),
  ]);

  if (attErrRes.error) throw attErrRes.error;
  if (schedErrRes.error) throw schedErrRes.error;

  const { error: profErr } = await supabase
    .from('profiles')
    .update({
      current_streak: 0,
      longest_streak: 0,
      solved_count: 0,
      mastered_count: 0,
      xp: 0,
      last_active_date: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);

  if (profErr) throw profErr;
}

export interface SyncTokenStatus {
  tokenPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

async function sha256HexClient(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(raw);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function fetchSyncTokenStatus(
  userId: string,
): Promise<SyncTokenStatus | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('sync_tokens')
    .select('token_prefix, created_at, last_used_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return {
    tokenPrefix: data.token_prefix as string,
    createdAt: data.created_at as string,
    lastUsedAt: (data.last_used_at as string | null) ?? null,
  };
}

export async function generateSyncToken(
  userId: string,
): Promise<{ token: string; status: SyncTokenStatus }> {
  if (!supabase) throw new Error('Supabase is not configured');

  const rand = new Uint8Array(16);
  window.crypto.getRandomValues(rand);
  const hex = Array.from(rand)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const token = `ac_sync_${hex}`;
  const tokenPrefix = `${token.slice(0, 14)}…`;
  const tokenHash = await sha256HexClient(token);
  const nowIso = new Date().toISOString();

  const { error } = await supabase.from('sync_tokens').upsert(
    {
      user_id: userId,
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      created_at: nowIso,
      last_used_at: null,
    },
    { onConflict: 'user_id' },
  );
  if (error) throw error;

  return {
    token,
    status: {
      tokenPrefix,
      createdAt: nowIso,
      lastUsedAt: null,
    },
  };
}

export async function revokeSyncToken(userId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');
  const { error } = await supabase.from('sync_tokens').delete().eq('user_id', userId);
  if (error) throw error;
}
