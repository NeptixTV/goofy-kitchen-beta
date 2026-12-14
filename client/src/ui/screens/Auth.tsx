// Sign-in: guest, email + password, Google (Google Identity Services when configured).
import { useState } from 'react';
import { errText, t } from '../../i18n';
import { api, ApiErr } from '../../net/api';
import { afterAuth, useStore } from '../../store';
import { Btn, Icon, Panel, Segmented } from '../common';
import { LogoArt } from '../LogoArt';

export function Logo({ small }: { small?: boolean }) {
  return (
    <div className={'logo' + (small ? ' small' : '')} aria-label="Goofy Kitchen Beta">
      {!small && <span className="logo-studio">Goofy Studio präsentiert</span>}
      <LogoArt />
    </div>
  );
}

export function AccountForms({ initial = 'register', linking }: { initial?: 'login' | 'register'; linking?: boolean }) {
  const [mode, setMode] = useState<'login' | 'register'>(initial);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const myName = useStore((st) => st.me?.username);
  const [name, setName] = useState(linking ? myName ?? '' : '');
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

/** For players without an account yet: keep this device's progress by adding e-mail + password,
 *  or sign in to an account they already have (e.g. from the PC). */
export function SaveProgress() {
  const [mode, setMode] = useState<'create' | 'login'>('create');
  return (
    <div className="save-progress">
      <div className="sp-info"><Icon name="info" size={20} /><span>{t('deviceOnly')}</span></div>
      {mode === 'create' ? <AccountForms initial="register" linking /> : (<>
        <div className="sp-warn"><Icon name="info" size={16} /> {t('loginReplaces')}</div>
        <AccountForms initial="login" />
      </>)}
      <button type="button" className="link-btn" onClick={() => setMode(mode === 'create' ? 'login' : 'create')}>{mode === 'create' ? t('haveAccount') : t('noAccountYet')}</button>
    </div>
  );
}

export function AuthScreen() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [step, setStep] = useState<'ask' | 'account'>('ask');
  const play = async () => {
    setBusy(true); setErr('');
    try { await afterAuth(await api.guest()); } catch (e) { setErr(errText(e instanceof ApiErr ? e.code : 'network')); }
    setBusy(false);
  };
  return (
    <div className="auth">
      <Logo />
      <Panel className="auth-panel pop">
        {step === 'ask' ? (<>
          <h2 className="auth-title">{t('askPlayed')}</h2>
          <p className="muted">{t('askSub')}</p>
          <Btn color="tomato" big wide icon="user" onClick={() => setStep('account')} disabled={busy}>{t('connectAccount')}</Btn>
          <Btn wide icon="play" className="auth-skip" onClick={play} disabled={busy}>{t('justPlay')}</Btn>
          <small className="auth-later"><Icon name="gear" size={14} /> {t('laterInSettings')}</small>
        </>) : (<>
          <div className="auth-head"><button type="button" className="link-btn" onClick={() => { setStep('ask'); setErr(''); }}><Icon name="back" size={18} /> {t('back')}</button></div>
          <h2 className="auth-title">{t('connectAccount')}</h2>
          <AccountForms initial="login" />
        </>)}
        {err && <div className="form-err"><Icon name="info" size={18} />{err}</div>}
      </Panel>
    </div>
  );
}
