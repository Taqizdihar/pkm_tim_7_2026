import { useEffect, useState } from 'react';
import { getDeviceEnvironment, nextEnvironmentRefresh } from './deviceEnvironment.ts';

export function useDeviceEnvironment() {
  const [environment, setEnvironment] = useState(getDeviceEnvironment);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      const date = new Date();
      const next = getDeviceEnvironment(date);
      setEnvironment(previous => previous.timezone === next.timezone && previous.phase === next.phase && previous.dateLabel === next.dateLabel ? previous : next);
      if (!document.hidden) timer = setTimeout(refresh, nextEnvironmentRefresh(date, next.timezone));
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, []);

  return environment;
}
