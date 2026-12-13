// Sign-in: guest, email + password, Google (Google Identity Services when configured).
import { useEffect, useRef, useState } from 'react';
import { errText, t } from '../../i18n';
import { api, ApiErr } from '../../net/api';
import { afterAuth, useStore } from '../../store';
import { Btn, Icon, Panel, Segmented } from '../common';

export function Logo({ small }: { small?: boolean }) {
  return (
    <div className={'logo' + (small ? ' small' : '')} aria-label="Goofy Kitchen">
      <span className="logo-studio">Goofy Studio präsentiert</span>
      <span className="logo-goofy">{'Goofy'.split('').map((c, i) => <i key={i} style={{ animationDelay: `${i * 0.08}s` }}>{c}</i>)}</span>
      <span className="logo-kitchen">Kitchen<em className="logo-beta">BETA</em></span>
      <span className="logo-steam"><b /><b /><b /></span>
    </div>
  );
}

let gsiLoading: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  if ((window as any).google?.accounts?.id) return Promise.resolve();
  if (gsiLoading) return gsiLoading;
  gsiLoading = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => res(); s.onerror = () => { gsiLoading = null; rej(new Error('gsi')); };
    document.head.appendChild(s);
  });
  return gsiLoading;
}

export function GoogleButton({ onError }: { onError: (msg: string) => void }) {
  const cfg = useStore((s) => s.config);
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!cfg?.googleClientId) return;
    loadGsi().then(() => {
      const g = (window as any).google.accounts.id;
      g.initialize({
        client_id: cfg.googleClientId,
        callback: async (resp: { credential: string }) => {
          try { await afterAuth(await api.google(resp.credential)); } catch (e) { onError(errText(e instanceof ApiErr ? e.code : 'google_invalid')); }
        },
      });
      if (ref.current) g.renderButton(ref.current, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 280 });
      setReady(true);
    }).catch(() => onError(errText('network')));
  }, [cfg?.googleClientId]);
  if (!cfg?.googleClientId) {
    return (
      <div className="google-off">
        <button className="btn c-paper google-btn" disabled><GoogleG /><span>{t('google')}</span></button>
        <small>{t('googleOff')}</small>
      </div>
    );
  }
  return <div className="google-wrap"><div ref={ref} className={'gsi' + (ready ? ' ready' : '')} /><small className="google-perk"><Icon name="star" size={14} /> {t('googleSkin')}</small></div>;
}
function GoogleG() {
  return <svg width="20" height="20" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>;
}

export function AccountForms({ initial = 'register', linking }: { initial?: 'login' | 'register'; linking?: boolean }) {
  const [mode, setMode] = useState<'login' | 'register'>(initial);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const res = mode === 'login' ? await api.login(email, pw) : await api.register(email, pw, name);
      await afterAuth(res);
    } catch (ex) { setErr(errText(ex instanceof ApiErr ? ex.code : 'unknown')); }
    setBusy(false);
  };
  return (
    <form className="auth-form" onSubmit={submit}>
      {!linking && <Segmented options={[{ id: 'login', label: t('login') }, { id: 'register', label: t('register') }]} value={mode} onChange={(m) => { setMode(m); setErr(''); }} />}
      {mode === 'register' && (
        <label className="field"><span className="field-label">{t('username')}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" maxLength={16} required placeholder="KochKönig" /></label>
      )}
      <label className="field"><span className="field-label">{mode === 'login' ? t('emailOrName') : t('email')}</span>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type={mode === 'login' ? 'text' : 'email'} autoComplete="email" required /></label>
      <label className="field"><span className="field-label">{t('password')}</span>
        <input value={pw} onChange={(e) => setPw(e.target.value)} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'register' ? 8 : 1} required placeholder={mode === 'register' ? t('pwHint') : ''} /></label>
      {err && <div className="form-err"><Icon name="info" size={18} />{err}</div>}
      <Btn type="submit" color="tomato" big wide disabled={busy} icon={mode === 'login' ? 'door' : 'sparkle'}>{mode === 'login' ? t('login') : linking ? t('linkAccount') : t('register')}</Btn>
    </form>
  );
}

export function AuthScreen() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [showForms, setShowForms] = useState(false);
  const guest = async () => {
    setBusy(true); setErr('');
    try { await afterAuth(await api.guest()); } catch (e) { setErr(errText(e instanceof ApiErr ? e.code : 'network')); }
    setBusy(false);
  };
  return (
    <div className="auth">
      <Logo />
      <Panel className="auth-panel pop">
        <h2 className="auth-title">{t('welcome')}</h2>
        <p className="muted">{t('authSub')}</p>
        <Btn color="mustard" big wide icon="play" onClick={guest} disabled={busy}>{t('guest')}</Btn>
        <div className="or"><span>{t('or')}</span></div>
        <GoogleButton onError={setErr} />
        {!showForms ? (
          <Btn wide icon="mail" onClick={() => setShowForms(true)}>{t('login')} / {t('register')}</Btn>
        ) : <AccountForms initial="login" />}
        {err && <div className="form-err"><Icon name="info" size={18} />{err}</div>}
      </Panel>
    </div>
  );
}
