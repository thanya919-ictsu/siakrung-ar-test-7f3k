// สร้างเมืองอยุธยาแบบ low-poly ด้วยโค้ดล้วน (ไม่ต้องโหลดไฟล์โมเดล — เบาสำหรับมือถือ)
// ระบบพิกัด: หน่วย = พิกเซลของภาพแผนที่ (1942 x 1059), แกน x = ตะวันออก, y = ความสูง, z = ใต้
// จุดกึ่งกลางภาพแผนที่อยู่ที่ (0,0,0)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYOUT } from './layout.js';
import { PLACES } from './places-data.js';

// ปิด/เปิด บ้านเรือนหลังเล็กและต้นไม้ (true = แสดง)
export const SHOW_HOUSES = false;
export const MAP_W = LAYOUT.W, MAP_H = LAYOUT.H;
const X = px => px - MAP_W / 2, Z = py => py - MAP_H / 2;

const C = {
  white: '#f3ecdc', plinth: '#d8ccb0', red: '#b8352b', redDark: '#8e271f', gold: '#e0b23a', cream: '#efe2c0',
  wood: '#7a4e2c', woodDark: '#5a3820', roofBrown: '#6e4527', roofBlue: '#3b4590', wall: '#ece7de', wallTop: '#d9d3c7',
  dark: '#3b2c20', leaf: '#5d7d2a', leaf2: '#7c9a35', water: '#5fa3c8', sail: '#d6452f', sailW: '#f1e8d2', ash: '#4a4440',
};

// ---------- เครื่องมือรวมชิ้นส่วนเป็น mesh เดียว (ประหยัด draw call) ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
class Kit {
  constructor() { this.parts = []; }
  add(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (g.attributes.uv) g.deleteAttribute('uv');
    _m.compose(_v.set(...pos), _q.setFromEuler(_e.set(...rot)), _s.set(...scale));
    g.applyMatrix4(_m);
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(g); return this;
  }
  merge(k) { this.parts.push(...k.parts); return this; }
  mesh(mat = MAT) { const m = new THREE.Mesh(mergeGeometries(this.parts), mat); return m; }
}
const MAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

// รูปทรงพื้นฐาน (สร้างครั้งเดียวใช้ซ้ำ)
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  pyr: new THREE.ConeGeometry(0.7071, 1, 4, 1).rotateY(Math.PI / 4),
  cone8: new THREE.ConeGeometry(0.5, 1, 8, 1),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1),
  ico: new THREE.IcosahedronGeometry(0.5, 0),
};
G.box.translate(0, 0.5, 0); G.pyr.translate(0, 0.5, 0); G.cone8.translate(0, 0.5, 0); G.cyl6.translate(0, 0.5, 0);
// หลังคาจั่ว (ปริซึมสามเหลี่ยม) ยาวตามแกน x ฐานกว้าง 1 สูง 1
G.gable = (() => {
  const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5); g.rotateY(Math.PI / 2); return g;
})();
const lathe = (pts, seg = 8) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); return g; };
G.prang = lathe([[0, 0], [15, 0], [15, 4], [12, 6], [13, 10], [12.5, 22], [11, 34], [9, 44], [6.5, 52], [4, 57], [0, 61]], 8);
G.chedi = lathe([[0, 0], [13, 0], [13, 3], [11, 3], [11, 6], [9.5, 7], [10.5, 10], [10, 16], [8, 21], [4, 24], [3, 24], [3, 27], [0, 27]], 8);

// หลังคาไทยซ้อนชั้น
function thaiRoof(k, len, wid, y, color = C.red, tiers = 3, rotY = 0, cx = 0, cz = 0) {
  const ca = Math.cos(rotY), sa = Math.sin(rotY);
  for (let i = 0; i < tiers; i++) {
    const L = len * (1 - 0.16 * i), Wd = wid * (1.18 - 0.14 * i), h = wid * 0.62 * (1 - 0.1 * i);
    k.add(G.gable, i % 2 ? C.redDark : color, [cx, y + i * wid * 0.22, cz], [0, rotY, 0], [L, h, Wd]);
  }
  // ช่อฟ้าทอง 2 ข้าง
  for (const s of [-1, 1]) {
    const d = len * 0.5 * (1 - 0.16 * (tiers - 1));
    k.add(G.cone8, C.gold, [cx + ca * d * s, y + (tiers - 1) * wid * 0.22 + wid * 0.5, cz - sa * d * s], [0, 0, 0], [2, wid * 0.35, 2]);
  }
}

// ---------- อาคารสำคัญ ----------
function sanphet() {
  const k = new Kit();
  // ลานและกำแพงแก้วล้อม
  k.add(G.box, '#9fbf5a', [0, 0, 0], [0, 0, 0], [200, 1.2, 150]);
  const ww = 200, wd = 150;
  for (const [x, z, sx, sz] of [[0, -wd / 2, ww, 3], [0, wd / 2, ww, 3], [-ww / 2, 0, 3, wd], [ww / 2, 0, 3, wd]]) k.add(G.box, C.wall, [x, 0, z], [0, 0, 0], [sx, 7, sz]);
  // ฐานไพที
  k.add(G.box, C.plinth, [0, 0, -18], [0, 0, 0], [160, 7, 56]);
  k.add(G.box, C.plinth, [0, 0, -18], [0, 0, 0], [52, 7, 96]);
  // ตัวอาคารผังกากบาท
  k.add(G.box, C.white, [0, 7, -18], [0, 0, 0], [148, 20, 40]);
  k.add(G.box, C.white, [0, 7, -18], [0, 0, 0], [40, 20, 84]);
  for (let i = -6; i <= 6; i++) k.add(G.box, C.gold, [i * 11, 9, 2.5], [0, 0, 0], [3, 15, 0.8]); // เสา/หน้าต่าง
  thaiRoof(k, 156, 46, 27, C.red, 3);
  thaiRoof(k, 92, 46, 27, C.red, 3, Math.PI / 2, 0, -18);
  // ยอดปราสาท
  const y0 = 48;
  k.add(G.box, C.white, [0, y0, -18], [0, 0, 0], [26, 8, 26]);
  for (let i = 0; i < 4; i++) k.add(G.pyr, i % 2 ? C.redDark : C.red, [0, y0 + 8 + i * 7, -18], [0, 0, 0], [26 - i * 5, 9, 26 - i * 5]);
  k.add(G.cone8, C.gold, [0, y0 + 34, -18], [0, 0, 0], [7, 38, 7]);
  return k.mesh();
}

// พระที่นั่งสรรเพชญ์ปราสาทแบบ low-poly มี texture (ย่อจากโมเดลละเอียด โหลดจาก assets/sanphet-low.json)
// ถ้าโหลดไม่สำเร็จจะใช้อาคารแบบกล่องเดิมแทน
async function sanphetTextured() {
  const d = await (await fetch('assets/sanphet-low.json')).json();
  const tl = new THREE.TextureLoader();
  const [roofT, atlasT] = await Promise.all([tl.loadAsync('assets/sanphet-roof.jpg'), tl.loadAsync('assets/sanphet-atlas.jpg')]);
  for (const t of [roofT, atlasT]) { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
  const geo = o => { const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
    if (o.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
    g.setIndex(o.i); g.computeVertexNormals(); return g; };
  const S = 2.4;   // 1 เมตรของโมเดล = 2.4 หน่วยแผนที่ (อาคารยาว 63.5 ม. สูง 50 ม.)
  const b = new THREE.Group(); b.scale.setScalar(S); b.position.set(0, 1.2, -18);
  b.add(new THREE.Mesh(geo(d.roof), new THREE.MeshLambertMaterial({ map: roofT, vertexColors: true, side: THREE.DoubleSide })));
  b.add(new THREE.Mesh(geo(d.atlas), new THREE.MeshLambertMaterial({ map: atlasT, vertexColors: true, side: THREE.DoubleSide })));
  b.add(new THREE.Mesh(geo(d.flat), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  const k = new Kit();   // ลานและกำแพงล้อมตามแผนที่
  k.add(G.box, '#9fbf5a', [0, 0, 0], [0, 0, 0], [200, 1.2, 150]);
  const ww = 200, wd = 150;
  for (const [x, z, sx, sz] of [[0, -wd / 2, ww, 3], [0, wd / 2, ww, 3], [-ww / 2, 0, 3, wd], [ww / 2, 0, 3, wd]]) k.add(G.box, C.wall, [x, 0, z], [0, 0, 0], [sx, 7, sz]);
  const g = new THREE.Group(); g.add(k.mesh(), b); return g;
}

// ---------- ป้อมเพชร ----------
// ตำแหน่ง: มุมกำแพงด้านตะวันออกเฉียงใต้ของเกาะเมือง ตรงที่แม่น้ำป่าสักมาบรรจบแม่น้ำเจ้าพระยา (ย่านบางกะจะ)
// px, py = จุดมุมกำแพงใน LAYOUT.wall, S = หน่วยแผนที่ต่อ 1 เมตรของโมเดล, rotY = หันปลายป้อมออกไปทางจุดบรรจบแม่น้ำ (แบ่งครึ่งมุมกำแพง)
export const POMPHET = { px: 1565, py: 770, S: 2.0, rotY: 0.546, trim: 17.6 };
// โมเดล low-poly มี texture (ย่อจากโมเดลละเอียด โหลดจาก assets/pomphet-low.json) ผังหกเหลี่ยม กว้าง 42 ม. สูง 7 ม.
async function pomphetTextured() {
  const d = await (await fetch('assets/pomphet-low.json')).json();
  const tl = new THREE.TextureLoader();
  const [brickT, pavT] = await Promise.all([tl.loadAsync('assets/pomphet-brick.jpg'), tl.loadAsync('assets/pomphet-paving.jpg')]);
  for (const t of [brickT, pavT]) { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
  const geo = o => { const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
    if (o.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
    g.setIndex(o.i); g.computeVertexNormals(); return g; };
  const b = new THREE.Group(); b.scale.setScalar(POMPHET.S);
  b.add(new THREE.Mesh(geo(d.brick), new THREE.MeshLambertMaterial({ map: brickT, vertexColors: true, side: THREE.DoubleSide })));
  b.add(new THREE.Mesh(geo(d.paving), new THREE.MeshLambertMaterial({ map: pavT, vertexColors: true, side: THREE.DoubleSide })));
  b.add(new THREE.Mesh(geo(d.flat), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  return b;
}
// แบบกล่องสำรอง ใช้เมื่อโหลดไฟล์โมเดลไม่สำเร็จ
function pomphet() {
  const k = new Kit(), S = POMPHET.S;
  k.add(G.cyl6, '#b9a184', [0, 0, 0], [0, 0, 0], [50 * S, 2.1 * S, 50 * S]);
  k.add(G.cyl6, '#b46a48', [0, 0, 0], [0, 0, 0], [41 * S, 5.5 * S, 41 * S]);
  k.add(G.cyl6, C.wallTop, [0, 5.5 * S, 0], [0, 0, 0], [41 * S, 1.5 * S, 41 * S]);
  return k.mesh();
}

// ---------- วัด (โมเดล low-poly มี texture ย่อจากโมเดลละเอียด) ----------
// โหลด assets/<key>-low.json; แกนโมเดล x = ตะวันออก, z = ใต้ ตรงกับแผนที่; S = หน่วยแผนที่ต่อ 1 เมตรของโมเดล
// วัดมหาธาตุ: จุดอ้างอิง = กลางปรางค์ประธาน อยู่ทางตะวันออกของบึงพระราม หันหน้า (วิหารหลวง) ไปทางตะวันออก
export const MAHATHAT = { px: 1203, py: 405, S: 1.3 };
// วัดพระราม: จุดอ้างอิง = กลางปรางค์ประธาน อยู่ริมบึงพระรามฝั่งตะวันตก หน้าวัดหันออกบึง (ตะวันออก)
export const PHRARAM = { px: 925, py: 425, S: 0.85 };
let _watTex = null;
async function watLow(key, S) {
  const d = await (await fetch('assets/' + key + '-low.json')).json();
  if (!_watTex) { const tl = new THREE.TextureLoader();
    _watTex = Promise.all([tl.loadAsync('assets/wat-stucco.jpg'), tl.loadAsync('assets/wat-roof.jpg')]).then(ts => {
      for (const t of ts) { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; } return ts; }); }
  const [stuccoT, roofT] = await _watTex;
  const geo = o => { const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
    if (o.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
    g.setIndex(o.i); g.computeVertexNormals(); return g; };
  const b = new THREE.Group(); b.scale.setScalar(S);
  b.add(new THREE.Mesh(geo(d.plaster), new THREE.MeshLambertMaterial({ map: stuccoT, vertexColors: true, side: THREE.DoubleSide })));
  b.add(new THREE.Mesh(geo(d.roof), new THREE.MeshLambertMaterial({ map: roofT, vertexColors: true, side: THREE.DoubleSide })));
  b.add(new THREE.Mesh(geo(d.flat), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  return b;
}

function prangTemple(scale = 1, withHall = true, ruin = false) {
  const k = new Kit(), s = scale;
  const col = ruin ? '#c9b89a' : C.cream;
  k.add(G.box, C.plinth, [0, 0, 0], [0, 0, 0], [44 * s, 6 * s, 44 * s]);
  k.add(G.box, col, [0, 6 * s, 0], [0, 0, 0], [34 * s, 8 * s, 34 * s]);
  k.add(G.box, col, [0, 14 * s, 0], [0, 0, 0], [28 * s, 6 * s, 28 * s]);
  k.add(G.prang, col, [0, 20 * s, 0], [0, 0, 0], [s, 1.25 * s, s]);
  k.add(G.cyl6, C.gold, [0, 20 * s + 74 * s, 0], [0, 0, 0], [2 * s, 16 * s, 2 * s]);
  // ซุ้มบันไดสี่ทิศ
  for (const a of [0, 1, 2, 3]) {
    const ang = a * Math.PI / 2;
    k.add(G.box, col, [Math.sin(ang) * 19 * s, 6 * s, Math.cos(ang) * 19 * s], [0, ang, 0], [10 * s, 14 * s, 8 * s]);
    k.add(G.pyr, col, [Math.sin(ang) * 19 * s, 20 * s, Math.cos(ang) * 19 * s], [0, ang, 0], [10 * s, 8 * s, 8 * s]);
  }
  if (withHall) {
    k.add(G.box, C.plinth, [-40 * s, 0, 18 * s], [0, 0, 0], [54 * s, 4 * s, 28 * s]);
    k.add(G.box, C.white, [-40 * s, 4 * s, 18 * s], [0, 0, 0], [48 * s, 14 * s, 22 * s]);
    thaiRoof(k, 54 * s, 26 * s, 18 * s, C.red, 2, 0, -40 * s, 18 * s);
    for (const [x, z] of [[24, 22], [24, -22], [-22, -26]]) {
      k.add(G.chedi, C.cream, [x * s, 0, z * s], [0, 0, 0], [0.55 * s, 0.8 * s, 0.55 * s]);
      k.add(G.cone8, C.gold, [x * s, 21 * s, z * s], [0, 0, 0], [2.5 * s, 10 * s, 2.5 * s]);
    }
  }
  return k.mesh();
}

function hallTemple(s = 1, color = C.red) {
  const k = new Kit();
  k.add(G.box, C.plinth, [0, 0, 0], [0, 0, 0], [60 * s, 5 * s, 30 * s]);
  k.add(G.box, C.white, [0, 5 * s, 0], [0, 0, 0], [52 * s, 16 * s, 24 * s]);
  thaiRoof(k, 60 * s, 30 * s, 21 * s, color, 3);
  k.add(G.chedi, C.white, [42 * s, 0, 8 * s], [0, 0, 0], [0.7 * s, 1.3 * s, 0.7 * s]);
  k.add(G.cone8, C.gold, [42 * s, 35 * s, 8 * s], [0, 0, 0], [3 * s, 16 * s, 3 * s]);
  return k.mesh();
}

function kukLuang() {
  const k = new Kit(), n = 11, side = 58;
  k.add(G.box, '#b49a6a', [0, 0, 0], [0, 0, 0], [side, 1, side]);
  for (let i = 0; i < n; i++) {
    const t = -side / 2 + (i + 0.5) * side / n;
    for (const [x, z] of [[t, -side / 2], [t, side / 2], [-side / 2, t], [side / 2, t]]) {
      k.add(G.box, i % 2 ? C.wood : C.woodDark, [x, 0, z], [0, 0, 0], [4, 16 + (i % 2) * 2, 4]);
      k.add(G.pyr, C.woodDark, [x, 16 + (i % 2) * 2, z], [0, 0, 0], [4, 3, 4]);
    }
  }
  k.add(G.box, C.wood, [0, 0, -6], [0, 0, 0], [26, 12, 16]);
  k.add(G.gable, C.roofBrown, [0, 12, -6], [0, 0, 0], [30, 10, 20]);
  k.add(G.box, C.dark, [0, 0, 2.2], [0, 0, 0], [6, 8, 0.5]);
  return k.mesh();
}

function lanPrahan() {
  const k = new Kit();
  const stakes = [[-35, -35], [-15, -35], [7, -35], [25, -25], [5, 40], [33, 40]];
  for (const [x, z] of stakes) {
    k.add(G.box, C.woodDark, [x, 0, z], [0, 0, 0], [3, 22, 3]);
    k.add(G.box, C.woodDark, [x, 15, z], [0, 0, 0], [12, 2, 2]);
  }
  k.add(G.box, C.wood, [-5, 0, 5], [0, 0, 0], [24, 4, 18]);
  for (const [x, z] of [[-15, -2], [5, -2], [-15, 12], [5, 12]]) k.add(G.box, C.woodDark, [x, 4, z], [0, 0, 0], [2, 16, 2]);
  k.add(G.gable, C.roofBrown, [-5, 20, 5], [0, 0, 0], [28, 8, 22]);
  return k.mesh();
}

function watchtower() {
  const k = new Kit();
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) k.add(G.box, C.woodDark, [x, 0, z], [x * 0.012, 0, -z * 0.012], [2.2, 30, 2.2]);
  k.add(G.box, C.wood, [0, 12, 0], [0, 0, 0], [12, 1.2, 12]);
  k.add(G.box, C.wood, [0, 28, 0], [0, 0, 0], [16, 2, 16]);
  k.add(G.box, C.wood, [0, 30, 0], [0, 0, 0], [13, 7, 13]);
  k.add(G.pyr, C.roofBrown, [0, 37, 0], [0, 0, 0], [20, 10, 20]);
  return k;
}

function gateHouse() {
  const k = new Kit();
  k.add(G.box, C.wall, [0, 0, 0], [0, 0, 0], [46, 24, 16]);
  k.add(G.box, C.dark, [0, 0, 0], [0, 0, 0], [12, 15, 17]);
  k.add(G.box, '#7a4a2a', [0, 0, 8.6], [0, 0, 0], [11, 14, 0.6]);
  for (const x of [-26, 26]) { k.add(G.box, C.wall, [x, 0, 0], [0, 0, 0], [12, 28, 20]); k.add(G.pyr, C.red, [x, 28, 0], [0, 0, 0], [17, 10, 17]); }
  k.add(G.box, C.wood, [0, 24, 0], [0, 0, 0], [30, 8, 12]);
  thaiRoof(k, 38, 18, 32, C.red, 2);
  return k.mesh();
}

// ---------- กำแพง ป้อม และสิ่งปลูกสร้างรอบแนวกำแพง ----------
function walls() {
  const k = new Kit(), pts = LAYOUT.wall, H = 14, T = 7;
  const forts = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    let ax = X(a[0]), az = Z(a[1]), bx = X(b[0]), bz = Z(b[1]);
    // มุมที่เป็นป้อมเพชร: ให้กำแพงมาจบที่ผนังด้านหลังของป้อม และไม่วางป้อมกล่องซ้ำ
    const isPP = p => p[0] === POMPHET.px && p[1] === POMPHET.py, ppA = isPP(a), ppB = isPP(b);
    if (ppA || ppB) { const l0 = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l0, uz = (bz - az) / l0, t = POMPHET.trim * POMPHET.S;
      if (ppA) { ax += ux * t; az += uz * t; } else { bx -= ux * t; bz -= uz * t; } }
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), ang = Math.atan2(-dz, dx);
    const ext = ppA || ppB ? 0 : 4;
    k.add(G.box, C.wall, [(ax + bx) / 2, 0, (az + bz) / 2], [0, ang, 0], [L + ext, H, T]);
    k.add(G.box, C.wallTop, [(ax + bx) / 2, H, (az + bz) / 2], [0, ang, 0], [L + ext, 1.5, T + 2]);
    const nm = Math.floor(L / 9);
    for (let j = 1; j < nm; j++) {
      const t = j / nm;
      k.add(G.box, C.wall, [ax + dx * t, H + 1.5, az + dz * t], [0, ang, 0], [4, 4, T + 1]);
    }
    if (!ppA) forts.push([ax, az]);
    const nf = Math.floor(L / 150);
    for (let j = 1; j <= nf; j++) forts.push([ax + dx * j / (nf + 1), az + dz * j / (nf + 1)]);
  }
  for (const [x, z] of forts) {
    k.add(G.box, C.wall, [x, 0, z], [0, 0, 0], [18, 22, 18]);
    k.add(G.box, C.wallTop, [x, 22, z], [0, 0, 0], [20, 2, 20]);
    k.add(G.pyr, C.red, [x, 24, z], [0, 0, 0], [20, 11, 20]);
  }
  return k.mesh();
}

function houses(rng) {
  const k = new Kit();
  for (const [px, py, r, g, b, rot] of LAYOUT.houses) {
    const roof = b > r * 1.05 ? C.roofBlue : r > g * 1.45 ? C.red : C.roofBrown;
    const s = 0.8 + rng() * 0.5, x = X(px), z = Z(py);
    const w = 11 * s, d = 8 * s, h = 6 * s;
    k.add(G.box, rng() < 0.5 ? C.wood : '#94673f', [x, 0, z], [0, rot, 0], [w, h, d]);
    k.add(G.gable, roof, [x, h, z], [0, rot, 0], [w * 1.15, 6 * s, d * 1.3]);
  }
  for (const [px, py, s] of LAYOUT.trees) tree(k, X(px), Z(py), s);
  return k.mesh();
}
function tree(k, x, z, s = 1) {
  k.add(G.box, C.woodDark, [x, 0, z], [0, 0, 0], [2 * s, 7 * s, 2 * s]);
  k.add(G.ico, C.leaf, [x, 9 * s, z], [0, 0, 0], [12 * s, 11 * s, 12 * s]);
}

function boat(color = C.sail) {
  const k = new Kit();
  k.add(G.gable, C.woodDark, [0, 4, 0], [Math.PI, 0, 0], [26, 5, 9]);
  k.add(G.box, C.wood, [0, 3.6, 0], [0, 0, 0], [24, 1, 8]);
  k.add(G.box, C.wood, [-9, 4, 0], [0, 0, 0], [6, 4, 7]);
  k.add(G.box, C.woodDark, [2, 4, 0], [0, 0, 0], [1.2, 26, 1.2]);
  k.add(G.box, color, [2, 10, 0], [0, 0, 0], [12, 15, 0.6]);
  for (let i = 0; i < 3; i++) k.add(G.box, C.woodDark, [2, 12 + i * 5, 0.1], [0, 0, 0], [12.4, 0.6, 0.8]);
  return k.mesh();
}

// ---------- ป้ายชื่อ ----------
let fontReady = null;
function labelSprite(text, icon, accent = '#b8352b') {
  const dpr = 2, fs = 30 * dpr, pad = 18 * dpr;
  const cv = document.createElement('canvas'), cx = cv.getContext('2d');
  const font = `600 ${fs}px Mitr, "Noto Sans Thai", sans-serif`;
  cx.font = font;
  const label = icon ? `${icon} ${text}` : text;
  const tw = Math.ceil(cx.measureText(label).width);
  cv.width = tw + pad * 2; cv.height = fs * 1.9 + 16 * dpr;
  const w = cv.width, h = fs * 1.9, r = h / 2;
  cx.font = font;
  cx.fillStyle = 'rgba(40,24,12,0.35)'; roundRect(cx, 3 * dpr, 5 * dpr, w - 6 * dpr, h, r); cx.fill();
  cx.fillStyle = '#fbf3df'; roundRect(cx, 0, 0, w - 6 * dpr, h, r); cx.fill();
  cx.lineWidth = 4 * dpr; cx.strokeStyle = accent; roundRect(cx, 2 * dpr, 2 * dpr, w - 10 * dpr, h - 4 * dpr, r - 2 * dpr); cx.stroke();
  // หมุดชี้ลง
  cx.fillStyle = accent; cx.beginPath(); cx.moveTo(w / 2 - 12 * dpr, h - 2); cx.lineTo(w / 2 + 6 * dpr - 6 * dpr, h + 14 * dpr); cx.lineTo(w / 2 + 12 * dpr - 6 * dpr, h - 2); cx.fill();
  cx.fillStyle = '#3a2412'; cx.textBaseline = 'middle'; cx.fillText(label, pad - 3 * dpr, h / 2 + 2 * dpr);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  const scale = 0.42; // หน่วยพิกเซลแผนที่
  sp.scale.set(cv.width * scale / dpr, cv.height * scale / dpr, 1);
  sp.center.set(0.5, 0.05);
  sp.renderOrder = 10;
  return sp;
}
function roundRect(cx, x, y, w, h, r) { cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }

// ---------- สุ่มแบบกำหนดค่าได้ ----------
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ================= ประกอบเมือง =================
export async function buildCity({ withMap = false, mapUrl = 'assets/map.jpg' } = {}) {
  if (!fontReady) fontReady = Promise.race([document.fonts.load('600 30px Mitr'), new Promise(r => setTimeout(r, 2500))]).catch(() => { });
  await fontReady;
  const rng = mulberry(2310);
  const city = new THREE.Group(); city.name = 'city';
  const pickables = [], risers = [], anim = [];
  const placeById = Object.fromEntries(PLACES.map(p => [p.id, p]));

  const put = (obj, px, py, { id = null, rotY = 0, delay = null } = {}) => {
    const g = new THREE.Group(); g.add(obj); g.position.set(X(px), 0, Z(py)); g.rotation.y = rotY;
    if (id) { g.userData.placeId = id; pickables.push(g); }
    const d = delay ?? Math.hypot(X(px), Z(py)) / 900;
    risers.push({ obj: g, delay: d }); city.add(g); return g;
  };

  if (withMap) {
    const tex = await new THREE.TextureLoader().loadAsync(mapUrl); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(MAP_W, MAP_H), new THREE.MeshBasicMaterial({ map: tex }));
    plane.rotation.x = -Math.PI / 2; plane.position.y = -0.5; city.add(plane);
    const base = new THREE.Mesh(new THREE.BoxGeometry(MAP_W + 30, 24, MAP_H + 30), new THREE.MeshLambertMaterial({ color: '#2a1d14' }));
    base.position.y = -12.6; city.add(base);
  }

  // อาคารสำคัญ
  put(await sanphetTextured().catch(e => { console.warn('sanphet low-poly load failed', e); return sanphet(); }), 762, 385, { id: 'sanphet' });
  put(await watLow('mahathat', MAHATHAT.S).catch(e => { console.warn('mahathat low-poly load failed', e); return prangTemple(1.0, true); }), MAHATHAT.px, MAHATHAT.py, { id: 'mahathat' });
  put(await pomphetTextured().catch(e => { console.warn('pomphet low-poly load failed', e); return pomphet(); }), POMPHET.px, POMPHET.py, { id: 'pomphet', rotY: POMPHET.rotY });
  // บึงพระราม: วัดพระราม + ใบบัว + วงคลื่น
  const bueng = new Kit();
  for (let i = 0; i < 14; i++) { const a = rng() * 6.28, r = 20 + rng() * 40; bueng.add(G.cyl6, C.leaf2, [Math.cos(a) * r * 0.75 - 8, 0.4, Math.sin(a) * r * 0.8], [0, 0, 0], [5 + rng() * 3, 0.6, 5 + rng() * 3]); }
  const bg = put(bueng.mesh(), 1040, 418, { id: 'bueng' });
  put(await watLow('phraram', PHRARAM.S).catch(e => { console.warn('phraram low-poly load failed', e); return prangTemple(0.55, false); }), PHRARAM.px, PHRARAM.py, { id: 'phraram' });
  const ripples = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 24), new THREE.MeshBasicMaterial({ color: '#e8f6ff', transparent: true, opacity: 0.5, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(20, 1, 15); ring.userData.phase = i / 3; bg.add(ring); ripples.push(ring);
  }
  put(kukLuang(), 726, 525, { id: 'kuk' });
  put(lanPrahan(), 845, 525, { id: 'lan' });
  put(hallTemple(1), 1400, 300, {});

  // กำแพงและประตู
  put(walls(), MAP_W / 2, MAP_H / 2, { id: 'walls', delay: 0.15 });
  const gateAt = (px, py, rot) => put(gateHouse(), px, py, { id: 'gates', rotY: rot });
  gateAt(912, 280, 0); gateAt(631, 270, 0); gateAt(634, 852, 0.05); gateAt(1276, 648, 0.02);
  const towers = new Kit();
  for (const [px, py] of [[530, 330], [455, 505], [430, 575], [352, 722], [600, 815], [965, 300], [1085, 300], [1290, 250], [1488, 280], [1527, 448], [1532, 690], [1345, 698], [1055, 700], [878, 290]]) {
    const t = watchtower(); t.parts.forEach(g => g.translate(X(px), 0, Z(py))); towers.merge(t);
  }
  put(towers.mesh(), MAP_W / 2, MAP_H / 2, { id: 'walls', delay: 0.3 });
  if (SHOW_HOUSES) put(houses(rng), MAP_W / 2, MAP_H / 2, { delay: 0.45 });

  // เรือสำเภา
  const boats = [];
  for (const [px, py, rot, col] of [[272, 225, 0.9, C.sailW], [268, 655, 1.4, C.sail], [362, 892, -0.2, C.sailW], [1322, 712, 0.3, C.sail], [1474, 812, -0.4, C.sail], [1645, 793, 0.05, C.sailW], [1380, 965, 1.5, C.sail], [810, 880, 0.1, C.sail]]) {
    const b = boat(col); const g = put(b, px, py, { rotY: rot });
    g.userData.bob = rng() * 6.28; boats.push(g);
  }

  // โหมดสงคราม 2310: ไฟและควัน (ซ่อนไว้ก่อน)
  const war = new THREE.Group(); war.visible = false; city.add(war);
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ff8a1f', transparent: true, opacity: 0.92 });
  const flameMat2 = new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.95 });
  const smokeMat = new THREE.MeshLambertMaterial({ color: '#5b5550', transparent: true, opacity: 0.55, flatShading: true, depthWrite: false });
  const flames = [], smokes = [];
  const fireSpots = [[762, 370, 46], [1203, 405, 46], [1272, 405, 26], [925, 425, 26], [1400, 300, 26], [726, 519, 14]];
  if (SHOW_HOUSES) LAYOUT.houses.forEach((h, i) => { if (i % 6 === 0) fireSpots.push([h[0], h[1], 11]); });
  for (const [px, py, hgt] of fireSpots) {
    const f = new THREE.Group(); f.position.set(X(px), hgt, Z(py));
    const o = new THREE.Mesh(G.cone8, flameMat); o.scale.set(10, 18, 10); f.add(o);
    const i2 = new THREE.Mesh(G.cone8, flameMat2); i2.scale.set(5.5, 11, 5.5); i2.position.y = 0.5; f.add(i2);
    f.userData.ph = rng() * 6.28; war.add(f); flames.push(f);
    if (flames.length % 2) for (let j = 0; j < 3; j++) {
      const s = new THREE.Mesh(G.ico, smokeMat); s.userData = { x: X(px), z: Z(py), y0: hgt + 10, ph: j / 3 + rng() * 0.2 }; war.add(s); smokes.push(s);
    }
  }
  // ค่ายพม่า (เต็นท์และธง) รอบเกาะเมือง
  const camp = new Kit();
  for (const [cxp, cyp] of [[1290, 120], [560, 150], [150, 600], [1730, 640], [1100, 960], [420, 990]]) {
    for (let i = 0; i < 6; i++) {
      const x = X(cxp) + (rng() - 0.5) * 70, z = Z(cyp) + (rng() - 0.5) * 50;
      camp.add(G.gable, '#e9dcc0', [x, 0, z], [0, rng() * 3, 0], [16, 10, 12]);
    }
    camp.add(G.box, C.woodDark, [X(cxp), 0, Z(cyp)], [0, 0, 0], [1.5, 34, 1.5]);
    camp.add(G.box, '#c23a2a', [X(cxp) + 7, 26, Z(cyp)], [0, 0, 0], [13, 8, 0.6]);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; camp.add(G.box, C.woodDark, [X(cxp) + Math.cos(a) * 46, 0, Z(cyp) + Math.sin(a) * 34], [0, -a, 0], [3, 12, 22]); }
  }
  war.add(camp.mesh());
  const warLight = new THREE.PointLight('#ff7a2a', 0, 900, 1.2); warLight.position.set(0, 160, 0); war.add(warLight);

  // ป้ายชื่อสถานที่
  const labels = new THREE.Group(); city.add(labels);
  const labelHeight = { pomphet: 62, sanphet: 130, mahathat: 96, phraram: 58, bueng: 55, kuk: 40, lan: 45, walls: 50, gates: 62, siakrung: 40 };
  const accentFor = g => ({ 'แม่น้ำ': '#2f7fae', 'ทุ่งรอบกรุง': '#7c8f2a', 'เหตุการณ์': '#b8352b' }[g] || '#9a6a1e');
  for (const p of PLACES) {
    if (!p.pos) continue;
    const sp = labelSprite(p.name, p.icon, accentFor(p.group));
    sp.position.set(X(p.pos[0]), labelHeight[p.id] ?? 30, Z(p.pos[1]));
    sp.userData.placeId = p.id; sp.userData.baseY = sp.position.y; sp.userData.ph = rng() * 6.28;
    labels.add(sp); pickables.push(sp);
  }

  // ---------- แอนิเมชัน ----------
  let riseStart = -1, selected = null, selT = 0, warOn = false, warK = 0;
  const easeOutBack = t => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const api = {
    city, pickables, labels, placeById,
    rise(t) { riseStart = t; risers.forEach(r => r.obj.scale.y = 0.001); labels.visible = false; },
    select(obj, t) { selected = obj; selT = t; },
    setWar(on) { warOn = on; war.visible = true; },
    get war() { return warOn; },
    setLabels(on) { labels.userData.hidden = !on; labels.visible = on; },
    findPlace(obj) { while (obj) { if (obj.userData?.placeId) return obj; obj = obj.parent; } return null; },
    update(t) {
      if (riseStart >= 0) {
        const e = t - riseStart; let done = true;
        for (const r of risers) {
          const k = Math.min(1, Math.max(0, (e - r.delay) / 0.7)); if (k < 1) done = false;
          r.obj.scale.y = Math.max(0.001, easeOutBack(k));
        }
        if (done) { riseStart = -1; } else if (e > 0.8 && !labels.userData.hidden) labels.visible = true;
        if (done && !labels.userData.hidden) labels.visible = true;
      }
      for (const b of boats) { b.position.y = Math.sin(t * 1.6 + b.userData.bob) * 1.2; b.rotation.z = Math.sin(t * 1.3 + b.userData.bob) * 0.06; }
      for (const r of ripples) { const k = (t * 0.35 + r.userData.phase) % 1; r.scale.setScalar(4 + k * 26); r.material.opacity = 0.55 * (1 - k); }
      for (const l of labels.children) l.position.y = l.userData.baseY + Math.sin(t * 1.5 + l.userData.ph) * 2;
      if (selected) {
        const e = t - selT;
        if (e < 0.9) { const s = 1 + Math.sin(e / 0.9 * Math.PI) * 0.12 * (1 - e / 0.9); if (selected.isSprite) selected.material.rotation = 0; else selected.scale.set(s, s * (riseStart < 0 ? 1 : selected.scale.y), s); }
        else { if (!selected.isSprite) selected.scale.set(1, 1, 1); selected = null; }
      }
      // สงคราม
      warK += ((warOn ? 1 : 0) - warK) * 0.06;
      if (warK < 0.01 && !warOn) war.visible = false;
      if (war.visible) {
        for (const f of flames) { const k = 0.75 + Math.sin(t * 9 + f.userData.ph) * 0.15 + Math.sin(t * 23 + f.userData.ph * 3) * 0.08; f.scale.set(warK * k, warK * (0.8 + k * 0.5), warK * k); }
        for (const s of smokes) { const k = (t * 0.25 + s.userData.ph) % 1; s.position.set(s.userData.x + k * 30, s.userData.y0 + k * 90, s.userData.z - k * 10); s.scale.setScalar((8 + k * 30) * warK); }
        smokeMat.opacity = 0.5 * warK; warLight.intensity = 2.5 * warK * (0.85 + Math.sin(t * 11) * 0.15);
      }
    },
  };
  return api;
}

export function addLights(scene) {
  scene.add(new THREE.HemisphereLight('#fff6e2', '#6b5a3a', 1.9));
  const d = new THREE.DirectionalLight('#fff0d0', 1.7); d.position.set(-0.6, 1, 0.5); scene.add(d);
  return d;
}
