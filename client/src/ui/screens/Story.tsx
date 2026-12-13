// Story map: three chapters with levels and bosses, level preview and start.
import { useState } from 'react';
import { LEVELS, RECIPES, levelUnlocked } from '../../../../shared/content';
import type { LevelDef } from '../../../../shared/types';
import { startGame } from '../../game/flow';
import { TUT_LEVEL, resetTutorial } from '../../game/tutorial';
import { L, fmtTime, t } from '../../i18n';
import { back, useStore } from '../../store';
import { Btn, Coins, Icon, Modal, RecipeImg, Screen, Stars } from '../common';

const CHAPTERS = [
  { n: 1, title: 'ch1', color: 'tomato' },
  { n: 2, title: 'ch2', color: 'mustard' },
  { n: 3, title: 'ch3', color: 'berry' },
] as const;

export function LevelIntro({ level, onClose, onStart, starsHave, best }: { level: LevelDef; onClose: () => void; onStart: () => void; starsHave?: number; best?: number }) {
  const goalTxt = level.goal === 'fires' ? (t('extinguished') + '!') : level.boss ? t('boss') : t('score');
  return (
    <Modal onClose={onClose} className="level-intro" title={<>{level.boss && <Icon name="crown" size={26} />} {L(level.name)}</>}>
      <p className="lead">{L(level.desc)}</p>
      <div className="li-grid">
        <div>
          <h3>{t('recipesHere')}</h3>
          <div className="recipe-row">
            {level.recipes.map((r) => <div key={r} className="recipe-card"><RecipeImg id={r} size={72} /><span>{L(RECIPES[r]?.name)}</span></div>)}
            {level.courses?.flat().filter((r, i, a) => a.indexOf(r) === i && !level.recipes.includes(r)).map((r) => <div key={r} className="recipe-card"><RecipeImg id={r} size={72} /><span>{L(RECIPES[r]?.name)}</span></div>)}
          </div>
        </div>
        <div className="li-facts">
          <div className="fact"><Icon name="clock" /><span>{t('duration')}</span><b>{level.duration ? fmtTime(level.duration) : '∞'}</b></div>
          <div className="fact"><Icon name="trophy" /><span>{t('goal')}</span><b>{goalTxt}</b></div>
          <div className="fact stars3">{level.stars.map((s, i) => <span key={i}><Stars n={i + 1} max={i + 1} size={16} /> {s < 1e8 ? s : '—'}</span>)}</div>
          {best != null && best > 0 && <div className="fact"><Icon name="star" /><span>{t('best')}</span><b>{best}</b> <Stars n={starsHave ?? 0} size={16} /></div>}
          {level.rewards && <div className="fact"><Icon name="coin" /><span>{t('rewards')}</span><b>+{level.rewards.coins ?? 0}{level.rewards.spoons ? ` · ${level.rewards.spoons}🥄` : ''}</b></div>}
        </div>
      </div>
      {level.tip && <div className="tipbox"><Icon name="info" size={20} /><span>{L(level.tip)}</span></div>}
      <div className="modal-actions"><Btn color="tomato" big icon="play" onClick={onStart}>{t('start')}</Btn></div>
    </Modal>
  );
}

export function StoryScreen() {
  const me = useStore((s) => s.me)!;
  const [sel, setSel] = useState<LevelDef | null>(null);
  const prog = me.progress.levels;
  const totalStars = Object.values(prog).reduce((a, b) => a + b.stars, 0);
  return (
    <Screen title={t('story')} tag={me.restaurantName} onBack={() => back()} right={<><span className="pill star"><Icon name="star" size={18} />{totalStars}/{LEVELS.length * 3}</span><Coins coins={me.coins} spoons={me.spoons} /></>} className="story">
      <button className="tut-banner panel pop" onClick={() => { resetTutorial(); startGame({ kind: 'local', level: { ...LEVELS.find((l) => l.id === TUT_LEVEL)! }, mods: {}, modIds: [], mode: 'story' }); }}>
        <span className="tb-ico"><Icon name="info" size={30} /></span>
        <span><b>{t('tutorial')}</b><small>{t('tutorialSub')}</small></span>
        <Icon name="play" size={22} />
      </button>
      <div className="chapters">
        {CHAPTERS.map((ch, ci) => {
          const levels = LEVELS.map((l, i) => ({ l, i })).filter((x) => x.l.chapter === ch.n);
          return (
            <section key={ch.n} className={`chapter panel c-${ch.color} pop`} style={{ animationDelay: `${ci * 0.1}s` }}>
              <header><span className="ch-num">{t('chapter')} {ch.n}</span><h2>{t(ch.title)}</h2></header>
              <div className="path">
                {levels.map(({ l, i }, k) => {
                  const unlocked = levelUnlocked(prog, i);
                  const st = prog[l.id]?.stars ?? 0;
                  return (
                    <button key={l.id} className={'node' + (l.boss ? ' boss' : '') + (unlocked ? '' : ' locked') + (st ? ' done' : '')} disabled={!unlocked}
                      style={{ animationDelay: `${ci * 0.1 + k * 0.06}s` }} onClick={() => setSel(l)} title={unlocked ? L(l.name) : t('needStars')}>
                      <span className="node-disc">{unlocked ? (l.boss ? <Icon name="crown" size={30} /> : <b>{k + 1}</b>) : <Icon name="lock" size={24} />}</span>
                      <span className="node-name">{L(l.name)}</span>
                      {unlocked && <Stars n={st} size={16} />}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      {sel && (
        <LevelIntro level={sel} onClose={() => setSel(null)} starsHave={prog[sel.id]?.stars} best={prog[sel.id]?.best}
          onStart={() => { const lv = sel; setSel(null); startGame({ kind: 'local', level: { ...lv }, mods: {}, modIds: [], mode: 'story' }); }} />
      )}
    </Screen>
  );
}
