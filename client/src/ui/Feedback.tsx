// "Bug melden" dialog: what kind of feedback, a text, and (optionally) a screenshot of the 3D view.
// Device/screen details are attached automatically so the report can be reproduced.
import { useState } from 'react';
import { t } from '../i18n';
import { api } from '../net/api';
import { store, toast, toastErr, useStore } from '../store';
import { runtime } from '../game/flow';
import { touchEnabled } from '../settings';
import { Btn, Icon, Modal } from './common';

type Kind = 'bug' | 'idea' | 'unhappy' | 'praise';
const KINDS: { id: Kind; icon: string }[] = [{ id: 'bug', icon: 'bug' }, { id: 'idea', icon: 'sparkle' }, { id: 'unhappy', icon: 'info' }, { id: 'praise', icon: 'star' }];

export function FeedbackModal({ level }: { level?: string }) {
  const s = { screen: useStore((st) => st.screen), settings: useStore((st) => st.settings), version: useStore((st) => st.config?.version) };
  const [kind, setKind] = useState<Kind>('bug');
  const [text, setText] = useState('');
  const [shot] = useState(() => runtime.engine?.snapshot() ?? null);
  const [withShot, setWithShot] = useState(true);
  const [busy, setBusy] = useState(false);
  const close = () => store.set({ feedback: null });
  const send = async () => {
    if (text.trim().length < 3) { toast(t('err_feedback_short'), 'bad'); return; }
    setBusy(true);
    const ctx: Record<string, string | number | boolean> = {
      version: s.version ?? '?', screen: s.screen, level: level ?? '-',
      device: /iPhone|iPad/.test(navigator.userAgent) ? 'iOS' : /Android/.test(navigator.userAgent) ? 'Android' : /Mac/.test(navigator.platform) ? 'Mac' : /Win/.test(navigator.platform) ? 'Windows' : 'other',
      browser: /Edg\//.test(navigator.userAgent) ? 'Edge' : /Chrome\//.test(navigator.userAgent) ? 'Chrome' : /Firefox\//.test(navigator.userAgent) ? 'Firefox' : /Safari\//.test(navigator.userAgent) ? 'Safari' : 'other',
      view: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, touch: touchEnabled(s.settings), quality: s.settings.quality,
      fps: Math.round(runtime.engine?.fps ?? 0), app: matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches, lang: s.settings.lang,
    };
    try {
      await api.feedback({ kind, text: text.trim(), ctx, shot: withShot && shot ? shot : undefined });
      toast(t('feedbackThanks'), 'good');
      close();
    } catch (e) { toastErr(e); }
    setBusy(false);
  };
  return (
    <Modal onClose={close} className="feedback-modal" title={<><Icon name="bug" /> {t('feedbackTitle')}</>}>
      <p className="muted fb-sub">{t('feedbackSub')}</p>
      <div className="fb-kinds">
        {KINDS.map((k) => (
          <button key={k.id} type="button" className={'fb-kind k-' + k.id + (kind === k.id ? ' on' : '')} onClick={() => setKind(k.id)}>
            <Icon name={k.icon} size={22} /><span>{t('fb_' + k.id)}</span>
          </button>
        ))}
      </div>
      <textarea className="fb-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={1500} rows={4} placeholder={t('fbPh_' + kind)} autoFocus />
      {shot && (
        <label className="fb-shot">
          <input type="checkbox" checked={withShot} onChange={(e) => setWithShot(e.target.checked)} />
          <img src={shot} alt="" /><span>{t('feedbackShot')}</span>
        </label>
      )}
      <div className="modal-actions"><Btn color="tomato" big icon="mail" onClick={send} disabled={busy}>{t('feedbackSend')}</Btn></div>
    </Modal>
  );
}
