// Character editor: live 3D preview on the stage, 6 categories, try-on of locked items, buying,
// randomize, save. Used as a full screen (Wardrobe) and as a side panel in the lobby / main menu.
import { useEffect, useMemo, useState } from 'react';
import { PALETTE, SHOP, SHOP_BY_ID, SKIN_OPTIONS, normalizeSkin, type ShopCat } from '../../../../shared/content';
import type { SkinConfig } from '../../../../shared/types';
import { audio } from '../../audio';
import { runtime } from '../../game/flow';
import { L, t } from '../../i18n';
import { api } from '../../net/api';
import { back, setMe, store, toast, toastErr, useStore } from '../../store';
import { Btn, Coins, Icon, IconBtn, Segmented, Slider, Swatches, Tabs, Toggle, useChefIcon } from '../common';

type Skin = Required<SkinConfig>;
type Tab = 'body' | 'face' | 'hair' | 'hats' | 'outfit' | 'extras';

const SKIN_TONES = ['#ffe0c2', '#ffd2a6', '#f2b98c', '#d99a6c', '#a86b45', '#6e4529', '#8ecae6', '#b5e48c', '#ffb4c8', '#c3a6ff', '#ffe066', '#9be7e3'];
const HAIR_COLORS = ['#2b1d16', '#6e4529', '#a0522d', '#c8553d', '#f2c14e', '#fff2c7', '#e6e6e6', '#ff7aa8', '#7b5cff', '#2a9d8f', '#4da3ff', '#e63946'];
const EYE_COLORS = ['#2b1d16', '#4a2f22', '#3d84c6', '#2a9d8f', '#7b5cff', '#e63946', '#3a7d2c', '#9a6a2f'];
const FABRIC = ['#ffffff', '#e63946', '#ff7b54', '#f4a261', '#ffc23d', '#90e0a0', '#2a9d8f', '#4da3ff', '#3d405b', '#7b5cff', '#ff7aa8', '#2b2340'];

const SLOT: Record<string, { key: keyof Skin; framing: 'head' | 'body' | 'hat' }> = {
  hat: { key: 'hat', framing: 'hat' }, hair: { key: 'hair', framing: 'head' }, face: { key: 'face', framing: 'head' }, acc: { key: 'accessory', framing: 'head' },
  outfit: { key: 'outfit', framing: 'body' }, neck: { key: 'neck', framing: 'body' }, back: { key: 'back', framing: 'body' },
};

function ItemTile({ base, cat, id, owned, onPick, selected, priceTag, onBuy }: { base: Skin; cat: string; id: string; owned: boolean; selected: boolean; onPick: () => void; priceTag: string | null; onBuy: () => void }) {
  const slot = SLOT[cat];
  const skin = useMemo(() => ({ ...base, [slot.key]: id }), [base, id]);
  const url = useChefIcon(skin, slot.framing);
  const item = SHOP_BY_ID[id];
  return (
    <div className={'item-tile' + (selected ? ' on' : '') + (owned ? '' : ' locked')}>
      <button className="it-pick" onClick={() => { audio.sfx('click'); onPick(); }} title={L(item?.name)}>
        {url ? <img src={url} alt="" draggable={false} /> : <i className="it-ph" />}
        <span className="it-name">{L(item?.name)}</span>
      </button>
      {!owned && (
        priceTag ? <button className="it-price" onClick={onBuy}>{priceTag}</button>
          : <span className="it-lock"><Icon name="lock" size={14} />{item?.unlock === 'google' ? t('googleReward') : t('bossReward')}</span>
      )}
    </div>
  );
}

function OptionTile({ base, field, value, label, selected, onPick }: { base: Skin; field: keyof Skin; value: string; label: string; selected: boolean; onPick: () => void }) {
  const skin = useMemo(() => ({ ...base, [field]: value }), [base, value]);
  const url = useChefIcon(skin, field === 'shape' || field === 'pattern' ? 'body' : 'head');
  return (
    <div className={'item-tile' + (selected ? ' on' : '')}>
      <button className="it-pick" onClick={() => { audio.sfx('click'); onPick(); }}>
        {url ? <img src={url} alt="" draggable={false} /> : <i className="it-ph" />}
        <span className="it-name">{label}</span>
      </button>
    </div>
  );
}

export function CharacterEditor({ onDone, compact }: { onDone?: () => void; compact?: boolean }) {
  const me = useStore((s) => s.me)!;
  const [draft, setDraft] = useState<Skin>(() => normalizeSkin(me.skin));
  const [tab, setTab] = useState<Tab>('hats');
  const [busy, setBusy] = useState(false);
  const owned = new Set(me.progress.owned);
  const isOwned = (id: string) => owned.has(id) || !!SHOP_BY_ID[id]?.free;
  const dirty = JSON.stringify(draft) !== JSON.stringify(normalizeSkin(me.skin));

  // live 3D preview on the stage
  useEffect(() => { runtime.menu?.updateSkin(me.id, draft); }, [draft]);
  useEffect(() => () => { runtime.menu?.updateSkin(me.id, normalizeSkin(store.get().me?.skin)); }, []);

  const set = (patch: Partial<Skin>) => setDraft((d) => ({ ...d, ...patch }));
  const lockedEquipped = (['hat', 'hair', 'face', 'accessory', 'outfit', 'neck', 'back'] as const).map((k) => draft[k] as string).filter((id) => SHOP_BY_ID[id] && !isOwned(id));
  const price = (id: string) => { const it = SHOP_BY_ID[id]; return it?.coins ? `${it.coins}` : it?.spoons ? `${it.spoons}🥄` : null; };

  const buy = async (id: string) => {
    const it = SHOP_BY_ID[id];
    if (!it) return;
    if ((it.coins && me.coins < it.coins) || (it.spoons && me.spoons < it.spoons)) { toast(t(it.coins ? 'err_not_enough_coins' : 'err_not_enough_spoons'), 'bad'); audio.sfx('wrong'); return; }
    try {
      const r = await api.buy(id);
      setMe(r.me); audio.sfx('buy'); toast(`${L(it.name)} ✓`, 'good');
      const cat = it.cat; const slot = SLOT[cat];
      if (slot) set({ [slot.key]: id } as Partial<Skin>);
    } catch (e) { toastErr(e); }
  };
  const save = async () => {
    if (lockedEquipped.length) { toast(t('err_not_owned') + ': ' + lockedEquipped.map((id) => L(SHOP_BY_ID[id].name)).join(', '), 'bad'); return; }
    setBusy(true);
    try { setMe(await api.updateMe({ skin: draft })); audio.sfx('star'); toast(t('saved'), 'good'); runtime.menu?.cheer(me.id); onDone?.(); }
    catch (e) { toastErr(e); }
    setBusy(false);
  };
  const randomize = () => {
    const pickOwned = (cat: ShopCat) => { const l = SHOP.filter((s) => s.cat === cat && isOwned(s.id)); return l[Math.floor(Math.random() * l.length)]?.id; };
    const r = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
    setDraft((d) => ({
      ...d,
      hat: pickOwned('hat') ?? d.hat, hair: pickOwned('hair') ?? d.hair, face: pickOwned('face') ?? d.face, accessory: Math.random() < 0.5 ? 'acc_none' : pickOwned('acc') ?? d.accessory,
      outfit: pickOwned('outfit') ?? d.outfit, neck: Math.random() < 0.6 ? 'neck_none' : pickOwned('neck') ?? d.neck, back: Math.random() < 0.6 ? 'back_none' : pickOwned('back') ?? d.back,
      body: r(SKIN_TONES), hairColor: r(HAIR_COLORS), eyeColor: r(EYE_COLORS), outfitColor: r(FABRIC), hatColor: r(FABRIC), shoeColor: r(['#4a2f22', '#2b2340', '#e63946', '#ffffff', '#4da3ff']),
      shape: r(SKIN_OPTIONS.shape).id, mouth: r(SKIN_OPTIONS.mouth).id, brows: r(SKIN_OPTIONS.brows).id, nose: r(SKIN_OPTIONS.nose).id, pattern: r(SKIN_OPTIONS.pattern).id,
      size: Math.round((0.88 + Math.random() * 0.24) * 100) / 100, cheeks: Math.random() < 0.7, gloves: Math.random() < 0.3,
    }));
    audio.sfx('emote');
    runtime.menu?.cheer(me.id);
  };

  const shopGrid = (cat: ShopCat) => {
    const slot = SLOT[cat];
    const items = SHOP.filter((s) => s.cat === cat);
    return (
      <div className="item-grid">
        {items.map((it) => (
          <ItemTile key={it.id} base={draft} cat={cat} id={it.id} owned={isOwned(it.id)} selected={draft[slot.key] === it.id}
            onPick={() => set({ [slot.key]: it.id } as Partial<Skin>)} priceTag={price(it.id)} onBuy={() => buy(it.id)} />
        ))}
      </div>
    );
  };
  const hatHairBlock = draft.hat !== 'hat_none' && draft.hair !== 'hair_none' && (<>
    <h3>{t('hatHair')}</h3>
    {optionGrid('hatHair')}
  </>);
  function optionGrid(field: 'shape' | 'mouth' | 'brows' | 'nose' | 'pattern' | 'hatHair') { return (
    <div className="item-grid small">
      {SKIN_OPTIONS[field].map((o) => <OptionTile key={o.id} base={draft} field={field} value={o.id} label={L(o.name)} selected={draft[field] === o.id} onPick={() => set({ [field]: o.id } as Partial<Skin>)} />)}
    </div>
  ); }

  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'hats', label: t('hats'), icon: 'hat' }, { id: 'hair', label: t('hair'), icon: 'brush' }, { id: 'face', label: t('face'), icon: 'eye' },
    { id: 'body', label: t('body'), icon: 'user' }, { id: 'outfit', label: t('outfit'), icon: 'store' }, { id: 'extras', label: t('extras'), icon: 'sparkle' },
  ];

  return (
    <div className={'editor' + (compact ? ' compact' : '')}>
      <div className="ed-head">
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
      </div>
      <div className="ed-body" key={tab}>
        {tab === 'hats' && (<>
          <h3>{t('hatColor')}</h3>
          <Swatches colors={FABRIC} value={draft.hatColor} onChange={(c) => set({ hatColor: c })} />
          {hatHairBlock}
          <h3>{t('hats')} <small className="muted">({SHOP.filter((s) => s.cat === 'hat' && isOwned(s.id)).length}/{SHOP.filter((s) => s.cat === 'hat').length})</small></h3>
          {shopGrid('hat')}
        </>)}
        {tab === 'hair' && (<>
          <h3>{t('hairColor')}</h3>
          <Swatches colors={HAIR_COLORS} value={draft.hairColor} onChange={(c) => set({ hairColor: c })} />
          {hatHairBlock}
          <h3>{t('hairStyle')}</h3>
          {shopGrid('hair')}
        </>)}
        {tab === 'face' && (<>
          <h3>{t('eyes')}</h3>{shopGrid('face')}
          <h3>{t('eyeColor')}</h3><Swatches colors={EYE_COLORS} value={draft.eyeColor} onChange={(c) => set({ eyeColor: c })} />
          <h3>{t('mouth')}</h3>{optionGrid('mouth')}
          <h3>{t('brows')}</h3>{optionGrid('brows')}
          <h3>{t('nose')}</h3>{optionGrid('nose')}
          <Toggle label={t('cheeks')} value={draft.cheeks} onChange={(v) => set({ cheeks: v })} />
        </>)}
        {tab === 'body' && (<>
          <h3>{t('shape')}</h3>{optionGrid('shape')}
          <Slider label={t('size')} value={draft.size} min={0.85} max={1.15} step={0.01} onChange={(v) => set({ size: v })} fmt={(v) => Math.round(v * 100) + '%'} />
          <h3>{t('skinColor')}</h3><Swatches colors={SKIN_TONES} value={draft.body} onChange={(c) => set({ body: c })} />
          <Toggle label={t('gloves')} value={draft.gloves} onChange={(v) => set({ gloves: v })} />
          <h3>{t('shoes')}</h3><Swatches colors={['#4a2f22', '#2b2340', '#e63946', '#ffffff', '#4da3ff', '#ffc23d', '#2a9d8f', '#ff7aa8']} value={draft.shoeColor} onChange={(c) => set({ shoeColor: c })} />
        </>)}
        {tab === 'outfit' && (<>
          <h3>{t('outfitColor')}</h3><Swatches colors={FABRIC} value={draft.outfitColor} onChange={(c) => set({ outfitColor: c })} />
          <h3>{t('pattern')}</h3>
          <Segmented options={SKIN_OPTIONS.pattern.map((p) => ({ id: p.id, label: L(p.name) }))} value={draft.pattern} onChange={(v) => set({ pattern: v })} />
          <h3>{t('outfit')}</h3>{shopGrid('outfit')}
        </>)}
        {tab === 'extras' && (<>
          <h3>{t('faceAcc')}</h3>{shopGrid('acc')}
          <h3>{t('neck')}</h3>{shopGrid('neck')}
          <h3>{t('backAcc')}</h3>{shopGrid('back')}
        </>)}
      </div>
      <div className="ed-foot">
        <IconBtn icon="dice" title={t('randomize')} onClick={randomize} color="berry" />
        <IconBtn icon="refresh" title={t('reset')} onClick={() => setDraft(normalizeSkin(me.skin))} />
        <span className="grow muted small">{lockedEquipped.length ? <><Icon name="lock" size={14} /> {t('err_not_owned')}</> : dirty ? t('unsaved') : ''}</span>
        <Btn color="mint" icon="check" onClick={save} disabled={busy || !dirty}>{t('save')}</Btn>
      </div>
    </div>
  );
}

export function WardrobeScreen() {
  const me = useStore((s) => s.me)!;
  return (
    <div className="wardrobe">
      <header className="screen-head">
        <IconBtn icon="back" onClick={() => { audio.sfx('back'); back(); }} className="back-btn" />
        <h1 className="screen-title"><span>{t('wardrobe')}</span></h1>
        <div className="head-right"><Coins coins={me.coins} spoons={me.spoons} /></div>
      </header>
      <div className="wardrobe-panel panel pop"><CharacterEditor /></div>
      <div className="spin-hint"><Icon name="refresh" size={16} /> {t('spinHint')}</div>
    </div>
  );
}

export function EditorModal() {
  const me = useStore((s) => s.me)!;
  const close = () => store.set({ editor: false });
  return (
    <div className="editor-modal">
      <div className="editor-side panel pop">
        <div className="es-head"><h2 className="panel-title"><Icon name="brush" /> {t('editChef')}</h2><Coins coins={me.coins} spoons={me.spoons} /><IconBtn icon="close" onClick={close} /></div>
        <CharacterEditor onDone={close} compact />
      </div>
    </div>
  );
}
