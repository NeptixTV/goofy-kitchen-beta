// Root component: boot sequence, screen router, global overlays (toasts, invites, editor) and
// keeping the 3D background / music / settings in sync with the current screen.
import { useEffect, useState } from 'react';
import { LOADING_TIPS } from '../../../shared/content';
import { audio } from '../audio';
import { runtime } from '../game/flow';
import { L, t } from '../i18n';
import { api, token } from '../net/api';
import { emitAck } from '../net/socket';
import { connectSocket, go, refreshMe, store, toast, useStore, type Screen } from '../store';
import { loadAssets } from '../three/assets';
import { MenuScene } from '../three/menuScene';
import { Btn, Icon } from './common';
import { AuthScreen } from './screens/Auth';
import { MenuScreen } from './screens/Menu';
import { StoryScreen } from './screens/Story';
import { FunScreen } from './screens/Fun';
import { MultiplayerScreen, LobbyScreen } from './screens/Multiplayer';
import { WardrobeScreen, EditorModal } from './screens/Wardrobe';
import { RestaurantScreen } from './screens/Restaurant';
import { FriendsScreen } from './screens/Friends';
import { SettingsScreen } from './screens/Settings';
import { ProfileScreen, CreditsScreen, PlayerCardModal } from './screens/Profile';
import { GameScreen } from './screens/Game';
import { FeedbackModal } from './Feedback';

const MENU_MODE: Partial<Record<Screen, 'overview' | 'character' | 'lobby' | 'restaurant'>> = { wardrobe: 'character', lobby: 'lobby', profile: 'character', restaurant: 'restaurant' };

export function App() {
  const screen = useStore((s) => s.screen);
  const settings = useStore((s) => s.settings);
  const me = useStore((s) => s.me);
  const lobby = useStore((s) => s.lobby);
  const editor = useStore((s) => s.editor);
  const viewCard = useStore((s) => s.viewCard);
  const feedback = useStore((s) => s.feedback);
  const gameId = useStore((s) => s.gameId);
  const [boot, setBoot] = useState({ p: 0, tip: Math.floor(Math.random() * LOADING_TIPS.length) });

  // ---------------------------------------------------------- boot
  useEffect(() => {
    const bar = document.querySelector('#boot .boot-bar i') as HTMLElement | null;
    let p = 0;
    const setP = (v: number) => { p = Math.max(p, v); if (bar) bar.style.width = `${Math.round(p * 100)}%`; setBoot((b) => ({ ...b, p })); };
    (async () => {
      const cfgP = api.config().then((c) => store.set({ config: c })).catch(() => {});
      await loadAssets((v) => setP(v * 0.8));
      const s = store.get();
      runtime.menu = new MenuScene(s.me?.progress.theme ?? 'theme_bistro', s.me?.progress.deco ?? []);
      runtime.menu.attachPointer(runtime.engine!.canvas);
      runtime.engine!.setView(runtime.menu);
      setP(0.9);
      await cfgP;
      if (token) {
        await refreshMe();
        if (store.get().me) { connectSocket(); store.set({ screen: store.get().joinCode ? 'mp' : 'menu' }); }
        else store.set({ screen: 'auth' });
      } else store.set({ screen: 'auth' });
      setP(1);
      const el = document.getElementById('boot');
      if (el) { el.classList.add('gone'); setTimeout(() => el.remove(), 700); }
    })();
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, []);

  // ---------------------------------------------------------- settings -> engine / audio / fullscreen
  useEffect(() => {
    audio.setVolumes(settings);
    runtime.engine?.setQuality(settings.quality, settings.resScale);
    document.body.classList.toggle('show-fps', settings.showFps);
  }, [settings.quality, settings.resScale, settings.master, settings.music, settings.sfx, settings.mute, settings.showFps]);
  useEffect(() => {
    const want = settings.fullscreen;
    const isFs = !!document.fullscreenElement;
    if (want && !isFs) document.documentElement.requestFullscreen?.().catch(() => {});
    if (!want && isFs) document.exitFullscreen?.().catch(() => {});
  }, [settings.fullscreen]);

  // ---------------------------------------------------------- 3D background & music per screen
  useEffect(() => {
    const menu = runtime.menu;
    if (screen === 'game' || screen === 'boot') return;
    if (menu && runtime.engine && runtime.engine.view !== menu) runtime.engine.setView(menu);
    menu?.setMode(editor ? 'character' : MENU_MODE[screen] ?? 'overview');
    // in a lobby everybody sees the host's restaurant, otherwise your own
    const rest = screen === 'lobby' && lobby?.restaurant ? lobby.restaurant : me ? { name: me.restaurantName, theme: me.progress.theme, deco: me.progress.deco } : null;
    if (rest) menu?.setTheme(rest.theme, rest.deco, rest.name);
    audio.music(screen === 'auth' ? 'loading' : screen === 'lobby' ? 'fun' : 'menu');
  }, [screen, editor, me?.progress.theme, me?.progress.deco?.join(','), me?.restaurantName, lobby?.restaurant ? JSON.stringify(lobby.restaurant) : '']);

  // showcase: own chef (or lobby line-up)
  useEffect(() => {
    const menu = runtime.menu;
    if (!menu || !me) return;
    if (screen === 'lobby' && lobby && !editor) {
      menu.setShowcase(lobby.players.map((p) => ({ id: p.id, skin: p.id === me.id ? me.skin : p.skin, slot: p.slot })));
      menu.focusId = null;
    } else {
      menu.setShowcase([{ id: me.id, skin: me.skin }], editor ? me.id : undefined);
      menu.focusId = me.id;
    }
  }, [screen, lobby, me?.skin, editor]);

  // ---------------------------------------------------------- join via QR / link
  useEffect(() => {
    const code = store.get().joinCode;
    if (!me || !code || screen !== 'mp') return;
    store.set({ joinCode: null });
    history.replaceState(null, '', location.pathname);
    emitAck('lobby:join', { code }).then((r) => { if (!r.ok) toast(t('err_' + r.error), 'bad'); }).catch(() => toast(t('err_network'), 'bad'));
  }, [me?.id, screen]);

  const body = (() => {
    switch (screen) {
      case 'boot': return null;
      case 'auth': return <AuthScreen />;
      case 'menu': return <MenuScreen />;
      case 'story': return <StoryScreen />;
      case 'fun': return <FunScreen />;
      case 'mp': return <MultiplayerScreen />;
      case 'lobby': return <LobbyScreen />;
      case 'wardrobe': return <WardrobeScreen />;
      case 'restaurant': return <RestaurantScreen />;
      case 'friends': return <FriendsScreen />;
      case 'settings': return <SettingsScreen />;
      case 'profile': return <ProfileScreen />;
      case 'credits': return <CreditsScreen />;
      case 'game': return <GameScreen />;
    }
  })();

  return (
    <>
      <div className={'app s-' + screen + (editor ? ' editing' : '')} key={screen === 'game' ? 'game' + gameId : screen}>{body}</div>
      {editor && me && <EditorModal />}
      {viewCard && me && <PlayerCardModal id={viewCard} />}
      {feedback && me && <FeedbackModal level={feedback.level} />}
      <div className="rotate-hint"><div className="rh-phone"><Icon name="phone" size={64} /></div><b>{t('rotateTitle')}</b><span>{t('rotateSub')}</span></div>
      <Invites />
      <Toasts />
      <OfflineBadge />
      {screen === 'boot' && <div className="boot-tip">{t('tip')}: {L(LOADING_TIPS[boot.tip])}</div>}
      <Fps />
    </>
  );
}

function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="toasts">
      {toasts.map((x) => <div key={x.id} className={'toast t-' + x.kind}>{x.icon && <span className="toast-ico">{x.icon}</span>}{x.text}</div>)}
    </div>
  );
}

function Invites() {
  const invites = useStore((s) => s.invites);
  const screen = useStore((s) => s.screen);
  if (!invites.length || screen === 'game') return null;
  const inv = invites[invites.length - 1];
  const dismiss = () => store.set((s) => ({ invites: s.invites.filter((i) => i.id !== inv.id) }));
  return (
    <div className="invite-pop panel">
      <Icon name="mail" size={34} />
      <div><b>{inv.from}</b> {t('invitedYou')} <b>{inv.lobbyName}</b></div>
      <div className="row">
        <Btn color="mint" icon="check" onClick={async () => {
          dismiss();
          const r = await emitAck('lobby:join', { code: inv.code }).catch(() => ({ ok: false, error: 'network' }));
          if (!r.ok) toast(t('err_' + r.error), 'bad');
        }}>{t('accept')}</Btn>
        <Btn icon="close" onClick={dismiss}>{t('decline')}</Btn>
      </div>
    </div>
  );
}

function OfflineBadge() {
  const online = useStore((s) => s.online);
  const me = useStore((s) => s.me);
  const screen = useStore((s) => s.screen);
  if (!me || online || screen === 'auth' || screen === 'boot') return null;
  return <div className="offline-badge"><Icon name="globe" size={16} />{t('connecting')}</div>;
}

function Fps() {
  const [fps, setFps] = useState(0);
  const show = useStore((s) => s.settings.showFps);
  useEffect(() => { if (!show) return; const id = setInterval(() => setFps(Math.round(runtime.engine?.fps ?? 0)), 500); return () => clearInterval(id); }, [show]);
  return show ? <div className="fps">{fps} FPS</div> : null;
}
