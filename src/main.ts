import './style.css';
import { AssetBank } from './scene/assetLoader';
import { PlazaWorld } from './scene/plazaWorld';
import { PreviewBar } from './ui/previewBar';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');
  if (!canvas || !uiRoot) throw new Error('Missing #scene-canvas or #ui-root');

  let world: PlazaWorld | null = null;
  const toggleClean = () => document.body.classList.toggle('clean-view');

  const ui = new PreviewBar(uiRoot, {
    onMood: (mood) => world?.setMood(mood),
    onCamera: (preset) => world?.setCameraPreset(preset),
    onWalkVisitor: () => world?.spawnVisitor(),
    onToggleClean: toggleClean,
  });

  const bank = await AssetBank.loadAll((done, total, label) => ui.setProgress(done, total, label));
  world = new PlazaWorld(canvas, bank);
  ui.hideLoader();

  const perfTimer = window.setInterval(() => {
    if (world) ui.updateStats(world.getStats());
  }, 500);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'h' || e.key === 'H') toggleClean();
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('beforeunload', () => {
    window.clearInterval(perfTimer);
    window.removeEventListener('keydown', onKeyDown);
    world?.dispose();
  });
}

bootstrap().catch((err) => {
  console.error('Floor One bootstrap failed:', err);
});
