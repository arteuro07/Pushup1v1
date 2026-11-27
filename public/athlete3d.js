// Athlète holographique : mains et pieds fixes au sol, coudes calculés pour une vraie pompe.
export function createAthlete(THREE, color) {
  const group = new THREE.Group(), body = new THREE.Group();
  body.position.x = -0.2;
  group.add(body);
  const skin = new THREE.MeshStandardMaterial({ color: 0x10192b, emissive: color, emissiveIntensity: 0.26, roughness: 0.35, metalness: 0.4 });
  const limbs = skin.clone();
  limbs.emissiveIntensity = 0.7;
  const glow = new THREE.MeshBasicMaterial({ color });
  const unit = new THREE.CylinderGeometry(1, 0.78, 1, 10), ball = new THREE.SphereGeometry(1, 14, 10);
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  const bone = (radius, material = skin) => { const mesh = new THREE.Mesh(unit, material); mesh.userData.r = radius; body.add(mesh); return mesh; };
  const joint = (radius, material = glow) => { const mesh = new THREE.Mesh(ball, material); mesh.scale.setScalar(radius); body.add(mesh); return mesh; };
  const place = (mesh, a, b) => {
    dir.subVectors(b, a);
    const length = dir.length() || 0.001;
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.scale.set(mesh.userData.r, length, mesh.userData.r);
    mesh.quaternion.setFromUnitVectors(up, dir.divideScalar(length));
  };
  const V = () => new THREE.Vector3();
  const sides = [1, -1].map((side) => ({
    side, upper: bone(0.1, limbs), fore: bone(0.078, limbs), thigh: bone(0.12), shin: bone(0.085),
    shoulder: joint(0.1), elbow: joint(0.072), hand: joint(0.085), knee: joint(0.07), foot: joint(0.085),
    s: V(), e: V(), h: V(), hip: V(), k: V(), a: V()
  }));
  const torso = bone(0.25), chest = joint(0.25, skin), pelvis = joint(0.2, skin), head = joint(0.2, skin);
  const visor = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 24, Math.PI), glow);
  body.add(visor);
  const ankle = V().set(1.25, 0.12, 0), neck = V(), middle = V(), line = V(), normal = V();
  const length = Math.hypot(1.8, 0.83), top = Math.asin(0.83 / length), bottom = Math.asin(0.23 / length);
  function setDepth(depth) {
    const t = top + (bottom - top) * Math.min(1, Math.max(0, depth));
    neck.set(ankle.x - length * Math.cos(t), ankle.y + length * Math.sin(t), 0);
    line.subVectors(neck, ankle).normalize();
    middle.copy(ankle).lerp(neck, 0.54);
    place(torso, middle, neck);
    chest.position.copy(neck).addScaledVector(line, -0.08);
    pelvis.position.copy(middle);
    head.position.copy(neck).addScaledVector(line, 0.37).y += 0.04;
    visor.position.copy(head.position);
    visor.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    for (const p of sides) {
      p.s.set(neck.x, neck.y - 0.02, 0.3 * p.side);
      p.h.set(-0.52, 0.06, 0.34 * p.side);
      const dx = p.h.x - p.s.x, dy = p.h.y - p.s.y, d = Math.min(0.939, Math.hypot(dx, dy)), bend = Math.sqrt(0.47 * 0.47 - d * d / 4);
      normal.set(-dy, dx, 0).normalize();
      if (normal.x < 0) normal.negate();
      p.e.copy(p.s).add(p.h).multiplyScalar(0.5).addScaledVector(normal, bend);
      p.e.z += 0.1 * p.side * depth;
      p.hip.copy(middle).z = 0.15 * p.side;
      p.a.copy(ankle).z = 0.14 * p.side;
      p.k.copy(p.hip).lerp(p.a, 0.5);
      place(p.upper, p.s, p.e); place(p.fore, p.e, p.h); place(p.thigh, p.hip, p.k); place(p.shin, p.k, p.a);
      p.shoulder.position.copy(p.s); p.elbow.position.copy(p.e); p.hand.position.copy(p.h); p.knee.position.copy(p.k); p.foot.position.copy(p.a);
    }
  }
  setDepth(0);
  return { group, setDepth };
}

export function addLights(THREE, scene, color) {
  scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x101828, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.8);
  key.position.set(2, 4, 4);
  scene.add(key);
  const rim = new THREE.PointLight(color, 14, 9);
  rim.position.set(-1.5, 1.8, -1.5);
  scene.add(rim);
}

export function neonFloor(THREE, color) {
  const floor = new THREE.Group();
  for (const [inner, outer, opacity] of [[1.62, 1.66, 0.95], [1.9, 1.915, 0.45], [0, 1.62, 0.07]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    floor.add(ring);
  }
  return floor;
}
