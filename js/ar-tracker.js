// ระบบจับภาพแผนที่ + ทำให้โมเดลนิ่ง
// - ใช้หลายภาพเป้าหมาย: ทั้งแผ่น + 5 โซนย่อย (ส่องใกล้ ๆ บางส่วนก็จับได้)
// - กรองการสั่นเอง (ปรับความไวตามความเร็วที่ขยับ) และค้างตำแหน่งไว้สั้น ๆ เมื่อหลุด
// - ล็อกโมเดลไว้กับที่ได้
import * as THREE from 'three';
import { MAP_W, MAP_H } from './scene.js';

// [x, y, กว้าง, สูง] เป็นพิกเซลบนภาพแผนที่ ลำดับต้องตรงกับไฟล์ targets.mind
export const ZONES = [[0, 0, 1942, 1059], [300, 150, 800, 500], [900, 150, 800, 500], [250, 500, 800, 500], [950, 480, 800, 500], [560, 260, 800, 520]];

export function setupTracking(mindar, city, { onFound = () => {}, onLost = () => {}, holdMs = 900 } = {}) {
  const follower = new THREE.Group(); follower.matrixAutoUpdate = false; follower.visible = false;
  const wrap = new THREE.Group(); wrap.rotation.x = Math.PI / 2; wrap.scale.setScalar(1 / MAP_W); wrap.add(city);
  follower.add(wrap); mindar.scene.add(follower);

  const anchors = ZONES.map(([x, y, w, h], i) => {
    const a = mindar.addAnchor(i), k = MAP_W / w;
    const off = new THREE.Matrix4().compose(new THREE.Vector3((MAP_W / 2 - (x + w / 2)) / w, ((y + h / 2) - MAP_H / 2) / w, 0), new THREE.Quaternion(), new THREE.Vector3(k, k, k));
    return { a, off };
  });

  const m = new THREE.Matrix4(), tp = new THREE.Vector3(), tq = new THREE.Quaternion(), ts = new THREE.Vector3();
  const cp = new THREE.Vector3(), cq = new THREE.Quaternion(), cs = new THREE.Vector3();
  let has = false, lastSeen = 0, shown = false, locked = false, current = null;

  function update(now = performance.now()) {
    if (locked) return;
    let vis = anchors.find(x => x === current && x.a.group.visible) || anchors.find(x => x.a.group.visible);
    if (vis) {
      current = vis; lastSeen = now;
      m.multiplyMatrices(vis.a.group.matrix, vis.off).decompose(tp, tq, ts);
      if (!has) { cp.copy(tp); cq.copy(tq); cs.copy(ts); has = true; }
      else {
        const d = tp.distanceTo(cp) / Math.max(1e-6, cs.x), ang = cq.angleTo(tq);
        // ขยับน้อย = กรองหนัก (นิ่ง), ขยับเร็ว = ตามทัน
        let alpha = THREE.MathUtils.clamp(0.05 + d * 3 + ang * 1.2, 0.05, 0.65);
        if (d < 0.004 && ang < 0.01) alpha *= 0.35; // เขตไม่ไหว: ตัดอาการสั่นเล็ก ๆ
        cp.lerp(tp, alpha); cq.slerp(tq, alpha); cs.lerp(ts, alpha);
      }
      follower.matrix.compose(cp, cq, cs); follower.matrixWorldNeedsUpdate = true;
      if (!shown) { shown = true; follower.visible = true; onFound(); }
    } else if (shown && now - lastSeen > holdMs) {
      shown = false; has = false; follower.visible = false; onLost();
    }
  }
  return {
    update,
    get found() { return shown; },
    setLocked(v) { locked = v && shown; if (!locked && !shown) follower.visible = false; return locked; },
    get locked() { return locked; },
  };
}
