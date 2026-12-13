// Restaurant: name, level, upgrades, decoration slots, interior themes, shop.
import { useEffect, useState } from 'react';
import { SHOP, SHOP_BY_ID, UPGRADES, restaurantLevel } from '../../../../shared/content';
import { audio } from '../../audio';
import { L, t } from '../../i18n';
import { api } from '../../net/api';
import { back, setMe, toast, toastErr, useStore } from '../../store';
import { objectIcon } from '../../three/icons';
import { buildDeco } from '../../three/kitchen';
import { THEMES, themeFor } from '../../three/materials';
import { Btn, Coins, Icon, Panel, Screen, Tabs } from '../common';

function DecoImg({ id }: { id: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let live = true; objectIcon('deco:' + id, () => buildDeco(id, themeFor('bistro')), (u) => live && setUrl(u)); return () => { live = false; }; }, [id]);
  return url ? <img src={url} alt="" className="deco-img" draggable={false} /> : <i className="it-ph" />;
}

export function RestaurantScreen() {
  const me = useStore((s) => s.me)!;
  const [tab, setTab] = useState<'upgrades' | 'deco' | 'themes'>('upgrades');
  const [name, setName] = useState(me.restaurantName);
  const [slot, setSlot] = useState<number | null>(null);
  const owned = new Set(me.progress.owned);
  const stars = Object.values(me.progress.levels).reduce((a, b) => a + b.stars, 0);
  const rl = restaurantLevel(stars, me.progress.upgrades, me.progress.deco.filter(Boolean).length);

  const saveName = async () => {
    if (name.trim() === me.restaurantName) return;
    try { setMe(await api.updateMe({ restaurantName: name })); toast(t('saved'), 'good'); } catch (e) { toastErr(e); setName(me.restaurantName); }
  };
  const buy = async (id: string) => {
    try { const r = await api.buy(id); setMe(r.me); audio.sfx('buy'); toast(`${L(SHOP_BY_ID[id].name)} ✓`, 'good'); return true; } catch (e) { toastErr(e); audio.sfx('wrong'); return false; }
  };
  const upgrade = async (id: string) => {
    try { setMe((await api.upgrade(id)).me); audio.sfx('levelup'); } catch (e) { toastErr(e); audio.sfx('wrong'); }
  };
  const setDeco = async (i: number, id: string | null) => {
    const deco = [...me.progress.deco]; deco[i] = id;
    try { setMe(await api.updateMe({ deco })); audio.sfx('place'); } catch (e) { toastErr(e); }
    setSlot(null);
  };
  const setTheme = async (id: string) => {
    try { setMe(await api.updateMe({ theme: id })); audio.sfx('star'); } catch (e) { toastErr(e); }
  };

  return (
    <Screen title={t('restaurant')} onBack={() => back()} right={<Coins coins={me.coins} spoons={me.spoons} />} className="restaurant">
      <div className="rest-grid">
        <Panel className="pop rest-card">
          <label className="field"><span className="field-label">{t('restaurantName')}</span>
            <input value={name} maxLength={28} onChange={(e) => setName(e.target.value)} onBlur={saveName} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
          </label>
          <div className="rest-level"><span className="rl-badge">{rl}</span><div><b>{t('restaurantLevel')}</b><small>{stars} <Icon name="star" size={14} /> · {Object.values(me.progress.upgrades).reduce((a, b) => a + b, 0)} {t('upgrades')}</small></div></div>
          <Tabs tabs={[{ id: 'upgrades', label: t('upgrades'), icon: 'bolt' }, { id: 'deco', label: t('decoration'), icon: 'sparkle' }, { id: 'themes', label: t('themes'), icon: 'brush' }]} value={tab} onChange={setTab} />
        </Panel>
        <Panel className="pop rest-main" key={tab}>
          {tab === 'upgrades' && (
            <div className="upgrades">
              {UPGRADES.map((u) => {
                const lvl = me.progress.upgrades[u.id] ?? 0;
                const max = lvl >= u.costs.length;
                const cost = u.costs[lvl];
                return (
                  <div key={u.id} className="upgrade">
                    <div className="up-info"><b>{L(u.name)}</b><small>{L(u.desc)}</small>
                      <div className="pips">{u.costs.map((_, i) => <i key={i} className={i < lvl ? 'on' : ''} />)}</div>
                    </div>
                    {max ? <span className="chip ready">{t('maxed')}</span> : <Btn color="mustard" icon="coin" disabled={me.coins < cost} onClick={() => upgrade(u.id)}>{cost}</Btn>}
                  </div>
                );
              })}
            </div>
          )}
          {tab === 'deco' && (<>
            <div className="deco-slots">
              {me.progress.deco.map((d, i) => (
                <button key={i} className={'deco-slot' + (slot === i ? ' on' : '')} onClick={() => setSlot(slot === i ? null : i)}>
                  {d ? <DecoImg id={d} /> : <Icon name="plus" size={26} />}
                  <small>{d ? L(SHOP_BY_ID[d]?.name) : `${t('slot')} ${i + 1}`}</small>
                </button>
              ))}
            </div>
            <div className="item-grid">
              {SHOP.filter((s) => s.cat === 'deco').map((s) => {
                const has = owned.has(s.id);
                return (
                  <div key={s.id} className={'item-tile' + (has ? '' : ' locked')}>
                    <button className="it-pick" onClick={async () => {
                      if (!has) { if (s.coins || s.spoons) await buy(s.id); return; }
                      if (slot != null) setDeco(slot, s.id);
                      else { const free = me.progress.deco.indexOf(null); if (free >= 0) setDeco(free, s.id); else toast(t('slot') + '?', 'info'); }
                    }}>
                      <DecoImg id={s.id} /><span className="it-name">{L(s.name)}</span>
                    </button>
                    {!has && (s.coins || s.spoons ? <span className="it-price static">{s.coins ?? s.spoons + '🥄'}</span> : <span className="it-lock"><Icon name="lock" size={14} />{t('bossReward')}</span>)}
                  </div>
                );
              })}
            </div>
            {slot != null && me.progress.deco[slot] && <Btn icon="trash" onClick={() => setDeco(slot, null)}>{t('remove')}</Btn>}
          </>)}
          {tab === 'themes' && (
            <div className="themes">
              {SHOP.filter((s) => s.cat === 'theme').map((s) => {
                const th = THEMES[s.id.replace('theme_', '')];
                const has = owned.has(s.id) || s.free;
                const active = me.progress.theme === s.id;
                return (
                  <button key={s.id} className={'theme-card' + (active ? ' on' : '') + (has ? '' : ' locked')} onClick={async () => { if (!has) { if (await buy(s.id)) setTheme(s.id); } else setTheme(s.id); }}>
                    <span className="theme-swatch" style={{ background: `linear-gradient(135deg, ${th.floorA} 0 25%, ${th.floorB} 25% 50%, ${th.counterFront} 50% 75%, ${th.accent} 75%)` }} />
                    <b>{L(s.name)}</b>
                    {active ? <span className="chip ready"><Icon name="check" size={14} /></span> : !has && <span className="chip">{s.coins ? <><Icon name="coin" size={14} />{s.coins}</> : <><Icon name="spoon" size={14} />{s.spoons}</>}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </Panel>
      </div>
    </Screen>
  );
}
