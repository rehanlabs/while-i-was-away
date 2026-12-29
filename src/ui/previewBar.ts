import type { CameraPreset, TimeMood, WorldStats } from '../scene/plazaWorld';

export interface PreviewCallbacks {
  onMood: (mood: TimeMood) => void;
  onCamera: (preset: CameraPreset) => void;
  onWalkVisitor: () => void;
  onTradeFx: () => void;
  onToggleAudio: () => boolean;
  onToggleClean: () => void;
}

export class PreviewBar {
  private readonly loaderEl: HTMLDivElement;
  private readonly barFill: HTMLDivElement;
  private readonly loaderText: HTMLParagraphElement;
  private readonly hudEl: HTMLDivElement;
  private readonly perfEl: HTMLSpanElement;
  private readonly audioBtn: HTMLButtonElement;
  private mood: TimeMood = 'twilight';
  private preset: CameraPreset = 'stall';

  constructor(root: HTMLElement, private readonly cb: PreviewCallbacks) {
    this.loaderEl = document.createElement('div');
    this.loaderEl.className = 'loading-overlay';
    this.loaderEl.innerHTML = `
      <div class="loading-card">
        <div class="badge">FLOOR ONE</div>
        <h1>While I Was Away</h1>
        <p class="loader-msg">Preparing Cross-Realm Guild Plaza…</p>
        <div class="progress-track"><div class="progress-fill"></div></div>
      </div>`;
    this.barFill = this.loaderEl.querySelector('.progress-fill') as HTMLDivElement;
    this.loaderText = this.loaderEl.querySelector('.loader-msg') as HTMLParagraphElement;

    this.hudEl = document.createElement('div');
    this.hudEl.className = 'hud-layer';
    this.hudEl.innerHTML = `
      <header class="topbar">
        <div class="title-chip">
          <span class="dot"></span>
          <strong>Floor One</strong>
          <span class="sub">Step 3 Audio &amp; Juice</span>
        </div>
        <div class="right-chips">
          <span class="stat-chip" id="perf-chip">-- FPS</span>
          <button type="button" class="icon-btn" id="btn-audio" aria-label="Toggle Sound">Sound: ON</button>
          <button type="button" class="icon-btn" id="btn-clean" aria-label="Toggle Clean View">[H]</button>
        </div>
      </header>
      <footer class="dock">
        <div class="group">
          <button type="button" data-mood="twilight" class="active">Twilight</button>
          <button type="button" data-mood="midnight">Midnight (Proxy)</button>
          <button type="button" data-mood="dawn">Dawn</button>
        </div>
        <div class="group">
          <button type="button" data-cam="orbit">Orbit</button>
          <button type="button" data-cam="stall" class="active">Stall TPP</button>
          <button type="button" data-cam="gate">Gate</button>
        </div>
        <button type="button" class="icon-btn" id="btn-fx">Trade FX</button>
        <button type="button" class="cta" id="btn-walk">Walk Visitor</button>
      </footer>`;

    this.perfEl = this.hudEl.querySelector('#perf-chip') as HTMLSpanElement;
    this.audioBtn = this.hudEl.querySelector('#btn-audio') as HTMLButtonElement;
    root.append(this.hudEl, this.loaderEl);
    this.bindEvents();
  }

  setProgress(loaded: number, total: number, label: string): void {
    this.barFill.style.width = `${Math.round((loaded / Math.max(1, total)) * 100)}%`;
    this.loaderText.textContent = `Loading ${label} (${loaded}/${total})`;
  }

  hideLoader(): void {
    this.loaderEl.classList.add('hidden');
  }

  updateStats(stats: WorldStats): void {
    this.perfEl.textContent = `${stats.fps} FPS | ${stats.drawCalls} draws`;
  }

  private bindEvents(): void {
    this.hudEl.querySelectorAll<HTMLButtonElement>('button[data-mood]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.mood = btn.dataset.mood as TimeMood;
        this.syncActive('button[data-mood]', 'data-mood', this.mood);
        this.cb.onMood(this.mood);
      });
    });
    this.hudEl.querySelectorAll<HTMLButtonElement>('button[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.preset = btn.dataset.cam as CameraPreset;
        this.syncActive('button[data-cam]', 'data-cam', this.preset);
        this.cb.onCamera(this.preset);
      });
    });
    this.hudEl.querySelector('#btn-walk')?.addEventListener('click', () => this.cb.onWalkVisitor());
    this.hudEl.querySelector('#btn-fx')?.addEventListener('click', () => this.cb.onTradeFx());
    this.audioBtn.addEventListener('click', () => {
      const muted = this.cb.onToggleAudio();
      this.audioBtn.textContent = muted ? 'Sound: OFF' : 'Sound: ON';
    });
    this.hudEl.querySelector('#btn-clean')?.addEventListener('click', () => this.cb.onToggleClean());
  }

  private syncActive(selector: string, attr: string, value: string): void {
    this.hudEl.querySelectorAll<HTMLButtonElement>(selector).forEach((el) => {
      el.classList.toggle('active', el.getAttribute(attr) === value);
    });
  }
}
