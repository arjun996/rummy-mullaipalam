const SESSION_UPDATED_KEY = 'rummy_auto_updated_once';

// Hard refresh helper: Clears service worker caches, unregisters workers, and reloads cleanly
export async function hardRefreshApp() {
  try {
    sessionStorage.setItem(SESSION_UPDATED_KEY, '1');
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

// Detect the exact production JS bundle filename currently executing in this browser tab
function getCurrentlyLoadedBundle() {
  try {
    const scripts = document.querySelectorAll('script[type="module"][src]');
    for (const s of scripts) {
      const src = s.getAttribute('src') || '';
      const match = src.match(/\/assets\/(index-[^"']+\.js)/);
      if (match) return match[1];
    }
  } catch {}
  return null;
}

// Safe Update-Only Automatic Refresh:
// Refreshes ONLY when the server actually has a NEWER JS bundle than the one currently loaded!
// If already up-to-date, does NOTHING. Guaranteed max 1 refresh per session (can NEVER loop!).
export async function checkAndAutoUpdate() {
  try {
    // If we just arrived from a refresh URL, clean up `_v` silently and STOP
    const currentUrl = new URL(window.location.href);
    if (currentUrl.searchParams.has('_v')) {
      sessionStorage.setItem(SESSION_UPDATED_KEY, '1');
      currentUrl.searchParams.delete('_v');
      window.history.replaceState({}, '', currentUrl.toString());
      return false;
    }

    // Never auto-refresh more than once in the same tab/session
    if (sessionStorage.getItem(SESSION_UPDATED_KEY) === '1') {
      return false;
    }

    const loadedBundle = getCurrentlyLoadedBundle();
    // In local dev or if bundle filename isn't detectable, skip auto-refresh completely
    if (!loadedBundle) return false;

    const res = await fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json();
    const serverBundle = data?.bundle;

    // Already running the exact latest deployed bundle -> NO refresh needed!
    if (!serverBundle || serverBundle === loadedBundle) {
      return false;
    }

    // Genuine new deployment detected -> clear cache & reload ONCE
    sessionStorage.setItem(SESSION_UPDATED_KEY, '1');
    await hardRefreshApp();
    return true;
  } catch {
    return false;
  }
}
