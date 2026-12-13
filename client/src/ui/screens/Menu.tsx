// Main menu over the live 3D kitchen.
import { UPGRADES, xpForLevel } from '../../../../shared/content';
import { installApp, useInstallable } from '../../pwa';
import { t } from '../../i18n';
import { go, store, useStore } from '../../store';
import { Avatar, Btn, Coins, Icon } from '../common';
import { Logo } from './Auth';

export function PlayerCard({ compact }: { compact?: boolean }) {
  const me = useStore((s) => s.me)!;
  const need = xpForLevel(me.level);
  return (
    <button className={'player-card panel' + (compact ? ' compact' : '')} onClick={() => go('profile')}>
      <Avatar skin={me.skin} size={compact ? 46 : 64} />
      <div className="pc-info">
        <div className="pc-name">{me.username}{me.guest && <em className="badge">{t('guestBadge')}</em>}</div>
        <div className="pc-rest">{me.restaurantName}</div>
        <div className="xpbar"><b>{t('level')} {me.level}</b><span><i style={{ width: `${Math.min(100, (me.xp / need) * 100)}%` }} /></span></div>
      </div>
    </button>
  );
}

export function MenuScreen() {
  const me = useStore((s) => s.me)!;
  const reqs = useStore((s) => s.friendPing);
  const installable = useInstallable();
  void reqs;
  const tiles = [
    { id: 'story', icon: 'map', title: t('story'), sub: t('storySub'), color: 'tomato' },
    { id: 'mp', icon: 'users', title: t('multiplayer'), sub: t('multiplayerSub'), color: 'sky' },
    { id: 'fun', icon: 'sparkle', title: t('fun'), sub: t('funSub'), color: 'berry' },
  ] as const;
  const small = [
    { id: 'restaurant', icon: 'store', label: t('restaurant') },
    { id: 'wardrobe', icon: 'hat', label: t('wardrobe') },
    { id: 'friends', icon: 'users', label: t('friends') },
    { id: 'profile', icon: 'user', label: t('profile') },
    { id: 'settings', icon: 'gear', label: t('settings') },
  ] as const;
  // how many restaurant upgrades you can afford right now
  const affordable = UPGRADES.filter((u) => { const l = me.progress.upgrades[u.id] ?? 0; return l < u.costs.length && u.costs[l] <= me.coins; }).length;
  return (
    <div className="main-menu">
      <div className="mm-top">
        <PlayerCard />
        <div className="mm-tr">
          {installable && <button className="mm-install" onClick={() => installApp()} title={t('installApp')}><Icon name="plus" size={20} /><span>{t('installApp')}</span></button>}
          <Coins coins={me.coins} spoons={me.spoons} />
          <button className="mm-gear" onClick={() => go('settings')} title={t('settings')} aria-label={t('settings')}><Icon name="gear" size={28} /></button>
        </div>
      </div>
      <div className="mm-left">
        <Logo small />
        <nav className="mm-tiles">
          {tiles.map((x, i) => (
            <button key={x.id} className={`mm-tile c-${x.color}`} style={{ animationDelay: `${0.08 + i * 0.08}s` }} onClick={() => go(x.id)}>
              <span className="mm-ico"><Icon name={x.icon} size={34} /></span>
              <span className="mm-txt"><b>{x.title}</b><small>{x.sub}</small></span>
              <Icon name="play" size={22} className="mm-go" />
            </button>
          ))}
        </nav>
        <button className="mm-rest pop" style={{ animationDelay: '0.32s' }} onClick={() => go('restaurant')}>
          <span className="mm-rest-ico"><Icon name="store" size={30} /></span>
          <span className="mm-rest-txt"><b>{me.restaurantName}</b><small>{t('restSub')}</small></span>
          {affordable > 0 ? <em className="mm-badge">{t('upgradeReady')}</em> : <Icon name="play" size={20} className="mm-go" />}
        </button>
        <div className="mm-small">
          {small.map((x, i) => (
            <Btn key={x.id} icon={x.icon} onClick={() => go(x.id)} className={'pop mm-b-' + x.id} style={{ animationDelay: `${0.35 + i * 0.05}s` }}>
              {x.label}{x.id === 'restaurant' && affordable > 0 && <em className="mm-dot">{affordable}</em>}
            </Btn>
          ))}
        </div>
        {me.guest && (
          <div className="guest-note panel pop" style={{ animationDelay: '0.6s' }}>
            <Icon name="info" size={20} /><span>{t('guestNote')}</span>
            <Btn small color="mint" onClick={() => go('profile')}>{t('register')}</Btn>
          </div>
        )}
      </div>
      <button className="mm-credits" onClick={() => go('credits')}>Goofy Studio · {t('credits')}</button>
      <button className="mm-chef-hint" onClick={() => { store.set({ editor: true }); }}><Icon name="brush" size={16} />{t('editChef')}</button>
    </div>
  );
}
