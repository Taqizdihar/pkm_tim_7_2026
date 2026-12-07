import { useEffect, useRef, useState, type FormEvent } from 'react';
import { memberPhonePattern, normalizePhone } from '../../backend/src/modules/member-auth/phone.ts';
import { MemberApiError } from '../api/memberApi.ts';
import { MemberAuthFrame, MemberAuthLink, MemberPasswordInput, type PublicAuthPath } from './MemberAuthForm.tsx';

export interface RegistrationForm {
  name: string;
  phone_number: string;
  email?: string;
  password: string;
  confirm_password: string;
}

type Field = keyof RegistrationForm;
type Errors = Partial<Record<Field, string>>;

export function RegisterScreen({online, onRegister, onNavigate}: {
  online: boolean;
  onRegister: (data: RegistrationForm) => Promise<void>;
  onNavigate: (path: PublicAuthPath) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [issues, setIssues] = useState<Errors>({});
  const [error, setError] = useState('');

  useEffect(() => {
    const first = Object.keys(issues)[0];
    if (first) (formRef.current?.elements.namedItem(first) as HTMLInputElement | null)?.focus();
  }, [issues]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !online) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name')).trim();
    const phone = normalizePhone(String(data.get('phone_number')));
    const email = String(data.get('email')).trim();
    const password = String(data.get('password'));
    const confirmation = String(data.get('confirm_password'));
    const nextIssues: Errors = {};
    if (!name) nextIssues.name = 'Isi nama lengkap.';
    if (!memberPhonePattern.test(phone)) nextIssues.phone_number = 'Isi nomor HP yang valid, misalnya 081234567890.';
    if (email && (form.elements.namedItem('email') as HTMLInputElement).validity.typeMismatch) nextIssues.email = 'Isi alamat email yang valid atau kosongkan.';
    if (password.length < 8) nextIssues.password = 'Gunakan minimal 8 karakter untuk kata sandi.';
    if (!confirmation) nextIssues.confirm_password = 'Ulangi kata sandi.';
    else if (confirmation !== password) nextIssues.confirm_password = 'Kata sandi yang diulang belum sama.';
    setIssues(nextIssues);
    setError('');
    if (Object.keys(nextIssues).length) return;

    submitting.current = true;
    setBusy(true);
    try {
      await onRegister({ name, phone_number: phone, ...(email ? { email } : {}), password, confirm_password: confirmation });
      form.reset();
    } catch (problem) {
      const message = (problem as Error).message;
      const serverRejected = problem instanceof MemberApiError && problem.code !== 'NETWORK';
      setError(serverRejected ? message : `${message} Jika akun sudah dibuat, silakan masuk.`);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function fieldProps(field: Field, help?: string) {
    return {
      id: `register-${field}`, name: field,
      'aria-invalid': issues[field] ? true : undefined,
      'aria-describedby': [help, issues[field] ? `register-${field}-error` : undefined].filter(Boolean).join(' ') || undefined,
    };
  }
  const fieldError = (field: Field) => issues[field] && <p id={`register-${field}-error`} className="field-error">{issues[field]}</p>;

  return <MemberAuthFrame heading="Buat akun baru" description="Mari mulai merawat tanaman dan ternak bersama Dewi Sri." onNavigate={onNavigate}>
    <form className="ob-auth-form" ref={formRef} noValidate onSubmit={submit}>
      <div className="field">
        <label htmlFor="register-name">Nama lengkap</label>
        <input {...fieldProps('name')} autoComplete="name" required maxLength={100} placeholder="Masukkan nama lengkap" />
        {fieldError('name')}
      </div>
      <div className="field">
        <label htmlFor="register-phone_number">Nomor HP</label>
        <input {...fieldProps('phone_number', 'register-phone-help')} type="tel" inputMode="tel" autoComplete="tel-national"
          required maxLength={40} placeholder="Contoh: 081234567890" />
        {fieldError('phone_number')}
        <p id="register-phone-help" className="sc-field-help">Gunakan nomor HP sendiri, diawali angka 08. Nomor ini digunakan untuk masuk.</p>
      </div>
      <div className="field">
        <label htmlFor="register-email">Email (opsional)</label>
        <input {...fieldProps('email', 'register-email-help')} type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={191} />
        {fieldError('email')}
        <p id="register-email-help" className="sc-field-help">Email bisa digunakan sebagai pilihan lain untuk masuk.</p>
      </div>
      <div className="field">
        <label htmlFor="register-password">Kata sandi</label>
        <MemberPasswordInput {...fieldProps('password', 'register-password-help')} label="Kata sandi" autoComplete="new-password"
          required minLength={8} maxLength={200} />
        {fieldError('password')}
        <p id="register-password-help" className="sc-field-help">Gunakan minimal 8 karakter yang mudah Anda ingat, tetapi sulit ditebak orang lain.</p>
      </div>
      <div className="field">
        <label htmlFor="register-confirm_password">Ulangi kata sandi</label>
        <MemberPasswordInput {...fieldProps('confirm_password')} label="Ulangan kata sandi" autoComplete="new-password"
          required minLength={8} maxLength={200} />
        {fieldError('confirm_password')}
      </div>
      {!online && <p className="field-error" role="status">Sambungkan perangkat ke internet untuk mendaftar.</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="app-button app-button--wide" disabled={busy || !online}>{busy ? 'Mendaftarkan akun…' : 'Daftar'}</button>
    </form>
    <MemberAuthLink path="/login" onNavigate={onNavigate} />
  </MemberAuthFrame>;
}
