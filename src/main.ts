import { TreeViewer } from './scene/viewer.js';
import { ControlsPanel } from './ui/controls.js';

export const APP_TITLE = '3D Christmas Tree Simulator';

export interface AppInstance {
  viewer: TreeViewer;
  controls: ControlsPanel;
  dispose: () => void;
}

export function bootstrapApp(container: HTMLElement): AppInstance {
  const viewer = new TreeViewer({ container });
  const controls = new ControlsPanel({ container, viewer });
  viewer.start();
  container.dataset.ready = 'true';
  return {
    viewer,
    controls,
    dispose: () => {
      controls.dispose();
      viewer.dispose();
    },
  };
}

if (typeof document !== 'undefined') {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (app) {
    bootstrapApp(app);
  }
}
