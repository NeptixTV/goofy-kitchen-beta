// Phones: the game is played sideways. Installed app → the manifest opens it in landscape.
// In the browser (Android) the first tap goes fullscreen and locks landscape; where a browser does
// not allow that (iPhone Safari) a "turn your phone" screen covers portrait mode.
export const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;

async function lockLandscape() {
  const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen && !matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
    }
  } catch { /* not allowed here */ }
  try { await o?.lock?.('landscape'); } catch { /* not supported (iOS) – the CSS hint takes over */ }
}

export function initOrientation() {
  if (!isPhone()) return;
  document.documentElement.classList.add('phone');
  const first = () => { void lockLandscape(); };
  window.addEventListener('pointerup', first, { once: true });
  document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) void lockLandscape(); });
}
