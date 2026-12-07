import { useRef, useState, type FormEvent } from 'react';
import { memberApi } from '../api/memberApi.ts';
import type { MemberSession } from '../api/memberTypes.ts';
import { MemberAuthFrame, MemberAuthLink, MemberPasswordInput, type PublicAuthPath } from './MemberAuthForm.tsx';

export function LoginScreen({notice, onLoginSuccess, onNavigate}: {
  notice?: string;
  onLoginSuccess: (member: MemberSession) => void;
  onNavigate: (path: PublicAuthPath) => void;
}) {
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const member = await memberApi<MemberSession>('/auth/login', 'POST', {
        identifier: data.get('identifier'), password: data.get('password'),
      });
      form.reset();
      onLoginSuccess(member);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <MemberAuthFrame heading="Selamat datang kembali" description="Masuk untuk merawat dan mencatat kegiatan bersama KWT Dewi Sri." onNavigate={onNavigate}>
    {notice && <p className="status-note" role="status">{notice}</p>}
    <form className="ob-auth-form" onSubmit={submit}>
      <div className="field">
        <label htmlFor="member-identifier">Nomor HP, email, atau username</label>
        <input id="member-identifier" name="identifier" autoComplete="username" autoCapitalize="none"
          spellCheck={false} required maxLength={191} aria-describedby="member-login-help" />
        <p id="member-login-help" className="sc-field-help">Jika mendaftar sendiri, gunakan nomor HP atau email yang Anda isi saat mendaftar.</p>
      </div>
      <div className="field">
        <label htmlFor="member-password">Kata sandi</label>
        <MemberPasswordInput label="Kata sandi" id="member-password" name="password" autoComplete="current-password" required maxLength={200} />
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="app-button app-button--wide" disabled={busy}>{busy ? 'Memeriksa akun…' : 'Masuk'}</button>
    </form>
    <MemberAuthLink path="/register" onNavigate={onNavigate} />
    <p className="member-auth-help">Lupa kata sandi atau kesulitan masuk? Hubungi pengelola KWT.</p>
  </MemberAuthFrame>;
}
