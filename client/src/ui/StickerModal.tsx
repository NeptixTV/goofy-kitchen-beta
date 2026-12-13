// Preview + share dialog for story stickers (transparent PNG overlays).
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { toast } from '../store';
import { Btn, Icon, Modal } from './common';
import { downloadSticker, renderSticker, shareSticker, type StickerData, type StickerInk, type StickerStyle } from './sticker';

const BACKS = ['checker', 'photo1', 'photo2'] as const;

export function StickerModal({ data, onClose, fileName }: { data: StickerData; onClose: () => void; fileName: string }) {
  const [style, setStyle] = useState<StickerStyle>('bold');
  const [ink, setInk] = useState<StickerInk>('light');
  const [back, setBack] = useState<(typeof BACKS)[number]>('photo1');
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    renderSticker(data, style, ink).then((c) => { if (!live) return; canvas.current = c; setUrl(c.toDataURL('image/png')); });
    return () => { live = false; };
  }, [style, ink, JSON.stringify(data)]);
  const share = async () => {
    if (!canvas.current) return;
    setBusy(true);
    const r = await shareSticker(canvas.current, fileName);
    setBusy(false);
    if (r === 'saved') toast(t('stickerSaved'), 'good');
  };
  return (
    <Modal onClose={onClose} className="sticker-modal" title={<><Icon name="sparkle" /> {t('sticker')}</>}>
      <div className={'stk-preview bk-' + back}>
        {url ? <img src={url} alt="" draggable={false} /> : <span className="stk-wait"><Icon name="sparkle" size={40} /></span>}
        <div className="stk-backs">
          {BACKS.map((b) => <button key={b} className={'stk-bk bk-' + b + (b === back ? ' on' : '')} onClick={() => setBack(b)} aria-label={b} />)}
        </div>
      </div>
      <div className="stk-opts">
        <div className="chips">
          {(['bold', 'list', 'badge'] as StickerStyle[]).map((s) => (
            <button key={s} className={'chipbtn' + (style === s ? ' on' : '')} onClick={() => setStyle(s)}>{t('stk_' + s)}</button>
          ))}
        </div>
        {style !== 'badge' && (
          <div className="chips">
            <button className={'chipbtn' + (ink === 'light' ? ' on' : '')} onClick={() => setInk('light')}><i className="stk-ink light" />{t('stkLight')}</button>
            <button className={'chipbtn' + (ink === 'dark' ? ' on' : '')} onClick={() => setInk('dark')}><i className="stk-ink dark" />{t('stkDark')}</button>
          </div>
        )}
      </div>
      <div className="modal-actions">
        <Btn icon="copy" onClick={() => canvas.current && downloadSticker(canvas.current, fileName).then(() => toast(t('stickerSaved'), 'good'))}>{t('stkSave')}</Btn>
        <Btn color="tomato" icon="send" disabled={!url || busy} onClick={share}>{t('stkShare')}</Btn>
      </div>
    </Modal>
  );
}
