import { useEffect, useState } from 'react';
import type { SkyPhase } from './deviceEnvironment.ts';
import { SKY_ASSETS } from './environmentRegistry.ts';
import type { WeatherVisualState } from './gardenSky.ts';
import './environment.css';

const rainDensity = { drizzle: 6, rain: 10, thunderstorm: 12 };

function SkyWeather({ weather }: { weather: WeatherVisualState }) {
  if (weather === 'clear' || weather === 'unknown') return null;
  const drops = weather === 'drizzle' || weather === 'rain' || weather === 'thunderstorm' ? rainDensity[weather] : 0;
  return <div className="environment-sky__weather">
    <span className="environment-sky__veil" />
    {drops > 0 && <span className="environment-sky__rain">
      {Array.from({ length: drops }, (_, index) => <i key={index} style={{
        left: `${(index * 29 + 4) % 100}%`, top: `${(index * 37 + 3) % 100}%`,
        animationDelay: `${index % 5 * 70}ms`,
      }} />)}
    </span>}
  </div>;
}

export function DynamicSky({ phase, weather = 'unknown', paused = false }: { phase: SkyPhase; weather?: WeatherVisualState; paused?: boolean }) {
  const [sky, setSky] = useState({ phase, previous: null as SkyPhase | null, loaded: false });
  useEffect(() => {
    setSky(previous => previous.phase === phase ? previous : { phase, previous: previous.loaded ? previous.phase : null, loaded: false });
  }, [phase]);
  return <div className={`environment-sky environment-sky--${sky.phase}`} aria-hidden="true"
    data-sky-phase={sky.phase} data-weather-visual={weather} data-weather-paused={paused || undefined}>
    {sky.phase === 'night' && !sky.loaded && <span className="environment-sky__fallback-moon" />}
    {sky.previous && <img className="environment-sky__image is-loaded" src={SKY_ASSETS[sky.previous]} alt="" width={960} height={1280} />}
    <img key={sky.phase} className={`environment-sky__image${sky.loaded ? ' is-loaded' : ''}`} src={SKY_ASSETS[sky.phase]} alt="" width={960} height={1280} fetchPriority="high"
      onLoad={() => {
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        setSky(previous => previous.phase === sky.phase
          ? { ...previous, loaded: true, previous: reducedMotion ? null : previous.previous } : previous);
      }}
      onError={() => setSky(previous => previous.phase === sky.phase ? { ...previous, previous: null, loaded: false } : previous)}
      onTransitionEnd={() => setSky(previous => previous.loaded ? { ...previous, previous: null } : previous)} />
    <SkyWeather key={weather} weather={weather} />
  </div>;
}
