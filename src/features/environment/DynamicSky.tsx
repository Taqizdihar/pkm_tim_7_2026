import { useEffect, useState } from 'react';
import type { SkyPhase } from './deviceEnvironment.ts';
import { SKY_ASSETS } from './environmentRegistry.ts';
import './environment.css';

export function DynamicSky({ phase }: { phase: SkyPhase }) {
  const [sky, setSky] = useState({ phase, previous: null as SkyPhase | null, loaded: false });
  useEffect(() => {
    setSky(previous => previous.phase === phase ? previous : { phase, previous: previous.loaded ? previous.phase : null, loaded: false });
  }, [phase]);
  return <div className={`environment-sky environment-sky--${sky.phase}`} aria-hidden="true" data-sky-phase={sky.phase}>
    {sky.phase === 'night' && !sky.loaded && <span className="environment-sky__fallback-moon" />}
    {sky.previous && <img className="environment-sky__image is-loaded" src={SKY_ASSETS[sky.previous]} alt="" />}
    <img key={sky.phase} className={`environment-sky__image${sky.loaded ? ' is-loaded' : ''}`} src={SKY_ASSETS[sky.phase]} alt="" fetchPriority="high"
      onLoad={() => setSky(previous => previous.phase === sky.phase ? { ...previous, loaded: true } : previous)}
      onError={() => setSky(previous => previous.phase === sky.phase ? { ...previous, previous: null, loaded: false } : previous)}
      onTransitionEnd={() => setSky(previous => previous.loaded ? { ...previous, previous: null } : previous)} />
  </div>;
}
