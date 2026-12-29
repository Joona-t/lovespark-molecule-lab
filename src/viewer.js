// The 3D stage. One renderer draws three kinds of model:
//   { kind: 'structure', atoms, bonds, lines?, nn?, hetero?, radii? }   a molecule or a block of crystal (radii: ionic radius in A per element, for a salt)
//   { kind: 'atom', z, neutrons, shells }                        nucleus and electron shells (Bohr picture)
//   { kind: 'gas', el, count }                                   single atoms, far apart
// It renders only when something changed (or while something is moving), so an idle page costs nothing.
import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { ballPoints, gasPoints } from './chem.js';

export const PARTICLE = { proton: '#ff6fbe', neutron: '#cdbfe0', electron: '#7fe0c4' };
// Lines and rims on the dark stage: opaque and light, so every part of the picture reaches 3:1 against the stage (WCAG
// 1.4.11). PRINT: the same parts on white paper.
const SCREEN = { rim: '#f6eeff', ring: '#efe4ff', cell: '#ffc4de' };
const PRINT = { rim: '#1c1020', ring: '#3a2a3a', cell: '#7a3a6a' };
/** Labels are drawn for at most this many atoms; past it the page says why there are none. */
export const LABEL_LIMIT = 400;
/** A label is never drawn smaller than this on screen (CSS px across its square): its letters stay about 11 px tall on a phone. */
export const LABEL_MIN_PX = 32;
/** A label's box, as parts of its square: across for one letter and for more, and tall. placeLabels() keeps these boxes
 *  apart and spriteFor() paints its badge to the same box, so two shown badges never overlap. */
const LABEL_BOX_W = [0.58, 0.8], LABEL_BOX_H = 0.66;   // the letters and a margin round them (0.42, 0.62, 0.6 before BUG-103)
/** Letters and badge: white on near-black plum, 19:1, whatever is behind (tools/check_layout.py measures it on screen). */
const LABEL_INK = '#ffffff', LABEL_BADGE = '#1e0912';
const PICK = '#ff2e9a';                                               // 0.6.0: the halo round a picked atom
/** What each turn and zoom button, and each key, does: one step of the same code. */
export const STEPS = ['left', 'right', 'up', 'down', 'in', 'out', 'reset'];
const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'in', '=': 'in', '-': 'out', '_': 'out', '0': 'reset', Home: 'reset' };
const UP = new THREE.Vector3(0, 1, 0), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const FALLBACK = '#b0a0b8';
/**
 * A light rim on every sphere and stick: the part of the surface seen edge-on is mixed toward uniforms.uRim, so a dark
 * atom (caesium, iodine, iridium) keeps its own colour in the middle and still has an outline at 3:1 or more against
 * the stage. Added to three's standard shader after its opaque output.
 */
function rimmed(material, uniforms) {
  material.onBeforeCompile = shader => {
    shader.uniforms.uRim = uniforms.uRim;
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform vec3 uRim;\nvoid main() {')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n\tgl_FragColor.rgb = mix( gl_FragColor.rgb, uRim, 0.9 * smoothstep( 0.55, 0.85, 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ) ) );');
  };
  material.customProgramCacheKey = () => 'rim';
  return material;
}
/** A sphere texture with dark "+" marks all round it, for protons: they differ from neutrons by shape, not only colour (WCAG 1.4.1). */
function plusTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#3a0024';
  for (const [v, cols] of [[0.5, 6], [0.27, 4], [0.73, 4]]) for (let k = 0; k < cols; k++) {
    const x = ((k + (v === 0.5 ? 0 : 0.5)) / cols) * c.width, y = v * c.height, arm = v === 0.5 ? 30 : 22, w = v === 0.5 ? 11 : 8;
    g.fillRect(x - arm, y - w / 2, arm * 2, w); g.fillRect(x - w / 2, y - arm, w, arm * 2);   // 512 x 256 over 360 x 180 degrees: square pixels at the equator
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
/** A colour three.js reads exactly ("#rrggbb"); anything else (a missing or 4-digit value) is drawn in the fallback grey, never the previous atom's colour. */
export const safeColor = c => (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : FALLBACK);
/** Sticks drawn for a bond: 2 for double, 3 for triple, 1 for everything else (an aromatic bond, type 4, is one stick, never three). */
export const sticksFor = order => (order === 2 || order === 3 ? order : 1);

export class Viewer {
  /** stage: element holding a <canvas>. look: { colorOf(el) -> '#hex', radiusOf(el) -> van der Waals radius in pm or null }. */
  /** onLost(true | false): the WebGL context was lost, or is back. */
  constructor(stage, look, { motion = true, onMotion = () => {}, onLost = () => {} } = {}) {
    this.stage = stage; this.look = look; this.motion = motion; this.onMotion = onMotion; this.onLost = onLost;
    this.style = 'ball'; this.labels = false; this.numbers = false; this.model = null; this.raf = 0; this.last = 0; this.phase = 0; this.lost = false;
    this.colors = SCREEN;
    const canvas = stage.querySelector('canvas');
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 500);
    this.scene.add(this.camera);                                   // lights ride on the camera: the lit side always faces the viewer
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x6a4a78, 1.25));
    const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(2.5, 3.5, 4); this.camera.add(key);
    const fill = new THREE.DirectionalLight(0xffd9ec, 0.7); fill.position.set(-4, -1.5, 2); this.camera.add(fill);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.sphere = new THREE.SphereGeometry(1, 40, 24);
    this.cylinder = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
    this.rim = { uRim: { value: new THREE.Color(SCREEN.rim) } };
    this.solid = rimmed(new THREE.MeshStandardMaterial({ roughness: 0.36, metalness: 0.04 }), this.rim);
    this.plus = rimmed(new THREE.MeshStandardMaterial({ roughness: 0.36, metalness: 0.04, map: plusTexture() }), this.rim);
    this.sprites = new Map();
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false; this.controls.enableDamping = false; this.controls.rotateSpeed = 0.9;
    // touch: one finger scrolls the page (touch-action: pan-y in styles.css), two fingers turn and pinch to zoom
    this.controls.touches = { ONE: -1, TWO: THREE.TOUCH.DOLLY_ROTATE };
    // OrbitControls sets touch-action: none on the canvas, which blocks the page's own scrolling under one finger. Put
    // pan-y back (0.4.0: until then the stylesheet's pan-y was overridden, and one finger on the picture did nothing)
    canvas.style.touchAction = 'pan-y';
    this._interacting = false;
    this.controls.addEventListener('start', () => { this._interacting = true; });
    this.controls.addEventListener('end', () => { this._interacting = false; });
    this.controls.addEventListener('change', () => { if (this._interacting) this.grab(); this.requestRender(); });
    canvas.addEventListener('keydown', e => this.key(e));
    // 0.6.0: a click on an atom (a press and release that did not move, not a drag that turns) picks it: onPick(index)
    this.picked = []; this.onPick = null;
    let down = null;
    canvas.addEventListener('pointerdown', e => { down = e.button === 0 ? { x: e.clientX, y: e.clientY } : null; });
    canvas.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) { down = null; return; }
      down = null;
      const i = this.atomAt(e.clientX, e.clientY);
      if (i != null && this.onPick) this.onPick(i);
    });
    // the wheel zooms the model only while the picture has focus or with Ctrl held; otherwise the page scrolls past it
    stage.addEventListener('wheel', e => { if (e.target === canvas && !e.ctrlKey && document.activeElement !== canvas) e.stopPropagation(); }, { capture: true });
    // what the model made for itself is freed while the context is lost, where WebGL's deletes are silent no-ops: freed
    // after the restore, its buffers belong to the old context and Safari logs INVALID_OPERATION for each (BUG-063)
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; this.clear(); this.onLost(true); });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.onLost(false); this.rebuild(false); this.requestRender(); });
    new ResizeObserver(() => this.resize()).observe(stage);
    // a change of device pixel ratio (browser zoom, a move to another screen) changes no CSS size, so it is watched apart
    const watch = () => matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`).addEventListener('change', () => { this.resize(); watch(); }, { once: true });
    watch();
    document.addEventListener('visibilitychange', () => { this.last = 0; this.requestRender(); });
    this.resize();
  }

  /** Grabbing, or turning by key or button, stops a spinning structure; the electrons of an atom keep going. */
  grab() { if (this.motion && this.model?.kind !== 'atom') { this.motion = false; this.onMotion(false); } }

  show(model) { this.model = model; this.rebuild(true); }
  setStyle(style) { this.style = style; this.rebuild(false); }
  setLabels(on) { this.labels = on; this.rebuild(false); }
  setMotion(on) { this.motion = on; this.last = 0; this.requestRender(); }
  reset() { this.root.rotation.set(0, 0, 0); this.fit(); }

  // ------------------------------------------------------------ building
  clear() {
    // shared geometries (sphere, cylinder) and materials (solid, plus) stay; what one object made for itself goes
    for (const o of [...this.root.children]) { this.root.remove(o); if (o.isInstancedMesh) o.dispose?.(); if (o.userData.ownGeometry) o.geometry.dispose(); if (o.userData.ownMaterial) o.material.dispose(); }
    this.electrons = null; this.labelSprites = []; this.labelBalls = []; this.atomMesh = null; this.atomBalls = null;
  }

  rebuild(refit) {
    this.clear();
    const m = this.model;
    if (!m) return;
    this.radius = m.kind === 'atom' ? this.buildAtom(m) : m.kind === 'gas' ? this.buildGas(m) : this.buildStructure(m);
    if (refit) { this.root.rotation.set(0, 0, 0); this.fit(); } else this.fit(true);   // a style change resizes the model: keep the angle, re-frame it
  }

  /** part names what the instances are, for stats(): 'atoms', 'nucleons' or 'electrons'. */
  spheres(list, part, material = this.solid) {
    const mesh = new THREE.InstancedMesh(this.sphere, material, list.length);
    mesh.userData.part = part; mesh.userData.els = list.map(s => s.el ?? null);
    list.forEach((s, i) => {
      mesh.setMatrixAt(i, tmpM.compose(new THREE.Vector3(s.x, s.y, s.z), tmpQ.identity(), tmpS.setScalar(s.r)));
      mesh.setColorAt(i, tmpC.set(s.color));
    });
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.root.add(mesh);
    return mesh;
  }

  sticks(list) {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(this.cylinder, this.solid, list.length), d = new THREE.Vector3(), mid = new THREE.Vector3();
    mesh.userData.part = 'sticks';
    list.forEach((s, i) => {
      d.subVectors(s.q, s.p); const len = d.length();
      tmpQ.setFromUnitVectors(UP, d.normalize()); mid.addVectors(s.p, s.q).multiplyScalar(0.5);
      mesh.setMatrixAt(i, tmpM.compose(mid, tmpQ, tmpS.set(s.r, len, s.r)));
      mesh.setColorAt(i, tmpC.set(s.color));
    });
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.root.add(mesh);
  }

  buildStructure(m) {
    const { radiusOf } = this.look, colorOf = el => safeColor(this.look.colorOf(el)), crystal = m.nn != null;
    // a crystal of two kinds of atom can fill space only when each kind has its own size: a salt with its ionic radii.
    // Without them (quartz) it stays ball-and-stick, since equal spheres would misdraw it.
    const ball = this.style === 'ball' || (m.hetero && !m.radii);
    this.drawnStyle = ball ? 'ball' : 'fill';
    const centre = new THREE.Vector3();
    if (!crystal) { for (const a of m.atoms) centre.add(new THREE.Vector3(a.x, a.y, a.z)); centre.multiplyScalar(1 / m.atoms.length); }
    const pos = m.atoms.map(a => new THREE.Vector3(a.x, a.y, a.z).sub(centre));
    const rOf = a => {
      if (m.radii?.[a.el]) return ball ? m.radii[a.el] * 0.5 : m.radii[a.el];   // ions: Shannon's radius, half size among the sticks
      const vdw = (radiusOf(a.el) ?? 190) / 100;
      if (!ball) return crystal ? m.nn / 2 : vdw;
      return crystal ? Math.min(clamp(vdw * 0.27, 0.3, 0.62), m.nn * 0.27) : clamp(vdw * 0.27, 0.27, 0.6);
    };
    // numbers: each atom's short name ("C1", "H3"), the names the description and the bond table use
    const names = this.numbers && m.names?.length === m.atoms.length ? m.names : null;
    // 0.7.0: m.atomColors (one '#hex' per atom, colour by charge) replaces the element colours of balls and stick halves
    const atomColor = i => (m.atomColors ? safeColor(m.atomColors[i]) : colorOf(m.atoms[i].el));
    const balls = m.atoms.map((a, i) => ({ x: pos[i].x, y: pos[i].y, z: pos[i].z, r: rOf(a), color: atomColor(i), el: a.el, text: names ? names[i] : a.el }));
    this.atomMesh = this.spheres(balls, 'atoms'); this.atomBalls = balls;
    this.drawPicked();
    if (ball) {
      const near = m.atoms.map(() => []);
      for (const b of m.bonds) { near[b.a].push(b.b); near[b.b].push(b.a); }
      const list = [], dir = new THREE.Vector3(), n = new THREE.Vector3(), off = new THREE.Vector3();
      for (const b of m.bonds) {
        const A = pos[b.a], B = pos[b.b], order = sticksFor(b.order);
        dir.subVectors(B, A).normalize();
        // side-by-side sticks of a double or triple bond lie in the plane of a neighbouring bond, as they are drawn on paper
        const c = near[b.a].find(i => i !== b.b) ?? near[b.b].find(i => i !== b.a);
        n.set(0, 0, 0); if (c != null) n.crossVectors(dir, new THREE.Vector3().subVectors(pos[c], A));
        if (n.lengthSq() < 1e-6) n.crossVectors(dir, Math.abs(dir.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0));
        off.crossVectors(n, dir).normalize();
        const r = crystal ? 0.07 : [0, 0.11, 0.075, 0.06][order], gap = [0, 0, 0.15, 0.2][order];
        const mid = new THREE.Vector3().addVectors(A, B).multiplyScalar(0.5);
        for (let k = 0; k < order; k++) {
          const shift = off.clone().multiplyScalar((k - (order - 1) / 2) * gap);
          list.push({ p: A.clone().add(shift), q: mid.clone().add(shift), r, color: atomColor(b.a) },
                    { p: mid.clone().add(shift), q: B.clone().add(shift), r, color: atomColor(b.b) });
        }
      }
      this.sticks(list);
    }
    const R = Math.max(...balls.map(s => Math.hypot(s.x, s.y, s.z) + s.r));
    if (m.lines) {                                                  // the cell outline: opaque light tubes, not 1 px lines
      const r = Math.max(0.03, R * 0.0045), mesh = new THREE.InstancedMesh(this.cylinder, new THREE.MeshBasicMaterial({ color: this.colors.cell }), m.lines.length);
      const p = new THREE.Vector3(), q = new THREE.Vector3(), d = new THREE.Vector3(), mid = new THREE.Vector3();
      m.lines.forEach(([a, b], i) => {
        p.set(...a); q.set(...b); d.subVectors(q, p); const len = d.length();
        tmpQ.setFromUnitVectors(UP, d.normalize()); mid.addVectors(p, q).multiplyScalar(0.5);
        mesh.setMatrixAt(i, tmpM.compose(mid, tmpQ, tmpS.set(r, len, r)));
      });
      mesh.userData.part = 'cell'; mesh.userData.ownMaterial = true;
      this.root.add(mesh);
    }
    // space filling: the balls are 3 to 4 times bigger, the labels are not (they named the whole ball and piled up)
    if (this.labels && balls.length <= LABEL_LIMIT) this.addLabels(balls, ball ? 1.5 : 0.8);
    return R;
  }

  buildAtom(m) {
    const total = m.z + m.neutrons, pack = 0.55;
    let s = 0.23, R = total === 1 ? s : s * Math.cbrt(total / pack);
    if (R > 1.0) { s *= 1.0 / R; R = 1.0; }
    const pts = total === 1 ? [[0, 0, 0]] : ballPoints(total);
    const nucleons = pts.map((p, i) => {
      const proton = Math.floor(((i + 1) * m.z) / total) > Math.floor((i * m.z) / total);   // protons spread evenly through the ball
      return { x: p[0] * (R - s * 0.6), y: p[1] * (R - s * 0.6), z: p[2] * (R - s * 0.6), r: s, color: proton ? PARTICLE.proton : PARTICLE.neutron, proton };
    });
    // protons on the material with "+" marks, neutrons plain: two meshes, both counted as nucleons
    const protons = nucleons.filter(n => n.proton), neutrons = nucleons.filter(n => !n.proton);
    if (protons.length) this.spheres(protons, 'nucleons', this.plus);
    if (neutrons.length) this.spheres(neutrons, 'nucleons');
    this.drawnStyle = null;
    const ringMat = new THREE.MeshBasicMaterial({ color: this.colors.ring });
    this.electrons = { shells: [], mesh: null };
    let count = 0;
    m.shells.forEach((n, i) => {
      const r = 1.7 + 1.05 * i;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 8, 160), ringMat); Object.assign(ring.userData, { part: 'ring', ownGeometry: true, ownMaterial: true });
      this.root.add(ring);
      this.electrons.shells.push({ r, n, start: count, speed: 0.55 / (i + 1), offset: i * 0.7 });
      count += n;
    });
    this.electrons.mesh = this.spheres(Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, r: 0.15, color: PARTICLE.electron })), 'electrons');
    this.placeElectrons();
    return 1.7 + 1.05 * (m.shells.length - 1) + 0.3;
  }

  placeElectrons() {
    const e = this.electrons, v = new THREE.Vector3();
    for (const sh of e.shells) for (let k = 0; k < sh.n; k++) {
      const t = (k / sh.n) * Math.PI * 2 + sh.offset + this.phase * sh.speed;
      e.mesh.setMatrixAt(sh.start + k, tmpM.compose(v.set(sh.r * Math.cos(t), sh.r * Math.sin(t), 0), tmpQ.identity(), tmpS.setScalar(0.15)));
    }
    e.mesh.instanceMatrix.needsUpdate = true;
  }

  buildGas(m) {
    const r = ((this.look.radiusOf(m.el) ?? 190) / 100) * 0.6, pts = gasPoints(m.count, 17, 5.5);
    const balls = pts.map(p => ({ x: p[0], y: p[1], z: p[2], r, color: safeColor(this.look.colorOf(m.el)), el: m.el }));
    this.spheres(balls, 'atoms');
    this.drawnStyle = 'ball';
    if (this.labels) this.addLabels(balls);
    return Math.max(...balls.map(s => Math.hypot(s.x, s.y, s.z) + s.r));
  }

  /** One label per ball, size = its radius x scale (a third larger for "H10"); placeLabels() decides which are seen. */
  addLabels(balls, scale = 1.5) {
    this.labelBalls = balls.map(b => ({ c: new THREE.Vector3(b.x, b.y, b.z), r: b.r }));
    balls.forEach((b, i) => {
      const t = b.text ?? b.el, sp = new THREE.Sprite(this.spriteFor(t));
      const k = b.r * scale * (t.length > 2 ? 1.27 : 1); sp.scale.set(k, k, 1); sp.renderOrder = 1; sp.userData = { at: this.labelBalls[i].c, r: b.r, k, i, text: t, ink: LABEL_INK };
      this.root.add(sp); this.labelSprites.push(sp);
    });
  }

  /**
   * Before each frame: every label sits on the side of its ball that faces the camera (on the part of it that shows, when
   * a nearer ball covers the middle), at least LABEL_MIN_PX across. A label is hidden when no such point shows: it is behind another ball (depth-tested against every ball, so labels of hidden atoms
   * no longer show through), and when it would cover a label nearer the camera (so labels never pile up). Turning the
   * picture shows the others. Coordinates are the model's own (root), where the balls were placed.
   */
  placeLabels() {
    const sps = this.labelSprites, balls = this.labelBalls || [];
    const cam = this.root.worldToLocal(this.camera.position.clone()), H = this.canvas.clientHeight || 1;
    const perPx = (2 * Math.tan((this.camera.fov * Math.PI) / 360)) / H;   // model units per CSS px, at distance 1
    const toCam = new THREE.Vector3(), seg = new THREE.Vector3(), rel = new THREE.Vector3(), p = new THREE.Vector3(), shown = [];
    // the camera's right and up in model space: a ball partly covered is labelled on the part that shows
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const inv = this.root.quaternion.clone().invert(); right.applyQuaternion(inv); up.applyQuaternion(inv);
    const OFFSETS = [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]];
    const blocked = (point, own) => {
      seg.subVectors(point, cam); const len = seg.length(); seg.divideScalar(len);
      for (let j = 0; j < balls.length; j++) {
        if (j === own) continue;
        const b = balls[j]; rel.subVectors(b.c, cam);
        const t = Math.min(len, Math.max(0, rel.dot(seg)));
        if (rel.lengthSq() - 2 * t * rel.dot(seg) + t * t < b.r * b.r * 0.98) return true;
      }
      return false;
    };
    for (const sp of sps) {
      const { at, r, k, i } = sp.userData;
      toCam.subVectors(cam, at).normalize();
      let hidden = true;
      for (const [dx, dy] of OFFSETS) {
        // a point on the ball's surface facing the camera, moved across the visible disc; the label sits on the first that shows
        p.copy(toCam).addScaledVector(right, dx).addScaledVector(up, dy).normalize();
        if (p.dot(toCam) < 0.5) continue;
        p.multiplyScalar(r * 1.04).add(at);
        if (!blocked(p, i)) { hidden = false; break; }
      }
      if (hidden) p.copy(at).addScaledVector(toCam, r * 1.04);
      sp.position.copy(p);
      const d = sp.position.distanceTo(cam), size = Math.max(k, LABEL_MIN_PX * perPx * d);
      sp.scale.set(size, size, 1);
      sp.visible = !hidden;
      if (!hidden) shown.push({ sp, d, size });
    }
    // nearest first: a label that would overlap one already kept (its letters' box, on screen) is hidden
    shown.sort((p, q) => p.d - q.d);
    const kept = [], v = new THREE.Vector3(), W = this.canvas.clientWidth || 1;
    for (const s of shown) {
      v.copy(s.sp.position); this.root.localToWorld(v); v.project(this.camera);
      const px = s.size / (perPx * s.d), text = s.sp.userData.text.length;
      const box = { x: (v.x + 1) * W / 2, y: (1 - v.y) * H / 2, w: px * LABEL_BOX_W[text > 1 ? 1 : 0] / 2, h: px * LABEL_BOX_H / 2 };
      if (kept.some(o => Math.abs(o.x - box.x) < o.w + box.w && Math.abs(o.y - box.y) < o.h + box.h)) { s.sp.visible = false; continue; }
      kept.push(box);
    }
  }

  /**
   * A label: white letters on a dark rounded badge the size of the letters' box that placeLabels() keeps apart. The badge
   * carries the contrast, so a label reads the same on any sphere or stage behind it: a white "C" with a thin dark edge on
   * a white hydrogen or grey carbon beside it was hard to read in space filling (BUG-103).
   */
  spriteFor(el) {
    const id = el;
    if (!this.sprites.has(id)) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), w = 128 * (el.length > 1 ? LABEL_BOX_W[1] : LABEL_BOX_W[0]), h = 128 * LABEL_BOX_H;
      g.fillStyle = LABEL_BADGE; g.beginPath(); if (g.roundRect) g.roundRect(64 - w / 2, 66 - h / 2, w, h, 16); else g.rect(64 - w / 2, 66 - h / 2, w, h); g.fill();
      g.font = `700 ${[76, 76, 62, 46, 36][Math.min(el.length, 4)]}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = LABEL_INK; g.fillText(el, 64, 68);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      // no depth test: placeLabels() already hides a label whose atom is behind another ball, so a shown label is drawn
      // whole, never cut by a neighbouring sphere it sits against
      this.sprites.set(id, new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false }));
    }
    return this.sprites.get(id);
  }

  // ------------------------------------------------------------ camera
  /** Frame the model. keepAngle: stay on the line the camera is already on (after a style change or a resize). */
  fit(keepAngle = false) {
    const R = this.radius || 1, w = this.stage.clientWidth || 1, h = this.stage.clientHeight || 1, aspect = w / h;
    const d = (R / Math.sin((this.camera.fov * Math.PI) / 360)) * 1.1 / Math.min(1, aspect);
    const dir = keepAngle && this.camera.position.lengthSq() > 0 ? this.camera.position.clone()
      : this.model?.kind === 'atom' ? new THREE.Vector3(0.22, -0.5, 1) : new THREE.Vector3(0.45, 0.35, 1);
    this.camera.position.copy(dir.normalize().multiplyScalar(d));
    this.camera.near = d / 60; this.camera.far = d * 12; this.camera.updateProjectionMatrix();
    this.controls.target.set(0, 0, 0); this.controls.minDistance = R * 0.7; this.controls.maxDistance = d * 3.5;
    this.controls.update(); this.requestRender();
  }

  key(e) {
    const action = KEYS[e.key];
    if (!action || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    this.step(action);
  }

  /** One step of turning or zooming: the arrow keys, + and −, and the turn and zoom buttons all come here. */
  step(action) {
    if (action === 'reset') { this.reset(); return; }
    const step = Math.PI / 18, sph = new THREE.Spherical().setFromVector3(this.camera.position);
    if (action === 'left') sph.theta -= step; else if (action === 'right') sph.theta += step;
    else if (action === 'up') sph.phi = clamp(sph.phi - step, 0.05, Math.PI - 0.05);
    else if (action === 'down') sph.phi = clamp(sph.phi + step, 0.05, Math.PI - 0.05);
    else if (action === 'in') sph.radius = Math.max(this.controls.minDistance, sph.radius * 0.88);
    else if (action === 'out') sph.radius = Math.min(this.controls.maxDistance, sph.radius / 0.88);
    else return;
    this.grab();
    this.camera.position.setFromSpherical(sph); this.controls.update(); this.requestRender();
  }

  resize() {
    const w = this.stage.clientWidth, h = this.stage.clientHeight;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));   // sharp after browser zoom (WCAG 1.4.4)
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.model) this.fit(true); else this.requestRender();
  }

  // ------------------------------------------------------------ drawing
  moving() { return this.motion && !document.hidden && !!this.model && !this.lost; }   // lost: nothing is built to move (clear())
  requestRender() { if (!this.raf) this.raf = requestAnimationFrame(t => this.frame(t)); }

  frame(t) {
    this.raf = 0;
    const dt = this.last ? Math.min(0.1, (t - this.last) / 1000) : 0;
    this.last = t;
    if (this.moving()) {
      if (this.model.kind === 'atom') { this.phase += dt; this.placeElectrons(); } else this.root.rotation.y += dt * 0.3;
      this.requestRender();
    } else this.last = 0;
    this.render();
  }

  /**
   * The picture for printing: drawn again at w x h CSS px for white paper (dark rims, rings and cell lines), as a PNG
   * data URL. The screen picture is put back afterwards.
   */
  snapshot(w, h) {
    if (this.lost || !this.model) return null;
    const size = new THREE.Vector2(); this.renderer.getSize(size);
    const ratio = this.renderer.getPixelRatio(), aspect = this.camera.aspect;
    this.setColors(PRINT);
    this.renderer.setPixelRatio(2); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.render();
    const url = this.canvas.toDataURL('image/png');
    this.setColors(SCREEN);
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(size.x, size.y, false);
    this.camera.aspect = aspect; this.camera.updateProjectionMatrix();
    this.render();
    return url;
  }
  setColors(set) {
    this.colors = set; this.rim.uRim.value.set(set.rim);
    this.root.traverse(o => { if (o.userData.part === 'ring') o.material.color.set(set.ring); else if (o.userData.part === 'cell') o.material.color.set(set.cell); });
  }

  // ------------------------------------------------------------ 0.6.0: picking atoms, and the picture as a PNG at any size
  /**
   * The atom under a point of the page (client coordinates), or null. The ray from the camera through that point meets
   * every opaque thing drawn (balls, sticks, cell tubes); the nearest decides. An atom is picked only when its ball is
   * that nearest surface: a stick in front of a ball picks nothing (it once picked the ball behind it, BUG-124).
   */
  atomAt(clientX, clientY) {
    if (!this.atomMesh) return null;
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    this.root.updateMatrixWorld(true);
    const solid = this.root.children.filter(o => o === this.atomMesh || o.userData.part === 'sticks' || o.userData.part === 'cell');
    const hit = ray.intersectObjects(solid, false)[0];                // sorted nearest first
    return hit && hit.object === this.atomMesh && hit.instanceId != null ? hit.instanceId : null;
  }
  /** Where atom i is drawn, in client coordinates (for the layout check's clicks), or null when it is off the picture. */
  atomPoint(i) {
    const b = this.atomBalls?.[i];
    if (!b) return null;
    this.root.updateMatrixWorld(true);
    const v = new THREE.Vector3(b.x, b.y, b.z).applyMatrix4(this.root.matrixWorld).project(this.camera), r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }
  /** Mark these atoms (indices, in the order picked) with a halo each; [] clears them. */
  setPicked(list) { this.picked = [...list]; this.drawPicked(); this.requestRender(); }
  drawPicked() {
    for (const o of this.root.children.filter(o => o.userData.part === 'pick')) { this.root.remove(o); o.dispose?.(); o.material.dispose(); }
    const balls = this.atomBalls;
    if (!balls || !this.picked.length) return;
    const list = this.picked.filter(i => balls[i]).map(i => ({ ...balls[i], r: balls[i].r * 1.6 + 0.08 }));
    const mat = new THREE.MeshBasicMaterial({ color: PICK, transparent: true, opacity: 0.42, depthWrite: false });
    const mesh = this.spheres(list.map(b => ({ ...b, color: PICK })), 'pick', mat);
    mesh.userData.ownMaterial = true; mesh.renderOrder = 2;
  }
  /**
   * The picture drawn offscreen at w x h pixels (0.6.0), in a WebGL render target with 4 samples of antialiasing, never on
   * the page's own canvas: the colours for paper (dark rims, as Save picture), the labels as shown, the camera as it is.
   * transparent: no background (alpha 0 outside the molecule), else white. Returns a 2D canvas. Throws RangeError past
   * the graphics card's largest render buffer.
   */
  image(w, h, { transparent = false } = {}) {
    if (this.lost || !this.model) return null;
    const gl = this.renderer.getContext(), max = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_TEXTURE_SIZE));
    if (w > max || h > max) throw new RangeError(`This graphics card draws at most ${max} pixels across.`);
    const target = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), px = new Uint8Array(w * h * 4);
    const clear = new THREE.Color(), alpha = this.renderer.getClearAlpha(), aspect = this.camera.aspect; this.renderer.getClearColor(clear);
    this.setColors(PRINT);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    try {
      this.renderer.setRenderTarget(target);
      this.renderer.setClearColor(0x000000, 0); this.renderer.clear();
      if (this.labelSprites?.length) this.placeLabels();
      this.renderer.render(this.scene, this.camera);
      this.renderer.readRenderTargetPixels(target, 0, 0, w, h, px);
    } finally {
      this.renderer.setRenderTarget(null); this.renderer.setClearColor(clear, alpha);
      target.dispose(); this.setColors(SCREEN); this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); this.render();
    }
    // rows bottom-up in WebGL; colours blended onto transparent black are premultiplied, so they are divided back out
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const g = out.getContext('2d', { willReadFrequently: true }), img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const from = (h - 1 - y) * w * 4, to = y * w * 4;
      for (let x = 0; x < w * 4; x += 4) {
        const a = px[from + x + 3], k = a && a < 255 ? 255 / a : 1;
        img.data[to + x] = Math.min(255, px[from + x] * k); img.data[to + x + 1] = Math.min(255, px[from + x + 1] * k); img.data[to + x + 2] = Math.min(255, px[from + x + 2] * k); img.data[to + x + 3] = a;
      }
    }
    if (transparent) { g.putImageData(img, 0, 0); return out; }
    const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; tmp.getContext('2d').putImageData(img, 0, 0);
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.drawImage(tmp, 0, 0);
    return out;
  }
  /** The size of the picture on screen in CSS pixels, for "1x, 2x, 4x". */
  screenSize() { return { w: this.stage.clientWidth || 1, h: this.stage.clientHeight || 1 }; }

  render() {
    if (this.lost) return;
    if (this.labelSprites?.length) this.placeLabels();
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * For the automated checks. drawn: what is in the scene now, counted from the objects under this.root (instance
   * counts and instance colours, label sprites), never from the model. model: what the model asks for, so a check can
   * compare the two. Also how much of the stage is lit (0 to 1) and whether the picture touches its edge.
   */
  stats() {
    this.render();
    const gl = this.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let lit = 0, minX = w, maxX = -1, minY = h, maxY = -1;
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (px[(y * w + x) * 4 + 3] > 8) { lit++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    // radii: the largest drawn radius of each element's balls, read back from the instance matrices
    const drawn = { spheres: 0, atoms: 0, nucleons: 0, protons: 0, neutrons: 0, protonsMarked: 0, electrons: 0, sticks: 0, labels: 0, labelsShown: 0, numbered: 0, rings: 0, cellEdges: 0, picked: 0, rimmed: true,
      style: this.drawnStyle ?? null, radii: {} };
    const same = (a, i, c) => Math.abs(a[i * 3] - c.r) < 1e-4 && Math.abs(a[i * 3 + 1] - c.g) < 1e-4 && Math.abs(a[i * 3 + 2] - c.b) < 1e-4;
    const proton = new THREE.Color(PARTICLE.proton), neutron = new THREE.Color(PARTICLE.neutron);
    this.root.traverse(o => {
      // labels: one made for every atom; labelsShown: those not hidden behind a ball or under a nearer label
      if (o.isSprite) { drawn.labels++; if (o.visible) drawn.labelsShown++; if (/\d/.test(o.userData.text || '')) drawn.numbered++; return; }
      if (o.userData.part === 'ring') { drawn.rings++; return; }
      if (o.userData.part === 'pick') { drawn.picked += o.count; return; }   // 0.6.0: the halos of picked atoms are not atoms
      if (!o.isInstancedMesh) return;
      const part = o.userData.part;
      if (part === 'cell') { drawn.cellEdges += o.count; return; }
      if (o.material.customProgramCacheKey?.() !== 'rim') drawn.rimmed = false;
      if (part === 'sticks') { drawn.sticks += o.count; return; }
      drawn.spheres += o.count;
      if (part === 'atoms') {
        drawn.atoms += o.count;
        for (let i = 0; i < o.count; i++) {
          const el = o.userData.els?.[i];
          if (!el) continue;
          o.getMatrixAt(i, tmpM); const r = Math.round(tmpS.setFromMatrixScale(tmpM).x * 1000) / 1000;
          drawn.radii[el] = Math.max(drawn.radii[el] ?? 0, r);
        }
        // 0.7.0: every ball's colour as '#rrggbb', in atom order, so a check can read colour by charge on named atoms
        const c = o.instanceColor?.array, col = new THREE.Color();
        drawn.colors = c ? Array.from({ length: o.count }, (_, i) => `#${col.setRGB(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]).getHexString()}`) : [];
      }
      else if (part === 'electrons') drawn.electrons += o.count;
      else if (part === 'nucleons') {
        drawn.nucleons += o.count;
        const c = o.instanceColor?.array;
        for (let i = 0; c && i < o.count; i++) { if (same(c, i, proton)) { drawn.protons++; if (o.material.map) drawn.protonsMarked++; } else if (same(c, i, neutron)) drawn.neutrons++; }
      }
    });
    const m = this.model || {};
    const model = { kind: m.kind ?? null, atoms: m.atoms?.length ?? (m.kind === 'gas' ? m.count : 0), bonds: m.bonds?.length ?? 0,
      orderSum: (m.bonds || []).reduce((s, b) => s + sticksFor(b.order), 0),
      z: m.kind === 'atom' ? m.z : null, neutrons: m.kind === 'atom' ? m.neutrons : null,
      electrons: m.kind === 'atom' ? m.shells.reduce((s, n) => s + n, 0) : 0, shells: m.kind === 'atom' ? m.shells.length : 0, lines: m.lines?.length ?? 0, labelsAsked: !!this.labels, styleAsked: this.style };
    return { kind: m.kind, drawn, model, coverage: lit / ((w * h) / 4),
      touchesEdge: lit > 0 && (minX <= 1 || minY <= 1 || maxX >= w - 3 || maxY >= h - 3) };
  }
}
