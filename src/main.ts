import './styles.css';
import { GameEngine } from './game/GameEngine';
import { UIController } from './ui/UIController';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

let ui: UIController | null = null;
const engine = new GameEngine(canvas, (snapshot) => {
  ui?.update(snapshot);
});
ui = new UIController(uiRoot, engine);
engine.refreshHud();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const appBaseUrl = new URL(import.meta.env.BASE_URL, window.location.href);
  const serviceWorkerUrl = new URL('sw.js', appBaseUrl);

  navigator.serviceWorker
    .register(serviceWorkerUrl, { scope: appBaseUrl.pathname })
    .catch((error: unknown) => {
      console.error('Service worker registration failed:', error);
    });
}

// Clean up on hot reload
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    engine.dispose();
  });
}
