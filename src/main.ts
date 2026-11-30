export const APP_TITLE = '3D Christmas Tree Simulator';

if (typeof document !== 'undefined') {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (app) {
    app.dataset.ready = 'true';
  }
}
