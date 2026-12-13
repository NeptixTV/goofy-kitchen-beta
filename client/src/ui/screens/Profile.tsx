// Profile: your player card (what others see), detailed stats, card editor, privacy, achievements,
// account linking. Plus the player-card popup for other players, and the credits screen.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { ACHIEVEMENTS, BIO_MAX, CARD_COLORS, CREDITS, DEFAULT_CARD, LEVELS, TITLES, titleUnlocked, xpForLevel } from '../../../../shared/content';
import type { ChefRole, MeProfile, PlayStatus, PlayerCardInfo, Privacy, ProfileCard, PublicProfile } from '../../../../shared/types';
import { L, t } from '../../i18n';
import { api } from '../../net/api';
import { back, go, setMe, store, toast, toastErr, useStore } from '../../store';
import { Avatar, Btn, Icon, Modal, Panel, Screen, Tabs, Toggle, useChefIcon } from '../common';
import { StickerModal } from '../StickerModal';
import type { StickerData } from '../sticker';
import { AccountForms, GoogleButton, Logo } from './Auth';
export { titleName };

const ROLES: { id: ChefRole; icon: string }[] = [
  { id: 'all', icon: 'star' }, { id: 'chop', icon: 'knife' }, { id: 'cook', icon: 'pot' }, { id: 'wash', icon: 'drop' }, { id: 'serve', icon: 'bell' },
];
const STATUSES: PlayStatus[] = ['open', 'chill', 'pro', 'busy'];
const achName = (id: string) => { const a = ACHIEVEMENTS.find((x) => x.id === id); return a ? L(a.name) : ''; };
const titleName = (id: string) => { const x = TITLES.find((tt) => tt.id === id); return x ? L(x.name) : ''; };
const fmtPlay = (sec: number) => sec >= 3600 ? `${Math.floor(sec / 3600)} h ${Math.round((sec % 3600) / 60)} min` : `${Math.round(sec / 60)} min`;
const since = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

/** The player card: identical for your own profile, the popup of other players and the preview. */
export function PlayerCardView({ p, xp, children }: { p: PublicProfile & { createdAt?: number }; xp?: number; children?: ReactNode }) {
  const card: ProfileCard = { ...DEFAULT_CARD, ...(p.card ?? {}) };
  const role = ROLES.find((r) => r.id === card.role) ?? ROLES[0];
  const need = xpForLevel(p.level);
  return (
    <div className="pcard pop" style={{ '--cc': card.color } as CSSProperties}>
      <div className="pcard-top">
        <div className="pcard-av">
          <Avatar skin={p.skin} size={96} />
          <span className="pcard-lvl" title={t('level')}>{p.level}</span>
        </div>
        <div className="pcard-id">
          <b className="pcard-name">{p.username}</b>
          <span className="pcard-title">{titleName(card.title)}</span>
          {xp !== undefined && <span className="pcard-xp"><i style={{ width: `${Math.min(100, (xp / need) * 100)}%` }} /></span>}
        </div>
        {p.online !== undefined && <span className={'pcard-on' + (p.online ? ' on' : '')}><i />{p.online ? t('online') : t('offline')}</span>}
      </div>
      <div className="pcard-body">
        {card.bio && <p className="pcard-bio">{card.bio}</p>}
        <div className="pcard-tags">
          <span className={'ptag st-' + card.status}><i />{t('status_' + card.status)}</span>
          <span className="ptag"><Icon name={role.icon} size={16} />{t('role_' + role.id)}</span>
          {card.badge && <span className="ptag gold"><Icon name="trophy" size={16} />{achName(card.badge)}</span>}
          {p.guest && <span className="ptag">{t('guestBadge')}</span>}
        </div>
        <div className="pcard-foot">
          <span><Icon name="store" size={16} />{p.restaurantName}</span>
          {p.createdAt && <span><Icon name="clock" size={16} />{t('memberSince')} {since(p.createdAt)}</span>}
        </div>
        {children}
      </div>
    </div>
  );
}

type Tab = 'over' | 'card' | 'privacy' | 'ach' | 'account';

export function ProfileScreen() {
  const me = useStore((s) => s.me)!;
  const [tab, setTab] = useState<Tab>('over');
  const [sticker, setSticker] = useState(false);
  const head = useChefIcon(me.skin, 'head', true);
  const st = me.stats;
  const totalStars = Object.values(me.progress.levels).reduce((a, l) => a + l.stars, 0);
  const stickerData: StickerData = {
    name: me.username, level: me.level, title: titleName(me.card.title), color: me.card.color, avatar: head,
    headline: `${titleName(me.card.title)} · ${t('level')} ${me.level}`,
    big: { value: st.served.toLocaleString(), label: t('served') },
    stats: [
      { value: st.bestScore.toLocaleString(), label: t('best') },
      { value: (st.served + st.failed ? Math.round((st.served / (st.served + st.failed)) * 100) : 0) + '%', label: t('hitRate') },
      { value: `${totalStars}★`, label: t('starsLabel') },
    ],
  };
  return (
    <Screen title={t('profile')} onBack={() => back()} className="profile">
      <div className="profile-col">
        <PlayerCardView p={me} xp={me.xp}>
          <div className="pcard-actions">
            <Btn small icon="brush" color="mustard" onClick={() => store.set({ editor: true })}>{t('editChef')}</Btn>
            <Btn small icon="pen" onClick={() => setTab('card')}>{t('editCard')}</Btn>
            <Btn small icon="sparkle" color="berry" onClick={() => setSticker(true)}>{t('stickerBtn')}</Btn>
          </div>
        </PlayerCardView>
        {sticker && <StickerModal data={stickerData} fileName={`goofy-kitchen-${me.username}.png`} onClose={() => setSticker(false)} />}
        <Panel className="pop profile-panel">
          <Tabs<Tab> tabs={[
            { id: 'over', label: t('overview'), icon: 'chart' },
            { id: 'card', label: t('playerCard'), icon: 'user' },
            { id: 'privacy', label: t('privacy'), icon: 'lock' },
            { id: 'ach', label: `${t('achievements')} ${me.progress.achievements.length}/${ACHIEVEMENTS.length}`, icon: 'trophy' },
            { id: 'account', label: t('account'), icon: 'mail' },
          ]} value={tab} onChange={setTab} />
          <div className="profile-body" key={tab}>
            {tab === 'over' && <Overview me={me} />}
            {tab === 'card' && <CardEditor me={me} />}
            {tab === 'privacy' && <PrivacyTab me={me} />}
            {tab === 'ach' && <Achievements have={me.progress.achievements} />}
            {tab === 'account' && <AccountTab me={me} />}
          </div>
        </Panel>
      </div>
    </Screen>
  );
}

function Overview({ me }: { me: MeProfile }) {
  const st = me.stats;
  const lv = Object.values(me.progress.levels);
  const stars = lv.reduce((a, l) => a + l.stars, 0), maxStars = LEVELS.length * 3;
  const hit = st.served + st.failed > 0 ? Math.round((st.served / (st.served + st.failed)) * 100) : 0;
  const perGame = st.games ? (st.served / st.games).toFixed(1) : '0';
  const tiles: [string, string, string | number, string][] = [
    ['play', t('gamesPlayed'), st.games, 'sky'], ['users', t('multiplayer'), st.mpGames, 'berry'],
    ['bell', t('served'), st.served, 'mint'], ['close', t('failed'), st.failed, 'tomato'],
    ['fire', t('fires'), st.fires, 'tomato'], ['drop', t('extinguished'), st.extinguished, 'sky'],
    ['knife', t('chops'), st.chops, 'mustard'], ['bolt', t('thrownStat'), st.thrown, 'berry'],
    ['coin', t('coins'), st.coinsEarned.toLocaleString(), 'mustard'], ['clock', t('playTime'), fmtPlay(st.playTime), 'mint'],
  ];
  return (
    <div className="pov">
      <div className="pov-hero">
        <div className="pov-big">
          <div className="pov-ring" style={{ '--p': hit + '%' } as CSSProperties}><b>{hit}%</b></div>
          <span>{t('hitRate')}</span>
        </div>
        <div className="pov-big">
          <b className="pov-num">{st.bestScore.toLocaleString()}</b>
          <span>{t('best')}</span>
        </div>
        <div className="pov-big">
          <b className="pov-num">{perGame}</b>
          <span>{t('perGame')}</span>
        </div>
      </div>
      <div className="pov-stars">
        <Icon name="star" size={26} />
        <div><b>{stars}/{maxStars}</b><span className="pov-bar"><i style={{ width: `${(stars / maxStars) * 100}%` }} /></span></div>
        <em>{lv.filter((l) => l.stars > 0).length}/{LEVELS.length} {t('levelsDone')}</em>
      </div>
      <div className="pov-grid">
        {tiles.map(([ic, k, v, c]) => (
          <div key={k} className={'pov-tile pt-' + c}><Icon name={ic} size={20} /><b>{v}</b><span>{k}</span></div>
        ))}
      </div>
    </div>
  );
}

async function saveMe(patch: Parameters<typeof api.updateMe>[0]) {
  try { setMe(await api.updateMe(patch)); return true; } catch (e) { toastErr(e); return false; }
}

function CardEditor({ me }: { me: MeProfile }) {
  const card = me.card;
  const [name, setName] = useState(me.username);
  const [bio, setBio] = useState(card.bio);
  const set = (c: Partial<ProfileCard>) => {
    store.set({ me: { ...me, card: { ...card, ...c } } }); // instant feedback, server answer replaces it
    saveMe({ card: c });
  };
  const saveName = async () => {
    if (name.trim() === me.username) return;
    if (await saveMe({ username: name.trim() })) toast(t('saved'), 'good'); else setName(me.username);
  };
  const saveBio = async () => { if (bio.trim() !== card.bio) { if (!(await saveMe({ card: { bio } }))) setBio(card.bio); } };
  return (
    <div className="ced">
      <label className="field"><span className="field-label">{t('username')}</span>
        <input value={name} maxLength={16} onChange={(e) => setName(e.target.value)} onBlur={saveName} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} /></label>
      <label className="field"><span className="field-label">{t('bio')}<b className="ced-count">{bio.length}/{BIO_MAX}</b></span>
        <textarea value={bio} rows={2} maxLength={BIO_MAX} placeholder={t('bioPh')} onChange={(e) => setBio(e.target.value)} onBlur={saveBio} /></label>

      <div className="ced-sec"><h4>{t('statusLabel')}</h4>
        <div className="chips">{STATUSES.map((s) => (
          <button key={s} className={'chipbtn st-' + s + (card.status === s ? ' on' : '')} onClick={() => set({ status: s })}><i className="st-dot" />{t('status_' + s)}</button>
        ))}</div></div>

      <div className="ced-sec"><h4>{t('roleLabel')}</h4>
        <div className="chips">{ROLES.map((r) => (
          <button key={r.id} className={'chipbtn' + (card.role === r.id ? ' on' : '')} onClick={() => set({ role: r.id })}><Icon name={r.icon} size={16} />{t('role_' + r.id)}</button>
        ))}</div></div>

      <div className="ced-sec"><h4>{t('titleLabel')}</h4>
        <div className="chips">{TITLES.map((tt) => {
          const ok = titleUnlocked(tt, me.level, me.progress.achievements);
          return (
            <button key={tt.id} disabled={!ok} className={'chipbtn' + (card.title === tt.id ? ' on' : '') + (ok ? '' : ' locked')} onClick={() => set({ title: tt.id })}
              title={ok ? '' : tt.level ? `${t('level')} ${tt.level}` : achName(tt.ach!)}>
              {!ok && <Icon name="lock" size={14} />}{L(tt.name)}{!ok && <em>{tt.level ? `Lv ${tt.level}` : '🏆'}</em>}
            </button>
          );
        })}</div></div>

      <div className="ced-sec"><h4>{t('badgeLabel')}</h4>
        <div className="chips">
          <button className={'chipbtn' + (card.badge === '' ? ' on' : '')} onClick={() => set({ badge: '' })}><Icon name="close" size={14} />{t('none')}</button>
          {me.progress.achievements.map((id) => (
            <button key={id} className={'chipbtn gold' + (card.badge === id ? ' on' : '')} onClick={() => set({ badge: id })}><Icon name="trophy" size={16} />{achName(id)}</button>
          ))}
          {me.progress.achievements.length === 0 && <span className="ced-hint"><Icon name="lock" size={14} />{t('badgeHint')}</span>}
        </div></div>

      <div className="ced-sec"><h4>{t('cardColor')}</h4>
        <div className="ced-colors">{CARD_COLORS.map((c) => (
          <button key={c} className={'ccol' + (card.color === c ? ' on' : '')} style={{ background: c }} onClick={() => set({ color: c })} aria-label={c} />
        ))}</div></div>
    </div>
  );
}

function PrivacyTab({ me }: { me: MeProfile }) {
  const p = me.privacy;
  const set = (x: Partial<Privacy>) => { store.set({ me: { ...me, privacy: { ...p, ...x } } }); saveMe({ privacy: x }); };
  const rows: [string, string, boolean, (v: boolean) => void][] = [
    ['eye', t('pvOnline'), p.showOnline, (v) => set({ showOnline: v })],
    ['chart', t('pvStats'), p.showStats, (v) => set({ showStats: v })],
    ['users', t('pvRequests'), p.requests, (v) => set({ requests: v })],
    ['mail', t('pvInvites'), p.invites !== 'none', (v) => set({ invites: v ? 'all' : 'none' })],
  ];
  return (
    <div className="pv">
      {rows.map(([ic, label, v, fn]) => (
        <div key={label} className={'pv-row' + (v ? ' on' : '')}><Icon name={ic} size={22} /><Toggle label={label} value={v} onChange={fn} /></div>
      ))}
      <Btn small icon="users" onClick={() => go('friends')}>{t('blockedList')}</Btn>
    </div>
  );
}

function Achievements({ have }: { have: string[] }) {
  return (
    <div className="ach-grid">
      {ACHIEVEMENTS.map((a) => {
        const on = have.includes(a.id);
        return (
          <div key={a.id} className={'ach' + (on ? ' on' : '')} title={L(a.desc)}>
            <Icon name={on ? 'trophy' : 'lock'} size={26} />
            <b>{L(a.name)}</b><small>{L(a.desc)}</small>
            <span className="ach-rew"><Icon name="coin" size={14} />{a.reward}</span>
          </div>
        );
      })}
    </div>
  );
}

function AccountTab({ me }: { me: MeProfile }) {
  const [err, setErr] = useState('');
  if (me.guest) {
    return (
      <div className="link-panel">
        <h4><Icon name="lock" size={18} /> {t('linkAccount')}</h4>
        <GoogleButton onError={setErr} />
        <AccountForms initial="register" linking />
        {err && <div className="form-err">{err}</div>}
      </div>
    );
  }
  return (
    <div className="acc">
      <div className="acc-row"><Icon name="mail" size={20} /><b>{me.email ?? '—'}</b></div>
      <div className="acc-row"><Icon name="globe" size={20} /><b>Google</b><span className={'chip ' + (me.google ? 'ready' : 'wait')}>{me.google ? t('gLinked') : t('gNotLinked')}</span></div>
      <div className="acc-row"><Icon name="clock" size={20} /><b>{t('memberSince')} {since(me.createdAt)}</b></div>
      <Btn small icon="gear" onClick={() => go('settings')}>{t('settings')}</Btn>
    </div>
  );
}

/** Popup with somebody else's player card (from friends list, search or lobby). */
export function PlayerCardModal({ id }: { id: string }) {
  const [p, setP] = useState<PlayerCardInfo | null>(null);
  const [gone, setGone] = useState(false);
  const close = () => store.set({ viewCard: null });
  const load = () => api.user(id).then(setP).catch(() => setGone(true));
  useEffect(() => { load(); }, [id]);
  const act = async (fn: () => Promise<unknown>, msg?: string) => { try { await fn(); if (msg) toast(msg, 'good'); store.set((s) => ({ friendPing: s.friendPing + 1 })); load(); } catch (e) { toastErr(e); } };
  return (
    <Modal onClose={close} className="pcard-modal">
      {gone && <p className="empty">{t('err_no_user')}</p>}
      {!p && !gone && <div className="pcard-loading"><Icon name="user" size={40} /></div>}
      {p && (
        <PlayerCardView p={p}>
          <div className="pcm-stats">
            <div><Icon name="star" size={18} /><b>{p.stars}</b><span>{t('starsLabel')}</span></div>
            <div><Icon name="trophy" size={18} /><b>{p.achievements.length}/{ACHIEVEMENTS.length}</b><span>{t('achievements')}</span></div>
            {p.stats ? (<>
              <div><Icon name="play" size={18} /><b>{p.stats.games}</b><span>{t('gamesPlayed')}</span></div>
              <div><Icon name="bell" size={18} /><b>{p.stats.served}</b><span>{t('served')}</span></div>
              <div><Icon name="crown" size={18} /><b>{p.stats.bestScore.toLocaleString()}</b><span>{t('best')}</span></div>
              <div><Icon name="users" size={18} /><b>{p.stats.mpGames}</b><span>{t('multiplayer')}</span></div>
            </>) : <div className="pcm-hidden"><Icon name="lock" size={18} /><span>{t('statsHidden')}</span></div>}
          </div>
          {!p.self && (
            <div className="pcard-actions">
              {p.friend ? <span className="chip ready"><Icon name="check" size={14} /> {t('friends')}</span>
                : p.incoming ? <Btn small color="mint" icon="check" onClick={() => act(() => api.respond(p.id, true), t('friendAdded'))}>{t('accept')}</Btn>
                : p.pending ? <span className="chip wait">{t('pending')}</span>
                : !p.guest && <Btn small color="mint" icon="plus" onClick={() => act(() => api.request(p.id), t('requestSent'))}>{t('addFriend')}</Btn>}
              <Btn small icon="block" onClick={() => act(() => api.block(p.id)).then(close)}>{t('block')}</Btn>
            </div>
          )}
        </PlayerCardView>
      )}
    </Modal>
  );
}

export function CreditsScreen() {
  return (
    <Screen title={t('credits')} onBack={() => back()} className="credits">
      <Panel className="pop credits-panel">
        <Logo small />
        <p>{t('creditsText')}</p>
        <ul className="credit-list">
          {CREDITS.map((c) => <li key={c.what}><b>{c.what}</b> — {c.author} · <a href={c.url} target="_blank" rel="noreferrer noopener">Sketchfab</a> · CC BY 4.0</li>)}
        </ul>
        <p className="muted small">Fonts: Fredoka & Nunito (SIL Open Font License) · three.js (MIT) · React (MIT) · Socket.IO (MIT)</p>
        <p className="muted small">{t('version')} 1.0.0 Beta · © Goofy Studio</p>
      </Panel>
    </Screen>
  );
}
