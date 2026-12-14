// Settings: audio, graphics, controls (remappable keys), touch, camera, language, account.
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { api } from '../../net/api';
import { DEFAULT_KEYS, keyLabel, mouseCode, type KeyAction, type Settings } from '../../settings';
import { back, logout, toast, toastErr, updateSettings, useStore } from '../../store';
import type { Quality } from '../../three/engine';
import { Btn, Icon, Panel, Screen, Segmented, Slider, Tabs, Toggle } from '../common';
import { SaveProgress } from './Auth';

type Tab = 'audio' | 'graphics' | 'controls' | 'touch' | 'camera' | 'language' | 'account';
const ACTIONS: KeyAction[] = ['up', 'down', 'left', 'right', 'interact', 'action', 'throw', 'drop', 'dash', 'emote', 'pause'];

export function SettingsBody({ inGame }: { inGame?: boolean }) {
  const s = useStore((st) => st.settings);
  const me = useStore((st) => st.me);
  const [tab, setTab] = useState<Tab>('audio');
  const [listen, setListen] = useState<{ action: KeyAction; idx: number } | null>(null);
  const [oldPw, setOldPw] = useState(''); const [newPw, setNewPw] = useState('');
  const u = (p: Partial<Settings>) => updateSettings(p);

  useEffect(() => {
    if (!listen) return;
    const bind = (code: string) => {
      const keys = { ...s.keys };
      // remove this code from any other binding
      for (const a of ACTIONS) keys[a] = keys[a].filter((c) => c !== code);
      const list = [...(keys[listen.action] ?? [])];
      list[listen.idx] = code;
      keys[listen.action] = list.filter(Boolean);
      u({ keys });
      setListen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation();
      if (e.code === 'Escape') { setListen(null); return; }
      bind(e.code);
    };
    // mouse buttons are bindable too (left, middle, right, side buttons)
    const onMouse = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); bind(mouseCode(e.button)); };
    const noMenu = (e: Event) => e.preventDefault();
    // wait a moment so the click that opened the listener is not taken as the binding
    const timer = setTimeout(() => window.addEventListener('mousedown', onMouse, true), 120);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('contextmenu', noMenu, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousedown', onMouse, true);
      setTimeout(() => window.removeEventListener('contextmenu', noMenu, true), 50);
    };
  }, [listen, s.keys]);
  const clearKey = (a: KeyAction, i: number) => {
    const list = [...(s.keys[a] ?? [])];
    list.splice(i, 1);
    u({ keys: { ...s.keys, [a]: list } });
  };

  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'audio', label: t('audio'), icon: 'volume' }, { id: 'graphics', label: t('graphics'), icon: 'eye' }, { id: 'controls', label: t('controls'), icon: 'pad' },
    { id: 'touch', label: t('touch'), icon: 'user' }, { id: 'camera', label: t('camera'), icon: 'eye' }, { id: 'language', label: t('language'), icon: 'globe' },
  ];
  if (!inGame && me) tabs.push({ id: 'account', label: t('account'), icon: 'lock' });

  return (
    <div className="settings-body">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <div className="set-pane" key={tab}>
        {tab === 'audio' && (<>
          <Slider label={t('master')} value={s.master} onChange={(v) => u({ master: v })} />
          <Slider label={t('music')} value={s.music} onChange={(v) => u({ music: v })} />
          <Slider label={t('sfx')} value={s.sfx} onChange={(v) => u({ sfx: v })} />
          <Toggle label={t('mute')} value={s.mute} onChange={(v) => u({ mute: v })} />
        </>)}
        {tab === 'graphics' && (<>
          <Segmented label={t('quality')} options={(['low', 'medium', 'high', 'ultra'] as Quality[]).map((q) => ({ id: q, label: t('q_' + q) }))} value={s.quality} onChange={(v) => u({ quality: v })} />
          <Slider label={t('resolution')} value={s.resScale} min={0.5} max={1} step={0.05} onChange={(v) => u({ resScale: v })} />
          <Slider label={t('particles')} value={s.particles} min={0.2} max={1} step={0.05} onChange={(v) => u({ particles: v })} />
          <Toggle label={t('fullscreen')} value={s.fullscreen} onChange={(v) => u({ fullscreen: v })} />
          <Toggle label={t('showFps')} value={s.showFps} onChange={(v) => u({ showFps: v })} />
        </>)}
        {tab === 'controls' && (<>
          <div className="keybinds">
            {ACTIONS.map((a) => (
              <div key={a} className="kb-row">
                <span>{t('k_' + a)}</span>
                <div className="kb-keys">
                  {[0, 1, 2].map((i) => {
                    const on = listen?.action === a && listen.idx === i;
                    const code = s.keys[a]?.[i];
                    return (
                      <button key={i} className={'kbd' + (on ? ' listen' : '') + (code?.startsWith('Mouse') ? ' mouse' : '')}
                        title={code ? t('remove') + ': ' + t('m_MouseRight') : undefined}
                        onClick={() => setListen({ action: a, idx: Math.min(i, s.keys[a]?.length ?? 0) })}
                        onContextMenu={(e) => { e.preventDefault(); if (!listen && code) clearKey(a, i); }}>
                        {on ? t('pressKeyOrMouse') : code ? keyLabel(code) : '—'}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <Toggle label={t('mouseAim')} value={s.mouseAim} onChange={(v) => u({ mouseAim: v })} />
          <Toggle label={t('minigamesOpt')} value={s.minigames} onChange={(v) => u({ minigames: v })} />
          <Slider label={t('sensitivity')} value={s.sensitivity} min={0.5} max={2} step={0.05} onChange={(v) => u({ sensitivity: v })} fmt={(v) => v.toFixed(2) + '×'} />
          <Toggle label={t('gesturesOpt')} value={s.gestures} onChange={(v) => u({ gestures: v })} />
          <p className="muted small"><Icon name="info" size={16} /> {t('mouseHelp')}</p>
          <Btn icon="refresh" onClick={() => u({ keys: DEFAULT_KEYS })}>{t('resetKeys')}</Btn>
        </>)}
        {tab === 'touch' && (<>
          <Segmented label={t('touchControls')} options={[{ id: 'auto', label: t('auto') }, { id: 'on', label: t('on') }, { id: 'off', label: t('off') }]} value={s.touch} onChange={(v) => u({ touch: v })} />
          <Slider label={t('joystick')} value={s.joystickSize} min={0.7} max={1.5} step={0.05} onChange={(v) => u({ joystickSize: v })} fmt={(v) => Math.round(v * 100) + '%'} />
          <Toggle label={t('leftHanded')} value={s.leftHanded} onChange={(v) => u({ leftHanded: v })} />
          <Toggle label={t('vibration')} value={s.vibration} onChange={(v) => u({ vibration: v })} />
          <Toggle label={t('gesturesOpt')} value={s.gestures} onChange={(v) => u({ gestures: v })} />
          <Toggle label={t('minigamesOpt')} value={s.minigames} onChange={(v) => u({ minigames: v })} />
        </>)}
        {tab === 'camera' && (<>
          <Slider label={t('zoom')} value={s.camZoom} min={0.7} max={1.4} step={0.02} onChange={(v) => u({ camZoom: v })} fmt={(v) => Math.round(v * 100) + '%'} />
          <Slider label={t('tilt')} value={s.camTilt} min={0.75} max={1.25} step={0.01} onChange={(v) => u({ camTilt: v })} fmt={(v) => Math.round(v * 100) + '%'} />
          <Slider label={t('follow')} value={s.camFollow} min={0.4} max={2} step={0.05} onChange={(v) => u({ camFollow: v })} fmt={(v) => v.toFixed(1) + '×'} />
          <Toggle label={t('shake')} value={s.camShake} onChange={(v) => u({ camShake: v })} />
        </>)}
        {tab === 'language' && (
          <Segmented label={t('language')} options={[{ id: 'de', label: 'Deutsch' }, { id: 'en', label: 'English' }]} value={s.lang} onChange={(v) => u({ lang: v })} />
        )}
        {tab === 'account' && me && (<>
          <p><b>{me.username}</b> {me.email && <span className="muted">· {me.email}</span>} {me.google && <span className="chip">Google</span>}</p>
          {me.guest && <SaveProgress />}
          {!me.guest && (
            <form className="pw-form" onSubmit={async (e) => { e.preventDefault(); try { await api.password(oldPw, newPw); toast(t('saved'), 'good'); setOldPw(''); setNewPw(''); } catch (ex) { toastErr(ex); } }}>
              <h3>{t('changePw')}</h3>
              <input type="password" placeholder={t('oldPw')} value={oldPw} onChange={(e) => setOldPw(e.target.value)} autoComplete="current-password" />
              <input type="password" placeholder={t('newPw')} value={newPw} onChange={(e) => setNewPw(e.target.value)} minLength={8} autoComplete="new-password" />
              <Btn type="submit" small>{t('save')}</Btn>
            </form>
          )}
          {!me.guest && <Btn color="tomato" icon="door" onClick={logout}>{t('logout')}</Btn>}
        </>)}
      </div>
    </div>
  );
}

export function SettingsScreen() {
  return (
    <Screen title={t('settings')} onBack={() => back()} className="settings">
      <Panel className="pop settings-panel"><SettingsBody /></Panel>
    </Screen>
  );
}
