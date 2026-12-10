const WEEKLY_REFRESH_KEY = 'rummy_last_weekly_refresh_ts';
const SESSION_REFRESH_KEY = 'rummy_weekly_refreshed_session';
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Hard refresh helper: Clears service worker caches, unregisters workers, and reloads cleanly
export async function hardRefreshApp() {
  try {
    localStorage.setItem(WEEKLY_REFRESH_KEY, String(Date.now()));
    sessionStorage.setItem(SESSION_REFRESH_KEY, '1');
  } catch {}

  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister()));
    }
  } catch (err) {
    console.warn('Cache clear error:', err);
  }

  const url = new URL(window.location.href);
  url.searchParams.set('_v', Date.now().toString());
  window.location.replace(url.toString());
}

// Safe Weekly-Once Automatic Refresh (at most once every 7 days — NEVER loops!)
export async function checkAndAutoUpdate() {
  try {
    // Never trigger twice in the same browser session
    if (sessionStorage.getItem(SESSION_REFRESH_KEY) === '1') {
      return false;
    }

    // If we just landed from a refresh URL, record timestamp and clean up URL silently
    const currentUrl = new URL(window.location.href);
    if (currentUrl.searchParams.has('_v')) {
      localStorage.setItem(WEEKLY_REFRESH_KEY, String(Date.now()));
      sessionStorage.setItem(SESSION_REFRESH_KEY, '1');
      currentUrl.searchParams.delete('_v');
      window.history.replaceState({}, '', currentUrl.toString());
      return false;
    }

    const now = Date.now();
    const lastTsRaw = localStorage.getItem(WEEKLY_REFRESH_KEY);
    if (!lastTsRaw) {
      // First visit: simply initialize the 7-day clock without forcing a reload
      localStorage.setItem(WEEKLY_REFRESH_KEY, String(now));
      return false;
    }

    const lastTs = Number(lastTsRaw);
    if (!Number.isFinite(lastTs) || now - lastTs < ONE_WEEK_MS) {
      return false;
    }

    // 7+ days passed -> stamp BEFORE reloading so it can NEVER loop even if storage/network is slow
    localStorage.setItem(WEEKLY_REFRESH_KEY, String(now));
    sessionStorage.setItem(SESSION_REFRESH_KEY, '1');
    await hardRefreshApp();
    return true;
  } catch {
    return false;
  }
}
