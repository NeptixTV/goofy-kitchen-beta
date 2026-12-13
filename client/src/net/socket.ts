// Socket.IO connection (authenticated with the session token).
import { io, type Socket } from 'socket.io-client';
import { token } from './api';

let socket: Socket | null = null;
const listeners = new Set<(connected: boolean) => void>();

export function getSocket(): Socket {
  if (socket) return socket;
  socket = io({ auth: { token }, transports: ['websocket', 'polling'], reconnection: true, reconnectionDelay: 600, reconnectionDelayMax: 4000 });
  socket.on('connect', () => listeners.forEach((l) => l(true)));
  socket.on('disconnect', () => listeners.forEach((l) => l(false)));
  return socket;
}
export function resetSocket() {
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
}
export function onConnection(fn: (c: boolean) => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

/** emit with acknowledgement as a promise */
export function emitAck<T = any>(ev: string, data?: unknown, timeout = 8000): Promise<T> {
  const s = getSocket();
  return new Promise((resolve, reject) => {
    s.timeout(timeout).emit(ev, data ?? {}, (err: Error | null, res: T) => (err ? reject(err) : resolve(res)));
  });
}
