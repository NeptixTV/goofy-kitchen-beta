// Goofy Kitchen server: REST API (accounts, progress, shop, friends), Socket.IO multiplayer,
// and the game client (Vite middleware in development, static build in production).
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { Server } from 'socket.io';
import { createStore } from './db';
import { Rooms } from './rooms';
import { feedbackRoutes } from './feedback';
import { ApiError, Users, hashPassword, verifyPassword, type UserDoc } from './users';

const PORT = Number(process.env.PORT ?? 5173);
const PROD = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? '';
const VERSION = '1.0.3-beta';

function lanAddress(): string | null {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254')) return a.address;
  }
  return null;
}

async function main() {
  const store = await createStore();
  const users = new Users(store);
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: true }, pingInterval: 10000, pingTimeout: 8000 });
  const rooms = new Rooms(io, users);

  app.disable('x-powered-by');
  // behind the host's proxy (Render etc.) the real client IP is in X-Forwarded-For – needed for rate limits
  if (PROD) app.set('trust proxy', 1);
  // bug reports may carry a small screenshot, everything else stays tiny
  const smallJson = express.json({ limit: '64kb' }), bigJson = express.json({ limit: '400kb' });
  app.use((req, res, next) => (req.path === '/api/feedback' ? bigJson : smallJson)(req, res, next));
  app.get('/healthz', (_req, res) => { res.json({ ok: true, db: store.kind }); });

  // ---------------------------------------------------------- helpers
  const attempts = new Map<string, { n: number; t: number }>();
  const limit = (req: Request) => {
    const key = req.ip ?? 'x';
    const now = Date.now();
    const a = attempts.get(key) ?? { n: 0, t: now };
    if (now - a.t > 10 * 60 * 1000) { a.n = 0; a.t = now; }
    a.n++;
    attempts.set(key, a);
    if (a.n > 30) throw new ApiError(429, 'too_many_attempts');
  };
  type AuthedReq = Request & { user: UserDoc; token: string };
  const tokenOf = (req: Request) => (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  const auth = (req: Request, _res: Response, next: NextFunction) => {
    const token = tokenOf(req);
    const u = users.fromToken(token);
    if (!u) return next(new ApiError(401, 'unauthorized'));
    (req as AuthedReq).user = u; (req as AuthedReq).token = token;
    u.lastSeen = Date.now();
    next();
  };
  const h = (fn: (req: AuthedReq, res: Response) => unknown | Promise<unknown>) =>
    (req: Request, res: Response, next: NextFunction) => { Promise.resolve(fn(req as AuthedReq, res)).catch(next); };
  const meOf = (u: UserDoc) => users.me(u);
  const otherUser = (id: unknown) => {
    const u = users.byId(String(id));
    if (!u) throw new ApiError(404, 'no_user');
    return u;
  };

  async function verifyGoogle(credential: string): Promise<{ sub: string; email?: string; name?: string }> {
    if (!GOOGLE_CLIENT_ID) throw new ApiError(501, 'google_not_configured');
    const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential));
    if (!r.ok) throw new ApiError(401, 'google_invalid');
    const info = (await r.json()) as Record<string, string>;
    if (info.aud !== GOOGLE_CLIENT_ID || !['accounts.google.com', 'https://accounts.google.com'].includes(info.iss)) throw new ApiError(401, 'google_invalid');
    return { sub: info.sub, email: info.email_verified === 'true' ? info.email : undefined, name: info.given_name || info.name };
  }

  // ---------------------------------------------------------- config
  app.get('/api/config', (req, res) => {
    const lan = lanAddress();
    // hosted: invite links/QR codes use the public address, never the container's internal IP
    const publicUrl = PROD ? (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || null) : (lan ? `http://${lan}:${PORT}` : null);
    res.json({ googleClientId: GOOGLE_CLIENT_ID || null, lanUrl: publicUrl, db: store.kind, version: VERSION });
  });

  // ---------------------------------------------------------- auth
  app.post('/api/auth/guest', h((req, res) => {
    limit(req);
    const u = users.create({ username: users.uniqueGuestName('Koch'), guest: true });
    res.json({ token: users.newSession(u), me: meOf(u) });
  }));

  app.post('/api/auth/register', h((req, res) => {
    limit(req);
    const { email, password, username } = req.body ?? {};
    if (typeof email !== 'string' || !users.validEmail(email.trim())) throw new ApiError(400, 'bad_email');
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw new ApiError(400, 'weak_password');
    if (typeof username !== 'string' || !users.validUsername(username.trim())) throw new ApiError(400, 'bad_username');
    if (users.byEmail(email.trim())) throw new ApiError(409, 'email_taken');
    // a guest session can be upgraded in place so progress is kept (and may keep its own name)
    const guest = users.fromToken(tokenOf(req));
    const owner = users.byUsername(username.trim());
    if (owner && !(guest?.guest && owner.id === guest.id)) throw new ApiError(409, 'username_taken');
    if (guest?.guest) {
      users.upgradeGuest(guest, { email: email.trim(), passHash: hashPassword(password), username: username.trim() });
      return res.json({ token: tokenOf(req), me: meOf(guest), linked: true });
    }
    const u = users.create({ username: username.trim(), guest: false, email: email.trim(), passHash: hashPassword(password) });
    res.json({ token: users.newSession(u), me: meOf(u) });
  }));

  app.post('/api/auth/login', h((req, res) => {
    limit(req);
    const { email, password } = req.body ?? {};
    const u = typeof email === 'string' ? (users.byEmail(email.trim()) ?? users.byUsername(email.trim())) : undefined;
    if (!u || !verifyPassword(String(password ?? ''), u.passHash)) throw new ApiError(401, 'wrong_credentials');
    res.json({ token: users.newSession(u), me: meOf(u) });
  }));

  app.post('/api/auth/google', h(async (req, res) => {
    limit(req);
    const g = await verifyGoogle(String(req.body?.credential ?? ''));
    let u = users.byGoogle(g.sub);
    const current = users.fromToken(tokenOf(req));
    if (!u && current?.guest) {
      users.upgradeGuest(current, { googleSub: g.sub, email: g.email && !users.byEmail(g.email) ? g.email : undefined });
      return res.json({ token: tokenOf(req), me: meOf(current), linked: true, welcomeSkin: true });
    }
    let welcome = false;
    if (!u) {
      const base = (g.name ?? 'Koch').replace(/[^A-Za-z0-9_äöüÄÖÜß-]/g, '').slice(0, 10) || 'Koch';
      const name = users.byUsername(base) || base.length < 3 ? users.uniqueGuestName(base.slice(0, 10) || 'Koch') : base;
      u = users.create({ username: name, guest: false, googleSub: g.sub, email: g.email && !users.byEmail(g.email) ? g.email : undefined });
      welcome = true;
    }
    res.json({ token: users.newSession(u), me: meOf(u), welcomeSkin: welcome });
  }));

  app.post('/api/auth/logout', auth, h((req, res) => { users.endSession(req.token); res.json({ ok: true }); }));

  app.post('/api/auth/password', auth, h((req, res) => {
    const { oldPassword, newPassword } = req.body ?? {};
    if (req.user.passHash && !verifyPassword(String(oldPassword ?? ''), req.user.passHash)) throw new ApiError(401, 'wrong_credentials');
    if (typeof newPassword !== 'string' || newPassword.length < 8) throw new ApiError(400, 'weak_password');
    req.user.passHash = hashPassword(newPassword);
    users.save(req.user);
    res.json({ ok: true });
  }));

  // ---------------------------------------------------------- profile & progress
  app.get('/api/me', auth, h((req, res) => res.json(meOf(req.user))));

  app.put('/api/me', auth, h((req, res) => {
    const b = req.body ?? {};
    if (b.username !== undefined) users.rename(req.user, String(b.username));
    if (b.restaurantName !== undefined) users.setRestaurant(req.user, String(b.restaurantName));
    if (b.skin !== undefined) users.setSkin(req.user, b.skin);
    if (b.settings !== undefined && typeof b.settings === 'object' && JSON.stringify(b.settings).length < 4000) req.user.settings = b.settings;
    if (b.deco !== undefined) users.setDeco(req.user, b.deco);
    if (b.theme !== undefined) users.setTheme(req.user, String(b.theme));
    if (b.card !== undefined && typeof b.card === 'object') users.setCard(req.user, b.card);
    if (b.privacy !== undefined && typeof b.privacy === 'object') users.setPrivacy(req.user, b.privacy);
    users.save(req.user);
    const l = rooms.lobbyOf(req.user.id);
    if (l && (b.skin !== undefined || b.username !== undefined || (l.hostId === req.user.id && (b.deco !== undefined || b.theme !== undefined || b.restaurantName !== undefined)))) {
      const p = l.players.get(req.user.id);
      if (p) { p.skin = req.user.skin; p.name = req.user.username; }
      io.to('lobby:' + l.code).emit('lobby:update', l.info());
    }
    res.json(meOf(req.user));
  }));

  app.post('/api/shop/buy', auth, h((req, res) => {
    const ach = users.buy(req.user, String(req.body?.id ?? ''));
    users.save(req.user);
    res.json({ me: meOf(req.user), achievements: ach });
  }));

  app.post('/api/restaurant/upgrade', auth, h((req, res) => {
    users.upgrade(req.user, String(req.body?.id ?? ''));
    users.save(req.user);
    res.json({ me: meOf(req.user) });
  }));

  app.post('/api/progress/result', auth, h((req, res) => {
    const rewards = users.applyResult(req.user, { ...(req.body ?? {}), multiplayer: false });
    res.json({ rewards, me: meOf(req.user) });
  }));

  // ---------------------------------------------------------- social
  app.get('/api/friends', auth, h((req, res) => {
    const list = (ids: string[]) => ids.map((id) => users.byId(id)).filter(Boolean).map((u) => users.pub(u!, rooms.isOnline(u!.id)));
    res.json({ friends: list(req.user.friends), incoming: list(req.user.reqIn), outgoing: list(req.user.reqOut), blocked: list(req.user.blocked) });
  }));
  app.get('/api/users/search', auth, h((req, res) => {
    res.json(users.search(req.user, String(req.query.q ?? '')).map((u) => ({ ...users.pub(u, rooms.isOnline(u.id)), friend: req.user.friends.includes(u.id), pending: req.user.reqOut.includes(u.id) })));
  }));
  app.post('/api/friends/request', auth, h((req, res) => {
    const other = req.body?.username ? users.byUsername(String(req.body.username)) : otherUser(req.body?.userId);
    if (!other) throw new ApiError(404, 'no_user');
    users.request(req.user, other);
    io.to('user:' + other.id).emit('friends:changed', { type: 'request', from: req.user.username });
    res.json({ ok: true });
  }));
  app.post('/api/friends/respond', auth, h((req, res) => {
    const other = otherUser(req.body?.userId);
    users.respond(req.user, other, !!req.body?.accept);
    io.to('user:' + other.id).emit('friends:changed', { type: req.body?.accept ? 'accepted' : 'declined', from: req.user.username });
    res.json({ ok: true });
  }));
  app.post('/api/friends/remove', auth, h((req, res) => {
    const other = otherUser(req.body?.userId);
    users.unfriend(req.user, other);
    io.to('user:' + other.id).emit('friends:changed', { type: 'removed' });
    res.json({ ok: true });
  }));
  app.post('/api/friends/block', auth, h((req, res) => {
    const other = otherUser(req.body?.userId);
    if (req.body?.unblock) users.unblock(req.user, other); else users.block(req.user, other);
    res.json({ ok: true });
  }));
  app.post('/api/friends/report', auth, h((req, res) => {
    const other = otherUser(req.body?.userId);
    users.report(req.user, other, String(req.body?.reason ?? ''));
    res.json({ ok: true });
  }));
  app.get('/api/users/:id', auth, h((req, res) => {
    const u = otherUser(req.params.id);
    res.json(users.playerCard(req.user, u, rooms.isOnline(u.id)));
  }));

  app.get('/api/lobbies', auth, h((_req, res) => res.json(rooms.publicLobbies())));

  // ---------------------------------------------------------- errors
  feedbackRoutes(app, store, auth, h as never);

  app.use('/api', (_req, _res, next) => next(new ApiError(404, 'not_found')));
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ApiError) return res.status(err.status).json({ error: err.code });
    console.error(err);
    res.status(500).json({ error: 'server_error' });
  });

  // ---------------------------------------------------------- sockets
  io.use((socket, next) => {
    const u = users.fromToken(String(socket.handshake.auth?.token ?? ''));
    if (!u) return next(new Error('unauthorized'));
    (socket.data as { userId: string }).userId = u.id;
    next();
  });
  io.on('connection', (socket) => {
    const u = users.byId((socket.data as { userId: string }).userId);
    if (!u) { socket.disconnect(); return; }
    rooms.attach(socket, u);
  });

  // ---------------------------------------------------------- client
  if (PROD) {
    const dist = path.resolve('dist');
    if (!fs.existsSync(dist)) console.warn('[web] dist/ missing – run "npm run build" first');
    app.use(express.static(dist, { maxAge: '7d', index: false }));
    app.get(/.*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({ configFile: path.resolve('vite.config.ts'), server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    const lan = lanAddress();
    console.log(`\n  GOOFY KITCHEN läuft auf http://localhost:${PORT}` + (lan ? `  (LAN: http://${lan}:${PORT})` : ''));
    console.log(`  Datenbank: ${store.kind}${GOOGLE_CLIENT_ID ? ' · Google-Login aktiv' : ' · Google-Login: GOOGLE_CLIENT_ID nicht gesetzt'}\n`);
  });

  const shutdown = async () => { await store.flush(); process.exit(0); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((e) => { console.error(e); process.exit(1); });
