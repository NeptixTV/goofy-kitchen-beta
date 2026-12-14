// Online: lobby browser / create / join by code, and the lobby itself.
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { CRAZY_MODS, FUN_VARIANTS, LEVELS, PLAYER_COLORS, levelUnlocked } from '../../../../shared/content';
import type { LobbyInfo, LobbySettings } from '../../../../shared/types';
import { audio } from '../../audio';
import { L, t } from '../../i18n';
import { api, type FriendEntry } from '../../net/api';
import { emitAck, getSocket } from '../../net/socket';
import { back, go, store, toast, useStore } from '../../store';
import { runtime } from '../../game/flow';
import { Avatar, Btn, Icon, IconBtn, Panel, Screen, Segmented, Toggle } from '../common';
import { VARIANT_ICON } from './Fun';

const errToast = (code?: string) => toast(t('err_' + (code ?? 'unknown')), 'bad');

export function MultiplayerScreen() {
  const online = useStore((s) => s.online);
  const lobby = useStore((s) => s.lobby);
  const [list, setList] = useState<(LobbyInfo & { host: string })[]>([]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [isPublic, setPublic] = useState(true);
  const [max, setMax] = useState(4);
  const refresh = async () => { try { setList(await emitAck('lobby:list')); } catch { /* offline */ } };
  useEffect(() => { refresh(); const id = setInterval(refresh, 5000); return () => clearInterval(id); }, [online]);
  useEffect(() => { if (lobby) go('lobby'); }, [lobby?.code]);
  const create = async () => {
    setBusy(true);
    try { const r = await emitAck('lobby:create', { public: isPublic, maxPlayers: max }); if (!r.ok) errToast(r.error); else audio.sfx('join'); } catch { errToast('network'); }
    setBusy(false);
  };
  const join = async (c: string) => {
    const cc = c.trim().toUpperCase();
    if (cc.length < 4) return;
    setBusy(true);
    try { const r = await emitAck('lobby:join', { code: cc }); if (!r.ok) errToast(r.error); else audio.sfx('join'); } catch { errToast('network'); }
    setBusy(false);
  };
  return (
    <Screen title={t('multiplayer')} onBack={() => back()} className="mp">
      {!online && <div className="banner warn"><Icon name="globe" />{t('connecting')}</div>}
      <div className="mp-grid">
        <Panel className="pop" title={<><Icon name="plus" /> {t('createLobby')}</>}>
          <Segmented options={[{ id: 'pub', label: t('public') }, { id: 'priv', label: t('private') }]} value={isPublic ? 'pub' : 'priv'} onChange={(v) => setPublic(v === 'pub')} />
          <Segmented label={t('maxPlayers')} options={[{ id: '2', label: '2' }, { id: '3', label: '3' }, { id: '4', label: '4' }]} value={String(max) as '2'} onChange={(v) => setMax(Number(v))} />
          <Btn color="tomato" big wide icon="plus" onClick={create} disabled={busy || !online}>{t('createLobby')}</Btn>
        </Panel>
        <Panel className="pop" style={{ animationDelay: '.06s' }} title={<><Icon name="door" /> {t('joinLobby')}</>}>
          <form className="code-form" onSubmit={(e) => { e.preventDefault(); join(code); }}>
            <input className="code-input" value={code} maxLength={5} placeholder="ABC12" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} aria-label={t('lobbyCode')} />
            <Btn type="submit" color="sky" icon="play" disabled={busy || code.length < 5 || !online}>{t('joinLobby')}</Btn>
          </form>
          <p className="muted small"><Icon name="qr" size={16} /> {t('lanHint')}</p>
        </Panel>
        <Panel className="lobby-list pop" style={{ animationDelay: '.12s' }} title={<><Icon name="globe" /> {t('publicLobbies')} <IconBtn icon="refresh" onClick={refresh} title={t('refresh')} className="tiny" /></>}>
          {list.length === 0 && <p className="muted empty">{t('noLobbies')}</p>}
          {list.map((l) => (
            <div key={l.code} className="lobby-row">
              <div className="lr-avatars">{l.players.slice(0, 4).map((p) => <Avatar key={p.id} skin={p.skin} size={36} ring={PLAYER_COLORS[p.slot % 4]} />)}</div>
              <div className="lr-info"><b>{l.settings.name}</b><small>{l.settings.mode === 'story' ? L(LEVELS.find((x) => x.id === l.settings.levelId)?.name) : L(FUN_VARIANTS.find((f) => f.id === l.settings.funVariant)?.name)} · {l.players.length}/{l.settings.maxPlayers}</small></div>
              <Btn small color="mint" onClick={() => join(l.code)}>{t('joinLobby')}</Btn>
            </div>
          ))}
        </Panel>
      </div>
    </Screen>
  );
}

function joinUrl(code: string) {
  const cfg = store.get().config;
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  const base = local && cfg?.lanUrl ? cfg.lanUrl : location.origin;
  return `${base}/?join=${code}`;
}

export function LobbyScreen() {
  const lobby = useStore((s) => s.lobby);
  const me = useStore((s) => s.me)!;
  const chat = useStore((s) => s.chat);
  const [qr, setQr] = useState('');
  const [msg, setMsg] = useState('');
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [showInvite, setShowInvite] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);
  const prevPlayers = useRef<string[]>([]);
  const prevReady = useRef<Record<string, boolean>>({});

  useEffect(() => { if (!lobby) go('mp'); }, [lobby]);
  useEffect(() => { if (lobby) QRCode.toDataURL(joinUrl(lobby.code), { margin: 1, width: 220, color: { dark: '#2b2340', light: '#fffdf7' } }).then(setQr).catch(() => {}); }, [lobby?.code]);
  useEffect(() => { chatRef.current?.scrollTo(0, 1e6); }, [chat.length]);
  useEffect(() => {
    if (!lobby) return;
    const ids = lobby.players.map((p) => p.id);
    if (prevPlayers.current.length && ids.length > prevPlayers.current.length) audio.sfx('join');
    if (prevPlayers.current.length && ids.length < prevPlayers.current.length) audio.sfx('leave');
    prevPlayers.current = ids;
    for (const p of lobby.players) { if (p.ready && !prevReady.current[p.id]) runtime.menu?.cheer(p.id); prevReady.current[p.id] = p.ready; }
  }, [lobby]);
  useEffect(() => { if (chat.length) audio.sfx('chat'); }, [chat.length]);
  useEffect(() => { if (showInvite) api.friends().then((f) => setFriends(f.friends)).catch(() => {}); }, [showInvite]);

  if (!lobby) return null;
  const isHost = lobby.hostId === me.id;
  const mine = lobby.players.find((p) => p.id === me.id);
  const s = lobby.settings;
  const set = (patch: Partial<LobbySettings>) => emitAck('lobby:settings', patch).then((r) => { if (!r.ok) errToast(r.error); });
  const leave = async () => { await emitAck('lobby:leave').catch(() => {}); store.set({ lobby: null, chat: [] }); go('mp'); };
  const start = async () => { const r = await emitAck('lobby:start').catch(() => ({ ok: false, error: 'network' })); if (!r.ok) errToast(r.error); };
  const send = (e: React.FormEvent) => { e.preventDefault(); if (!msg.trim()) return; getSocket().emit('lobby:chat', { text: msg }); setMsg(''); };
  const allReady = lobby.players.every((p) => p.id === lobby.hostId || p.ready || !p.connected);
  const progress = me.progress.levels;

  return (
    <Screen title={s.name} tag={`${lobby.players.length}/${s.maxPlayers}`} onBack={leave} className="lobby"
      right={<Btn icon="door" color="paper" onClick={leave}>{t('leave')}</Btn>}>
      <div className="lobby-grid">
        <div className="lobby-left">
          <Panel className="pop players-panel" title={<><Icon name="users" /> {t('players')}</>}>
            {lobby.players.map((p) => (
              <div key={p.id} className={'lp-row' + (p.connected ? '' : ' off')} style={{ '--pc': PLAYER_COLORS[p.slot % 4] } as React.CSSProperties}>
                <button className="fr-click" onClick={() => p.id === me.id ? go('profile') : store.set({ viewCard: p.id })} title={t('playerCard')}><Avatar skin={p.id === me.id ? me.skin : p.skin} size={44} ring={PLAYER_COLORS[p.slot % 4]} /></button>
                <div className="lp-name fr-click" onClick={() => p.id === me.id ? go('profile') : store.set({ viewCard: p.id })}><b>{p.name}{p.id === me.id && <em> ({t('you')})</em>}</b><small>{t('level')} {p.level}</small></div>
                {p.id === lobby.hostId ? <span className="chip host"><Icon name="crown" size={16} />{t('host')}</span>
                  : <span className={'chip ' + (p.ready ? 'ready' : 'wait')}>{p.ready ? t('readyBtn') : t('notReady')}</span>}
                {isHost && p.id !== me.id && <IconBtn icon="close" className="tiny danger" title={t('kick')} onClick={() => emitAck('lobby:kick', { userId: p.id })} />}
              </div>
            ))}
            {Array.from({ length: s.maxPlayers - lobby.players.length }, (_, i) => <div key={'e' + i} className="lp-row empty"><span className="avatar empty" /><span className="muted">{t('waitingPlayers')}</span></div>)}
            <div className="row">
              <Btn icon="brush" color="mustard" onClick={() => store.set({ editor: true })}>{t('editChef')}</Btn>
              <Btn icon="mail" onClick={() => setShowInvite((v) => !v)}>{t('invite')}</Btn>
            </div>
            {showInvite && (
              <div className="invite-list">
                {friends.length === 0 && <p className="muted small">{t('noFriends')}</p>}
                {friends.map((f) => (
                  <div key={f.id} className="lobby-row small">
                    <Avatar skin={f.skin} size={30} /><span className="grow">{f.username} <i className={'dot ' + (f.online ? 'on' : '')} /></span>
                    <Btn small disabled={!f.online || lobby.players.some((p) => p.id === f.id)} onClick={async () => { const r = await emitAck('lobby:invite', { userId: f.id }); if (r.ok) toast(t('requestSent'), 'good'); else errToast(r.error); }}>{t('invite')}</Btn>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        <div className="lobby-right">
          <Panel className="pop code-panel" style={{ animationDelay: '.05s' }}>
            <div className="code-box">
              <span className="muted small">{t('lobbyCode')}</span>
              <b className="big-code">{lobby.code}</b>
              <Btn small icon="copy" onClick={() => { navigator.clipboard?.writeText(joinUrl(lobby.code)).then(() => toast(t('copied'), 'good')).catch(() => toast(joinUrl(lobby.code))); }}>{t('copyLink')}</Btn>
            </div>
            {qr && <img className="qr" src={qr} alt={t('scanToJoin')} title={t('scanToJoin')} />}
          </Panel>

          <Panel className="pop settings-panel" style={{ animationDelay: '.1s' }} title={<><Icon name="gear" /> {t('mode')}{!isHost && <small className="muted"> · {t('onlyHost')}</small>}</>}>
            <fieldset disabled={!isHost || lobby.state !== 'lobby'}>
              <Segmented options={[{ id: 'story', label: t('story') }, { id: 'fun', label: t('fun') }]} value={s.mode} onChange={(m) => set({ mode: m })} />
              {s.mode === 'story' ? (
                <select className="select" value={s.levelId} onChange={(e) => set({ levelId: e.target.value })}>
                  {LEVELS.map((l, i) => <option key={l.id} value={l.id} disabled={isHost && !levelUnlocked(progress, i)}>{t('chapter')} {l.chapter} · {L(l.name)}{l.boss ? ' 👑' : ''}</option>)}
                </select>
              ) : (
                <div className="mini-variants">
                  {FUN_VARIANTS.map((v) => (
                    <button key={v.id} className={'mv' + (s.funVariant === v.id ? ' on' : '')} onClick={() => set({ funVariant: v.id })} title={L(v.desc)}>
                      <Icon name={VARIANT_ICON[v.icon] ?? 'sparkle'} size={20} /><span>{L(v.name)}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="mods compact">
                {CRAZY_MODS.map((m) => (
                  <button key={m.id} className={'mod' + (s.mods.includes(m.id) ? ' on' : '')} onClick={() => set({ mods: s.mods.includes(m.id) ? s.mods.filter((x) => x !== m.id) : [...s.mods, m.id] })}>
                    <span className="check">{s.mods.includes(m.id) && <Icon name="check" size={14} />}</span>{L(m.name)}
                  </button>
                ))}
              </div>
              <div className="row">
                <Toggle label={t('public')} value={s.public} onChange={(v) => set({ public: v })} />
                <Segmented options={[{ id: '2', label: '2' }, { id: '3', label: '3' }, { id: '4', label: '4' }]} value={String(s.maxPlayers) as '2'} onChange={(v) => set({ maxPlayers: Number(v) })} />
              </div>
            </fieldset>
          </Panel>

          <Panel className="pop chat-panel" style={{ animationDelay: '.15s' }} title={<><Icon name="chat" /> {t('chat')}</>}>
            <div className="chat-log" ref={chatRef}>
              {chat.map((m, i) => <div key={i} className={'chat-msg' + (m.from === me.id ? ' mine' : '')}><b>{m.name}</b> {m.text}</div>)}
            </div>
            <form className="chat-form" onSubmit={send}>
              <input value={msg} maxLength={120} onChange={(e) => setMsg(e.target.value)} placeholder={t('say')} />
              <IconBtn icon="send" color="sky" />
            </form>
          </Panel>
        </div>
      </div>

      <div className="lobby-actions">
        {lobby.state === 'results' ? (
          isHost ? <Btn big color="mint" icon="refresh" onClick={() => getSocket().emit('lobby:back')}>{t('backToLobby')}</Btn> : <span className="pill">{t('waitingHost')}</span>
        ) : isHost ? (
          <Btn big color="tomato" icon="play" onClick={start} disabled={!allReady}>{allReady ? t('startGame') : t('err_not_ready')}</Btn>
        ) : (
          <Btn big color={mine?.ready ? 'mint' : 'mustard'} icon={mine?.ready ? 'check' : 'play'} onClick={() => getSocket().emit('lobby:ready', { ready: !mine?.ready })}>{mine?.ready ? t('readyBtn') : t('ready')}</Btn>
        )}
      </div>
    </Screen>
  );
}
