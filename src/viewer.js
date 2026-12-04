// The 3D stage. One renderer draws three kinds of model:
//   { kind: 'structure', atoms, bonds, lines?, nn?, hetero?, radii? }   a molecule or a block of crystal (radii: ionic radius in A per element, for a salt)
//   { kind: 'atom', z, neutrons, shells }                        nucleus and electron shells (Bohr picture)
//   { kind: 'gas', el, count }                                   single atoms, far apart
// It renders only when something changed (or while something is moving), so an idle page costs nothing.
import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { ballPoints, gasPoints } from './chem.js';

export const PARTICLE = { proton: '#ff6fbe', neutron: '#cdbfe0', electron: '#7fe0c4' };
const RING = '#ffffff', CELL = '#ffb6d5';
const UP = new THREE.Vector3(0, 1, 0), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const FALLBACK = '#b0a0b8';
/** A colour three.js reads exactly ("#rrggbb"); anything else (a missing or 4-digit value) is drawn in the fallback grey, never the previous atom's colour. */
export const safeColor = c => (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : FALLBACK);
/** Sticks drawn for a bond: 2 for double, 3 for triple, 1 for everything else (an aromatic bond, type 4, is one stick, never three). */
export const sticksFor = order => (order === 2 || order === 3 ? order : 1);

export class Viewer {
  /** stage: element holding a <canvas>. look: { colorOf(el) -> '#hex', radiusOf(el) -> van der Waals radius in pm or null }. */
  constructor(stage, look, { motion = true, onMotion = () => {} } = {}) {
    this.stage = stage; this.look = look; this.motion = motion; this.onMotion = onMotion;
    this.style = 'ball'; this.labels = false; this.model = null; this.raf = 0; this.last = 0; this.phase = 0;
    const canvas = stage.querySelector('canvas');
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
    this.solid = new THREE.MeshStandardMaterial({ roughness: 0.36, metalness: 0.04 });
    this.sprites = new Map();
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false; this.controls.enableDamping = false; this.controls.rotateSpeed = 0.9;
    this.controls.addEventListener('change', () => this.requestRender());
    this.controls.addEventListener('start', () => {                // grabbing a spinning structure stops the spin; electrons keep going
      if (this.motion && this.model?.kind !== 'atom') { this.motion = false; this.onMotion(false); }
    });
    canvas.addEventListener('keydown', e => this.key(e));
    new ResizeObserver(() => this.resize()).observe(stage);
    document.addEventListener('visibilitychange', () => { this.last = 0; this.requestRender(); });
    this.resize();
  }

  show(model) { this.model = model; this.rebuild(true); }
  setStyle(style) { this.style = style; this.rebuild(false); }
  setLabels(on) { this.labels = on; this.rebuild(false); }
  setMotion(on) { this.motion = on; this.last = 0; this.requestRender(); }
  reset() { this.root.rotation.set(0, 0, 0); this.fit(); }

  // ------------------------------------------------------------ building
  rebuild(refit) {
    for (const o of [...this.root.children]) { this.root.remove(o); if (o.isInstancedMesh || o.isLineSegments) o.dispose?.(); if (o.isLineSegments || o.userData.own) { o.geometry.dispose(); o.material.dispose(); } }
    this.electrons = null; this.labelSprites = [];
    const m = this.model;
    if (!m) return;
    this.radius = m.kind === 'atom' ? this.buildAtom(m) : m.kind === 'gas' ? this.buildGas(m) : this.buildStructure(m);
    if (refit) { this.root.rotation.set(0, 0, 0); this.fit(); } else this.fit(true);   // a style change resizes the model: keep the angle, re-frame it
  }

  /** part names what the instances are, for stats(): 'atoms', 'nucleons' or 'electrons'. */
  spheres(list, part) {
    const mesh = new THREE.InstancedMesh(this.sphere, this.solid, list.length);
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
    const balls = m.atoms.map((a, i) => ({ x: pos[i].x, y: pos[i].y, z: pos[i].z, r: rOf(a), color: colorOf(a.el), el: a.el }));
    this.spheres(balls, 'atoms');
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
          list.push({ p: A.clone().add(shift), q: mid.clone().add(shift), r, color: colorOf(m.atoms[b.a].el) },
                    { p: mid.clone().add(shift), q: B.clone().add(shift), r, color: colorOf(m.atoms[b.b].el) });
        }
      }
      this.sticks(list);
    }
    if (m.lines) {
      const pts = []; for (const [p, q] of m.lines) pts.push(...p, ...q);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      this.root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: CELL, transparent: true, opacity: 0.55 })));
    }
    if (this.labels && balls.length <= 400) this.addLabels(balls);
    return Math.max(...balls.map(s => Math.hypot(s.x, s.y, s.z) + s.r));
  }

  buildAtom(m) {
    const total = m.z + m.neutrons, pack = 0.55;
    let s = 0.23, R = total === 1 ? s : s * Math.cbrt(total / pack);
    if (R > 1.0) { s *= 1.0 / R; R = 1.0; }
    const pts = total === 1 ? [[0, 0, 0]] : ballPoints(total);
    this.spheres(pts.map((p, i) => {
      const proton = Math.floor(((i + 1) * m.z) / total) > Math.floor((i * m.z) / total);   // protons spread evenly through the ball
      return { x: p[0] * (R - s * 0.6), y: p[1] * (R - s * 0.6), z: p[2] * (R - s * 0.6), r: s, color: proton ? PARTICLE.proton : PARTICLE.neutron };
    }), 'nucleons');
    this.drawnStyle = null;
    const ringMat = new THREE.MeshBasicMaterial({ color: RING, transparent: true, opacity: 0.34 });
    this.electrons = { shells: [], mesh: null };
    let count = 0;
    m.shells.forEach((n, i) => {
      const r = 1.7 + 1.05 * i;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.014, 8, 160), ringMat); ring.userData.own = true;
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

  addLabels(balls) {
    for (const b of balls) {
      const sp = new THREE.Sprite(this.spriteFor(b.el, b.color));
      const k = b.r * 1.5; sp.scale.set(k, k, 1); sp.userData = { at: new THREE.Vector3(b.x, b.y, b.z), r: b.r };
      this.root.add(sp); this.labelSprites.push(sp);
    }
  }

  spriteFor(el, color) {
    const id = el + color;
    if (!this.sprites.has(id)) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), col = new THREE.Color(color), light = 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b > 0.32;
      g.font = `700 ${el.length > 1 ? 62 : 76}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 9; g.strokeStyle = light ? 'rgba(255,255,255,.9)' : 'rgba(20,4,12,.9)'; g.strokeText(el, 64, 68);
      g.fillStyle = light ? '#2a0413' : '#ffffff'; g.fillText(el, 64, 68);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      this.sprites.set(id, new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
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
    const step = Math.PI / 18, sph = new THREE.Spherical().setFromVector3(this.camera.position);
    if (e.key === 'ArrowLeft') sph.theta -= step; else if (e.key === 'ArrowRight') sph.theta += step;
    else if (e.key === 'ArrowUp') sph.phi = clamp(sph.phi - step, 0.05, Math.PI - 0.05);
    else if (e.key === 'ArrowDown') sph.phi = clamp(sph.phi + step, 0.05, Math.PI - 0.05);
    else if (e.key === '+' || e.key === '=') sph.radius = Math.max(this.controls.minDistance, sph.radius * 0.88);
    else if (e.key === '-' || e.key === '_') sph.radius = Math.min(this.controls.maxDistance, sph.radius / 0.88);
    else if (e.key === '0' || e.key === 'Home') { e.preventDefault(); this.reset(); return; }
    else return;
    e.preventDefault();
    this.camera.position.setFromSpherical(sph); this.controls.update(); this.requestRender();
  }

  resize() {
    const w = this.stage.clientWidth, h = this.stage.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.model) this.fit(true); else this.requestRender();
  }

  // ------------------------------------------------------------ drawing
  moving() { return this.motion && !document.hidden && !!this.model; }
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

  render() {
    if (this.labelSprites?.length) {                               // keep each label on the side of its atom that faces the camera
      const cam = this.root.worldToLocal(this.camera.position.clone());
      for (const sp of this.labelSprites) sp.position.copy(sp.userData.at).add(cam.clone().sub(sp.userData.at).normalize().multiplyScalar(sp.userData.r * 1.04));
    }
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
    const drawn = { spheres: 0, atoms: 0, nucleons: 0, protons: 0, neutrons: 0, electrons: 0, sticks: 0, labels: 0, style: this.drawnStyle ?? null, radii: {} };
    const same = (a, i, c) => Math.abs(a[i * 3] - c.r) < 1e-4 && Math.abs(a[i * 3 + 1] - c.g) < 1e-4 && Math.abs(a[i * 3 + 2] - c.b) < 1e-4;
    const proton = new THREE.Color(PARTICLE.proton), neutron = new THREE.Color(PARTICLE.neutron);
    this.root.traverse(o => {
      if (o.isSprite) { drawn.labels++; return; }
      if (!o.isInstancedMesh) return;
      const part = o.userData.part;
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
      }
      else if (part === 'electrons') drawn.electrons += o.count;
      else if (part === 'nucleons') {
        drawn.nucleons += o.count;
        const c = o.instanceColor?.array;
        for (let i = 0; c && i < o.count; i++) { if (same(c, i, proton)) drawn.protons++; else if (same(c, i, neutron)) drawn.neutrons++; }
      }
    });
    const m = this.model || {};
    const model = { kind: m.kind ?? null, atoms: m.atoms?.length ?? (m.kind === 'gas' ? m.count : 0), bonds: m.bonds?.length ?? 0,
      orderSum: (m.bonds || []).reduce((s, b) => s + sticksFor(b.order), 0),
      z: m.kind === 'atom' ? m.z : null, neutrons: m.kind === 'atom' ? m.neutrons : null,
      electrons: m.kind === 'atom' ? m.shells.reduce((s, n) => s + n, 0) : 0, labelsAsked: !!this.labels, styleAsked: this.style };
    return { kind: m.kind, drawn, model, coverage: lit / ((w * h) / 4),
      touchesEdge: lit > 0 && (minX <= 1 || minY <= 1 || maxX >= w - 3 || maxY >= h - 3) };
  }
}
