import type { TimeMood } from '../audio/soundEngine';
import type { WorldStats } from '../scene/concourseWorld';

export interface HudCallbacks {
  onEnter: () => void;
  onMood: (mood: TimeMood) => void;
  onPulseFx: () => void;
  onToggleAudio: () => boolean;
  onToggleClean: () => void;
  onStick: (x: number, y: number) => void;
}

export class ConcourseHud {
  private readonly titleEl: HTMLDivElement;
  private readonly hudEl: HTMLDivElement;
  private readonly zoneEl: HTMLSpanElement;
  private readonly perfEl: HTMLSpanElement;
  private readonly audioBtn: HTMLButtonElement;
  private readonly knob: HTMLDivElement;
  private stickActiveId = -1;

  constructor(root: HTMLElement, private readonly cb: HudCallbacks) {
    this.titleEl = document.createElement('div');
    this.titleEl.className = 'title-overlay';
    this.titleEl.innerHTML = `
      <div class="title-inner">
        <div class="eyebrow">FLOOR 01 · TOWER CONCOURSE</div>
        <h1>While I Was Away</h1>
        <p class="tagline">A persistent world keeps moving when you disconnect.</p>
        <button type="button" class="enter-btn" id="btn-enter">ENTER CONCOURSE</button>
      </div>`;

    this.hudEl = document.createElement('div');
    this.hudEl.className = 'hud-layer hidden';
    this.hudEl.innerHTML = `
      <header class="topbar">
        <div class="chip zone-chip"><span class="pulse-dot"></span><span id="zone-name">CONCOURSE 01</span></div>
        <div class="right-group">
          <span class="chip muted" id="perf-chip">-- FPS</span>
          <button type="button" class="chip-btn" id="btn-audio">AUDIO ON</button>
          <button type="button" class="chip-btn" id="btn-clean">[H]</button>
        </div>
      </header>
      <footer class="bottombar">
        <div class="controls-left">
          <div class="joystick" id="stick-base" aria-label="Move Joystick">
            <div class="joystick-knob" id="stick-knob"></div>
          </div>
          <span class="hint">WASD + Shift · Drag Orbit · Scroll Zoom</span>
        </div>
        <div class="mood-bar">
          <button type="button" data-mood="twilight" class="active">Twilight</button>
          <button type="button" data-mood="midnight">Midnight Proxy</button>
          <button type="button" data-mood="dawn">Dawn</button>
          <button type="button" class="accent-btn" id="btn-fx">Pulse FX</button>
        </div>
      </footer>`;

    this.zoneEl = this.hudEl.querySelector('#zone-name') as HTMLSpanElement;
    this.perfEl = this.hudEl.querySelector('#perf-chip') as HTMLSpanElement;
    this.audioBtn = this.hudEl.querySelector('#btn-audio') as HTMLButtonElement;
    this.knob = this.hudEl.querySelector('#stick-knob') as HTMLDivElement;

    root.append(this.hudEl, this.titleEl);
    this.bindEvents();
  }

  updateStats(stats: WorldStats): void {
    this.zoneEl.textContent = stats.zone;
    this.perfEl.textContent = `${stats.fps} FPS · ${stats.drawCalls} draws`;
  }

  private bindEvents(): void {
    this.titleEl.querySelector('#btn-enter')?.addEventListener('click', () => {
      this.titleEl.classList.add('hidden');
      this.hudEl.classList.remove('hidden');
      this.cb.onEnter();
    });

    this.hudEl.querySelectorAll<HTMLButtonElement>('button[data-mood]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mood = btn.dataset.mood as TimeMood;
        this.hudEl.querySelectorAll<HTMLButtonElement>('button[data-mood]').forEach((b) =>
          b.classList.toggle('active', b === btn),
        );
        this.cb.onMood(mood);
      });
    });

    this.hudEl.querySelector('#btn-fx')?.addEventListener('click', () => this.cb.onPulseFx());
    this.hudEl.querySelector('#btn-clean')?.addEventListener('click', () => this.cb.onToggleClean());
    this.audioBtn.addEventListener('click', () => {
      const muted = this.cb.onToggleAudio();
      this.audioBtn.textContent = muted ? 'AUDIO OFF' : 'AUDIO ON';
    });

    // Touch / pointer virtual thumbstick
    const base = this.hudEl.querySelector('#stick-base') as HTMLDivElement;
    const maxR = 34;
    const updateStick = (clientX: number, clientY: number) => {
      const rect = base.getBoundingClientRect();
      let dx = clientX - (rect.left + rect.width / 2);
      let dy = clientY - (rect.top + rect.height / 2);
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.cb.onStick(dx / maxR, dy / maxR);
    };
    base.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.stickActiveId = e.pointerId;
      base.setPointerCapture(e.pointerId);
      updateStick(e.clientX, e.clientY);
    });
    base.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickActiveId) updateStick(e.clientX, e.clientY);
    });
    const resetStick = (e: PointerEvent) => {
      if (e.pointerId !== this.stickActiveId) return;
      this.stickActiveId = -1;
      this.knob.style.transform = 'translate(0px, 0px)';
      this.cb.onStick(0, 0);
    };
    base.addEventListener('pointerup', resetStick);
    base.addEventListener('pointercancel', resetStick);
  }
}
