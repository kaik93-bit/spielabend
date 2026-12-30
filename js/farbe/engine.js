// Keller-Farbchaos: Zeichner, Szene, Kamera und die zentrale Schleife. Kennt weder Regeln noch Figuren.
import * as THREE from 'three';

const STEP = 0.05, RATIO = 1.75; // längster Zeitschritt in s, höchste Bildpunktdichte

export function createEngine(root, canvas) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { throw new Error('webgl'); }
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // weich über shadow.radius der Lampe

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(78, 1, 0.05, 120);
  camera.rotation.order = 'YXZ'; // erst drehen, dann neigen
  scene.add(camera);

  // ---- Größe: immer genau das Element, nichts scrollt ----
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block' });
  let ratio = Math.min(devicePixelRatio || 1, RATIO), stale = true;
  function resize() {
    stale = false;
    const w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  // Erst im nächsten Bild anwenden: Größe setzen leert die Fläche, sonst blitzt es
  const watchSize = new ResizeObserver(() => { stale = true; });
  watchSize.observe(root);
  resize();

  // ---- Grafikkarte weg (Treiber, Ruhezustand): Spiel läuft weiter, gezeichnet wird erst wieder danach ----
  let lost = false;
  const onLost = e => { e.preventDefault(); lost = true; };
  const onBack = () => { lost = false; stale = true; };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onBack);

  // ---- Zu langsam? Erst weniger Bildpunkte, dann ohne Schatten ----
  let slow = 0, frames = 0;
  function pace(dt) {
    if (document.hidden || dt > 0.5 || ++frames < 90) return;
    slow = dt > 1 / 38 ? slow + 1 : Math.max(0, slow - 1);
    if (slow < 60) return;
    slow = frames = 0;
    if (ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.75); stale = true; } else scene.traverse(o => { if (o.isLight && o.castShadow) o.castShadow = false; });
  }

  // ---- Wackeln: nur für das eine Bild, danach steht die Kamera wieder exakt wie vorher ----
  let power = 0, time = 0;
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), jolt = new THREE.Quaternion(), bend = new THREE.Euler();
  const wave = n => Math.sin(time * 47 + n * 5.1) * 0.6 + Math.sin(time * 83 + n * 9.7) * 0.4;
  function draw(dt) {
    if (stale) resize();
    if (lost) return;
    const k = power * power;
    power = Math.max(0, power - dt * 1.7);
    if (k < 0.0005) { renderer.render(scene, camera); return; }
    pos.copy(camera.position); quat.copy(camera.quaternion);
    camera.quaternion.multiply(jolt.setFromEuler(bend.set(wave(1) * k * 0.045, wave(2) * k * 0.045, wave(3) * k * 0.06)));
    camera.position.x += wave(4) * k * 0.05;
    camera.position.y += wave(5) * k * 0.05;
    renderer.render(scene, camera);
    camera.position.copy(pos); camera.quaternion.copy(quat);
    camera.updateMatrixWorld(true);
  }

  let job = 0, fn = null, last = 0;
  function loop(now) {
    job = requestAnimationFrame(loop);
    const real = Math.max(0, (now - last) / 1000), dt = Math.min(STEP, real);
    last = now;
    time += dt;
    fn?.(dt);
    if (!job) return; // fn hat angehalten oder alles abgebaut
    draw(dt);
    pace(real);
  }
  const stop = () => { cancelAnimationFrame(job); job = 0; };

  return {
    renderer, scene, camera, resize, stop,
    start(next) { stop(); fn = next; last = performance.now(); job = requestAnimationFrame(loop); },
    // n von 0 bis 1: 0.2 spürbar, 0.5 kräftig, 1 heftig
    shake(n) { if (!calm) power = Math.min(1, Math.max(power, n)); },
    get lost() { return lost; },
    dispose() {
      stop();
      fn = null;
      watchSize.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onBack);
      // Was andere Teile übersehen haben
      scene.traverse(o => {
        o.geometry?.dispose();
        for (const m of [o.material].flat()) if (m) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); }
        o.shadow?.dispose?.();
      });
      scene.clear();
      renderer.renderLists.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
