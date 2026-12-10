// Hard refresh helper: Clears service worker caches, unregisters workers, and reloads with cache-busting timestamp
export async function hardRefreshApp() {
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

// Automatic zero-click update check on open / tab focus:
// If the server deployed a newer version, automatically clear caches and hard refresh once!
export async function checkAndAutoUpdate() {
  try {
    const res = await fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json();
    const serverVersion = data?.version;
    if (!serverVersion) return false;

    const storedVersion = localStorage.getItem('rummy_app_version');
    if (!storedVersion) {
      localStorage.setItem('rummy_app_version', serverVersion);
      return false;
    }

    if (storedVersion !== serverVersion) {
      const alreadyRefreshedFor = sessionStorage.getItem('rummy_auto_refreshed_version');
      localStorage.setItem('rummy_app_version', serverVersion);
      if (alreadyRefreshedFor !== serverVersion) {
        sessionStorage.setItem('rummy_auto_refreshed_version', serverVersion);
        await hardRefreshApp();
        return true;
      }
    }
  } catch {
    // Offline or network error — ignore silently
  }
  return false;
}
