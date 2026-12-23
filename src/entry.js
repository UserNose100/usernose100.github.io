import { initUniverse } from './universe.js';

const canvas = document.getElementById('universe');
const fail = () => {
  document.documentElement.classList.add('no-webgl');
  window.dispatchEvent(new Event('universe:ready'));
};
try {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  if (!gl) throw new Error('WebGL unavailable');
  initUniverse({
    canvas,
    onReady: () => {
      document.documentElement.classList.add('has-webgl');
      window.dispatchEvent(new Event('universe:ready'));
    },
    onFail: fail,
  });
} catch (e) {
  fail();
}
