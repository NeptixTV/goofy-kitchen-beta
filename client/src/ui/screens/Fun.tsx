// Fun mode: free cooking, time challenge, chaos round, random recipes, minigames + crazy conditions.
import { useState } from 'react';
import { CRAZY_MODS, FUN_VARIANTS, RECIPES } from '../../../../shared/content';
import type { ModifierSet } from '../../../../shared/types';
import { startGame } from '../../game/flow';
import { L, t } from '../../i18n';
import { back } from '../../store';
import { Btn, Icon, Panel, Screen } from '../common';

export const VARIANT_ICON: Record<string, string> = { pan: 'pot', clock: 'clock', fire: 'fire', dice: 'dice', knife: 'knife', throw: 'bolt', ext: 'fire' };

export function modsFrom(ids: string[]): Partial<ModifierSet> {
  const m: Partial<ModifierSet> = {};
  for (const id of ids) Object.assign(m, CRAZY_MODS.find((c) => c.id === id)?.mods);
  return m;
}

export function FunScreen() {
  const [variant, setVariant] = useState('chaos');
  const [mods, setMods] = useState<string[]>([]);
  const toggle = (id: string) => setMods((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  const play = () => {
    const v = FUN_VARIANTS.find((f) => f.id === variant)!;
    const recipes = Object.keys(RECIPES).filter((id) => !RECIPES[id].boss && !RECIPES[id].mini);
    const level = v.make(recipes, Math.random);
    startGame({ kind: 'local', level, mods: modsFrom(mods), modIds: mods, mode: 'fun', variant });
  };
  return (
    <Screen title={t('funTitle')} onBack={() => back()} className="fun">
      <div className="fun-grid">
        <div className="variants">
          {FUN_VARIANTS.map((v, i) => (
            <button key={v.id} className={'variant panel pop' + (variant === v.id ? ' on' : '') + (v.id.startsWith('mini') ? ' mini' : '')} style={{ animationDelay: `${i * 0.05}s` }} onClick={() => setVariant(v.id)}>
              <span className="v-ico"><Icon name={VARIANT_ICON[v.icon] ?? 'sparkle'} size={30} /></span>
              <b>{L(v.name)}</b>
              <small>{L(v.desc)}</small>
            </button>
          ))}
        </div>
        <Panel className="mods-panel pop" title={<><Icon name="bolt" /> {t('mods')}</>}>
          <div className="mods">
            {CRAZY_MODS.map((m) => (
              <button key={m.id} className={'mod' + (mods.includes(m.id) ? ' on' : '')} onClick={() => toggle(m.id)}>
                <span className="check">{mods.includes(m.id) && <Icon name="check" size={16} />}</span>{L(m.name)}
              </button>
            ))}
          </div>
          <Btn color="berry" big wide icon="play" onClick={play}>{t('start')}</Btn>
        </Panel>
      </div>
    </Screen>
  );
}
