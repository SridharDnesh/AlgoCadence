(() => {
  const seenSubmissions = new Set();

  function showToast(text) {
    const existing = document.getElementById('algocadence-sync-toast');
    if (existing) existing.remove();

    const el = document.createElement('div');
    el.id = 'algocadence-sync-toast';
    el.textContent = text;
    Object.assign(el.style, {
      position: 'fixed',
      right: '20px',
      bottom: '20px',
      zIndex: '999999',
      padding: '10px 14px',
      borderRadius: '10px',
      background: '#09090b',
      color: '#34d399',
      border: '1px solid rgba(16, 185, 129, 0.45)',
      boxShadow: '0 10px 25px rgba(0,0,0,0.45)',
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: '12px',
      fontWeight: '600',
    });
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), 3500);
  }

  function checkCurrentUrl() {
    const match = window.location.pathname.match(
      /^\/problems\/([^/]+)\/submissions\/(\d+)/,
    );
    if (!match) return;

    const slug = match[1];
    const submissionId = match[2];
    if (!slug || !submissionId || seenSubmissions.has(submissionId)) return;

    seenSubmissions.add(submissionId);
    window.setTimeout(() => {
      chrome.runtime.sendMessage(
        {
          type: 'SYNC_SINGLE_SUBMISSION',
          slug,
          submissionId,
        },
        (res) => {
          if (chrome.runtime.lastError) return;
          if (res?.ok && res.result?.synced) {
            showToast(`AlgoCadence: Synced ${slug}`);
          }
        },
      );
    }, 1000);
  }

  let lastHref = window.location.href;
  const observer = new MutationObserver(() => {
    if (window.location.href !== lastHref) {
      lastHref = window.location.href;
      checkCurrentUrl();
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  checkCurrentUrl();
})();
