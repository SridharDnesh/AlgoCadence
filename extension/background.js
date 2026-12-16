importScripts('neetcodeSlugs.js');

const SYNC_ENDPOINT =
  'https://svdkfyndhzstfqzfjlvm.supabase.co/functions/v1/leetcode-sync';
const LEETCODE_GRAPHQL = 'https://leetcode.com/graphql';

const USER_STATUS_QUERY = `
  query globalData {
    userStatus {
      isSignedIn
      username
    }
  }
`;

const SUBMISSION_LIST_QUERY = `
  query submissionList($offset: Int!, $limit: Int!, $questionSlug: String) {
    submissionList(offset: $offset, limit: $limit, questionSlug: $questionSlug) {
      hasNext
      submissions {
        id
        title
        titleSlug
        statusDisplay
        lang
        timestamp
        runtime
        memory
      }
    }
  }
`;

const SUBMISSION_DETAILS_QUERY = `
  query submissionDetails($submissionId: Int!) {
    submissionDetails(submissionId: $submissionId) {
      code
      timestamp
      statusCode
      lang {
        name
      }
      question {
        titleSlug
      }
      runtimeDisplay
      memoryDisplay
    }
  }
`;

function formatLocalDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getSettings() {
  const stored = await chrome.storage.local.get([
    'syncToken',
    'autoSync',
    'neetcodeOnly',
    'acceptedOnly',
    'lastSyncSummary',
  ]);
  return {
    syncToken: stored.syncToken || '',
    autoSync: stored.autoSync !== false,
    neetcodeOnly: stored.neetcodeOnly !== false,
    acceptedOnly: stored.acceptedOnly !== false,
    lastSyncSummary: stored.lastSyncSummary || null,
  };
}

async function getCsrfToken() {
  try {
    const cookie = await chrome.cookies.get({
      url: 'https://leetcode.com',
      name: 'csrftoken',
    });
    return cookie?.value || '';
  } catch {
    return '';
  }
}

async function leetCodeGraphQL(query, variables = {}) {
  const csrf = await getCsrfToken();
  const headers = {
    'Content-Type': 'application/json',
    Referer: 'https://leetcode.com/',
  };
  if (csrf) {
    headers['x-csrftoken'] = csrf;
  }

  const res = await fetch(LEETCODE_GRAPHQL, {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    throw new Error(`LeetCode request failed (${res.status}). Make sure you are signed into leetcode.com.`);
  }
  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(json.errors[0].message || 'LeetCode GraphQL error');
  }
  return json.data;
}

async function callAlgoCadence(syncToken, payload) {
  const res = await fetch(SYNC_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-sync-token': syncToken,
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `AlgoCadence sync failed (${res.status})`);
  }
  return data;
}

async function setProgressState(progress) {
  await chrome.storage.local.set({ syncProgress: progress });
  chrome.runtime.sendMessage({ type: 'SYNC_PROGRESS', progress }).catch(() => {});
}

async function fetchLeetCodeUser() {
  const data = await leetCodeGraphQL(USER_STATUS_QUERY);
  return data?.userStatus || { isSignedIn: false, username: null };
}

async function fetchSubmissionDetailsPayload(subSummary) {
  const numericId = Number(subSummary.id);
  const detailsData = await leetCodeGraphQL(SUBMISSION_DETAILS_QUERY, {
    submissionId: numericId,
  });
  const det = detailsData?.submissionDetails;
  const unixSec = Number(det?.timestamp || subSummary.timestamp || 0);
  const dt = unixSec > 0 ? new Date(unixSec * 1000) : new Date();

  return {
    externalSubmissionId: String(subSummary.id),
    problemSlug: det?.question?.titleSlug || subSummary.titleSlug,
    attemptedAt: dt.toISOString(),
    localDate: formatLocalDate(dt),
    statusDisplay: subSummary.statusDisplay || 'Accepted',
    lang: det?.lang?.name || subSummary.lang || 'javascript',
    solutionCode: det?.code || '',
    runtime: det?.runtimeDisplay || subSummary.runtime || undefined,
    memory: det?.memoryDisplay || subSummary.memory || undefined,
  };
}

async function uploadInBatches(syncToken, items) {
  const today = formatLocalDate(new Date());
  let importedCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < items.length; i += 40) {
    const batch = items.slice(i, i + 40);
    const res = await callAlgoCadence(syncToken, {
      action: 'import',
      submissions: batch,
      clientToday: today,
    });
    importedCount += res.importedCount || 0;
    skippedCount += res.skippedCount || 0;
  }

  return { importedCount, skippedCount };
}

async function syncRecentSubmissions({ pages = 5 } = {}) {
  const settings = await getSettings();
  if (!settings.syncToken) {
    throw new Error('Connect your AlgoCadence Sync Token first.');
  }

  const lcUser = await fetchLeetCodeUser();
  if (!lcUser.isSignedIn) {
    throw new Error('Sign in to leetcode.com in Chrome first.');
  }

  await setProgressState({ active: true, message: 'Checking AlgoCadence status...' });
  const status = await callAlgoCadence(settings.syncToken, { action: 'status' });
  const syncedSet = new Set(status.syncedSubmissionIds || []);

  const candidates = [];
  for (let page = 0; page < pages; page++) {
    await setProgressState({
      active: true,
      message: `Scanning recent LeetCode submissions (page ${page + 1}/${pages})...`,
    });

    const data = await leetCodeGraphQL(SUBMISSION_LIST_QUERY, {
      offset: page * 20,
      limit: 20,
      questionSlug: null,
    });
    const list = data?.submissionList;
    const rows = list?.submissions || [];

    for (const row of rows) {
      if (settings.neetcodeOnly && !NEETCODE_150_SLUGS.has(row.titleSlug)) continue;
      if (settings.acceptedOnly && row.statusDisplay !== 'Accepted') continue;
      if (syncedSet.has(String(row.id))) continue;
      candidates.push(row);
    }

    if (!list?.hasNext) break;
    await sleep(180);
  }

  if (candidates.length === 0) {
    const summary = {
      at: new Date().toISOString(),
      importedCount: 0,
      skippedCount: 0,
      message: 'Already up to date — no new submissions found.',
    };
    await chrome.storage.local.set({ lastSyncSummary: summary });
    await setProgressState({ active: false, message: summary.message });
    return summary;
  }

  const payloads = [];
  for (let i = 0; i < candidates.length; i++) {
    const row = candidates[i];
    await setProgressState({
      active: true,
      message: `Fetching code ${i + 1}/${candidates.length}: ${row.title}...`,
    });
    try {
      const item = await fetchSubmissionDetailsPayload(row);
      payloads.push(item);
    } catch {
      // Skip transient detail errors for individual submissions
    }
    await sleep(140);
  }

  await setProgressState({
    active: true,
    message: `Uploading ${payloads.length} submissions to AlgoCadence...`,
  });
  const result = await uploadInBatches(settings.syncToken, payloads);

  const summary = {
    at: new Date().toISOString(),
    importedCount: result.importedCount,
    skippedCount: result.skippedCount,
    message: `Imported ${result.importedCount} submission${result.importedCount === 1 ? '' : 's'} into AlgoCadence.`,
  };
  await chrome.storage.local.set({ lastSyncSummary: summary });
  await setProgressState({ active: false, message: summary.message });
  return summary;
}

async function deepScanNeetCode150() {
  const settings = await getSettings();
  if (!settings.syncToken) {
    throw new Error('Connect your AlgoCadence Sync Token first.');
  }

  const lcUser = await fetchLeetCodeUser();
  if (!lcUser.isSignedIn) {
    throw new Error('Sign in to leetcode.com in Chrome first.');
  }

  await setProgressState({ active: true, message: 'Checking already synced problems...' });
  const status = await callAlgoCadence(settings.syncToken, { action: 'status' });
  const syncedSet = new Set(status.syncedSubmissionIds || []);

  const slugs = Array.from(NEETCODE_150_SLUGS);
  const payloads = [];
  let scanned = 0;

  for (const slug of slugs) {
    scanned += 1;
    if (scanned === 1 || scanned % 5 === 0) {
      await setProgressState({
        active: true,
        message: `Scanning NeetCode 150 (${scanned}/${slugs.length}) • ${payloads.length} new found...`,
      });
    }

    try {
      const data = await leetCodeGraphQL(SUBMISSION_LIST_QUERY, {
        offset: 0,
        limit: 5,
        questionSlug: slug,
      });
      const rows = data?.submissionList?.submissions || [];
      const target = settings.acceptedOnly
        ? rows.find((r) => r.statusDisplay === 'Accepted')
        : rows[0];

      if (target && !syncedSet.has(String(target.id))) {
        const detail = await fetchSubmissionDetailsPayload(target);
        payloads.push(detail);
        await sleep(130);
      }
    } catch {
      // Continue scanning remaining slugs if one fails
    }
    await sleep(90);
  }

  if (payloads.length === 0) {
    const summary = {
      at: new Date().toISOString(),
      importedCount: 0,
      skippedCount: 0,
      message: 'Deep scan finished — all your NeetCode 150 submissions are already synced.',
    };
    await chrome.storage.local.set({ lastSyncSummary: summary });
    await setProgressState({ active: false, message: summary.message });
    return summary;
  }

  await setProgressState({
    active: true,
    message: `Uploading ${payloads.length} historical NeetCode 150 solutions...`,
  });
  const result = await uploadInBatches(settings.syncToken, payloads);

  const summary = {
    at: new Date().toISOString(),
    importedCount: result.importedCount,
    skippedCount: result.skippedCount,
    message: `Deep scan imported ${result.importedCount} NeetCode 150 solution${result.importedCount === 1 ? '' : 's'}!`,
  };
  await chrome.storage.local.set({ lastSyncSummary: summary });
  await setProgressState({ active: false, message: summary.message });
  return summary;
}

async function syncSingleSubmission({ submissionId, slug }) {
  const settings = await getSettings();
  if (!settings.syncToken || !settings.autoSync) {
    return { skipped: true, reason: 'Auto-sync disabled or not connected' };
  }
  if (settings.neetcodeOnly && slug && !NEETCODE_150_SLUGS.has(slug)) {
    return { skipped: true, reason: 'Not in NeetCode 150' };
  }

  const numericId = Number(submissionId);
  if (!numericId) return { skipped: true, reason: 'Invalid submission ID' };

  const detailsData = await leetCodeGraphQL(SUBMISSION_DETAILS_QUERY, {
    submissionId: numericId,
  });
  const det = detailsData?.submissionDetails;
  if (!det) return { skipped: true, reason: 'No submission details' };

  const finalSlug = det.question?.titleSlug || slug;
  if (settings.neetcodeOnly && !NEETCODE_150_SLUGS.has(finalSlug)) {
    return { skipped: true, reason: 'Not in NeetCode 150' };
  }

  // LeetCode statusCode 10 = Accepted
  const isAccepted = det.statusCode === 10;
  if (settings.acceptedOnly && !isAccepted) {
    return { skipped: true, reason: 'Not accepted' };
  }

  const dt = det.timestamp ? new Date(Number(det.timestamp) * 1000) : new Date();
  const payload = {
    externalSubmissionId: String(submissionId),
    problemSlug: finalSlug,
    attemptedAt: dt.toISOString(),
    localDate: formatLocalDate(dt),
    statusDisplay: isAccepted ? 'Accepted' : 'Attempted',
    lang: det.lang?.name || 'javascript',
    solutionCode: det.code || '',
    runtime: det.runtimeDisplay || undefined,
    memory: det.memoryDisplay || undefined,
  };

  const res = await callAlgoCadence(settings.syncToken, {
    action: 'import',
    submissions: [payload],
    clientToday: formatLocalDate(new Date()),
  });

  if (res.importedCount > 0) {
    await chrome.storage.local.set({
      lastSyncSummary: {
        at: new Date().toISOString(),
        importedCount: res.importedCount,
        skippedCount: res.skippedCount || 0,
        message: `Auto-synced ${finalSlug} to AlgoCadence.`,
      },
    });
  }

  return { synced: res.importedCount > 0, slug: finalSlug };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === 'GET_STATUS') {
        const settings = await getSettings();
        const lcUser = await fetchLeetCodeUser().catch(() => ({
          isSignedIn: false,
          username: null,
        }));
        let account = null;
        let accountError = null;
        if (settings.syncToken) {
          try {
            account = await callAlgoCadence(settings.syncToken, { action: 'status' });
          } catch (err) {
            accountError = err.message;
          }
        }
        sendResponse({ ok: true, settings, lcUser, account, accountError });
        return;
      }

      if (msg.type === 'VERIFY_TOKEN') {
        const token = (msg.token || '').trim();
        const account = await callAlgoCadence(token, { action: 'status' });
        await chrome.storage.local.set({ syncToken: token });
        sendResponse({ ok: true, account });
        return;
      }

      if (msg.type === 'SYNC_RECENT') {
        const summary = await syncRecentSubmissions({ pages: 5 });
        sendResponse({ ok: true, summary });
        return;
      }

      if (msg.type === 'DEEP_SCAN') {
        const summary = await deepScanNeetCode150();
        sendResponse({ ok: true, summary });
        return;
      }

      if (msg.type === 'SYNC_SINGLE_SUBMISSION') {
        const result = await syncSingleSubmission(msg);
        sendResponse({ ok: true, result });
        return;
      }
    } catch (err) {
      await setProgressState({ active: false, message: err.message });
      sendResponse({ ok: false, error: err.message });
    }
  })();

  return true;
});
