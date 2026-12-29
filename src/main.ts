import './style.css';
import { SoundEngine, type TradeFxKind } from './audio/soundEngine';
import { AssetBank } from './scene/assetLoader';
import { PlazaWorld } from './scene/plazaWorld';
import { PreviewBar } from './ui/previewBar';

const FX_CYCLE: readonly TradeFxKind[] = ['gold', 'trust', 'warn'];

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');
  if (!canvas || !uiRoot) throw new Error('Missing #scene-canvas or #ui-root');

  const audio = new SoundEngine();
  let world: PlazaWorld | null = null;
  let fxIdx = 0;

  const unlockAudio = () => audio.unlock();
  window.addEventListener('pointerdown', unlockAudio, { once: false, passive: true });
  window.addEventListener('keydown', unlockAudio, { once: false, passive: true });

  const toggleClean = () => document.body.classList.toggle('clean-view');

  const ui = new PreviewBar(uiRoot, {
    onMood: (mood) => {
      audio.unlock();
      audio.setMood(mood);
      world?.setMood(mood);
    },
    onCamera: (preset) => {
      audio.unlock();
      audio.playUiClick();
      world?.setCameraPreset(preset);
    },
    onWalkVisitor: () => {
      audio.unlock();
      audio.playUiClick();
      world?.spawnVisitor();
    },
    onTradeFx: () => {
      audio.unlock();
      const kind = FX_CYCLE[fxIdx++ % FX_CYCLE.length];
      audio.playTradeFx(kind);
      world?.triggerTradeFx(kind);
    },
    onToggleAudio: () => {
      audio.unlock();
      const next = !audio.isMuted();
      audio.setMuted(next);
      return next;
    },
    onToggleClean: toggleClean,
  });

  const bank = await AssetBank.loadAll((done, total, label) => ui.setProgress(done, total, label));
  world = new PlazaWorld(canvas, bank, {
    onFootstep: () => audio.playFootstep(),
    onVisitorArrive: () => audio.playVisitorGreet(),
  });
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
    window.removeEventListener('pointerdown', unlockAudio);
    window.removeEventListener('keydown', unlockAudio);
    world?.dispose();
    audio.dispose();
  });
}

bootstrap().catch((err) => {
  console.error('Floor One bootstrap failed:', err);
});
