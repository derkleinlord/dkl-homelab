import { useEffect, useRef } from 'react';

const MOBILE_QUERY = '(max-width: 699px)';

export function useResponsiveRefresh(refresh: () => void | Promise<void>) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    let active = true;
    let running = false;
    let timer: number | undefined;
    const mobile = window.matchMedia(MOBILE_QUERY);

    function schedule() {
      window.clearTimeout(timer);
      if (!active || document.visibilityState !== 'visible') return;
      timer = window.setTimeout(run, mobile.matches ? 10_000 : 5_000);
    }

    async function run() {
      if (!active || running || document.visibilityState !== 'visible') return;
      running = true;
      try {
        await refreshRef.current();
      } finally {
        running = false;
        schedule();
      }
    }

    const refreshWhenVisible = () => {
      window.clearTimeout(timer);
      if (document.visibilityState === 'visible') void run();
    };
    const reschedule = () => schedule();

    void run();
    document.addEventListener('visibilitychange', refreshWhenVisible);
    mobile.addEventListener('change', reschedule);
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      mobile.removeEventListener('change', reschedule);
    };
  }, []);
}
