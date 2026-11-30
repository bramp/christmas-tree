import { TreeViewer } from './scene/viewer.js';

export const APP_TITLE = '3D Christmas Tree Simulator';

export function bootstrapApp(container: HTMLElement): TreeViewer {
  const viewer = new TreeViewer({ container });
  viewer.start();
  container.dataset.ready = 'true';
  return viewer;
}

if (typeof document !== 'undefined') {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (app) {
    bootstrapApp(app);
  }
}
