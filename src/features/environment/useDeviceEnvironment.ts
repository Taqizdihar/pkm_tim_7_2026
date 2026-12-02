import { useEffect, useState } from 'react';
import type { WeatherSnapshot } from '../weather/types.ts';
import { getDeviceEnvironment, nextEnvironmentRefresh } from './deviceEnvironment.ts';
import { resolveGardenSky } from './gardenSky.ts';

function readEnvironment(date: Date, weather?: WeatherSnapshot) {
  const device = getDeviceEnvironment(date);
  const sky = resolveGardenSky(date, device.phase, weather);
  return { ...device, sky, visible: !document.hidden };
}

export function useDeviceEnvironment(weather?: WeatherSnapshot) {
  const [environment, setEnvironment] = useState(() => readEnvironment(new Date(), weather));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      const date = new Date();
      const next = readEnvironment(date, weather);
      setEnvironment(previous => previous.timezone === next.timezone && previous.phase === next.phase && previous.dateLabel === next.dateLabel
        && previous.visible === next.visible && previous.sky.phase === next.sky.phase && previous.sky.weather === next.sky.weather ? previous : next);
      if (next.visible) timer = setTimeout(refresh, Math.min(nextEnvironmentRefresh(date, next.timezone), next.sky.refreshIn));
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
  }, [weather]);

  return environment;
}
