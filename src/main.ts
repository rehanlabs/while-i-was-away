import './style.css';
import { SoundEngine } from './audio/soundEngine';
import { PlayerController } from './input/controller';
import { ConcourseWorld } from './scene/concourseWorld';
import { ConcourseHud } from './ui/concourseHud';

function bootstrap(): void {
  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');
  if (!canvas || !uiRoot) throw new Error('Missing #scene-canvas or #ui-root');

  const audio = new SoundEngine();
  const input = new PlayerController(canvas);
  const world = new ConcourseWorld(canvas, input, {
    onFootstep: () => audio.playFootstep(),
  });

  const toggleClean = () => document.body.classList.toggle('clean-view');

  const hud = new ConcourseHud(uiRoot, {
    onEnter: () => {
      audio.unlock();
      audio.playVisitorGreet();
      world.enterConcourse();
    },
    onMood: (mood) => {
      audio.unlock();
      audio.setMood(mood);
      world.setMood(mood);
    },
    onPulseFx: () => {
      audio.unlock();
      audio.playTradeFx('gold');
      world.triggerPulseFx();
    },
    onToggleAudio: () => {
      audio.unlock();
      const next = !audio.isMuted();
      audio.setMuted(next);
      return next;
    },
    onToggleClean: toggleClean,
    onStick: (x, y) => input.setStickVector(x, y),
  });

  const perfTimer = window.setInterval(() => hud.updateStats(world.getStats()), 450);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'h' || e.key === 'H') toggleClean();
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('beforeunload', () => {
    window.clearInterval(perfTimer);
    window.removeEventListener('keydown', onKeyDown);
    input.dispose();
    world.dispose();
    audio.dispose();
  });
}

bootstrap();
