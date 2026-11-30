import type { LedMode, TreeStyle } from '../scene/christmasTree.js';
import type { TreeViewer } from '../scene/viewer.js';

export interface ControlsPanelOptions {
  container: HTMLElement;
  viewer: TreeViewer;
}

function isTreeStyle(value: string | undefined): value is TreeStyle {
  return value === 'fractal' || value === 'cone';
}

function isLedMode(value: string | undefined): value is LedMode {
  return value === 'twinkle' || value === 'steady' || value === 'off';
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
    const initialStyle = tree.getTreeStyle();
    const initialLedMode = tree.getLedMode();
    const ornamentsChecked = tree.ornaments.group.visible ? 'checked' : '';
    const starChecked = tree.starMesh.visible ? 'checked' : '';
    const wireChecked = (tree.strandWire?.visible ?? true) ? 'checked' : '';
    const autoRotateChecked = this.viewer.controls.autoRotate ? 'checked' : '';

    this.element.innerHTML = `
      <div class="controls-header">Scene Controls</div>

      <div class="control-row">
        <span class="control-label">Tree Style</span>
        <div class="segmented-group" data-group="treeStyle" role="group" aria-label="Tree Style">
          <button type="button" data-value="fractal">Fractal</button>
          <button type="button" data-value="cone">Cone</button>
        </div>
      </div>

      <div class="control-row">
        <span class="control-label">LEDs</span>
        <div class="segmented-group" data-group="ledMode" role="group" aria-label="LED Mode">
          <button type="button" data-value="twinkle">Twinkle</button>
          <button type="button" data-value="steady">Steady</button>
          <button type="button" data-value="off">Off</button>
        </div>
      </div>

      <div class="control-divider"></div>

      <label class="toggle-row">
        <span>Ornaments</span>
        <input type="checkbox" data-toggle="ornaments" ${ornamentsChecked} />
      </label>

      <label class="toggle-row">
        <span>Star Topper</span>
        <input type="checkbox" data-toggle="star" ${starChecked} />
      </label>

      <label class="toggle-row">
        <span>LED Wire</span>
        <input type="checkbox" data-toggle="wire" ${wireChecked} />
      </label>

      <label class="toggle-row">
        <span>Auto-Rotate</span>
        <input type="checkbox" data-toggle="autoRotate" ${autoRotateChecked} />
      </label>
    `;

    // Segmented button groups
    const styleGroup = this.element.querySelector<HTMLElement>('[data-group="treeStyle"]');
    if (styleGroup) {
      this.setActiveSegment(styleGroup, initialStyle);
      styleGroup.addEventListener('click', (event) => {
        if (!(event.target instanceof Element)) return;
        const btn = event.target.closest<HTMLButtonElement>('button[data-value]');
        const value = btn?.dataset.value;
        if (!isTreeStyle(value)) return;
        tree.setTreeStyle(value);
        this.setActiveSegment(styleGroup, value);
      });
    }

    const ledGroup = this.element.querySelector<HTMLElement>('[data-group="ledMode"]');
    if (ledGroup) {
      this.setActiveSegment(ledGroup, initialLedMode);
      ledGroup.addEventListener('click', (event) => {
        if (!(event.target instanceof Element)) return;
        const btn = event.target.closest<HTMLButtonElement>('button[data-value]');
        const value = btn?.dataset.value;
        if (!isLedMode(value)) return;
        tree.setLedMode(value);
        this.setActiveSegment(ledGroup, value);
      });
    }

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
      const isActive = btn.dataset.value === activeValue;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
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
