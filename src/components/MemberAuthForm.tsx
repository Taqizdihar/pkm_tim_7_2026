import { useEffect, useRef, useState, type ComponentProps, type MouseEventHandler, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Brand } from './ui/Brand.tsx';
import '../styles/onboarding.css';
import '../styles/member-auth.css';

export function MemberAuthFrame({heading, description, children, onNavigate}: {
  heading: string;
  description: string;
  children: ReactNode;
  onNavigate: (path: PublicAuthPath) => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `Dewi Sri · ${heading}`;
    window.scrollTo({ top: 0, behavior: 'instant' });
    title.current?.focus({ preventScroll: true });
  }, [heading]);

  return <div className="ob-screen ob-auth member-auth">
    <header className="ob-auth-header member-auth-header">
      <PublicRouteLink path="/" onNavigate={onNavigate} className="member-auth-home" aria-label="KWT Dewi Sri, kembali ke beranda">
        <Brand mark={<img className="member-auth-logo" src="/assets/generated/logo-kwt-dewi-sri.png"
          alt="Logo KWT Dewi Sri" width={2000} height={2000} />} />
      </PublicRouteLink>
    </header>
    <main className="ob-auth-main">
      <div className="ob-auth-art"><img src="/assets/generated/care-tools-v1.webp" alt="" width="240" height="150" /></div>
      <div className="ob-auth-heading"><h1 ref={title} tabIndex={-1}>{heading}</h1><p>{description}</p></div>
      {children}
    </main>
  </div>;
}

export function MemberPasswordInput({label, ...props}: ComponentProps<'input'> & {label: string}) {
  const [show, setShow] = useState(false);
  return <div className="member-password">
    <input {...props} type={show ? 'text' : 'password'} />
    <button type="button" aria-label={`${show ? 'Sembunyikan' : 'Tampilkan'} ${label.toLowerCase()}`} aria-controls={props.id}
      aria-pressed={show} onClick={() => setShow(!show)}>
      {show ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
    </button>
  </div>;
}

export type PublicAuthPath = '/' | '/login' | '/register';

export function PublicRouteLink({path, onNavigate, ...props}: Omit<ComponentProps<'a'>, 'href' | 'onClick'> & {
  path: PublicAuthPath;
  onNavigate: (path: PublicAuthPath) => void;
}) {
  const navigate: MouseEventHandler<HTMLAnchorElement> = event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(path);
  };
  return <a {...props} href={path} onClick={navigate} />;
}

export function MemberAuthLink({path, onNavigate}: {path: '/login' | '/register'; onNavigate: (path: PublicAuthPath) => void}) {
  const register = path === '/register';
  return <p className="member-auth-switch">
    {register ? 'Belum memiliki akun?' : 'Sudah memiliki akun?'}{' '}
    <PublicRouteLink path={path} onNavigate={onNavigate}>{register ? 'Daftar' : 'Masuk'}</PublicRouteLink>
  </p>;
}
