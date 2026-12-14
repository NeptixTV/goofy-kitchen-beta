import { createRoot } from 'react-dom/client';
import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/800.css';
import './styles.css';
import { App } from './ui/App';
import { Engine } from './three/engine';
import { runtime } from './game/flow';
import { store } from './store';
import './pwa';
import { initOrientation } from './orientation';
initOrientation();

const canvas = document.getElementById('gl') as HTMLCanvasElement;
const engine = new Engine(canvas);
engine.setQuality(store.get().settings.quality, store.get().settings.resScale);
runtime.engine = engine;
runtime.overlay = document.getElementById('overlay');
if (import.meta.env.DEV) (window as any).__goofy = runtime; // debugging aid in dev builds only

createRoot(document.getElementById('root')!).render(<App />);
