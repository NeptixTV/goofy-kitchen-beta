// Friends: list with online status, requests, search, invite to lobby, remove, block, report.
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { api, type FriendEntry } from '../../net/api';
import { emitAck } from '../../net/socket';
import { back, store, toast, toastErr, useStore } from '../../store';
import { Avatar, Btn, Icon, IconBtn, Modal, Panel, Screen, Tabs } from '../common';

type Lists = { friends: FriendEntry[]; incoming: FriendEntry[]; outgoing: FriendEntry[]; blocked: FriendEntry[] };

export function FriendsScreen() {
  const ping = useStore((s) => s.friendPing);
  const lobby = useStore((s) => s.lobby);
  const [lists, setLists] = useState<Lists>({ friends: [], incoming: [], outgoing: [], blocked: [] });
  const [tab, setTab] = useState<'friends' | 'requests' | 'search' | 'blocked'>('friends');
  const [q, setQ] = useState('');
  const [results, setResults] = useState<FriendEntry[]>([]);
  const [reportFor, setReportFor] = useState<FriendEntry | null>(null);
  const [reason, setReason] = useState('');
  const load = () => api.friends().then(setLists).catch(() => {});
  useEffect(() => { load(); }, [ping]);
  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const id = setTimeout(() => api.search(q.trim()).then(setResults).catch(() => {}), 250);
    return () => clearTimeout(id);
  }, [q, ping]);
  const run = async (p: Promise<unknown>, okMsg?: string) => { try { await p; if (okMsg) toast(okMsg, 'good'); load(); if (q) api.search(q.trim()).then(setResults).catch(() => {}); } catch (e) { toastErr(e); } };
  const invite = async (f: FriendEntry) => {
    if (!lobby) { const r = await emitAck('lobby:create', { public: false }); if (!r.ok) return toast(t('err_' + r.error), 'bad'); }
    const r = await emitAck('lobby:invite', { userId: f.id });
    if (r.ok) toast(t('requestSent'), 'good'); else toast(t('err_' + r.error), 'bad');
  };
  const row = (f: FriendEntry, actions: React.ReactNode) => (
    <div key={f.id} className="friend-row">
      <button className="fr-click" onClick={() => store.set({ viewCard: f.id })} title={t('playerCard')}><Avatar skin={f.skin} size={48} ring={f.card?.color} /></button>
      <div className="fr-info fr-click" onClick={() => store.set({ viewCard: f.id })}><b>{f.username}</b><small><i className={'dot ' + (f.online ? 'on' : '')} />{f.online ? t('online') : t('offline')} · {t('level')} {f.level} · {f.restaurantName}</small></div>
      <div className="fr-actions">{actions}</div>
    </div>
  );
  return (
    <Screen title={t('friends')} onBack={() => back()} className="friends">
      <Panel className="pop friends-panel">
        <Tabs tabs={[
          { id: 'friends', label: `${t('friends')} (${lists.friends.length})`, icon: 'users' },
          { id: 'requests', label: `${t('requests')}${lists.incoming.length ? ` (${lists.incoming.length})` : ''}`, icon: 'mail' },
          { id: 'search', label: t('search'), icon: 'plus' },
          { id: 'blocked', label: t('blocked'), icon: 'block' },
        ]} value={tab} onChange={setTab} />
        <div className="friends-body" key={tab}>
          {tab === 'friends' && (lists.friends.length === 0 ? <p className="muted empty">{t('noFriends')}</p> : [...lists.friends].sort((a, b) => Number(b.online) - Number(a.online)).map((f) => row(f, <>
            <Btn small color="sky" icon="mail" disabled={!f.online} onClick={() => invite(f)}>{t('invite')}</Btn>
            <IconBtn icon="trash" title={t('remove')} onClick={() => run(api.unfriend(f.id))} />
            <IconBtn icon="block" title={t('block')} onClick={() => run(api.block(f.id))} />
            <IconBtn icon="flag" title={t('report')} onClick={() => setReportFor(f)} />
          </>)))}
          {tab === 'requests' && (<>
            {lists.incoming.length === 0 && lists.outgoing.length === 0 && <p className="muted empty">—</p>}
            {lists.incoming.map((f) => row(f, <>
              <Btn small color="mint" icon="check" onClick={() => run(api.respond(f.id, true), t('friendAdded'))}>{t('accept')}</Btn>
              <Btn small icon="close" onClick={() => run(api.respond(f.id, false))}>{t('decline')}</Btn>
            </>))}
            {lists.outgoing.length > 0 && <h3>{t('sent')}</h3>}
            {lists.outgoing.map((f) => row(f, <span className="chip wait">{t('pending')}</span>))}
          </>)}
          {tab === 'search' && (<>
            <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPlayers')} autoFocus />
            {results.map((f) => row(f, f.friend ? <span className="chip ready">{t('friends')}</span> : f.pending ? <span className="chip wait">{t('pending')}</span> : <>
              <Btn small color="mint" icon="plus" onClick={() => run(api.request(f.id), t('requestSent'))}>{t('addFriend')}</Btn>
              <IconBtn icon="flag" title={t('report')} onClick={() => setReportFor(f)} />
            </>))}
          </>)}
          {tab === 'blocked' && (lists.blocked.length === 0 ? <p className="muted empty">—</p> : lists.blocked.map((f) => row(f, <Btn small onClick={() => run(api.block(f.id, true))}>{t('unblock')}</Btn>)))}
        </div>
      </Panel>
      {reportFor && (
        <Modal title={<><Icon name="flag" /> {t('report')}: {reportFor.username}</>} onClose={() => setReportFor(null)}>
          <label className="field"><span className="field-label">{t('reportReason')}</span>
            <textarea value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} rows={3} /></label>
          <div className="modal-actions">
            <Btn onClick={() => setReportFor(null)}>{t('cancel')}</Btn>
            <Btn color="tomato" icon="flag" onClick={() => { run(api.report(reportFor.id, reason), t('reported')); setReportFor(null); setReason(''); }}>{t('report')}</Btn>
          </div>
        </Modal>
      )}
    </Screen>
  );
}
