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

// Clean up on hot reload
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    engine.dispose();
  });
}
