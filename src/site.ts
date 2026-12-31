// The building site: a tower crane whose hook swings a floor over the tower, the tower itself
// (floors land where they fall; lean too far and the top topples), sway in the wind, dust,
// falling floors, and the city around it with the towers already finished on its skyline.
import * as THREE from "three";

export interface SiteDef {
  n: number;
  name: string;
  style: string;
  time: "morning" | "noon" | "golden" | "dusk";
  target: number;
  swing: number;
  speed: number;
  slide: number;
  wind: number;
  hats: number;
  perfect: number;
}
export interface Built {
  style: string;
  floors: number;
}

export interface Events {
  landed(perfect: boolean, combo: number, floors: number, x: number, y: number): void;
  missed(x: number, y: number): void;
  toppled(lost: number, x: number, y: number): void;
}

export const W = 4;
export const H = 1.3;
const D = 4;
const L = 5.6; // cable length
const G = 24;

const SKY = {
  morning: { top: "#79BFEA", low: "#E6F3FA", sun: [-0.6, 0.35], light: "#FFF4E0", fog: "#D6E9F3" },
  noon: { top: "#3E9BE6", low: "#D8EEFB", sun: [0.3, 0.8], light: "#FFFFFF", fog: "#CFE6F5" },
  golden: { top: "#5F98CF", low: "#FFD7A6", sun: [0.65, 0.15], light: "#FFD9A3", fog: "#F3D1AE" },
  dusk: { top: "#384080", low: "#F29A8E", sun: [-0.5, 0.06], light: "#FFB08A", fog: "#C98A97" },
} as const;

const STYLE: Record<string, { wall: string; trim: string; glass: string; lit: string; kind: string }> = {
  brick: { wall: "#B4553F", trim: "#F3E6D3", glass: "#5D7FA3", lit: "#FFD889", kind: "brick" },
  pastel: { wall: "#F4C7CF", trim: "#FFFFFF", glass: "#7AA5C9", lit: "#FFE3A3", kind: "pastel" },
  glass: { wall: "#5FA9D6", trim: "#D9EEF8", glass: "#2D6B97", lit: "#BFE3F7", kind: "glass" },
  deco: { wall: "#E8D6B0", trim: "#B08A3E", glass: "#4C6A86", lit: "#FFE2A0", kind: "deco" },
  hotel: { wall: "#F1ECE4", trim: "#C2412D", glass: "#4F7397", lit: "#FFD98F", kind: "hotel" },
  tower: { wall: "#33445A", trim: "#9FB3C8", glass: "#1F2D3D", lit: "#FFD666", kind: "tower" },
};

const texCache = new Map<string, THREE.Texture>();
/** One floor's front: wall, windows, trim, painted on a canvas. */
export function floorTexture(style: string, lit = false): THREE.Texture {
  const key = style + (lit ? ":lit" : "");
  const hit = texCache.get(key);
  if (hit) return hit;
  const s = STYLE[style] ?? STYLE.brick;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 84;
  const x = c.getContext("2d")!;
  x.fillStyle = s.wall;
  x.fillRect(0, 0, 256, 84);
  if (s.kind === "brick") {
    x.strokeStyle = "rgba(90,30,20,0.25)";
    x.lineWidth = 1;
    for (let y = 0; y < 84; y += 7) {
      x.beginPath();
      x.moveTo(0, y);
      x.lineTo(256, y);
      x.stroke();
      for (let bx = (y / 7) % 2 ? 0 : 9; bx < 256; bx += 18) {
        x.beginPath();
        x.moveTo(bx, y);
        x.lineTo(bx, y + 7);
        x.stroke();
      }
    }
  }
  if (s.kind === "glass") {
    const g = x.createLinearGradient(0, 0, 256, 84);
    g.addColorStop(0, "rgba(255,255,255,0.25)");
    g.addColorStop(0.5, "rgba(255,255,255,0)");
    g.addColorStop(1, "rgba(255,255,255,0.18)");
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 84);
  }
  // a ledge at the bottom of each floor
  x.fillStyle = s.trim;
  x.fillRect(0, 76, 256, 8);
  const cols = s.kind === "glass" ? 8 : s.kind === "tower" ? 7 : 4;
  const ww = s.kind === "glass" ? 26 : s.kind === "tower" ? 24 : 34;
  for (let i = 0; i < cols; i++) {
    const cx = (256 / cols) * (i + 0.5);
    const on = lit && (i * 7 + style.length) % 3 !== 0;
    x.fillStyle = s.kind === "glass" ? (on ? s.lit : s.glass) : s.trim;
    if (s.kind !== "glass") x.fillRect(cx - ww / 2 - 3, 14, ww + 6, 50);
    x.fillStyle = on ? s.lit : s.glass;
    x.fillRect(cx - ww / 2, 17, ww, 44);
    if (s.kind !== "glass") {
      x.fillStyle = "rgba(255,255,255,0.22)";
      x.fillRect(cx - ww / 2 + 3, 19, ww * 0.35, 40);
      x.fillStyle = s.trim;
      x.fillRect(cx - 1.5, 17, 3, 44);
    }
    if (s.kind === "hotel") {
      x.fillStyle = "rgba(40,30,30,0.55)";
      x.fillRect(cx - ww / 2 - 6, 60, ww + 12, 4);
    }
  }
  if (s.kind === "deco") {
    x.fillStyle = s.trim;
    for (let i = 0; i <= cols; i++) x.fillRect((256 / cols) * i - 2, 0, 4, 84);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const matCache = new Map<string, THREE.Material[]>();
function floorMats(style: string, lit = false): THREE.Material[] {
  const key = style + (lit ? ":lit" : "");
  const hit = matCache.get(key);
  if (hit) return hit;
  const s = STYLE[style] ?? STYLE.brick;
  const side = new THREE.MeshLambertMaterial({ map: floorTexture(style, lit) });
  const roof = new THREE.MeshLambertMaterial({ color: new THREE.Color(s.wall).multiplyScalar(0.8) });
  const m = [side, side, roof, roof, side, side];
  matCache.set(key, m);
  return m;
}

function floorMesh(style: string, lit = false): THREE.Mesh {
  const m = new THREE.Mesh(boxGeo, floorMats(style, lit));
  m.scale.set(W, H, D);
  return m;
}

interface Debris {
  m: THREE.Object3D;
  v: THREE.Vector3;
  spin: THREE.Vector3;
  t: number;
}

export class Site {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(46, 1, 0.5, 900);
  def!: SiteDef;
  /** Local x of each floor (0 = first floor). */
  xs: number[] = [];
  floors: THREE.Mesh[] = [];
  tower = new THREE.Group();
  perfects = 0;
  combo = 0;
  bestCombo = 0;
  lost = 0;
  hats = 3;
  autopilot = false;
  /** Title: the crane swings but nothing is dropped. */
  idle = false;
  /** Title: a wider view that takes in the skyline. */
  wide = false;
  private t = 0;
  private hookPhase = 0;
  private trolleyX = 1.2;
  private jibY = 10;
  private camY = 5;
  private hanging: THREE.Mesh | null = null;
  private falling: { m: THREE.Mesh; x: number; y: number; vx: number; vy: number } | null = null;
  private spawnIn = 0.6;
  private debris: Debris[] = [];
  private wobble = 0;
  private sway = 0;
  private crane = new THREE.Group();
  private jib = new THREE.Group();
  private trolley!: THREE.Mesh;
  private cable!: THREE.Line;
  private hook!: THREE.Mesh;
  private mast!: THREE.Mesh;
  private dust: THREE.Points;
  private dustData: Array<{ p: THREE.Vector3; v: THREE.Vector3; life: number }> = [];
  private ro: ResizeObserver;
  private world = new THREE.Group();
  private disposables: Array<{ dispose(): void }> = [];
  private crown: THREE.Object3D | null = null;

  constructor(private canvas: HTMLCanvasElement, private ev: Events) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.add(this.world, this.tower);
    const n = 120;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const dc = document.createElement("canvas");
    dc.width = dc.height = 64;
    const dx = dc.getContext("2d")!;
    const rg = dx.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, "rgba(255,250,240,0.9)");
    rg.addColorStop(1, "rgba(255,250,240,0)");
    dx.fillStyle = rg;
    dx.fillRect(0, 0, 64, 64);
    const dt = new THREE.CanvasTexture(dc);
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.4, map: dt, color: "#EDE3D2", transparent: true, depthWrite: false, opacity: 0.85 }));
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
    for (let i = 0; i < n; i++) this.dustData.push({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), life: 0 });
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(canvas);
    this.fit();
  }

  private fit(): void {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const h = Math.max(1, r.height);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.55 ? 52 : 44;
    this.camera.updateProjectionMatrix();
  }

  get height(): number {
    return this.xs.length;
  }

  get topY(): number {
    return this.xs.length * H;
  }

  // ---- loading -----------------------------------------------------------------------------

  load(def: SiteDef, skyline: Built[] = []): void {
    this.def = def;
    this.hats = def.hats;
    this.xs = [];
    for (const f of this.floors) this.tower.remove(f);
    this.floors = [];
    for (const d of this.debris) this.scene.remove(d.m);
    this.debris = [];
    this.perfects = this.combo = this.bestCombo = this.lost = 0;
    this.falling = null;
    if (this.hanging) this.scene.remove(this.hanging);
    this.hanging = null;
    if (this.crown) this.tower.remove(this.crown);
    this.crown = null;
    this.spawnIn = 0.6;
    this.jibY = 10;
    this.camY = 5;
    this.buildWorld(def, skyline);
  }

  private buildWorld(def: SiteDef, skyline: Built[]): void {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.world.clear();
    this.crane = new THREE.Group();
    this.jib = new THREE.Group();
    const sky = SKY[def.time];
    this.scene.fog = new THREE.Fog(sky.fog, 70, 260);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color(sky.top) }, low: { value: new THREE.Color(sky.low) } },
      vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }",
      fragmentShader: "uniform vec3 top; uniform vec3 low; varying vec3 vW; void main(){ float h = normalize(vW - cameraPosition).y; gl_FragColor = vec4(mix(low, top, smoothstep(-0.05, 0.6, h)), 1.0); }",
    });
    const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat);
    this.disposables.push(skyMesh.geometry, skyMat);
    this.world.add(skyMesh);
    this.world.add(new THREE.HemisphereLight("#FFFFFF", "#9C8E7A", 1.55));
    const sun = new THREE.DirectionalLight(sky.light, 1.6);
    sun.position.set(sky.sun[0] * 40 + 12, 30 + sky.sun[1] * 30, 25);
    this.world.add(sun);
    // ground, site and street
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshLambertMaterial({ color: "#A7B79A" }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    const street = new THREE.Mesh(new THREE.PlaneGeometry(600, 10), new THREE.MeshLambertMaterial({ color: "#6F7378" }));
    street.rotation.x = -Math.PI / 2;
    street.position.set(0, 0, 10);
    const pad = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: "#C9C2B6" }));
    pad.scale.set(7, 0.6, 7);
    pad.position.y = -0.3;
    const dirt = new THREE.Mesh(new THREE.PlaneGeometry(26, 14), new THREE.MeshLambertMaterial({ color: "#B69C78" }));
    dirt.rotation.x = -Math.PI / 2;
    dirt.position.y = 0.005;
    this.world.add(ground, street, pad, dirt);
    this.disposables.push(ground.geometry, ground.material as THREE.Material, street.geometry, street.material as THREE.Material, pad.material as THREE.Material, dirt.geometry, dirt.material as THREE.Material);
    // fence, hut, a truck
    const fenceMat = new THREE.MeshLambertMaterial({ color: "#F2A23A" });
    this.disposables.push(fenceMat);
    for (let i = -6; i <= 6; i++) {
      const p = new THREE.Mesh(boxGeo, fenceMat);
      p.scale.set(1.8, 0.9, 0.1);
      p.position.set(i * 2, 0.45, 6.5);
      this.world.add(p);
    }
    const hut = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: "#3C7DD9" }));
    hut.scale.set(3, 2, 2);
    hut.position.set(8, 1, 1);
    const truck = new THREE.Group();
    const cab = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: "#F2C230" }));
    cab.scale.set(1.6, 1.4, 1.8);
    cab.position.set(1.6, 1.1, 0);
    const bed = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: "#D9A21B" }));
    bed.scale.set(3, 0.9, 1.9);
    bed.position.set(-0.8, 0.9, 0);
    truck.add(cab, bed);
    truck.position.set(-6, 0, 3);
    this.world.add(hut, truck);
    this.disposables.push(hut.material as THREE.Material, cab.material as THREE.Material, bed.material as THREE.Material);
    // the city: finished towers on the skyline, then ordinary blocks
    const spots = [-14, 15, -22, 23, -31, 32, -40, 41, -49, 50, -58, 59];
    skyline.slice(-spots.length).forEach((b, i) => {
      const m = new THREE.Mesh(boxGeo, floorMats(b.style, def.time === "dusk").map((mm, j) => {
        if (j === 2 || j === 3) return mm;
        const t = floorTexture(b.style, def.time === "dusk").clone();
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(1, b.floors);
        t.needsUpdate = true;
        const nm = new THREE.MeshLambertMaterial({ map: t });
        this.disposables.push(nm, t);
        return nm;
      }));
      m.scale.set(W, b.floors * H, D);
      m.position.set(spots[i], (b.floors * H) / 2, -6 - (i % 3) * 5);
      this.world.add(m);
    });
    const blockMat = new THREE.MeshLambertMaterial({ color: "#B9C3CC" });
    const blockMat2 = new THREE.MeshLambertMaterial({ color: "#D8CDBE" });
    this.disposables.push(blockMat, blockMat2);
    for (let i = 0; i < 40; i++) {
      const x = -130 + i * 6.7;
      if (Math.abs(x) < 10) continue;
      const b = new THREE.Mesh(boxGeo, i % 2 ? blockMat : blockMat2);
      const hh = 6 + ((i * 37) % 23);
      b.scale.set(5, hh, 5);
      b.position.set(x, hh / 2, -60 - ((i * 13) % 30));
      this.world.add(b);
    }
    // clouds
    const cc = document.createElement("canvas");
    cc.width = 256;
    cc.height = 128;
    const cx = cc.getContext("2d")!;
    for (const [px, py, r] of [[70, 78, 44], [118, 62, 54], [170, 74, 46], [208, 86, 32], [140, 92, 40]]) {
      const g = cx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, "rgba(255,255,255,0.95)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      cx.fillStyle = g;
      cx.beginPath();
      cx.arc(px, py, r, 0, Math.PI * 2);
      cx.fill();
    }
    const ct = new THREE.CanvasTexture(cc);
    this.disposables.push(ct);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.SpriteMaterial({ map: ct, transparent: true, opacity: 0.8, depthWrite: false, fog: false, color: def.time === "dusk" ? "#FFD0D6" : "#FFFFFF" });
      const s = new THREE.Sprite(m);
      s.position.set(-120 + i * 30, 30 + ((i * 17) % 50), -140 - (i % 3) * 30);
      s.scale.set(60, 26, 1);
      this.world.add(s);
      this.disposables.push(m);
    }
    this.buildCrane();
  }

  /** A yellow tower crane: mast on the left, jib across, counter-jib with weights, cab. */
  private buildCrane(): void {
    const yellow = new THREE.MeshLambertMaterial({ color: "#F5B722" });
    const dark = new THREE.MeshLambertMaterial({ color: "#3B3F46" });
    const steel = new THREE.LineBasicMaterial({ color: "#C98E10" });
    this.disposables.push(yellow, dark, steel);
    this.mast = new THREE.Mesh(boxGeo, yellow);
    this.crane.add(this.mast);
    // the jib (moves up with the tower)
    const boom = new THREE.Mesh(boxGeo, yellow);
    boom.scale.set(19, 0.55, 0.9);
    boom.position.set(-0.5, 0, 0);
    const counter = new THREE.Mesh(boxGeo, dark);
    counter.scale.set(2, 1.3, 1.4);
    counter.position.set(-12.2, -0.4, 0);
    const cab = new THREE.Mesh(boxGeo, yellow);
    cab.scale.set(1.6, 1.4, 1.5);
    cab.position.set(-8.6, -1.0, 1.0);
    const win = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: "#2F4D6B" }));
    win.scale.set(1.2, 0.7, 0.1);
    win.position.set(-8.6, -0.9, 1.78);
    this.disposables.push(win.material as THREE.Material);
    const apex = new THREE.Mesh(boxGeo, yellow);
    apex.scale.set(0.6, 3.6, 0.6);
    apex.position.set(-8, 1.8, 0);
    // lattice diagonals along the jib
    const pts: THREE.Vector3[] = [];
    for (let x = -13; x < 9; x += 1.2) pts.push(new THREE.Vector3(x, 0.28, 0.46), new THREE.Vector3(x + 0.6, -0.28, 0.46));
    const lattice = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), steel);
    const ties = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(8.5, 0.2, 0), new THREE.Vector3(-8, 3.6, 0), new THREE.Vector3(-13, 0.2, 0)]), new THREE.LineBasicMaterial({ color: "#555" }));
    this.disposables.push(lattice.geometry, ties.geometry, ties.material as THREE.Material);
    this.trolley = new THREE.Mesh(boxGeo, dark);
    this.trolley.scale.set(1.1, 0.5, 1.1);
    this.cable = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: "#2A2A2A" }));
    this.cable.frustumCulled = false;
    this.hook = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 8, 16, Math.PI * 1.5), dark);
    this.disposables.push(this.cable.geometry, this.cable.material as THREE.Material, this.hook.geometry);
    this.jib.add(boom, counter, cab, win, apex, lattice, ties);
    this.crane.add(this.jib);
    this.world.add(this.crane, this.trolley, this.cable, this.hook);
  }

  // ---- play --------------------------------------------------------------------------------

  /** Where the hook is now (world). */
  private hookPos(): { x: number; y: number; angle: number; vx: number } {
    const d = this.def;
    const ph = this.hookPhase;
    const a = d.swing * Math.sin(ph);
    const da = d.swing * Math.cos(ph) * d.speed;
    const tx = this.trolleyX + d.slide * Math.sin(this.t * 0.42);
    const tvx = d.slide * Math.cos(this.t * 0.42) * 0.42;
    return { x: tx + L * Math.sin(a), y: this.jibY - 0.6 - L * Math.cos(a), angle: a, vx: tvx + L * Math.cos(a) * da };
  }

  /** Releases the hanging floor. */
  drop(): boolean {
    if (!this.hanging || this.falling) return false;
    const hp = this.hookPos();
    const m = this.hanging;
    this.hanging = null;
    this.falling = { m, x: m.position.x, y: m.position.y, vx: hp.vx * 0.9, vy: 0 };
    return true;
  }

  private spawn(): void {
    const lit = this.def.time === "dusk";
    const m = floorMesh(this.def.style, lit);
    this.hanging = m;
    this.scene.add(m);
  }

  /** World x of the middle of the top of the tower (with its sway). */
  private topX(): number {
    if (!this.xs.length) return 0;
    const i = this.xs.length - 1;
    const y = this.topY;
    return this.xs[i] * Math.cos(this.sway) - y * Math.sin(this.sway);
  }

  private land(x: number): void {
    const f = this.falling!;
    const n = this.xs.length;
    const base = n ? this.topX() : 0;
    let d = x - base;
    const tol = n ? W * 0.62 : 3.4;
    const sp = this.screen(new THREE.Vector3(x, this.topY + H, 0));
    if (Math.abs(d) > tol) {
      // missed the tower: it tumbles down
      this.debris.push({ m: f.m, v: new THREE.Vector3(f.vx + Math.sign(d) * 3, 2, 0), spin: new THREE.Vector3(0, 0, -Math.sign(d) * 3), t: 0 });
      this.falling = null;
      this.combo = 0;
      this.hats -= 1;
      this.lost += 1;
      this.ev.missed(sp.x, sp.y);
      this.spawnIn = 0.9;
      return;
    }
    const perfect = Math.abs(d) < W * this.def.perfect;
    if (perfect) d = 0;
    const local = (n ? this.xs[n - 1] : 0) + d;
    this.scene.remove(f.m);
    this.falling = null;
    this.xs.push(local);
    f.m.position.set(local, (n + 0.5) * H, 0);
    f.m.rotation.set(0, 0, 0);
    this.tower.add(f.m);
    this.floors.push(f.m);
    this.puff(x, this.topY - H, perfect ? 22 : 12);
    this.wobble += perfect ? 0.004 : 0.012 + Math.abs(d) * 0.006;
    if (perfect) {
      this.perfects += 1;
      this.combo += 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.wobble *= 0.6;
    } else this.combo = 0;
    // does the top lean off what holds it up?
    const fail = this.toppleLevel();
    if (fail !== null) {
      const lost = this.xs.length - 1 - fail;
      const dir = Math.sign(this.com(fail + 1) - (fail >= 0 ? this.xs[fail] : 0)) || 1;
      for (let i = this.xs.length - 1; i > fail; i--) {
        const m = this.floors[i];
        const wp = new THREE.Vector3();
        m.getWorldPosition(wp);
        this.tower.remove(m);
        m.position.copy(wp);
        this.scene.add(m);
        this.debris.push({ m, v: new THREE.Vector3(dir * (2 + (i - fail) * 0.6), 1 + Math.random(), (Math.random() - 0.5) * 2), spin: new THREE.Vector3(0, 0, -dir * (1.5 + Math.random())), t: 0 });
      }
      this.xs.length = fail + 1;
      this.floors.length = fail + 1;
      this.hats -= 1;
      this.lost += 1;
      this.combo = 0;
      this.ev.toppled(lost, sp.x, sp.y);
      this.spawnIn = 1.2;
      return;
    }
    this.ev.landed(perfect, this.combo, this.xs.length, sp.x, sp.y);
    this.spawnIn = this.def.target > 0 && this.xs.length >= this.def.target ? 999 : 0.45;
    if (this.def.target > 0 && this.xs.length >= this.def.target) this.topOff();
  }

  /** Centre of mass (x) of floors from `from` to the top. */
  private com(from: number): number {
    let s = 0;
    for (let i = from; i < this.xs.length; i++) s += this.xs[i];
    return s / Math.max(1, this.xs.length - from);
  }

  /** The lowest level whose floors above lean past its edge, or null. -1 = the foundation. */
  private toppleLevel(): number | null {
    for (let i = -1; i < this.xs.length - 1; i++) {
      const c = this.com(i + 1);
      const x = i >= 0 ? this.xs[i] : 0;
      const half = i >= 0 ? W / 2 : 3.5;
      if (Math.abs(c - x) > half) return i;
    }
    return null;
  }

  /** A roof and flag on a finished tower. */
  private topOff(): void {
    const g = new THREE.Group();
    const s = STYLE[this.def.style] ?? STYLE.brick;
    const roof = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: s.trim }));
    roof.scale.set(W + 0.4, 0.35, D + 0.4);
    const pole = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: "#777" }));
    pole.scale.set(0.12, 2.4, 0.12);
    pole.position.y = 1.2;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.7), new THREE.MeshLambertMaterial({ color: "#E53E3E", side: THREE.DoubleSide }));
    flag.position.set(0.66, 2.05, 0);
    g.add(roof, pole, flag);
    g.position.set(this.xs[this.xs.length - 1], this.topY + 0.17, 0);
    this.tower.add(g);
    this.crown = g;
    this.puff(this.topX(), this.topY, 40);
  }

  private puff(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const d = this.dustData.find((q) => q.life <= 0);
      if (!d) return;
      d.p.set(x + (Math.random() - 0.5) * W, y + 0.1, (Math.random() - 0.5) * D);
      d.v.set((Math.random() - 0.5) * 5, Math.random() * 1.5, (Math.random() - 0.5) * 5);
      d.life = 0.5 + Math.random() * 0.5;
    }
  }

  screen(p: THREE.Vector3): { x: number; y: number } {
    const v = p.clone().project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height };
  }

  /** Autopilot: drop when the hanging floor will land on (or near) the top. */
  private pilot(): void {
    if (!this.hanging || this.falling) return;
    const hp = this.hookPos();
    const yb = this.hanging.position.y;
    const tf = Math.sqrt((2 * Math.max(0.01, yb - H / 2 - this.topY)) / G);
    const land = this.hanging.position.x + hp.vx * 0.9 * tf;
    if (Math.abs(land - this.topX()) < W * 0.06) this.drop();
  }

  step(dt: number, playing: boolean): void {
    this.t += dt;
    const d = this.def;
    this.hookPhase += dt * d.speed;
    // sway grows with height, lean and recent knocks; dies down slowly
    const lean = Math.abs(this.com(0));
    const amp = Math.min(0.06, d.wind * 0.0012 * this.xs.length * (1 + lean / W) + this.wobble);
    this.sway = amp * Math.sin(this.t * 1.05);
    this.wobble *= Math.exp(-dt * 0.8);
    this.tower.rotation.z = this.sway;
    // crane climbs and camera follows the top
    const jibTarget = Math.max(10, this.topY + 9.2);
    this.jibY += (jibTarget - this.jibY) * Math.min(1, dt * 2);
    const camTarget = Math.max(5, this.topY + 1.5);
    this.camY += (camTarget - this.camY) * Math.min(1, dt * 1.6);
    if (this.wide) {
      this.camera.position.set(13, 27, 52);
      this.camera.lookAt(-2, 3, -8);
    } else {
      this.camera.position.set(9, this.camY + 4, 25);
      this.camera.lookAt(0, this.camY + 1.5, 0);
    }
    this.mast.scale.set(1.1, this.jibY + 1, 1.1);
    this.mast.position.set(-8, (this.jibY - 1) / 2, 0);
    this.jib.position.set(0, this.jibY, 0);
    const hp = this.hookPos();
    const tx = this.trolleyX + d.slide * Math.sin(this.t * 0.42);
    this.trolley.position.set(tx, this.jibY - 0.45, 0);
    this.hook.position.set(hp.x, hp.y, 0);
    this.hook.rotation.z = hp.angle;
    const cp = this.cable.geometry.getAttribute("position") as THREE.BufferAttribute;
    cp.setXYZ(0, tx, this.jibY - 0.6, 0);
    cp.setXYZ(1, hp.x, hp.y + 0.2, 0);
    cp.needsUpdate = true;
    // the next floor
    if (!this.hanging && !this.falling && !this.idle) {
      this.spawnIn -= dt;
      if (this.spawnIn <= 0 && this.hats > 0 && (d.target === 0 || this.xs.length < d.target)) this.spawn();
    }
    if (this.idle && !this.hanging) this.spawn();
    if (this.hanging) {
      const below = new THREE.Vector3(0, -1.05, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), hp.angle);
      this.hanging.position.set(hp.x + below.x, hp.y + below.y, 0);
      this.hanging.rotation.z = hp.angle * 0.6;
      if (playing && this.autopilot) this.pilot();
    }
    if (this.falling) {
      const f = this.falling;
      f.vy -= G * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.m.position.set(f.x, f.y, 0);
      f.m.rotation.z *= 0.9;
      if (f.y - H / 2 <= this.topY + (this.xs.length ? Math.abs(Math.sin(this.sway)) * 0.2 : 0)) this.land(f.x);
    }
    for (const b of this.debris) {
      b.t += dt;
      b.v.y -= G * 0.8 * dt;
      b.m.position.addScaledVector(b.v, dt);
      b.m.rotation.x += b.spin.x * dt;
      b.m.rotation.z += b.spin.z * dt;
      if (b.m.position.y < 0.6 && b.v.y < 0) {
        b.m.position.y = 0.6;
        b.v.multiplyScalar(0.3);
        b.v.y = Math.abs(b.v.y) * 0.3;
        b.spin.multiplyScalar(0.4);
        if (b.t < 30) this.puff(b.m.position.x, 0.3, 3);
        b.t = Math.max(b.t, 30);
      }
    }
    const pos = this.dust.geometry.getAttribute("position") as THREE.BufferAttribute;
    this.dustData.forEach((p, i) => {
      if (p.life > 0) {
        p.life -= dt;
        p.p.addScaledVector(p.v, dt);
        p.v.multiplyScalar(0.96);
        if (p.life <= 0) p.p.y = -99;
      }
      pos.setXYZ(i, p.p.x, p.p.y, p.p.z);
    });
    pos.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }

  /** Whether the tower is finished (target reached) or the hats have run out. */
  get over(): boolean {
    return (this.def.target > 0 && this.xs.length >= this.def.target) || (this.hats <= 0 && !this.falling);
  }

  /** A second chance: one more hard hat. */
  addHat(): void {
    this.hats += 1;
    this.spawnIn = 0.4;
  }

  dispose(): void {
    this.ro.disconnect();
    for (const d of this.disposables) d.dispose();
    this.dust.geometry.dispose();
    (this.dust.material as THREE.Material).dispose();
    this.renderer.dispose();
  }
}
