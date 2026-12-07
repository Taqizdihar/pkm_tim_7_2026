import { useEffect, useRef, useSyncExternalStore } from 'react';
import { PetVisual } from '../features/pets/PetVisual.tsx';
import { PublicRouteLink, type PublicAuthPath } from './MemberAuthForm.tsx';
import '../styles/welcome.css';

const farmPets = [
  { slug: 'kangkung', name: 'Kangkung', type: 'tunas', images: { normal: '/assets/generated/kangkung.webp' } },
  { slug: 'sorgum', name: 'Sorgum', type: 'tunas', images: { normal: '/assets/generated/sorgum.webp' } },
  { slug: 'petelur', name: 'Ayam Petelur', type: 'kuning', images: { normal: '/assets/generated/ayam-petelur.webp' } },
  { slug: 'mas', name: 'Ikan Mas', type: 'koki', images: { normal: '/assets/generated/ikan-mas.webp' } },
] as const;

const motionQuery = '(prefers-reduced-motion: reduce)';
function subscribeToMotion(update: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener('change', update);
  return () => media.removeEventListener('change', update);
}
const reduceMotion = () => window.matchMedia(motionQuery).matches;

export function WelcomeScreen({ onNavigate }: { onNavigate: (path: PublicAuthPath) => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  const reduced = useSyncExternalStore(subscribeToMotion, reduceMotion);

  useEffect(() => {
    document.title = 'Virtual Farm · KWT Dewi Sri';
    window.scrollTo({ top: 0, behavior: 'instant' });
    title.current?.focus({ preventScroll: true });
  }, []);

  return <main className="farm-welcome">
    <div className="farm-welcome-scene" aria-hidden="true">
      <picture className="farm-welcome-landscape">
        <source media="(orientation: landscape)" srcSet="/assets/generated/farm-landing-wide.webp" />
        <img src="/assets/generated/farm-landing-portrait.webp" width={920} height={1380} alt="" fetchPriority="high" />
      </picture>
      {farmPets.map(species => <div key={species.slug} className={`farm-welcome-plot farm-welcome-plot--${species.slug}`} data-landing-pet={species.slug}>
        <PetVisual pet={{ species }} animated={!reduced} ambient sound={false} />
      </div>)}
    </div>
    <div className="farm-welcome-content">
      <header className="farm-welcome-identity">
        <h1 ref={title} tabIndex={-1}>Virtual Farm</h1>
        <p><span>Asisten AI Pemeliharaan</span>{' '}<span>Ternak &amp; Tanaman</span></p>
      </header>
      <nav className="farm-welcome-actions" aria-label="Akses akun">
        <PublicRouteLink path="/login" onNavigate={onNavigate} className="app-button farm-welcome-sign-in">Masuk</PublicRouteLink>
        <PublicRouteLink path="/register" onNavigate={onNavigate} className="app-button farm-welcome-sign-up">Daftar</PublicRouteLink>
      </nav>
    </div>
  </main>;
}
