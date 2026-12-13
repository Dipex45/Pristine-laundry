import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { Porthole } from '@/components/brand/Porthole';
import { Bubbles } from '@/components/brand/Bubbles';
import { Notice, Spinner } from '@/components/ui';
import { homeFor, useAuth } from '@/app/providers/AuthProvider';
import { ApiError } from '@/services/api';
import { usePageTitle } from '@/lib/usePageTitle';

function AuthShell({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Logo />
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
          <h1 className="text-4xl font-extrabold">{title}</h1>
          <p className="mt-2 text-lg text-ink-soft">{intro}</p>
          <div className="mt-8">{children}</div>
        </div>
        <p className="text-center text-sm text-ink-mute"><Link to="/" className="hover:text-teal-700">← Back to the website</Link></p>
      </div>
      <div className="relative hidden overflow-hidden bg-teal-950 lg:block">
        <Bubbles count={18} seed={9} />
        <div className="absolute inset-0 grid place-items-center p-12">
          <div className="w-full max-w-md text-center">
            <Porthole className="mx-auto w-[78%]" />
            <p className="mt-10 font-display text-3xl font-bold text-white">Follow your laundry from start to finish.</p>
            <p className="mt-3 text-teal-200">Bookings, prices, payments and updates, all in one place.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function PasswordField({ value, onChange, autoComplete, label = 'Password' }: { value: string; onChange: (v: string) => void; autoComplete: string; label?: string }) {
  const [show, setShow] = useState(false);
  return (
    <label className="block">
      <span className="label">{label}</span>
      <span className="relative block">
        <input className="field pr-12" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} required minLength={autoComplete === 'new-password' ? 8 : 1} />
        <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-ink-mute hover:bg-suds" aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </span>
    </label>
  );
}

function safeNext(next: string | null) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null;
}

export function LoginPage() {
  usePageTitle('Sign in');
  const { user, login, loading } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!loading && user) return <Navigate to={next ?? homeFor(user)} replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = await login(email, password);
      nav(next ?? homeFor(u), { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'We could not sign you in. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Welcome back" intro="Sign in to book and follow your laundry.">
      <form onSubmit={onSubmit} className="grid gap-5">
        {error && <Notice tone="error">{error}</Notice>}
        <label className="block"><span className="label">Email address</span><input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
        <PasswordField value={password} onChange={setPassword} autoComplete="current-password" />
        <div className="-mt-2 text-right"><Link to="/forgot-password" className="text-sm font-semibold text-teal-700 hover:underline">Forgot password?</Link></div>
        <button className="btn btn-primary py-3.5 text-base" disabled={busy}>{busy && <Spinner />}Sign in</button>
        <p className="text-center text-ink-soft">New to Pristine? <Link to={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-teal-700 hover:underline">Create an account</Link></p>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  usePageTitle('Create an account');
  const { user, register, loading } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!loading && user) return <Navigate to={next ?? homeFor(user)} replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = await register(f);
      nav(next ?? homeFor(u), { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'We could not create your account. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Create your account" intro="It takes less than a minute.">
      <form onSubmit={onSubmit} className="grid gap-5">
        {error && <Notice tone="error">{error}</Notice>}
        <label className="block"><span className="label">Full name</span><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" required minLength={2} /></label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block"><span className="label">Phone number</span><input className="field" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel" placeholder="080..." required /></label>
          <label className="block"><span className="label">Email address</span><input className="field" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" required /></label>
        </div>
        <PasswordField value={f.password} onChange={(v) => setF({ ...f, password: v })} autoComplete="new-password" label="Password (at least 8 letters or numbers)" />
        <label className="flex gap-3 text-sm text-ink-soft">
          <input type="checkbox" className="mt-0.5 size-5 accent-[#1a6a64]" checked={agree} onChange={(e) => setAgree(e.target.checked)} required />
          <span>I agree to the <Link to="/terms" className="font-semibold text-teal-700 underline">terms</Link> and <Link to="/privacy" className="font-semibold text-teal-700 underline">privacy policy</Link>.</span>
        </label>
        <button className="btn btn-primary py-3.5 text-base" disabled={busy || !agree}>{busy && <Spinner />}Create account</button>
        <p className="text-center text-ink-soft">Already have an account? <Link to={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-teal-700 hover:underline">Sign in</Link></p>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  usePageTitle('Reset password');
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState('');
  return (
    <AuthShell title="Reset your password" intro="Enter your email and we will send you a link.">
      {sent ? (
        <Notice tone="success">If <strong>{email}</strong> has an account, we will send a link to it. For now, emails are not switched on yet, so please contact the shop to reset your password.</Notice>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); setSent(true); }} className="grid gap-5">
          <label className="block"><span className="label">Email address</span><input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <button className="btn btn-primary py-3.5 text-base">Send reset link</button>
          <p className="text-center"><Link to="/login" className="font-semibold text-teal-700 hover:underline">Back to sign in</Link></p>
        </form>
      )}
    </AuthShell>
  );
}
