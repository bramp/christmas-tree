import type { LedMode, TreeStyle } from '../scene/christmasTree.js';
import type { TreeViewer } from '../scene/viewer.js';

export interface ControlsPanelOptions {
  container: HTMLElement;
  viewer: TreeViewer;
}

export class ControlsPanel {
  public readonly element: HTMLElement;
  private readonly viewer: TreeViewer;

  public constructor(options: ControlsPanelOptions) {
    this.viewer = options.viewer;
    this.element = document.createElement('aside');
    this.element.className = 'controls-panel';
    this.element.setAttribute('aria-label', 'Scene Controls');

    this.render();
    options.container.appendChild(this.element);
  }

  private render(): void {
    const tree = this.viewer.tree;

    this.element.innerHTML = `
      <div class="controls-header">Scene Controls</div>

      <div class="control-row">
        <span class="control-label">Tree Style</span>
        <div class="segmented-group" data-group="treeStyle">
          <button type="button" data-value="fractal" class="active">Fractal</button>
          <button type="button" data-value="cone">Cone</button>
        </div>
      </div>

      <div class="control-row">
        <span class="control-label">LEDs</span>
        <div class="segmented-group" data-group="ledMode">
          <button type="button" data-value="twinkle" class="active">Twinkle</button>
          <button type="button" data-value="steady">Steady</button>
          <button type="button" data-value="off">Off</button>
        </div>
      </div>

      <div class="control-divider"></div>

      <label class="toggle-row">
        <span>Ornaments</span>
        <input type="checkbox" data-toggle="ornaments" checked />
      </label>

      <label class="toggle-row">
        <span>Star Topper</span>
        <input type="checkbox" data-toggle="star" checked />
      </label>

      <label class="toggle-row">
        <span>LED Wire</span>
        <input type="checkbox" data-toggle="wire" checked />
      </label>

      <label class="toggle-row">
        <span>Auto-Rotate</span>
        <input type="checkbox" data-toggle="autoRotate" />
      </label>
    `;

    // Segmented button groups
    const styleGroup = this.element.querySelector<HTMLElement>('[data-group="treeStyle"]');
    styleGroup?.addEventListener('click', (event) => {
      const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-value]');
      if (!btn) return;
      const value = btn.dataset.value as TreeStyle;
      tree.setTreeStyle(value);
      this.viewer.tree.ornaments.updateReflections(this.viewer.renderer, this.viewer.scene);
      this.setActiveSegment(styleGroup, value);
    });

    const ledGroup = this.element.querySelector<HTMLElement>('[data-group="ledMode"]');
    ledGroup?.addEventListener('click', (event) => {
      const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-value]');
      if (!btn) return;
      const value = btn.dataset.value as LedMode;
      tree.setLedMode(value);
      this.viewer.tree.ornaments.updateReflections(this.viewer.renderer, this.viewer.scene);
      this.setActiveSegment(ledGroup, value);
    });

    // Checkboxes
    this.bindToggle('ornaments', (checked) => tree.setOrnamentsVisible(checked));
    this.bindToggle('star', (checked) => tree.setStarVisible(checked));
    this.bindToggle('wire', (checked) => tree.setStrandWireVisible(checked));
    this.bindToggle('autoRotate', (checked) => {
      this.viewer.controls.autoRotate = checked;
      this.viewer.controls.autoRotateSpeed = 1.4;
    });
  }

  private setActiveSegment(groupEl: HTMLElement, activeValue: string): void {
    const buttons = groupEl.querySelectorAll<HTMLButtonElement>('button[data-value]');
    for (const btn of buttons) {
      btn.classList.toggle('active', btn.dataset.value === activeValue);
    }
  }

  private bindToggle(name: string, onChange: (checked: boolean) => void): void {
    const input = this.element.querySelector<HTMLInputElement>(`input[data-toggle="${name}"]`);
    input?.addEventListener('change', () => {
      onChange(input.checked);
    });
  }

  public dispose(): void {
    this.element.remove();
  }
}
