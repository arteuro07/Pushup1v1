// Athlète réaliste (corps MakeHuman, licence CC0) animé en pompe (setDepth) ou en flexion de jambes (setSquat).
let download = null;
const fetchModel = () => (download ||= fetch("/models/athlete.bin").then((r) => {
  if (!r.ok) throw new Error("Athlète 3D : erreur HTTP " + r.status);
  return r.arrayBuffer();
}).catch((error) => { download = null; throw error; }));

function decode(buffer) {
  const size = new DataView(buffer).getUint32(0, true);
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  let offset = 4 + size;
  const take = (Type, length) => { const data = new Type(buffer, offset, length); offset += data.byteLength; return data; };
  const n = info.vertices;
  return { info, positions: take(Float32Array, n * 3), bones: take(Uint8Array, n * 4), weights: take(Uint8Array, n * 4), indices: take(Uint16Array, info.indices) };
}

const LOOKS = {
  skin: { color: 0x8a5537, roughness: 0.52 },
  shirt: { color: 0xffffff, roughness: 0.86 },
  shorts: { color: 0x16181d, roughness: 0.9 },
  shoes: { color: 0xd9dbe0, roughness: 0.5 },
  hair: { color: 0x120d0a, roughness: 1 },
  eyes: { color: 0x1b100b, roughness: 0.25 }
};

export async function loadAthlete(THREE, shirtColor) {
  const { info, positions, bones, weights, indices } = decode(await fetchModel());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("skinIndex", new THREE.BufferAttribute(bones, 4));
  geometry.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4, true));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  const materials = info.groups.map((group, i) => {
    geometry.addGroup(group.start, group.count, i);
    const look = { ...LOOKS[group.name] };
    if (group.name === "shirt") look.color = shirtColor;
    return new THREE.MeshStandardMaterial({ ...look, metalness: 0 });
  });

  const mesh = new THREE.SkinnedMesh(geometry, materials);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const list = info.bones.map(() => { const bone = new THREE.Bone(); bone.matrixAutoUpdate = false; mesh.add(bone); return bone; });
  mesh.bind(new THREE.Skeleton(list, list.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  const bone = Object.fromEntries(info.bones.map((name, i) => [name, list[i]]));

  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const P = Object.fromEntries(Object.entries(info.points).map(([name, p]) => [name, V(...p)]));
  const mid = (a, b) => a.clone().add(b).multiplyScalar(0.5);
  // Rotation qui amène le repère (direction, référence) de la pose d'origine vers la pose voulue
  const basis = (dir, ref) => {
    const y = dir.clone().normalize(), z = ref.clone().addScaledVector(y, -ref.dot(y)).normalize();
    return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z);
  };
  const turn = (dir0, ref0, dir1, ref1) => basis(dir1, ref1).multiply(basis(dir0, ref0).transpose());
  const move = (rotation, from, to) => new THREE.Matrix4().makeTranslation(to.x, to.y, to.z).multiply(rotation).multiply(new THREE.Matrix4().makeTranslation(-from.x, -from.y, -from.z));

  const ankle0 = mid(P.ankleL, P.ankleR), up0 = mid(P.shoulderL, P.shoulderR).sub(ankle0).normalize(), front0 = V(0, 0, 1);
  const ankle1 = V(0.74, 0.15, 0);
  // Corps gainé : tout le buste et les jambes pivotent autour des chevilles
  const trunk = (t) => move(turn(up0, front0, V(-Math.cos(t), Math.sin(t), 0), V(-Math.sin(t), -Math.cos(t), 0)), ankle0, ankle1);
  const angleFor = (height) => {
    let low = -0.2, high = 1.2;
    for (let i = 0; i < 30; i++) { const m = (low + high) / 2; if (P.shoulderL.clone().applyMatrix4(trunk(m)).y > height) high = m; else low = m; }
    return low;
  };
  const upperLength = P.elbowL.distanceTo(P.shoulderL), lowerLength = P.wristL.distanceTo(P.elbowL), wristHeight = 0.05;
  const top = angleFor(wristHeight + (upperLength + lowerLength) * 0.955), bottom = angleFor(wristHeight + 0.23);
  const arms = [["L", 1], ["R", -1]].map(([s, side]) => {
    const shoulder = P["shoulder" + s].clone().applyMatrix4(trunk(top));
    const palm = P["index" + s].clone().sub(P["wrist" + s]).cross(P["pinky" + s].clone().sub(P["wrist" + s])).normalize();
    if (palm.y > 0) palm.negate();
    return { s, side, palm, hand: V(shoulder.x - 0.02, wristHeight, shoulder.z * 1.2) };
  });
  const pivot = (angle, at) => move(new THREE.Matrix4().makeRotationZ(angle), at, at);
  const set = (name, matrix) => bone[name].matrix.copy(matrix);

  function setDepth(depth) {
    const t = top + (bottom - top) * Math.min(1, Math.max(0, depth));
    const body = trunk(t);
    for (const name of ["hips", "spine", "chest", "thighL", "thighR", "shinL", "shinR", "footL", "footR"]) set(name, body);
    // La tête se relève pour regarder devant
    const neck = pivot(-0.2, P.neck.clone().applyMatrix4(body)).multiply(body);
    set("neck", neck);
    set("head", pivot(-0.3, P.headBase.clone().applyMatrix4(neck)).multiply(neck));
    for (const arm of arms) {
      const { s, side } = arm, shoulder0 = P["shoulder" + s], elbow0 = P["elbow" + s], wrist0 = P["wrist" + s];
      const shoulder = shoulder0.clone().applyMatrix4(body);
      const reach = arm.hand.clone().sub(shoulder), d = Math.min(reach.length(), upperLength + lowerLength - 0.002), dir = reach.normalize();
      const a = (upperLength ** 2 - lowerLength ** 2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, upperLength ** 2 - a * a));
      const pole = V(1, 0.2, side * 0.75).addScaledVector(dir, -V(1, 0.2, side * 0.75).dot(dir)).normalize();
      const elbow = shoulder.clone().addScaledVector(dir, a).addScaledVector(pole, h);
      const wrist = shoulder.clone().addScaledVector(dir, d);
      const upper = elbow.clone().sub(shoulder), lower = wrist.clone().sub(elbow).normalize(), back = V(0, 0, -1);
      set("upperarm" + s, move(turn(elbow0.clone().sub(shoulder0), back, upper, pole), shoulder0, shoulder));
      const forearm = turn(wrist0.clone().sub(elbow0), back, lower, pole);
      set("forearm" + s, move(forearm, elbow0, elbow));
      // Rotation du poignet répartie sur la fin de l'avant-bras
      const flat = V(0, -1, 0).addScaledVector(lower, lower.y).normalize();
      const now = arm.palm.clone().applyMatrix4(forearm);
      now.addScaledVector(lower, -now.dot(lower)).normalize();
      const twist = Math.atan2(now.clone().cross(flat).dot(lower), now.dot(flat));
      set("twist" + s, move(new THREE.Matrix4().makeRotationAxis(lower, twist * 0.6).multiply(forearm), elbow0, elbow));
      set("hand" + s, move(turn(P["middle" + s].clone().sub(wrist0), arm.palm, V(-1, -0.16, 0), V(0, -1, 0)), wrist0, wrist));
    }
    mesh.updateMatrixWorld(true);
  }
  // Flexion de jambes : pieds fixes, hanches en bas et en arrière, bras tendus devant
  const X = V(1, 0, 0), aboutX = (angle, at, to = at) => move(new THREE.Matrix4().makeRotationX(angle), at, to);
  function setSquat(depth) {
    const d = Math.min(1, Math.max(0, depth)), drop = V(0, -0.42 * d, -0.27 * d);
    const hips0 = mid(P.hipL, P.hipR), body = aboutX(0.68 * d, hips0, hips0.clone().add(drop));
    for (const name of ["hips", "spine", "chest"]) set(name, body);
    const neck = aboutX(-0.3 * d, P.neck.clone().applyMatrix4(body)).multiply(body);
    set("neck", neck);
    set("head", aboutX(-0.25 * d, P.headBase.clone().applyMatrix4(neck)).multiply(neck));
    for (const [s, side] of [["L", 1], ["R", -1]]) {
      const hip0 = P["hip" + s], knee0 = P["knee" + s], ankle = P["ankle" + s];
      const thigh = knee0.distanceTo(hip0), shin = ankle.distanceTo(knee0);
      const hip = hip0.clone().add(drop), reach = ankle.clone().sub(hip), length = Math.min(reach.length(), thigh + shin - 0.001), dir = reach.normalize();
      const a = (thigh ** 2 - shin ** 2 + length * length) / (2 * length), h = Math.sqrt(Math.max(0, thigh ** 2 - a * a));
      const pole = V(side * 0.22, 0, 1);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const knee = hip.clone().addScaledVector(dir, a).addScaledVector(pole, h);
      set("thigh" + s, move(turn(knee0.clone().sub(hip0), X, knee.clone().sub(hip), X), hip0, hip));
      set("shin" + s, move(turn(ankle.clone().sub(knee0), X, ankle.clone().sub(knee), X), knee0, knee));
      set("foot" + s, new THREE.Matrix4());
      const shoulder0 = P["shoulder" + s], elbow0 = P["elbow" + s], wrist0 = P["wrist" + s], back = V(0, 0, -1);
      const aim = V(side * (0.13 - 0.1 * d), -(1 - d), d * 0.98 + 0.03).normalize(), ref = V(0, -d, d - 1);
      const shoulder = shoulder0.clone().applyMatrix4(body);
      const elbow = shoulder.clone().addScaledVector(aim, elbow0.distanceTo(shoulder0));
      const wrist = elbow.clone().addScaledVector(aim, wrist0.distanceTo(elbow0));
      set("upperarm" + s, move(turn(elbow0.clone().sub(shoulder0), back, aim, ref), shoulder0, shoulder));
      const forearm = move(turn(wrist0.clone().sub(elbow0), back, aim, ref), elbow0, elbow);
      set("forearm" + s, forearm);
      set("twist" + s, forearm);
      set("hand" + s, move(turn(P["middle" + s].clone().sub(wrist0), back, aim, ref), wrist0, wrist));
    }
    mesh.updateMatrixWorld(true);
  }
  setDepth(0);
  const group = new THREE.Group();
  group.scale.setScalar(1.3);
  group.add(mesh);
  return { group, setDepth, setSquat };
}

export function addLights(THREE, scene) {
  scene.add(new THREE.HemisphereLight(0xfff1dd, 0x2a2320, 1.15));
  const key = new THREE.DirectionalLight(0xfff0da, 2.5);
  key.position.set(1.6, 4, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 9 });
  const rim = new THREE.DirectionalLight(0x9cc4ff, 1.6);
  rim.position.set(-2.5, 2, -2.5);
  scene.add(key, rim);
}

// Tapis de sol de salle de sport, avec ombre portée
export function gymMat(THREE) {
  const mat = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.05, 1.3), new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.95 }));
  mat.position.y = -0.032;
  mat.receiveShadow = true;
  const edge = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.035, 1.35), new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.9 }));
  edge.position.y = -0.045;
  const group = new THREE.Group();
  group.add(mat, edge);
  return group;
}
