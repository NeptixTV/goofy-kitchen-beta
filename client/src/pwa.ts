// "Install as app" (Chrome/Edge on desktop and Android): the browser fires beforeinstallprompt when the
// page qualifies (manifest + HTTPS); we keep the event and show our own button in the main menu.
import { useEffect, useState } from 'react';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
let deferred: InstallEvent | null = null;
const subs = new Set<() => void>();
const ping = () => subs.forEach((f) => f());

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallEvent; ping(); });
window.addEventListener('appinstalled', () => { deferred = null; ping(); });

export function useInstallable() {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return !!deferred;
}

export async function installApp(): Promise<boolean> {
  if (!deferred) return false;
  const e = deferred;
  await e.prompt();
  const r = await e.userChoice;
  deferred = null; ping();
  return r.outcome === 'accepted';
}
