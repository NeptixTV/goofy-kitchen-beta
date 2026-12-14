// In-game: loading screen, HUD, touch controls, pause menu and results.
import { useEffect, useRef, useState } from 'react';
import { ACHIEVEMENTS, CHAOS, LEVELS, LOADING_TIPS, PLAYER_COLORS, RECIPES, SHOP_BY_ID, levelUnlocked, starsFor } from '../../../../shared/content';
import type { Ing, LevelDef, Order } from '../../../../shared/types';
import { ingIcon } from '../../three/icons';
import { audio } from '../../audio';
import { retryLocal, runtime, startGame, takeGame, type GameRequest } from '../../game/flow';
import { GameSession, type EndResult, type HudState } from '../../game/session';
import type { TutId, TutView } from '../../game/tutorial';
import { L, fmtTime, t } from '../../i18n';
import { api, type Rewards } from '../../net/api';
import { keyLabel, touchEnabled, type KeyAction } from '../../settings';
import { go, setMe, store, toast, useStore } from '../../store';
import { Btn, Icon, IconBtn, Modal, RecipeImg, Stars, useChefIcon } from '../common';
import { StickerModal } from '../StickerModal';
import type { StickerData } from '../sticker';
import { titleName } from './Profile';
import { SettingsBody } from './Settings';

export function GameScreen() {
  const me = useStore((s) => s.me)!;
  const settings = useStore((s) => s.settings);
  const lobby = useStore((s) => s.lobby);
  const [req] = useState<GameRequest | null>(() => takeGame());
  const [session, setSession] = useState<GameSession | null>(null);
  const [load, setLoad] = useState(0);
  const [tip] = useState(() => Math.floor(Math.random() * LOADING_TIPS.length));
  const [hud, setHud] = useState<HudState | null>(null);
  const [paused, setPaused] = useState(false);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [result, setResult] = useState<{ end: EndResult; rewards: Rewards | null; pending: boolean } | null>(null);
  const sRef = useRef<GameSession | null>(null);

  // ---------------------------------------------------------- create session
  useEffect(() => {
    if (!req) { go(lobby ? 'lobby' : 'menu'); return; }
    audio.music('loading');
    let raf = 0; let p = 0;
    const tick = () => { p = Math.min(0.92, p + 0.025); setLoad(p); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    const timer = setTimeout(() => {
      const engine = runtime.engine!;
      const s = new GameSession({
        engine, overlay: runtime.overlay!, settings: store.get().settings, level: req.level, meId: me.id,
        deco: me.progress.deco, theme: me.progress.theme,
        online: req.kind === 'online' ? { players: req.players, mods: req.mods, seed: req.seed, snapshot: req.snapshot, resume: req.resume } : undefined,
        local: req.kind === 'local' ? { name: me.username, skin: me.skin, mods: req.mods, upgrades: me.progress.upgrades } : undefined,
        onEnd: (end) => onEnd(end),
        onPause: () => togglePause(),
      });
      sRef.current = s;
      if (import.meta.env.DEV) (window as any).__goofySession = s; // test hook, dev builds only
      setSession(s);
      cancelAnimationFrame(raf);
      setLoad(1);
      setTimeout(() => { s.begin(); setLoad(2); }, 450);
    }, 350);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, []);
  useEffect(() => () => { sRef.current?.dispose(); if (runtime.menu) runtime.engine?.setView(runtime.menu); }, []);
  useEffect(() => session?.onHud(setHud), [session]);
  useEffect(() => { session?.applySettings(settings); }, [settings, session]);
  // kicked / lobby closed during an online game
  useEffect(() => { if (req?.kind === 'online' && !lobby && session) { session.dispose(); sRef.current = null; go('mp'); } }, [lobby]);

  const togglePause = () => {
    const s = sRef.current; if (!s || s.phase === 'ended') return;
    setPaused((p) => { s.setPaused(!p); audio.sfx(p ? 'click' : 'open'); if (p) { setShowSettings(false); setConfirmQuit(false); } return !p; });
  };

  const onEnd = async (end: EndResult) => {
    audio.music('results');
    if (end.online) {
      const r = end.rewards as { rewards: Rewards; me: any } | undefined;
      if (r?.me) setMe(r.me);
      setResult({ end, rewards: r?.rewards ?? null, pending: false });
      celebrate(r?.rewards ?? null);
      return;
    }
    setResult({ end, rewards: null, pending: true });
    const s = end.snapshot;
    try {
      const res = await api.result({
        levelId: end.level.id, mode: req?.kind === 'local' ? req.mode : 'fun', score: s.score, players: 1, duration: Math.max(10, s.time),
        served: s.stats.served, failed: s.stats.failed, fires: s.stats.fires, extinguished: s.stats.extinguished, chops: s.stats.chops,
        thrown: s.stats.thrown, bumps: s.stats.bumps, bestCombo: s.stats.bestCombo, burnt: s.stats.burnt,
      });
      setMe(res.me);
      setResult({ end, rewards: res.rewards, pending: false });
      celebrate(res.rewards);
    } catch {
      setResult({ end, rewards: null, pending: false });
      toast(t('err_network'), 'bad');
    }
  };
  const celebrate = (r: Rewards | null) => {
    if (!r) return;
    for (let i = 0; i < r.stars; i++) setTimeout(() => audio.sfx('star', 1, 1 + i * 0.12), 500 + i * 380);
    if (r.levelUps) setTimeout(() => { audio.sfx('levelup'); toast(`${t('levelUp')} ${t('level')} ${r.level}`, 'gold', '⬆'); }, 1800);
    r.achievements.forEach((a, i) => setTimeout(() => toast(`${t('achievement')}: ${L(ACHIEVEMENTS.find((x) => x.id === a)?.name)}`, 'gold', '🏆'), 2400 + i * 900));
  };

  const quit = () => {
    sRef.current?.quit(); sRef.current = null;
    if (req?.kind === 'online') { store.set({ lobby: null, chat: [] }); go('mp'); } else go(req?.kind === 'local' && req.mode === 'story' ? 'story' : 'fun');
  };
  const retry = () => { if (retryLocal()) { sRef.current?.dispose(); sRef.current = null; store.set((s) => ({ gameId: s.gameId + 1 })); } };

  const isTouch = touchEnabled(settings);

  return (
    <div className={'game' + (isTouch ? ' touch' : '') + (settings.leftHanded ? ' lefty' : '')}>
      {load < 2 && req && <LoadingScreen level={req.level} p={Math.min(1, load)} tip={tip} />}
      {hud && load >= 2 && !result && <Hud hud={hud} level={req!.level} onPause={togglePause} online={req!.kind === 'online'} meId={me.id} session={session} />}
      {hud && load >= 2 && !result && isTouch && session && <TouchControls session={session} held={hud.held} />}
      {paused && !result && (
        <Modal onClose={togglePause} className="pause" title={<><Icon name="pad" /> {t('pause')}</>}>
          {showSettings ? <SettingsBody inGame /> : (
            <div className="pause-menu">
              <Btn big color="mint" icon="play" onClick={togglePause}>{t('resume')}</Btn>
              {req?.kind === 'local' && <Btn icon="refresh" onClick={retry}>{t('retry')}</Btn>}
              <Btn icon="gear" onClick={() => setShowSettings(true)}>{t('settings')}</Btn>
              <Btn icon="bug" onClick={() => store.set({ feedback: { level: req?.level.id } })}>{t('feedbackTitle')}</Btn>
              {confirmQuit ? (
                <div className="confirm"><p>{t('quitConfirm')}</p><div className="row"><Btn color="tomato" icon="door" onClick={quit}>{t('quit')}</Btn><Btn onClick={() => setConfirmQuit(false)}>{t('cancel')}</Btn></div></div>
              ) : <Btn icon="door" color="paper" onClick={() => setConfirmQuit(true)}>{t('quit')}</Btn>}
              {req?.kind === 'online' && <p className="muted small">{t('multiplayer')}: {t('pause')} ≠ Stop</p>}
            </div>
          )}
          {showSettings && <div className="modal-actions"><Btn icon="back" onClick={() => setShowSettings(false)}>{t('back')}</Btn></div>}
        </Modal>
      )}
      {result && <Results result={result} req={req!} onRetry={retry} onQuit={quit} meId={me.id} />}
    </div>
  );
}

function LoadingScreen({ level, p, tip }: { level: LevelDef; p: number; tip: number }) {
  return (
    <div className="loading-screen">
      <div className="ls-card panel pop">
        <div className="ls-pot"><span /><span /><span /><Icon name="pot" size={64} /></div>
        <h2>{L(level.name)}</h2>
        <div className="ls-recipes">{level.recipes.slice(0, 5).map((r) => <RecipeImg key={r} id={r} size={58} />)}</div>
        <div className="ls-bar"><i style={{ width: `${p * 100}%` }} /></div>
        <p className="ls-tip"><b>{t('tip')}:</b> {L(LOADING_TIPS[tip])}</p>
      </div>
    </div>
  );
}

function OrderCard({ o, i, compact }: { o: Order; i: number; compact?: boolean }) {
  const rid = o.courses ? o.courses[o.course ?? 0] : o.recipe;
  const frac = Math.max(0, o.time / o.total);
  const col = frac > 0.5 ? '#2ec4a0' : frac > 0.25 ? '#ffc23d' : '#ff5a3c';
  const r = RECIPES[rid];
  // phones: a small round ticket with a countdown ring – the guest's bubble shows the details
  if (compact) return (
    <div className={'order compact' + (frac < 0.25 ? ' urgent' : '')} style={{ animationDelay: `${i * 0.05}s` }}>
      <span className="oc-in"><RecipeImg id={rid} size={40} /></span>
      <span className="oc-bar"><i style={{ width: `${frac * 100}%`, background: col }} /></span>
      {o.courses && <b className="oc-course">{(o.course ?? 0) + 1}/{o.courses.length}</b>}
    </div>
  );
  return (
    <div className={'order' + (frac < 0.25 ? ' urgent' : '')} style={{ animationDelay: `${i * 0.05}s` }}>
      <RecipeImg id={rid} size={62} />
      <div className="o-name">{L(r?.name)}</div>
      {o.courses && <div className="o-courses">{o.courses.map((_, k) => <i key={k} className={k < (o.course ?? 0) ? 'done' : k === (o.course ?? 0) ? 'cur' : ''} />)}</div>}
      <div className="o-parts">{r?.parts.map((p, k) => <PartImg key={k} part={p} />)}</div>
      <div className="o-bar"><i style={{ width: `${frac * 100}%`, background: col }} /></div>
    </div>
  );
}
function PartImg({ part }: { part: string }) {
  const [tt, st] = part.split(':');
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let live = true; ingIcon({ t: tt, s: st as Ing['s'] }, (u) => live && setUrl(u)); return () => { live = false; }; }, [part]);
  return <span className={'part s-' + st} title={part}>{url ? <img src={url} alt="" draggable={false} /> : null}</span>;
}

const TUT_ICON: Record<TutId, string> = { move: 'pad', grab: 'hat', board: 'knife', chop: 'knife', cook: 'pot', stir: 'spoon', serve: 'bell', extras: 'bolt', done: 'trophy' };
const TOUCH_GESTURE: Partial<Record<TutId, string>> = { move: 'tutTouchMove', chop: 'tutTouchChop', stir: 'tutTouchStir', serve: 'tutTouchThrow', extras: 'tutTouchThrow' };

/** Guided first shift: the current step with a pictogram, the keys to press and what to do. */
function TutorialCard({ tut, session, touch, kc }: { tut: TutView; session: GameSession; touch: boolean; kc: (a: KeyAction) => string }) {
  const keyCap = (k: TutView['keys'][number]) => {
    if (k === 'move') return <span key={k} className="tut-wasd"><kbd className="w">W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span>;
    if (k === 'mouse') return <span key={k} className="tut-key"><span className="tut-mouse"><i /></span><em>{t('tutMouse')}</em></span>;
    return <span key={k} className="tut-key"><kbd className={kc(k).length > 3 ? 'mouse' : ''}>{kc(k)}</kbd><em>{t('k_' + k)}</em></span>;
  };
  return (
    <div className={'tut-card' + (tut.flash > 0.3 ? ' flash' : '')} key={tut.id}>
      <div className="tut-step">
        <div className="tut-dots">{Array.from({ length: tut.total }, (_, i) => <i key={i} className={i + 1 < tut.n ? 'done' : i + 1 === tut.n ? 'cur' : ''} />)}</div>
        <button className="tut-skip" onClick={() => session.tutorialSkip()}>{t('tutSkip')}</button>
      </div>
      <div className="tut-body">
        <div className="tut-ico"><Icon name={TUT_ICON[tut.id]} size={44} />{tut.targets.length > 0 && <span className="tut-down" />}</div>
        <div className="tut-text">
          <b>{t('tut_' + tut.id)}</b>
          <p>{t('tut_' + tut.id + '_d')}</p>
        </div>
      </div>
      {tut.id !== 'done' && (
        <div className="tut-keys">
          {touch ? (TOUCH_GESTURE[tut.id] ? <span className="tut-gesture">{t(TOUCH_GESTURE[tut.id]!)}</span> : <span className="tut-gesture">{t('tutTouchTap')}</span>) : tut.keys.map(keyCap)}
          {tut.manual && <Btn color="mint" icon="play" onClick={() => session.tutorialNext()}>{t('tutNext')}</Btn>}
        </div>
      )}
    </div>
  );
}

function Hud({ hud, level, onPause, online, meId, session }: { hud: HudState; level: LevelDef; onPause: () => void; online: boolean; meId: string; session?: GameSession | null }) {
  const keys = useStore((s) => s.settings.keys);
  const touch = useStore((s) => touchEnabled(s.settings));
  const taken = hud.orders.filter((o) => o.taken);
  const low = hud.timeLeft >= 0 && hud.timeLeft <= 30;
  const chaos = hud.chaos ? CHAOS[hud.chaos.id] : null;
  const kc = (a: KeyAction) => keyLabel(keys[a]?.[0] ?? '');
  const goal = level.goal === 'fires';
  return (
    <div className="hud">
      <div className="hud-orders">
        {taken.map((o, i) => <OrderCard key={o.id} o={o} i={i} compact={touch} />)}
        {hud.queue > 0 && <div className="order queue"><Icon name="users" size={touch ? 22 : 28} /><b>{hud.queue}</b>{!touch && <small>{t('hintTake')}</small>}</div>}
      </div>
      <div className={'hud-timer' + (low ? ' low' : '')}><Icon name="clock" size={22} /><b>{fmtTime(hud.timeLeft)}</b></div>
      <div className="hud-score">
        <span className="score"><Icon name={goal ? 'fire' : 'coin'} size={26} /><b key={hud.score}>{hud.score}</b></span>
        {hud.combo >= 2 && <span className="combo" key={hud.combo}>×{Math.min(4, 1 + Math.floor(hud.combo / 2) * 0.5).toFixed(1)} {t('combo')}</span>}
        <IconBtn icon="pad" onClick={onPause} title={t('pause')} className="pause-btn" />
      </div>
      {online && (
        <div className="hud-players">
          {hud.players.map((p) => <span key={p.id} className={'hp' + (p.connected ? '' : ' off') + (p.id === meId ? ' me' : '')} style={{ background: PLAYER_COLORS[p.slot % 4] }}>{p.name}</span>)}
        </div>
      )}
      {!hud.connected && <div className="banner warn hud-conn"><Icon name="globe" />{t('disconnected')}</div>}
      {chaos && <div className="chaos-banner" key={hud.chaos!.id}><b>{L(chaos.name)}</b><small>{L(chaos.desc)}</small><i style={{ width: `${(hud.chaos!.time / hud.chaos!.total) * 100}%` }} /></div>}
      {hud.phase === 'countdown' && <div className="countdown" key={Math.ceil(hud.countdown)}>{Math.ceil(hud.countdown) > 0 ? Math.ceil(hud.countdown) : t('go')}</div>}
      {hud.phase === 'ended' && <div className="countdown end">{t('timeUp')}</div>}
      {hud.mg && (
        <div className={'mg-panel' + (hud.mg.done ? ' done' : '')}>
          <div className="mg-ico">{hud.mg.kind === 'chop' ? <Icon name="knife" size={34} /> : hud.mg.kind === 'wash' ? <span className="mg-sponge" /> : <Icon name="spoon" size={34} />}</div>
          <div className="mg-text">
            <b>{hud.mg.done ? '✓' : hud.mg.kind === 'chop' ? t('mgChop') : hud.mg.kind === 'wash' ? t('mgWash') : t('mgStir')}{hud.mg.kind === 'wash' && hud.mg.left > 1 && <em className="mg-left">×{hud.mg.left}</em>}</b>
            <div className="mg-bar"><span>{hud.mg.kind === 'chop' ? <Icon name="knife" size={14} /> : <Icon name="fire" size={14} />}</span><i style={{ width: `${Math.round(hud.mg.p * 100)}%` }} /></div>
            {hud.mg.kind === 'stir' && <div className={'mg-bar stir' + (hud.mg.st < 0.25 ? ' low' : '')}><span><Icon name="spoon" size={14} /></span><i style={{ width: `${Math.round(hud.mg.st * 100)}%` }} /></div>}
            {!touch && <small><kbd>{kc('action')}</kbd> {t('mgKeys')} · <kbd>{kc('interact')}</kbd> {t('mgLeave')}</small>}
            {touch && <small>{t('mgLeave')}</small>}
          </div>
        </div>
      )}
      {hud.tut && session && <TutorialCard tut={hud.tut} session={session} touch={touch} kc={kc} />}
      {!touch && hud.hint.length > 0 && !hud.tut && (
        <div className="hud-hints">
          {hud.hint.map((h, i) => <span key={i} className="hint"><kbd>{kc(h.key as KeyAction)}</kbd>{h.text}</span>)}
          <span className="hint dim"><kbd>{kc('dash')}</kbd>{t('btnDash')}</span>
        </div>
      )}
    </div>
  );
}

function TouchControls({ session, held }: { session: GameSession; held: string | null }) {
  const [joy, setJoy] = useState<{ active: boolean; ox: number; oy: number; x: number; y: number }>({ active: false, ox: 0, oy: 0, x: 0, y: 0 });
  const size = useStore((s) => s.settings.joystickSize);
  useEffect(() => { session.input.onJoystick = (j) => setJoy({ ...j }); return () => { session.input.onJoystick = undefined; }; }, [session]);
  const r = 52 * size;
  const dx = joy.x - joy.ox, dy = joy.y - joy.oy, l = Math.hypot(dx, dy) || 1, k = Math.min(1, r / l);
  const press = (fn: () => void) => (e: React.PointerEvent) => { e.preventDefault(); e.stopPropagation(); fn(); };
  return (
    <div className="touch-ui">
      {joy.active ? (
        <div className="joy" style={{ left: joy.ox, top: joy.oy, width: r * 2.4, height: r * 2.4 }}>
          <i style={{ transform: `translate(${dx * k}px, ${dy * k}px)` }} />
        </div>
      ) : <div className="joy-hint" style={{ width: r * 2.4, height: r * 2.4 }}><i /></div>}
      <div className="tbtns">
        <button className={'tb grab' + (held ? ' holding' : '')} onPointerDown={press(() => session.input.press('interact'))}><Icon name="hand" size={40} /><span>{held ? t('btnPut') : t('btnGrab')}</span></button>
        <button className="tb act" onPointerDown={press(() => session.input.setHoldAction(true))} onPointerUp={press(() => session.input.setHoldAction(false))} onPointerCancel={() => session.input.setHoldAction(false)} onPointerLeave={() => session.input.setHoldAction(false)}>
          <Icon name={held === 'ext' ? 'drop' : 'knife'} size={34} /><span>{held === 'ext' ? t('hintSpray') : t('btnAct')}</span></button>
        <button className="tb throw" disabled={held !== 'ing' && held !== 'plate'} onPointerDown={press(() => session.input.setThrowHeld(true))} onPointerUp={press(() => session.input.setThrowHeld(false))} onPointerCancel={() => session.input.setThrowHeld(false)}><Icon name="throwArc" size={28} /><span>{t('btnThrow')}</span></button>
        <button className="tb dash" onPointerDown={press(() => session.input.press('dash'))}><Icon name="run" size={28} /><span>{t('btnDash')}</span></button>
      </div>
    </div>
  );
}

/** Every delivered dish is rated 1–3 stars; shows the average and how many dishes got each rating. */
function DishRatings({ rated }: { rated: [number, number, number] }) {
  const n = rated[0] + rated[1] + rated[2];
  const avg = n ? (rated[0] + rated[1] * 2 + rated[2] * 3) / n : 0;
  if (n === 0) return null;
  const face = avg >= 2.5 ? '😋' : avg >= 1.7 ? '🙂' : '🤮';
  return (
    <div className="r-dishes">
      <div className="r-avg">
        <span className="r-face">{face}</span>
        <div><b>{avg.toFixed(1)}</b><Stars n={Math.round(avg)} size={26} /></div>
        <span className="r-avg-label">{t('dishRatings')}</span>
      </div>
      <div className="r-dist">
        {[3, 2, 1].map((k) => (
          <div key={k} className={'r-row s' + k}>
            <span className="r-st">{'★'.repeat(k)}<i>{'★'.repeat(3 - k)}</i></span>
            <span className="r-track"><i style={{ width: `${(rated[k - 1] / n) * 100}%`, animationDelay: `${0.4 + (3 - k) * 0.15}s` }} /></span>
            <b>{rated[k - 1]}×</b>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Counts a number up from 0 over ~1.2 s (the score on the results screen). */
function useCountUp(target: number) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0; const t0 = performance.now();
    const tick = () => { const k = Math.min(1, (performance.now() - t0) / 1200); setV(Math.round(target * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}

function Results({ result, req, onRetry, onQuit, meId }: { result: { end: EndResult; rewards: Rewards | null; pending: boolean }; req: GameRequest; onRetry: () => void; onQuit: () => void; meId: string }) {
  const me = useStore((s) => s.me)!;
  const lobby = useStore((s) => s.lobby);
  const { end, rewards } = result;
  const s = end.snapshot;
  const story = end.level.chapter > 0;
  const stars = rewards?.stars ?? (story ? starsFor(end.level, s.score, end.players) : 0);
  const idx = LEVELS.findIndex((l) => l.id === end.level.id);
  const next = story && idx >= 0 ? LEVELS[idx + 1] : undefined;
  const nextOpen = next && levelUnlocked(me.progress.levels, idx + 1);
  const stat = (icon: string, label: string, v: number | string, color: string, i: number) => (
    <div className={'r-stat c-' + color} style={{ animationDelay: `${0.25 + i * 0.07}s` }}><Icon name={icon} size={22} /><b>{v}</b><span>{label}</span></div>
  );
  const goal = end.level.goal === 'fires';
  const shown = useCountUp(s.score);
  void meId;
  const [sticker, setSticker] = useState(false);
  const head = useChefIcon(me.skin, 'head', true);
  const rated = s.stats.rated ?? [0, 0, 0];
  const nRated = rated[0] + rated[1] + rated[2];
  const stickerData: StickerData = {
    name: me.username, level: me.level, title: titleName(me.card.title), color: me.card.color, avatar: head,
    headline: L(end.level.name), stars: story ? stars : undefined,
    big: { value: s.score.toLocaleString(), label: goal ? t('extinguished') : t('points') },
    stats: [
      { value: String(s.stats.served), label: t('served') },
      { value: 'x' + s.stats.bestCombo, label: t('combo') },
      nRated ? { value: ((rated[0] + rated[1] * 2 + rated[2] * 3) / nRated).toFixed(1) + '★', label: t('dishRatings') } : { value: String(s.stats.tips), label: t('tips') },
    ],
  };
  return (
    <div className="results-back">
      <div className="results panel pop">
        <div className="r-ribbon"><span>{t('results')}</span></div>
        <h2 className="r-level">{L(end.level.name)}</h2>
        {story && <Stars n={stars} size={58} anim />}
        <div className="r-score"><Icon name={goal ? 'fire' : 'coin'} size={38} /><b>{shown}</b>{rewards?.newBest && <span className="chip gold r-best">{t('newBest')}</span>}</div>
        <div className="r-stats">
          {stat('check', t('served'), s.stats.served, 'mint', 0)}
          {stat('close', t('failed'), s.stats.failed, 'tomato', 1)}
          {stat('fire', t('fires'), s.stats.fires, 'mustard', 2)}
          {stat('sparkle', t('combo'), s.stats.bestCombo, 'berry', 3)}
          {stat('coin', t('tips'), s.stats.tips, 'sky', 4)}
        </div>
        {!goal && <DishRatings rated={s.stats.rated ?? [0, 0, 0]} />}
        {result.pending && <div className="r-pending"><span /><span /><span /></div>}
        {rewards && (
          <div className="r-rewards">
            <div className="row center">
              <span className="pill coin"><Icon name="coin" size={20} />+{rewards.coins}</span>
              <span className="pill xp">+{rewards.xp} {t('xp')}</span>
              {rewards.spoons > 0 && <span className="pill spoon"><Icon name="spoon" size={20} />+{rewards.spoons}</span>}
              {rewards.levelUps > 0 && <span className="pill gold">{t('levelUp')} → {rewards.level}</span>}
            </div>
            {rewards.unlocked.length > 0 && <div className="r-unlocks"><b>{t('unlocked')}:</b> {rewards.unlocked.map((u) => L(SHOP_BY_ID[u]?.name) || L(RECIPES[u.replace('recipe_', '')]?.name) || u).join(', ')}</div>}
          </div>
        )}
        <button className="r-sticker" onClick={() => setSticker(true)}><Icon name="sparkle" size={20} />{t('stickerBtn')}</button>
        {sticker && <StickerModal data={stickerData} fileName={`goofy-kitchen-${end.level.id}.png`} onClose={() => setSticker(false)} />}
        <div className="modal-actions">
          {req.kind === 'local' ? (<>
            <Btn icon={req.mode === 'story' ? 'map' : 'back'} onClick={onQuit}>{req.mode === 'story' ? t('story') : t('fun')}</Btn>
            <Btn icon="refresh" color="mustard" onClick={onRetry}>{t('retry')}</Btn>
            {next && nextOpen && <Btn icon="play" color="tomato" onClick={() => startGame({ kind: 'local', level: { ...next }, mods: {}, modIds: [], mode: 'story' })}>{t('next')}</Btn>}
          </>) : (
            <Btn big color="mint" icon="users" onClick={() => go(lobby ? 'lobby' : 'mp')}>{t('backToLobby')}</Btn>
          )}
        </div>
      </div>
    </div>
  );
}
