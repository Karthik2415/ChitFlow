import { useEffect } from 'react';

const CHECK_INTERVAL_MS = 60_000; // Check every 60s for new deploys
const RELOAD_GUARD_KEY = 'chitflow_reloaded_build';

export function AutoUpdater() {
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    if (typeof __APP_BUILD_ID__ === 'undefined') return;

    let cancelled = false;

    const checkForUpdate = async () => {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (!res.ok) return;
        const contentType = res.headers.get('content-type') ?? '';
        if (!contentType.includes('application/json')) return;
        const data = (await res.json()) as { buildId?: string };
        const remoteBuildId = data?.buildId;
        let alreadyReloaded: string | null = null;
        try {
          alreadyReloaded = sessionStorage.getItem(RELOAD_GUARD_KEY);
        } catch {
          return;
        }
        if (
          !cancelled &&
          remoteBuildId &&
          remoteBuildId !== __APP_BUILD_ID__ &&
          alreadyReloaded !== remoteBuildId
        ) {
          try {
            sessionStorage.setItem(RELOAD_GUARD_KEY, remoteBuildId);
          } catch {
            return;
          }
          window.location.reload();
        }
      } catch {
        // Ignore transient network errors
      }
    };

    void checkForUpdate();

    const interval = window.setInterval(() => {
      void checkForUpdate();
    }, CHECK_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate();
      }
    };
    const onFocus = () => {
      void checkForUpdate();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  return null;
}
