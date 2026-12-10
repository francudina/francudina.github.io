import { mountSceneBook } from './scene-book.mjs?v=20261210-dark-gutter-176';
export function resumeSpeed(current, target, elapsed) {
  return current + (target-current) * (1-Math.exp(-elapsed/650));
}
const rail = typeof document !== 'undefined' && document.querySelector('#sceneRail');
if(rail)mountSceneBook(rail);
