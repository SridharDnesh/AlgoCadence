const tokenInput = document.getElementById('token-input');
const connectBtn = document.getElementById('connect-btn');
const disconnectBtn = document.getElementById('disconnect-btn');
const tokenForm = document.getElementById('token-form');
const connectedInfo = document.getElementById('connected-info');
const connectedText = document.getElementById('connected-text');
const acBadge = document.getElementById('ac-badge');
const lcBadge = document.getElementById('lc-badge');
const statusBox = document.getElementById('status-box');

const optAutoSync = document.getElementById('opt-autosync');
const optNeetCode = document.getElementById('opt-neetcode');
const optAccepted = document.getElementById('opt-accepted');
const syncRecentBtn = document.getElementById('sync-recent-btn');
const deepScanBtn = document.getElementById('deep-scan-btn');

function setStatus(text, isError = false) {
  statusBox.textContent = text;
  statusBox.className = isError ? 'status-box error' : 'status-box';
}

function setBusy(busy) {
  syncRecentBtn.disabled = busy;
  deepScanBtn.disabled = busy;
  connectBtn.disabled = busy;
}

async function loadState() {
  const res = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
  if (!res?.ok) {
    setStatus(res?.error || 'Could not inspect status', true);
    return;
  }

  const { settings, lcUser, account, accountError } = res;
  optAutoSync.checked = settings.autoSync;
  optNeetCode.checked = settings.neetcodeOnly;
  optAccepted.checked = settings.acceptedOnly;

  if (account?.connected) {
    acBadge.textContent = 'Connected';
    acBadge.className = 'pill pill-ok';
    tokenForm.style.display = 'none';
    connectedInfo.style.display = 'flex';
    connectedText.textContent = `${account.displayName} • ${account.syncedCount} synced`;
  } else {
    acBadge.textContent = accountError ? 'Invalid Token' : 'Not connected';
    acBadge.className = 'pill pill-warn';
    tokenForm.style.display = 'flex';
    connectedInfo.style.display = 'none';
    if (accountError) setStatus(accountError, true);
  }

  if (lcUser?.isSignedIn) {
    lcBadge.textContent = lcUser.username || 'Signed in';
    lcBadge.className = 'pill pill-ok';
  } else {
    lcBadge.textContent = 'Sign in on leetcode.com';
    lcBadge.className = 'pill pill-warn';
  }

  if (settings.lastSyncSummary?.message && !accountError) {
    setStatus(settings.lastSyncSummary.message);
  }
}

connectBtn.addEventListener('click', async () => {
  const token = tokenInput.value.trim();
  if (!token) return;
  setBusy(true);
  setStatus('Verifying token...');
  const res = await chrome.runtime.sendMessage({ type: 'VERIFY_TOKEN', token });
  setBusy(false);
  if (res?.ok) {
    tokenInput.value = '';
    setStatus(`Connected as ${res.account.displayName}!`);
    await loadState();
  } else {
    setStatus(res?.error || 'Invalid token', true);
  }
});

disconnectBtn.addEventListener('click', async () => {
  await chrome.storage.local.remove('syncToken');
  setStatus('Disconnected.');
  await loadState();
});

for (const [el, key] of [
  [optAutoSync, 'autoSync'],
  [optNeetCode, 'neetcodeOnly'],
  [optAccepted, 'acceptedOnly'],
]) {
  el.addEventListener('change', async () => {
    await chrome.storage.local.set({ [key]: el.checked });
  });
}

syncRecentBtn.addEventListener('click', async () => {
  setBusy(true);
  setStatus('Starting recent sync...');
  const res = await chrome.runtime.sendMessage({ type: 'SYNC_RECENT' });
  setBusy(false);
  if (res?.ok) {
    setStatus(res.summary.message);
    await loadState();
  } else {
    setStatus(res?.error || 'Sync failed', true);
  }
});

deepScanBtn.addEventListener('click', async () => {
  setBusy(true);
  setStatus('Starting full NeetCode 150 scan...');
  const res = await chrome.runtime.sendMessage({ type: 'DEEP_SCAN' });
  setBusy(false);
  if (res?.ok) {
    setStatus(res.summary.message);
    await loadState();
  } else {
    setStatus(res?.error || 'Deep scan failed', true);
  }
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'SYNC_PROGRESS' && msg.progress?.message) {
    setStatus(msg.progress.message);
  }
});

loadState();
