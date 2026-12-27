// Golem's 3D kit for games and for looking at models. It is put into a page as one script, together with the models the page uses, so
// everything works without internet. Built with build.mjs into src/main/blender/golem3d.txt.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const LOOKS = {
  studio: ['#e9ebee', '#cfd3d9', '#ffffff', 2.2, '#ffffff', '#9aa0a8', 0.9], dark: ['#0c0d11', '#1a1c22', '#ffe2b8', 2.6, '#5c6a88', '#08090c', 0.35], day: ['#9fd0f5', '#e6f2fa', '#fff3dc', 3, '#cfe6ff', '#6d8a52', 0.8], sunset: ['#f0a060', '#f6c48c', '#ffb066', 3, '#ffc9a0', '#6a4a52', 0.55], night: ['#0a1430', '#16244a', '#a9c2ff', 1.6, '#3a5088', '#0a0f1e', 0.3],
  space: ['#050609', '#0a0c14', '#ffffff', 2.8, '#33405e', '#050609', 0.25], neon: ['#120a24', '#24103e', '#ff5fd2', 2.2, '#36d6ff', '#12061e', 0.35], snow: ['#cfe0ee', '#eef5fa', '#fff6e8', 2.6, '#e4f0ff', '#b9c8d8', 0.9], underwater: ['#0a4a68', '#0e6c8a', '#bff2ff', 2.2, '#3fb4d0', '#06303f', 0.5]
};
const GROUNDS = { grass: '#6fa544', field: '#5a9a48', sand: '#d9bd8a', snow: '#f1f5fa', wet: '#15151c', concrete: '#8d8f92', wood: '#a9743f', court: '#cf9656', ice: '#cfe6f2', dirt: '#6d4f36', water: '#1c6d8c', studio: '#d9dce1' };
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches, bytes = b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };

// 3D needs the graphics card. A PC that will not give it one says so in plain words and not with an empty page.
function picture(into) {
  try { return new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch {
    const p = document.createElement('p'); p.textContent = '3D pictures are switched off on this PC. Its graphics driver may need an update.'; Object.assign(p.style, { font: '16px/1.5 system-ui, sans-serif', maxWidth: '34ch', margin: '18vh auto 0', padding: '0 20px', textAlign: 'center' }); into.append(p); throw new Error(p.textContent);
  }
}
function start({ look = 'day', ground = '', into = document.body, shadows = true, fog = true } = {}) {
  const L = LOOKS[look] || LOOKS.day, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.05, 2000), renderer = picture(into), canvas = renderer.domElement;
  renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping; scene.background = new THREE.Color(L[0]); if (fog) scene.fog = new THREE.Fog(new THREE.Color(L[1]), 40, 160);
  if (into === document.body) { document.documentElement.style.height = '100%'; Object.assign(document.body.style, { margin: 0, height: '100%', overflow: 'hidden' }); } Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none', outline: 'none' }); canvas.tabIndex = 0; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', document.title || 'A 3D scene'); into.append(canvas);
  const room = new THREE.PMREMGenerator(renderer); scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = L[6] * 0.5;
  const sun = new THREE.DirectionalLight(L[2], L[3]); sun.position.set(-9, 16, 11); sun.castShadow = shadows; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 70 }); scene.add(sun, sun.target, new THREE.HemisphereLight(L[4], L[5], 1.1));
  let floor = null; if (ground && ground !== 'none') { floor = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: GROUNDS[ground] || ground, roughness: ['wet', 'ice', 'water', 'court'].includes(ground) ? 0.25 : 0.95 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor); }
  camera.position.set(0, 5, 10); camera.lookAt(0, 1, 0);

  // ---- things ----
  const place = (o, { at = [0, 0, 0], turn = 0, scale = 1 } = {}) => { o.position.set(...at); Array.isArray(turn) ? o.rotation.set(...turn.map(v => v * Math.PI / 180)) : o.rotation.y = turn * Math.PI / 180; Array.isArray(scale) ? o.scale.set(...scale) : o.scale.setScalar(scale); o.traverse(x => { if (x.isMesh) { x.castShadow = shadows; x.receiveShadow = shadows; } }); scene.add(o); return o; };
  const mesh = (geometry, o = {}) => place(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: o.color || '#b9bcc2', roughness: o.rough ?? 0.5, metalness: o.metal ?? 0, ...(o.glow ? { emissive: o.color || '#ffffff', emissiveIntensity: o.glow } : {}), ...(o.clear < 1 ? { transparent: true, opacity: o.clear } : {}) })), o);
  const box = (o = {}) => mesh(new THREE.BoxGeometry(...(Array.isArray(o.size) ? o.size : Array(3).fill(o.size || 1))), o), ball = (o = {}) => mesh(new THREE.SphereGeometry(o.r || 0.5, 32, 20), o), cylinder = (o = {}) => mesh(new THREE.CylinderGeometry(o.r2 ?? o.r ?? 0.5, o.r ?? 0.5, o.h || 1, 32), o);
  const mixers = new Set(), read = new Map();
  async function model(id, o = {}) {
    const data = (window.golem3dModels || {})[id]; if (!data) throw new Error(`There is no model "${id}" in this page. Use the id that make_3d gave.`); if (!read.has(id)) read.set(id, new Promise((ok, no) => new GLTFLoader().parse(bytes(data), '', ok, no))); const file = await read.get(id), body = file.scene.clone(true), all = new THREE.Group(); all.add(body); place(all, o);
    const mix = file.animations.length ? new THREE.AnimationMixer(body) : null, runs = mix ? file.animations.map(a => mix.clipAction(a)) : []; if (mix) mixers.add(mix); all.play = (speed = 1) => { for (const r of runs) { r.timeScale = speed; r.paused = false; r.play(); } return all; }; all.stop = () => { for (const r of runs) r.stop(); return all; }; all.moves = runs.length > 0;
    all.part = name => { let hit = null; body.traverse(x => { if (!hit && (x.name === name || x.name === name.replace(/[\s.]/g, '_') || x.userData.name === name)) hit = x; }); return hit; }; return all;
  }
  const remove = o => { if (o) { o.removeFromParent(); } };

  // ---- keys, taps and a thumb ----
  const down = new Set(), names = e => [e.code, e.key, e.key?.toLowerCase(), e.code?.replace(/^Key|^Digit/, ''), e.code?.replace(/^Key/, '').toLowerCase()]; let taps = 0, thumb = null; const game = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
  addEventListener('keydown', e => { if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return; if (game.has(e.code) && e.target?.tagName !== 'BUTTON') e.preventDefault(); if (!e.repeat && ['Space', 'Enter'].includes(e.code) && e.target?.tagName !== 'BUTTON') taps++; for (const n of names(e)) down.add(n); }); addEventListener('keyup', e => { for (const n of names(e)) down.delete(n); }); addEventListener('blur', () => down.clear());
  canvas.addEventListener('pointerdown', e => { taps++; canvas.focus({ preventScroll: true }); if (e.pointerType === 'touch' || e.pointerType === 'pen') { thumb = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; } }); addEventListener('pointermove', e => { if (thumb?.id === e.pointerId) { thumb.dx = e.clientX - thumb.x; thumb.dy = e.clientY - thumb.y; } }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (thumb?.id === e.pointerId) thumb = null; });
  const key = n => down.has(n), move = () => { let x = (key('ArrowRight') || key('KeyD')) - (key('ArrowLeft') || key('KeyA')), y = (key('ArrowUp') || key('KeyW')) - (key('ArrowDown') || key('KeyS')); if (thumb) { x = Math.max(-1, Math.min(1, thumb.dx / 60)); y = Math.max(-1, Math.min(1, -thumb.dy / 60)); if (Math.hypot(x, y) < 0.15) x = y = 0; } const l = Math.hypot(x, y); return l > 1 ? { x: x / l, y: y / l } : { x, y }; }, tapped = () => { const n = taps > 0; taps = 0; return n; };
  const A = new THREE.Box3(), B = new THREE.Box3(), touch = (a, b, room = 0) => { if (!a?.parent || !b?.parent) return false; A.setFromObject(a).expandByScalar(room); return A.intersectsBox(B.setFromObject(b)); };

  // ---- the camera ----
  let who = null, how = null; const aim = new THREE.Vector3(), goal = new THREE.Vector3(), eye = new THREE.Vector3(); const follow = (o, { back = 8, up = 4, side = 0, ahead = 2, soft = 5, turn = false } = {}) => { who = o; how = { back, up, side, ahead, soft, turn }; if (o) chase(1e3); };
  function chase(dt) { const k = STILL ? 1 : 1 - Math.exp(-how.soft * dt), a = how.turn ? who.rotation.y : 0; eye.set(how.side, how.up, how.back).applyAxisAngle(THREE.Object3D.DEFAULT_UP, how.turn ? a + Math.PI : 0).add(who.position); goal.set(0, 1, how.turn ? how.ahead : -how.ahead).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a).add(who.position); camera.position.lerp(eye, k); aim.lerp(goal, k); camera.lookAt(aim); }

  // ---- words ----
  const layer = document.createElement('div'); layer.innerHTML = '<div data-hud></div><div data-say aria-live="polite"></div>'; Object.assign(layer.style, { position: into === document.body ? 'fixed' : 'absolute', inset: 0, pointerEvents: 'none', color: '#fff', font: '600 18px/1.35 system-ui, sans-serif', textShadow: '0 1px 6px rgba(0,0,0,.55)', zIndex: 5 }); const [top, mid] = layer.children; Object.assign(top.style, { position: 'absolute', left: '20px', top: '16px', whiteSpace: 'pre-line' }); Object.assign(mid.style, { position: 'absolute', left: '50%', top: '42%', transform: 'translate(-50%,-50%)', fontSize: 'clamp(24px, 5vw, 44px)', textAlign: 'center', whiteSpace: 'pre-line', width: 'min(90%, 640px)' }); into.append(layer);
  const hud = t => { t = String(t); if (top.textContent !== t) top.textContent = t; }, say = t => { mid.textContent = String(t ?? ''); };

  // ---- sound ---- made here, so no files are needed
  let audio = null; const NOTES = { coin: [[880, 0, 0.08], [1320, 0.08, 0.16]], jump: [[300, 0, 0.16, 620]], hit: [[180, 0, 0.18, 60, 'square']], win: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.3]], lose: [[392, 0, 0.18], [330, 0.18, 0.18], [262, 0.36, 0.36]] };
  const sound = (name, loud = 0.12) => { try { audio ||= new AudioContext(); audio.resume(); for (const [f, at, len, to = f, type = 'triangle'] of NOTES[name] || NOTES.coin) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + 0.02); } } catch { /* a game works without sound */ } };

  // ---- the clock ----
  const jobs = new Set(); let last = 0, at = 0; const every = fn => { jobs.add(fn); return () => jobs.delete(fn); };
  // A frame can be there before it has a size, and then hears of no change later. So the picture itself is watched, not only the window.
  let was = ''; const fit = () => { const w = Math.max(1, canvas.clientWidth || innerWidth), h = Math.max(1, canvas.clientHeight || innerHeight), dots = Math.min(devicePixelRatio || 1, 2), now = [w, h, dots].join(); if (now === was) return; was = now; renderer.setPixelRatio(dots); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }; fit(); addEventListener('resize', fit); new ResizeObserver(fit).observe(canvas);
  renderer.setAnimationLoop(now => { const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now; at += dt; for (const fn of jobs) fn(dt, at); for (const m of mixers) m.update(dt); if (who) { chase(dt); sun.target.position.copy(who.position); sun.position.copy(who.position).add(eye.set(-9, 16, 11)); } renderer.render(scene, camera); });
  return { THREE, scene, camera, renderer, canvas, sun, floor, box, ball, cylinder, model, remove, add: o => (scene.add(o), o), key, move, tapped, touch, follow, hud, say, sound, every, near: (a, b, r = 1) => a.position.distanceTo(b.position) < r };
}
// The page that shows one model: turn it, look closer, and see it move.
async function view(id, { look = 'studio' } = {}) {
  const g = start({ look, fog: false }), o = await g.model(id); if (o.moves && !STILL) o.play(); const box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), far = Math.max(size.x, size.y, size.z, 0.01); g.sun.shadow.camera.left = g.sun.shadow.camera.bottom = -far * 1.5; g.sun.shadow.camera.right = g.sun.shadow.camera.top = far * 1.5; g.sun.position.set(mid.x - far, box.max.y + far * 1.6, mid.z + far * 1.2); g.sun.target.position.copy(mid); g.sun.shadow.camera.near = far * 0.1; g.sun.shadow.camera.far = far * 6; g.sun.shadow.camera.updateProjectionMatrix(); g.sun.shadow.normalBias = far * 0.004;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(far * 6, 64), new THREE.ShadowMaterial({ opacity: 0.22 })); disc.rotation.x = -Math.PI / 2; disc.position.set(mid.x, box.min.y - far * 0.001, mid.z); disc.receiveShadow = true; g.scene.add(disc); g.camera.near = far / 100; g.camera.far = far * 100; g.camera.position.set(mid.x + far * 0.95, mid.y + far * 0.55, mid.z + far * 1.5); g.camera.updateProjectionMatrix();
  const c = new OrbitControls(g.camera, g.canvas); c.target.copy(mid); c.enableDamping = !STILL; c.minDistance = far * 0.4; c.maxDistance = far * 8; c.autoRotate = !STILL && !o.moves; c.autoRotateSpeed = 1.6; c.addEventListener('start', () => { c.autoRotate = false; }); c.keyPanSpeed = 20; c.listenToKeyEvents(g.canvas); c.update(); g.every(() => c.update()); return g;
}
window.golem3d = { start, view, THREE, version: 1 };
