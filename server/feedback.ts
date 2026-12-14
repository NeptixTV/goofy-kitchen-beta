// "Bug melden": players send bugs, ideas and complaints (optionally with a screenshot of the game).
// The owner reads them on /admin, protected by the ADMIN_KEY environment variable.
import crypto from 'node:crypto';
import type { Express, NextFunction, Request, RequestHandler, Response } from 'express';
import type { Store } from './db';
import { ApiError, type UserDoc } from './users';

export const FEEDBACK_KINDS = ['bug', 'idea', 'unhappy', 'praise'] as const;
type Kind = (typeof FEEDBACK_KINDS)[number];
export interface FeedbackDoc {
  id: string; at: number; userId: string; username: string; kind: Kind; text: string;
  ctx: Record<string, string | number | boolean>; shot?: string; status: 'new' | 'done';
}
type Authed = Request & { user: UserDoc };
type H = (fn: (req: Authed, res: Response) => unknown) => RequestHandler;

const MAX_SHOT = 260_000; // ~190 KB JPEG as data URL

export function feedbackRoutes(app: Express, store: Store, auth: RequestHandler, h: H) {
  const recent = new Map<string, number[]>();

  app.post('/api/feedback', auth, h((req, res) => {
    const u = req.user;
    const now = Date.now();
    const times = (recent.get(u.id) ?? []).filter((t) => now - t < 60 * 60 * 1000);
    if (times.length >= 12) throw new ApiError(429, 'too_many_attempts');
    const b = req.body ?? {};
    const kind = FEEDBACK_KINDS.includes(b.kind) ? (b.kind as Kind) : null;
    const text = typeof b.text === 'string' ? b.text.trim().slice(0, 1500) : '';
    if (!kind) throw new ApiError(400, 'bad_kind');
    if (text.length < 3) throw new ApiError(400, 'feedback_short');
    const ctx: FeedbackDoc['ctx'] = {};
    if (b.ctx && typeof b.ctx === 'object') {
      for (const [k, v] of Object.entries(b.ctx as Record<string, unknown>).slice(0, 20)) {
        if (['string', 'number', 'boolean'].includes(typeof v)) ctx[k.slice(0, 24)] = typeof v === 'string' ? v.slice(0, 200) : (v as number | boolean);
      }
    }
    let shot: string | undefined;
    if (typeof b.shot === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b.shot) && b.shot.length <= MAX_SHOT) shot = b.shot;
    const id = now.toString(36) + crypto.randomBytes(3).toString('hex');
    store.put<FeedbackDoc>('feedback', id, { id, at: now, userId: u.id, username: u.username, kind, text, ctx, shot, status: 'new' });
    times.push(now); recent.set(u.id, times);
    res.json({ ok: true });
  }));

  // ---------------------------------------------------------- owner
  const admin = (req: Request, _res: Response, next: NextFunction) => {
    const key = process.env.ADMIN_KEY ?? '';
    if (key.length < 8) return next(new ApiError(503, 'admin_off'));
    const given = Buffer.from(String(req.headers['x-admin-key'] ?? ''));
    const want = Buffer.from(key);
    if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) return next(new ApiError(401, 'unauthorized'));
    next();
  };
  const wrap = (fn: (req: Request, res: Response) => unknown): RequestHandler => (req, res, next) => { try { fn(req, res); } catch (e) { next(e); } };

  app.get('/api/admin/feedback', admin, wrap((_req, res) => {
    const list = store.all<FeedbackDoc>('feedback').sort((a, b) => b.at - a.at).map(({ shot, ...f }) => ({ ...f, hasShot: !!shot }));
    const reports = store.all<Record<string, unknown>>('reports').sort((a, b) => Number(b.at) - Number(a.at)).slice(0, 200);
    res.json({ feedback: list, reports });
  }));
  app.get('/api/admin/feedback/:id/shot', admin, wrap((req, res) => {
    const f = store.get<FeedbackDoc>('feedback', String(req.params.id));
    if (!f?.shot) throw new ApiError(404, 'not_found');
    res.json({ shot: f.shot });
  }));
  app.post('/api/admin/feedback/:id', admin, wrap((req, res) => {
    const f = store.get<FeedbackDoc>('feedback', String(req.params.id));
    if (!f) throw new ApiError(404, 'not_found');
    if (req.body?.delete) store.del('feedback', f.id);
    else { f.status = req.body?.status === 'done' ? 'done' : 'new'; store.put('feedback', f.id, f); }
    res.json({ ok: true });
  }));

  app.get('/admin', (_req, res) => { res.set('Cache-Control', 'no-store').type('html').send(ADMIN_HTML); });
}

const ADMIN_HTML = `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Goofy Kitchen · Meldungen</title>
<style>
*{box-sizing:border-box}body{margin:0;font:15px/1.45 system-ui,sans-serif;background:#fbf3e4;color:#3a2518}
header{position:sticky;top:0;background:#e8553e;color:#fff;padding:12px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;border-bottom:4px solid #3a2518;z-index:2}
header h1{font-size:20px;margin:0 auto 0 0}button,select,input{font:inherit;border:2px solid #3a2518;border-radius:10px;padding:6px 12px;background:#fff;color:#3a2518;cursor:pointer}
main{max-width:900px;margin:0 auto;padding:16px;display:flex;flex-direction:column;gap:12px}
.card{background:#fff;border:3px solid #3a2518;border-radius:14px;padding:12px 14px;box-shadow:0 4px 0 #3a2518}
.card.done{opacity:.55}.top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px}
.kind{font-weight:800;border-radius:99px;padding:1px 10px;border:2px solid #3a2518}.bug{background:#ff8f7a}.idea{background:#ffe07a}.unhappy{background:#c7b4ff}.praise{background:#8fe3b8}
.muted{color:#7a6152;font-size:13px}.text{white-space:pre-wrap;font-size:16px;margin:4px 0 8px}
details{font-size:13px;color:#7a6152}.ctx{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;margin-top:4px}
img{max-width:100%;border:2px solid #3a2518;border-radius:10px;margin-top:8px}.row{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}
#login{max-width:360px;margin:60px auto;display:flex;flex-direction:column;gap:10px}.empty{text-align:center;padding:40px;color:#7a6152}
</style></head><body>
<header><h1>Goofy Kitchen · Meldungen</h1>
<select id="filter"><option value="open">Offen</option><option value="all">Alle</option><option value="bug">Nur Bugs</option><option value="idea">Nur Ideen</option><option value="unhappy">Nur Unzufrieden</option><option value="praise">Nur Lob</option><option value="reports">Spieler-Meldungen</option></select>
<button id="copy">Als Text kopieren</button><button id="out">Abmelden</button></header>
<main id="main"></main>
<script>
const KIND={bug:'Bug',idea:'Idee',unhappy:'Unzufrieden',praise:'Lob'};
let key=sessionStorage.getItem('gkAdmin')||'',data=null;
const $=(h)=>{const d=document.createElement('div');d.innerHTML=h;return d.firstElementChild};
const esc=(s)=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(p,o={}){const r=await fetch(p,{...o,headers:{'content-type':'application/json','x-admin-key':key}});if(!r.ok)throw new Error((await r.json().catch(()=>({}))).error||r.status);return r.json()}
function login(msg){const m=document.getElementById('main');m.innerHTML='';const f=$('<form id="login"><b>Admin-Schlüssel</b><input type="password" autocomplete="current-password" required><button>Öffnen</button><span class="muted">'+(msg||'Der Wert von ADMIN_KEY aus den Render-Einstellungen.')+'</span></form>');f.onsubmit=(e)=>{e.preventDefault();key=f.querySelector('input').value;sessionStorage.setItem('gkAdmin',key);load()};m.append(f)}
async function load(){try{data=await api('/api/admin/feedback');render()}catch(e){login(e.message==='admin_off'?'ADMIN_KEY ist auf dem Server noch nicht gesetzt (mind. 8 Zeichen).':'Schlüssel falsch.')}}
function when(t){return new Date(t).toLocaleString('de-DE')}
function render(){const m=document.getElementById('main');m.innerHTML='';const f=document.getElementById('filter').value;
 if(f==='reports'){if(!data.reports.length)m.append($('<div class="empty">Keine Spieler-Meldungen.</div>'));for(const r of data.reports)m.append($('<div class="card"><div class="top"><span class="kind unhappy">Spieler gemeldet</span><b>'+esc(r.targetName)+'</b><span class="muted">'+when(r.at)+'</span></div><div class="text">'+esc(r.reason||'(kein Grund)')+'</div></div>'));return}
 const list=data.feedback.filter(x=>f==='all'?true:f==='open'?x.status!=='done':x.kind===f);
 if(!list.length)m.append($('<div class="empty">Keine Meldungen 🎉</div>'));
 for(const x of list){const c=$('<div class="card'+(x.status==='done'?' done':'')+'"><div class="top"><span class="kind '+x.kind+'">'+KIND[x.kind]+'</span><b>'+esc(x.username)+'</b><span class="muted">'+when(x.at)+'</span></div><div class="text">'+esc(x.text)+'</div><details><summary>Details</summary><div class="ctx">'+Object.entries(x.ctx).map(([k,v])=>'<span>'+esc(k)+'</span><span>'+esc(v)+'</span>').join('')+'</div></details><div class="shot"></div><div class="row"><button data-a="done">'+(x.status==='done'?'Wieder offen':'Erledigt')+'</button>'+(x.hasShot?'<button data-a="shot">Screenshot</button>':'')+'<button data-a="del">Löschen</button></div></div>');
  c.querySelector('[data-a=done]').onclick=async()=>{await api('/api/admin/feedback/'+x.id,{method:'POST',body:JSON.stringify({status:x.status==='done'?'new':'done'})});load()};
  c.querySelector('[data-a=del]').onclick=async()=>{if(confirm('Meldung endgültig löschen?')){await api('/api/admin/feedback/'+x.id,{method:'POST',body:JSON.stringify({delete:true})});load()}};
  const sb=c.querySelector('[data-a=shot]');if(sb)sb.onclick=async()=>{const r=await api('/api/admin/feedback/'+x.id+'/shot');const i=document.createElement('img');i.src=r.shot;c.querySelector('.shot').replaceChildren(i);sb.remove()};
  m.append(c)}}
document.getElementById('filter').onchange=()=>data&&render();
document.getElementById('out').onclick=()=>{sessionStorage.removeItem('gkAdmin');key='';data=null;login()};
document.getElementById('copy').onclick=async()=>{if(!data)return;const open=data.feedback.filter(x=>x.status!=='done');const txt=open.map((x,i)=>(i+1)+'. ['+KIND[x.kind]+'] '+x.text.replace(/\\n+/g,' ')+'  ('+x.username+', '+when(x.at)+', '+Object.entries(x.ctx).map(([k,v])=>k+'='+v).join(' ')+')').join('\\n');await navigator.clipboard.writeText(txt||'Keine offenen Meldungen');document.getElementById('copy').textContent='Kopiert ✓';setTimeout(()=>document.getElementById('copy').textContent='Als Text kopieren',1500)};
key?load():login();
</script></body></html>`;
