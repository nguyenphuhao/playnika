// Sinh vật và đồ vật đứng trên quả địa cầu (bước 'surface' trong story.ts), vẽ bằng code theo kiểu đồ chơi hoạt hình:
// đầu to, mắt to có chấm sáng, má hồng, miệng cười, khối tròn bo mềm, màu kẹo tươi. Thay cho emoji trước đây.
//
// Toạ độ một mô hình: đứng ở y = 0, cao khoảng 1, mặt quay về +z. `update(t)` làm mô hình chuyển động nhẹ
// (vẫy đuôi, gật gù, lắc lư). Hình và vật liệu dùng chung, huỷ bằng `disposeCritterModels()` khi rời trò.

import * as THREE from 'three'

export type CritterKind =
  | 'microbe'
  | 'jellyfish'
  | 'fish'
  | 'clownfish'
  | 'shrimp'
  | 'snail'
  | 'fern'
  | 'tree'
  | 'lizard'
  | 'beetle'
  | 'sauropod'
  | 'trex'
  | 'palm'
  | 'egg'
  | 'mammoth'
  | 'deer'
  | 'pine'
  | 'family'
  | 'house'
  | 'rice'
  | 'city'
  | 'ship'
  | 'temple'

export type CritterModel = { root: THREE.Group; update: (t: number) => void }

// ---------- Hình và vật liệu dùng chung ----------

const matCache = new Map<string, THREE.MeshStandardMaterial>()
/** Vật liệu màu kẹo; tự sáng nhẹ để vẫn tươi khi nằm ở phần tối của hành tinh. */
function mat(color: string, rough = 0.5, glow = 0.22): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}|${glow}`
  let m = matCache.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, emissive: color, emissiveIntensity: glow })
    matCache.set(key, m)
  }
  return m
}

const geoCache = new Map<string, THREE.BufferGeometry>()
function geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key)
  if (!g) {
    g = make()
    geoCache.set(key, g)
  }
  return g
}
const sphere = () => geo('sphere', () => new THREE.SphereGeometry(1, 24, 16))
const hemi = () => geo('hemi', () => new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2))
const cone = () => geo('cone', () => new THREE.ConeGeometry(1, 1, 16).translate(0, 0.5, 0))
const pyramid = () => geo('pyramid', () => new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0))
const cyl = () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 16).translate(0, 0.5, 0))
const box = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0))
const smileGeo = () => geo('smile', () => new THREE.TorusGeometry(1, 0.22, 6, 16, Math.PI).rotateZ(Math.PI))
/** Ống mềm theo đường cong (cổ, đuôi, vòi, ngà); nhớ theo `key`. */
function tube(key: string, pts: [number, number, number][], r: number, taper = 1): THREE.BufferGeometry {
  return geo(`tube:${key}`, () => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
    const g = new THREE.TubeGeometry(curve, 20, r, 10, false)
    if (taper !== 1) {
      // Thu nhỏ dần về cuối ống.
      const pos = g.attributes.position as THREE.BufferAttribute
      const rings = 21
      const per = pos.count / rings
      const p = new THREE.Vector3()
      for (let i = 0; i < pos.count; i++) {
        const u = Math.floor(i / per) / (rings - 1)
        const c = curve.getPointAt(Math.min(1, u))
        p.fromBufferAttribute(pos, i).sub(c).multiplyScalar(1 + (taper - 1) * u).add(c)
        pos.setXYZ(i, p.x, p.y, p.z)
      }
      g.computeVertexNormals()
    }
    return g
  })
}

export function disposeCritterModels() {
  for (const m of matCache.values()) m.dispose()
  for (const g of geoCache.values()) g.dispose()
  matCache.clear()
  geoCache.clear()
}

type V3 = [number, number, number]
function part(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, pos: V3, scale: V3 | number, rot?: V3) {
  const mesh = new THREE.Mesh(g, m)
  mesh.position.set(...pos)
  if (typeof scale === 'number') mesh.scale.setScalar(scale)
  else mesh.scale.set(...scale)
  if (rot) mesh.rotation.set(...rot)
  parent.add(mesh)
  return mesh
}
function group(parent: THREE.Object3D, pos: V3 = [0, 0, 0]) {
  const g = new THREE.Group()
  g.position.set(...pos)
  parent.add(g)
  return g
}

const WHITE = () => mat('#ffffff', 0.3, 0.45)
const INK = () => mat('#1d1d26', 0.25, 0)
const PINK = () => mat('#ff8fab', 0.7, 0.3)

/** Mặt dễ thương: hai mắt to có chấm sáng, miệng cười, má hồng. Đặt trên mặt trước, tâm (0, y, z), cỡ r. */
function face(parent: THREE.Object3D, y: number, z: number, r: number, gap = 1, cheeks = true) {
  for (const sx of [-1, 1]) {
    const x = sx * r * 0.42 * gap
    part(parent, sphere(), WHITE(), [x, y + r * 0.12, z], [r * 0.3, r * 0.34, r * 0.18])
    part(parent, sphere(), INK(), [x * 1.02, y + r * 0.08, z + r * 0.13], [r * 0.19, r * 0.22, r * 0.1])
    part(parent, sphere(), WHITE(), [x * 1.02 + r * 0.06, y + r * 0.17, z + r * 0.21], r * 0.06)
    if (cheeks) part(parent, sphere(), PINK(), [sx * r * 0.62 * gap, y - r * 0.2, z - r * 0.06], [r * 0.14, r * 0.09, r * 0.06])
  }
  part(parent, smileGeo(), INK(), [0, y - r * 0.22, z + r * 0.06], r * 0.15)
}

// ---------- Từng mô hình ----------

type Builder = (root: THREE.Group) => (t: number) => void

const BUILDERS: Record<CritterKind, Builder> = {
  // Vi khuẩn: giọt thạch xanh có lông tơ, cười tít.
  microbe(root) {
    const body = group(root, [0, 0.45, 0])
    const skin = mat('#7ee36a', 0.35, 0.35)
    part(body, sphere(), skin, [0, 0, 0], [0.48, 0.42, 0.4])
    const knob = mat('#45b85a', 0.4, 0.3)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      part(body, sphere(), knob, [Math.cos(a) * 0.48, Math.sin(a) * 0.42, -0.05], 0.07)
    }
    part(body, sphere(), mat('#c8f7a8', 0.35, 0.4), [0.18, 0.2, -0.2], 0.12)
    face(body, 0.02, 0.36, 0.42)
    return (t) => {
      const k = Math.sin(t * 3)
      body.scale.set(1 + k * 0.06, 1 - k * 0.06, 1)
      body.rotation.z = Math.sin(t * 1.3) * 0.2
    }
  },

  // Sứa: chuông hồng trong, tua mềm đung đưa.
  jellyfish(root) {
    const bell = group(root, [0, 0.55, 0])
    part(bell, hemi(), mat('#ff9ad5', 0.25, 0.45), [0, 0, 0], [0.42, 0.45, 0.42])
    part(bell, sphere(), mat('#ffd0ee', 0.3, 0.45), [0, 0.02, 0], [0.44, 0.06, 0.44])
    face(bell, 0.18, 0.36, 0.3)
    const tent = mat('#f78fcf', 0.4, 0.4)
    const legs: THREE.Object3D[] = []
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3
      const leg = group(bell, [Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26])
      part(leg, tube('jellyLeg', [[0, 0, 0], [0.04, -0.18, 0], [-0.03, -0.34, 0], [0.02, -0.5, 0]], 0.04, 0.4), tent, [0, 0, 0], 1)
      legs.push(leg)
    }
    return (t) => {
      const k = Math.sin(t * 2.4)
      bell.scale.set(1 + k * 0.08, 1 - k * 0.07, 1 + k * 0.08)
      bell.position.y = 0.55 + Math.sin(t * 2.4 - 0.8) * 0.06
      legs.forEach((l, i) => (l.rotation.z = Math.sin(t * 2.4 + i) * 0.25))
    }
  },

  // Cá xanh: thân tròn, đuôi vẫy.
  fish(root) {
    return fishLike(root, '#5ab8ff', '#bfe6ff', null)
  },

  // Cá hề: cam sọc trắng.
  clownfish(root) {
    return fishLike(root, '#ff8a2a', '#ffd6a8', '#ffffff')
  },

  // Tôm: thân cong nhiều đốt, râu dài, mắt trên cuống.
  shrimp(root) {
    const body = group(root, [0, 0.3, 0])
    const shell = mat('#ff9a8a', 0.4, 0.3)
    const segs: THREE.Object3D[] = []
    for (let i = 0; i < 5; i++) {
      const a = -0.3 + i * 0.5
      const r = 0.2 - i * 0.025
      segs.push(part(body, sphere(), shell, [Math.sin(a) * -0.32, 0.1 + Math.cos(a) * 0.18 - 0.1, -i * 0.05], [r * 1.1, r, r]))
    }
    part(body, cone(), mat('#ff7f72', 0.4, 0.3), [-0.36, -0.06, -0.2], [0.14, 0.2, 0.04], [0, 0, 1.9])
    // Đầu
    const head = group(body, [0.1, 0.22, 0.05])
    part(head, sphere(), shell, [0, 0, 0], [0.24, 0.2, 0.2])
    for (const sx of [-1, 1]) {
      part(head, cyl(), shell, [sx * 0.08, 0.12, 0.08], [0.02, 0.12, 0.02], [0, 0, sx * -0.3])
      part(head, sphere(), WHITE(), [sx * 0.12, 0.26, 0.1], 0.08)
      part(head, sphere(), INK(), [sx * 0.12, 0.26, 0.16], 0.05)
      part(head, sphere(), WHITE(), [sx * 0.12 + 0.02, 0.28, 0.2], 0.018)
      part(head, tube('shrimpAnt', [[0, 0, 0], [0.1, 0.25, 0.1], [0.35, 0.45, 0.05], [0.55, 0.5, -0.05]], 0.012), mat('#e8665a', 0.5, 0.3), [sx * 0.06, 0.05, 0.12], [sx, 1, 1])
      part(head, sphere(), PINK(), [sx * 0.15, -0.04, 0.14], [0.05, 0.03, 0.02])
    }
    part(head, smileGeo(), INK(), [0, -0.05, 0.2], 0.04)
    return (t) => {
      body.rotation.z = Math.sin(t * 2) * 0.08
      segs.forEach((s, i) => (s.rotation.z = Math.sin(t * 4 - i) * 0.1))
      head.rotation.x = Math.sin(t * 3) * 0.08
    }
  },

  // Ốc: vỏ xoắn sọc, thân mềm, mắt trên râu.
  snail(root) {
    const body = mat('#ffd9a0', 0.5, 0.3)
    const foot = group(root, [0, 0, 0])
    part(foot, sphere(), body, [0, 0.1, 0.05], [0.42, 0.12, 0.22])
    const head = group(foot, [0, 0.18, 0.32])
    part(head, sphere(), body, [0, 0.08, 0], [0.16, 0.2, 0.15])
    for (const sx of [-1, 1]) {
      part(head, cyl(), body, [sx * 0.07, 0.2, 0], [0.025, 0.2, 0.025], [0.2, 0, sx * -0.3])
      part(head, sphere(), WHITE(), [sx * 0.13, 0.4, 0.04], 0.06)
      part(head, sphere(), INK(), [sx * 0.13, 0.4, 0.09], 0.035)
      part(head, sphere(), PINK(), [sx * 0.1, 0.03, 0.12], [0.04, 0.025, 0.02])
    }
    part(head, smileGeo(), INK(), [0, 0.02, 0.15], 0.04)
    const shell = group(foot, [0, 0.42, -0.08])
    const colors = ['#c77dff', '#ffb3e6', '#c77dff', '#ffb3e6', '#c77dff']
    for (let i = 0; i < 5; i++) {
      const a = i * 1.25
      const r = 0.3 * Math.pow(0.72, i)
      const d = 0.16 * (1 - Math.pow(0.72, i)) / 0.28
      part(shell, sphere(), mat(colors[i], 0.35, 0.3), [0, Math.sin(a) * d * 0.9, -Math.cos(a) * d * 0.9 + 0.02], [r * 0.8, r, r])
    }
    return (t) => {
      head.rotation.x = Math.sin(t * 1.6) * 0.15
      shell.rotation.z = Math.sin(t * 1.6) * 0.05
      foot.scale.z = 1 + Math.sin(t * 1.6) * 0.05
    }
  },

  // Dương xỉ: lá dài toả ra lắc theo gió.
  fern(root) {
    const leaves: THREE.Object3D[] = []
    const greens = ['#58c45a', '#7ad66a', '#46ad52']
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      const leaf = group(root, [0, 0.05, 0])
      leaf.rotation.y = a
      const tilt = group(leaf)
      tilt.rotation.x = 0.55 + (i % 2) * 0.2
      part(tilt, tube('fernStem', [[0, 0, 0], [0, 0.35, 0.05], [0, 0.65, 0.2], [0, 0.82, 0.42]], 0.025, 0.4), mat('#3f9a45', 0.6, 0.25), [0, 0, 0], 1)
      for (let k = 0; k < 5; k++) {
        const u = 0.2 + k * 0.15
        for (const sx of [-1, 1])
          part(tilt, sphere(), mat(greens[(i + k) % 3], 0.6, 0.25), [sx * 0.08 * (1.2 - u), 0.15 + u * 0.6, 0.02 + u * u * 0.4], [0.1 * (1.2 - u), 0.03, 0.05], [0, 0, sx * 0.4])
      }
      leaves.push(tilt)
    }
    return (t) => leaves.forEach((l, i) => (l.rotation.x = 0.55 + (i % 2) * 0.2 + Math.sin(t * 1.8 + i) * 0.08))
  },

  // Cây tán tròn.
  tree(root) {
    const sway = group(root)
    part(sway, cyl(), mat('#a86b3c', 0.8, 0.2), [0, 0, 0], [0.08, 0.5, 0.08])
    const leaf = mat('#5cc85a', 0.6, 0.25)
    const leaf2 = mat('#3faf4e', 0.6, 0.25)
    part(sway, sphere(), leaf, [0, 0.72, 0], 0.3)
    part(sway, sphere(), leaf2, [-0.2, 0.6, 0.05], 0.22)
    part(sway, sphere(), leaf, [0.2, 0.62, -0.02], 0.23)
    part(sway, sphere(), mat('#8fe07a', 0.6, 0.3), [0.06, 0.82, 0.16], 0.12)
    for (const [x, y, z] of [[-0.12, 0.66, 0.26], [0.18, 0.74, 0.22]] as V3[]) part(sway, sphere(), mat('#ff5a5a', 0.4, 0.35), [x, y, z], 0.045)
    return (t) => (sway.rotation.z = Math.sin(t * 1.5) * 0.04)
  },

  // Thằn lằn: đầu to mắt tròn, đuôi cong vẫy.
  lizard(root) {
    const skin = mat('#8ad94a', 0.45, 0.3)
    const belly = mat('#e3f7a6', 0.5, 0.3)
    const body = group(root, [0, 0.16, 0])
    part(body, sphere(), skin, [0, 0, 0], [0.18, 0.13, 0.3])
    part(body, sphere(), belly, [0, -0.05, 0.02], [0.13, 0.08, 0.24])
    const tail = group(body, [0, 0, -0.25])
    part(tail, tube('lizTail', [[0, 0, 0], [0.05, 0, -0.2], [-0.05, 0.02, -0.4], [0.06, 0.08, -0.55]], 0.09, 0.15), skin, [0, 0, 0], 1)
    for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) part(body, sphere(), skin, [x * 0.17, -0.1, z * 0.16], [0.06, 0.05, 0.08])
    const head = group(body, [0, 0.12, 0.32])
    part(head, sphere(), skin, [0, 0, 0], [0.22, 0.19, 0.2])
    for (const sx of [-1, 1]) part(head, sphere(), mat('#ffb347', 0.4, 0.35), [sx * 0.08, 0.17, -0.06], 0.035)
    face(head, 0.02, 0.17, 0.2)
    return (t) => {
      tail.rotation.y = Math.sin(t * 3) * 0.35
      head.rotation.y = Math.sin(t * 1.1) * 0.25
      head.position.y = 0.12 + Math.abs(Math.sin(t * 2)) * 0.02
    }
  },

  // Bọ cánh cứng: vỏ đỏ bóng chấm đen.
  beetle(root) {
    const body = group(root, [0, 0.08, 0])
    const shell = mat('#ff4d5e', 0.2, 0.3)
    part(body, hemi(), shell, [0, 0, 0], [0.32, 0.3, 0.38])
    part(body, box(), INK(), [0, 0, 0], [0.015, 0.31, 0.76])
    for (const [x, z] of [[-0.14, 0.1], [0.14, 0.1], [-0.15, -0.14], [0.15, -0.14], [0, -0.26]] as [number, number][])
      part(body, sphere(), INK(), [x, Math.sqrt(Math.max(0, 1 - (x / 0.32) ** 2 - (z / 0.38) ** 2)) * 0.3, z], 0.05)
    const legMat = mat('#33303a', 0.5, 0.1)
    for (const sx of [-1, 1]) for (const z of [-0.15, 0, 0.15]) part(body, cyl(), legMat, [sx * 0.28, 0, z], [0.02, 0.14, 0.02], [0, 0, sx * 1.9])
    const head = group(body, [0, 0.06, 0.36])
    part(head, sphere(), mat('#3a3550', 0.3, 0.2), [0, 0, 0], [0.18, 0.14, 0.14])
    for (const sx of [-1, 1]) part(head, tube('beetleAnt', [[0, 0, 0], [0.04, 0.12, 0.06], [0.12, 0.2, 0.06]], 0.012), legMat, [sx * 0.06, 0.08, 0.06], [sx, 1, 1])
    face(head, 0.0, 0.11, 0.15, 1, false)
    return (t) => {
      body.position.y = 0.08 + Math.abs(Math.sin(t * 6)) * 0.015
      head.rotation.y = Math.sin(t * 1.4) * 0.2
    }
  },

  // Khủng long cổ dài.
  sauropod(root) {
    const skin = mat('#5ec8c0', 0.45, 0.28)
    const belly = mat('#d8f5ec', 0.5, 0.3)
    const spot = mat('#3fa8a8', 0.45, 0.28)
    const body = group(root, [0, 0.38, -0.05])
    part(body, sphere(), skin, [0, 0, 0], [0.3, 0.24, 0.42])
    part(body, sphere(), belly, [0, -0.08, 0.02], [0.22, 0.16, 0.34])
    for (const [x, y, z] of [[0.12, 0.17, 0.05], [-0.1, 0.19, -0.1], [0.05, 0.2, -0.22]] as V3[]) part(body, sphere(), spot, [x, y, z], 0.06)
    for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) part(root, cyl(), skin, [x * 0.16, 0, z * 0.22 - 0.05], [0.08, 0.32, 0.08])
    const tail = group(body, [0, 0, -0.36])
    part(tail, tube('sauTail', [[0, 0, 0], [0, -0.05, -0.25], [0.08, -0.15, -0.45], [0.2, -0.22, -0.55]], 0.12, 0.1), skin, [0, 0, 0], 1)
    const neck = group(body, [0, 0.08, 0.3])
    part(neck, tube('sauNeck', [[0, 0, 0], [0, 0.2, 0.12], [0, 0.42, 0.18], [0, 0.58, 0.2]], 0.1, 0.65), skin, [0, 0, 0], 1)
    const head = group(neck, [0, 0.64, 0.24])
    part(head, sphere(), skin, [0, 0, 0], [0.15, 0.13, 0.17])
    face(head, 0.0, 0.15, 0.15)
    return (t) => {
      neck.rotation.z = Math.sin(t * 1.2) * 0.12
      neck.rotation.x = Math.sin(t * 0.9) * 0.08
      head.rotation.x = Math.sin(t * 2) * 0.12
      tail.rotation.y = Math.sin(t * 1.5) * 0.25
    }
  },

  // Khủng long bạo chúa: đầu to cười toe, tay ngắn.
  trex(root) {
    const skin = mat('#7bd15a', 0.45, 0.28)
    const belly = mat('#e6f7b0', 0.5, 0.3)
    const body = group(root, [0, 0.42, 0])
    part(body, sphere(), skin, [0, 0, 0], [0.24, 0.3, 0.26], [0.3, 0, 0])
    part(body, sphere(), belly, [0, -0.02, 0.1], [0.17, 0.22, 0.17], [0.3, 0, 0])
    for (const sx of [-1, 1]) {
      part(root, cyl(), skin, [sx * 0.13, 0, -0.02], [0.07, 0.24, 0.08])
      part(root, sphere(), skin, [sx * 0.13, 0.02, 0.05], [0.08, 0.04, 0.12])
      part(body, sphere(), skin, [sx * 0.2, 0.05, 0.2], [0.04, 0.04, 0.09], [0.6, 0, 0])
    }
    const tail = group(body, [0, -0.12, -0.2])
    part(tail, tube('rexTail', [[0, 0, 0], [0, -0.08, -0.2], [0.05, -0.2, -0.38], [0.15, -0.3, -0.48]], 0.13, 0.12), skin, [0, 0, 0], 1)
    const head = group(body, [0, 0.36, 0.1])
    part(head, sphere(), skin, [0, 0, 0], [0.26, 0.24, 0.28])
    part(head, sphere(), mat('#8fdc6c', 0.45, 0.3), [0, -0.08, 0.16], [0.22, 0.13, 0.18])
    for (let i = -2; i <= 2; i++) part(head, cone(), WHITE(), [i * 0.06, -0.14, 0.3], [0.022, 0.05, 0.022], [Math.PI, 0, 0])
    face(head, 0.06, 0.24, 0.24)
    for (const sx of [-1, 1]) part(head, sphere(), mat('#2e7d32', 0.4, 0.2), [sx * 0.06, 0.0, 0.33], 0.02)
    return (t) => {
      const step = Math.sin(t * 3)
      body.rotation.z = step * 0.05
      head.rotation.x = Math.sin(t * 1.6) * 0.1 - 0.05
      tail.rotation.y = Math.sin(t * 1.6) * 0.3
    }
  },

  // Cây cọ.
  palm(root) {
    const sway = group(root)
    part(sway, tube('palmTrunk', [[0, 0, 0], [0.05, 0.3, 0], [0.12, 0.6, 0], [0.12, 0.82, 0]], 0.06, 0.7), mat('#c48a52', 0.8, 0.2), [0, 0, 0], 1)
    const top = group(sway, [0.12, 0.84, 0])
    const frond = mat('#4fc25a', 0.55, 0.28)
    const frond2 = mat('#3aa64c', 0.55, 0.28)
    for (let i = 0; i < 6; i++) {
      const f = group(top)
      f.rotation.y = (i / 6) * Math.PI * 2
      part(f, tube('palmFrond', [[0, 0, 0], [0, 0.08, 0.15], [0, 0.04, 0.32], [0, -0.1, 0.45]], 0.045, 0.2), i % 2 ? frond : frond2, [0, 0, 0], [1.6, 1, 1])
    }
    for (const a of [0, 2.1, 4.2]) part(top, sphere(), mat('#8a5a2e', 0.6, 0.2), [Math.cos(a) * 0.05, -0.05, Math.sin(a) * 0.05], 0.045)
    return (t) => {
      sway.rotation.z = Math.sin(t * 1.4) * 0.05
      top.rotation.y = Math.sin(t * 0.7) * 0.1
    }
  },

  // Trứng khủng long lắc lư, sắp nở.
  egg(root) {
    const egg = group(root)
    part(egg, sphere(), mat('#fff3d6', 0.4, 0.35), [0, 0.32, 0], [0.24, 0.32, 0.24])
    for (const [x, y, z] of [[0.12, 0.45, 0.16], [-0.14, 0.3, 0.14], [0.05, 0.2, 0.21], [-0.05, 0.52, -0.1], [0.18, 0.28, -0.08]] as V3[]) part(egg, sphere(), mat('#9ad48a', 0.5, 0.3), [x, y, z], 0.045)
    part(root, sphere(), mat('#c9a46a', 0.9, 0.15), [0, 0.03, 0], [0.38, 0.06, 0.38])
    return (t) => {
      const k = Math.max(0, Math.sin(t * 2.2)) ** 6
      egg.rotation.z = Math.sin(t * 18) * 0.12 * k
    }
  },

  // Voi ma mút lông xù, vòi đung đưa.
  mammoth(root) {
    const fur = mat('#a0673e', 0.9, 0.22)
    const fur2 = mat('#b97c4c', 0.9, 0.24)
    const body = group(root, [0, 0.42, -0.04])
    part(body, sphere(), fur, [0, 0, 0], [0.34, 0.3, 0.4])
    part(body, sphere(), fur2, [0, 0.16, -0.02], [0.28, 0.2, 0.32])
    for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) part(root, cyl(), fur, [x * 0.17, 0, z * 0.2 - 0.04], [0.1, 0.32, 0.1])
    const head = group(body, [0, 0.14, 0.36])
    part(head, sphere(), fur2, [0, 0, 0], [0.27, 0.27, 0.24])
    part(head, sphere(), fur, [0, 0.2, -0.04], [0.14, 0.1, 0.12])
    for (const sx of [-1, 1]) part(head, sphere(), mat('#8a5432', 0.9, 0.2), [sx * 0.26, 0.0, -0.06], [0.06, 0.16, 0.13])
    face(head, 0.06, 0.2, 0.22, 1.05)
    const trunk = group(head, [0, -0.06, 0.2])
    part(trunk, tube('mamTrunk', [[0, 0, 0], [0, -0.15, 0.06], [0, -0.3, 0.04], [0, -0.38, 0.1]], 0.07, 0.6), fur2, [0, 0, 0], 1)
    for (const sx of [-1, 1]) part(head, tube('mamTusk', [[0, 0, 0], [0.03, -0.1, 0.1], [0.02, -0.12, 0.22], [-0.03, -0.04, 0.3]], 0.03, 0.4), mat('#fffaf0', 0.3, 0.4), [sx * 0.11, -0.1, 0.14], [sx, 1, 1])
    return (t) => {
      trunk.rotation.x = Math.sin(t * 1.8) * 0.25
      trunk.rotation.z = Math.sin(t * 1.1) * 0.15
      head.rotation.x = Math.sin(t * 0.9) * 0.05
    }
  },

  // Hươu sừng nhánh.
  deer(root) {
    const fur = mat('#d29a62', 0.6, 0.26)
    const belly = mat('#fff3e0', 0.6, 0.3)
    const body = group(root, [0, 0.42, -0.04])
    part(body, sphere(), fur, [0, 0, 0], [0.18, 0.16, 0.3])
    part(body, sphere(), belly, [0, -0.06, 0.04], [0.13, 0.1, 0.22])
    part(body, sphere(), belly, [0, 0.06, -0.3], 0.06)
    for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) part(root, cyl(), fur, [x * 0.09, 0, z * 0.18 - 0.04], [0.035, 0.36, 0.035])
    const neck = group(body, [0, 0.08, 0.22])
    part(neck, cyl(), fur, [0, 0, 0], [0.07, 0.24, 0.07], [0.35, 0, 0])
    const head = group(neck, [0, 0.28, 0.1])
    part(head, sphere(), fur, [0, 0, 0], [0.16, 0.15, 0.15])
    part(head, sphere(), belly, [0, -0.05, 0.12], [0.08, 0.06, 0.08])
    part(head, sphere(), INK(), [0, -0.03, 0.2], 0.025)
    for (const sx of [-1, 1]) {
      part(head, sphere(), fur, [sx * 0.15, 0.08, -0.02], [0.08, 0.04, 0.05], [0, 0, sx * 0.4])
      part(head, tube('antler', [[0, 0, 0], [0.04, 0.12, 0], [0.12, 0.22, -0.02], [0.14, 0.32, -0.04]], 0.018), mat('#8a5a32', 0.7, 0.2), [sx * 0.06, 0.12, -0.02], [sx, 1, 1])
      part(head, tube('antlerTip', [[0, 0, 0], [0.04, 0.06, 0.02], [0.03, 0.12, 0.04]], 0.014), mat('#8a5a32', 0.7, 0.2), [sx * 0.11, 0.22, -0.03], [sx, 1, 1])
    }
    face(head, 0.04, 0.13, 0.14)
    return (t) => {
      neck.rotation.x = Math.max(0, Math.sin(t * 0.8)) * 0.5
      head.rotation.z = Math.sin(t * 1.5) * 0.08
    }
  },

  // Cây thông có tuyết.
  pine(root) {
    const sway = group(root)
    part(sway, cyl(), mat('#8a5a32', 0.8, 0.2), [0, 0, 0], [0.06, 0.25, 0.06])
    const g = [mat('#2f9a5a', 0.6, 0.25), mat('#3bb06a', 0.6, 0.25), mat('#4cc47a', 0.6, 0.25)]
    for (let i = 0; i < 3; i++) part(sway, cone(), g[i], [0, 0.18 + i * 0.22, 0], [0.32 - i * 0.08, 0.38, 0.32 - i * 0.08])
    part(sway, cone(), mat('#ffffff', 0.4, 0.4), [0, 0.74, 0], [0.09, 0.14, 0.09])
    return (t) => (sway.rotation.z = Math.sin(t * 1.3) * 0.03)
  },

  // Gia đình ba người nhảy nhót.
  family(root) {
    const people: THREE.Object3D[] = []
    const add = (x: number, h: number, shirt: string, hair: string, z = 0) => {
      const p = group(root, [x, 0, z])
      part(p, cyl(), mat('#4a5a8a', 0.6, 0.2), [-0.035 * h, 0, 0], [0.03 * h, 0.22 * h, 0.03 * h])
      part(p, cyl(), mat('#4a5a8a', 0.6, 0.2), [0.035 * h, 0, 0], [0.03 * h, 0.22 * h, 0.03 * h])
      part(p, sphere(), mat(shirt, 0.5, 0.3), [0, 0.32 * h, 0], [0.1 * h, 0.14 * h, 0.08 * h])
      for (const sx of [-1, 1]) part(p, sphere(), mat(shirt, 0.5, 0.3), [sx * 0.11 * h, 0.32 * h, 0.02], [0.03 * h, 0.09 * h, 0.03 * h], [0, 0, sx * 0.5])
      const head = group(p, [0, 0.56 * h, 0])
      part(head, sphere(), mat('#ffd2a8', 0.5, 0.3), [0, 0, 0], 0.13 * h)
      part(head, sphere(), mat(hair, 0.6, 0.15), [0, 0.04 * h, -0.02 * h], [0.135 * h, 0.11 * h, 0.13 * h])
      face(head, -0.01 * h, 0.12 * h, 0.12 * h)
      people.push(p)
    }
    add(-0.24, 1.25, '#4fa3ff', '#3a2a20')
    add(0.24, 1.15, '#ff6fa3', '#5a3020')
    add(0, 0.8, '#ffd23f', '#2a1a10', 0.1)
    return (t) => people.forEach((p, i) => (p.position.y = Math.max(0, Math.sin(t * 4 + i * 2.1)) * 0.06))
  },

  // Nhà mái đỏ.
  house(root) {
    part(root, box(), mat('#fff1d0', 0.6, 0.28), [0, 0, 0], [0.6, 0.42, 0.5])
    part(root, pyramid(), mat('#ff5a4e', 0.5, 0.28), [0, 0.42, 0], [0.5, 0.34, 0.42])
    part(root, box(), mat('#a8683c', 0.6, 0.2), [0, 0, 0.251], [0.14, 0.24, 0.01])
    for (const sx of [-1, 1]) {
      part(root, box(), mat('#7ad0ff', 0.2, 0.6), [sx * 0.18, 0.18, 0.251], [0.12, 0.12, 0.01])
    }
    part(root, box(), mat('#b07050', 0.7, 0.2), [0.16, 0.5, -0.06], [0.08, 0.2, 0.08])
    return () => {}
  },

  // Bó lúa chín vàng.
  rice(root) {
    const stalks: THREE.Object3D[] = []
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      const r = 0.06 + (i % 3) * 0.08
      const s = group(root, [Math.cos(a) * r, 0, Math.sin(a) * r])
      s.rotation.z = Math.cos(a) * 0.15
      s.rotation.x = Math.sin(a) * 0.15
      part(s, tube('riceStalk', [[0, 0, 0], [0, 0.4, 0], [0.04, 0.68, 0], [0.12, 0.8, 0]], 0.012), mat('#a8c050', 0.6, 0.25), [0, 0, 0], 1)
      for (let k = 0; k < 4; k++) part(s, sphere(), mat('#ffcc3a', 0.5, 0.35), [0.06 + k * 0.03, 0.72 + k * 0.03 - k * k * 0.012, 0], [0.025, 0.05, 0.025], [0, 0, -0.6 - k * 0.2])
      stalks.push(s)
    }
    return (t) => stalks.forEach((s, i) => (s.rotation.z = Math.cos(i * 2.4) * 0.15 + Math.sin(t * 1.6 + i * 0.4) * 0.08))
  },

  // Thành phố: nhà cao tầng màu kẹo, cửa sổ sáng.
  city(root) {
    const towers: [number, number, number, number, string][] = [
      [-0.26, 0.05, 0.18, 0.62, '#7ab8ff'],
      [0, -0.08, 0.22, 0.95, '#a59aff'],
      [0.26, 0.04, 0.18, 0.72, '#6fd5c8'],
      [-0.1, 0.22, 0.16, 0.42, '#ffb36b'],
      [0.14, 0.24, 0.15, 0.36, '#ff8fb8'],
    ]
    const win = mat('#fff3a0', 0.3, 0.9)
    for (const [x, z, w, h, c] of towers) {
      part(root, box(), mat(c, 0.4, 0.28), [x, 0, z], [w, h, w])
      for (let y = 0.1; y < h - 0.05; y += 0.12) part(root, box(), win, [x, y, z + w / 2 + 0.002], [w * 0.7, 0.04, 0.004])
    }
    part(root, cyl(), mat('#ff5a5a', 0.4, 0.5), [0, 0.95, -0.08], [0.012, 0.15, 0.012])
    return () => {}
  },

  // Tàu thuỷ bập bềnh, ống khói phả khói.
  ship(root) {
    const boat = group(root, [0, 0.05, 0])
    const hull = part(boat, box(), mat('#ff5a4e', 0.5, 0.28), [0, 0, 0], [0.32, 0.18, 0.8])
    hull.geometry = geo('hull', () => {
      const g = new THREE.BoxGeometry(1, 1, 1, 1, 1, 4).translate(0, 0.5, 0)
      const p = g.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i)
        const y = p.getY(i)
        const narrow = z > 0.2 ? 1 - (z - 0.2) * 1.6 : 1
        p.setX(i, p.getX(i) * narrow * (0.75 + 0.25 * y))
      }
      g.computeVertexNormals()
      return g
    })
    part(boat, box(), mat('#2a3a6a', 0.5, 0.2), [0, 0.17, 0], [0.33, 0.04, 0.78])
    part(boat, box(), mat('#ffffff', 0.4, 0.35), [0, 0.2, -0.08], [0.24, 0.18, 0.36])
    for (let i = 0; i < 3; i++) part(boat, sphere(), mat('#7ad0ff', 0.2, 0.6), [0.121, 0.3, -0.2 + i * 0.1], [0.005, 0.03, 0.03])
    part(boat, cyl(), mat('#ffd23f', 0.4, 0.35), [0, 0.38, -0.12], [0.06, 0.18, 0.06])
    const puffs: THREE.Object3D[] = []
    for (let i = 0; i < 3; i++) puffs.push(part(boat, sphere(), mat('#f4f4f8', 0.9, 0.5), [0, 0.6, -0.12], 0.06))
    return (t) => {
      boat.rotation.z = Math.sin(t * 1.4) * 0.06
      boat.rotation.x = Math.sin(t * 1.1) * 0.04
      puffs.forEach((p, i) => {
        const u = (t * 0.5 + i / 3) % 1
        p.position.set(0, 0.58 + u * 0.3, -0.12 - u * 0.2)
        p.scale.setScalar(0.04 + u * 0.08)
      })
    }
  },

  // Chùa nhiều tầng mái cong, chóp vàng.
  temple(root) {
    const wall = mat('#ffe6b0', 0.6, 0.28)
    const roof = mat('#d9443a', 0.5, 0.28)
    let y = 0
    for (let i = 0; i < 3; i++) {
      const w = 0.42 - i * 0.1
      part(root, box(), wall, [0, y, 0], [w, 0.16, w])
      part(root, pyramid(), roof, [0, y + 0.14, 0], [w * 0.95, 0.12, w * 0.95])
      y += 0.22
    }
    part(root, cone(), mat('#ffcf3a', 0.25, 0.5), [0, y, 0], [0.05, 0.22, 0.05])
    part(root, box(), mat('#a8683c', 0.6, 0.2), [0, 0, 0.211], [0.1, 0.12, 0.01])
    part(root, box(), mat('#c8b090', 0.8, 0.2), [0, -0.02, 0], [0.56, 0.04, 0.56])
    return () => {}
  },
}

function fishLike(root: THREE.Group, color: string, belly: string, stripe: string | null) {
  const body = group(root, [0, 0.35, 0])
  body.rotation.y = Math.PI / 2 // đầu cá quay sang phải màn hình (nhìn nghiêng thấy rõ dáng cá)
  const skin = mat(color, 0.35, 0.3)
  part(body, sphere(), skin, [0, 0, 0], [0.2, 0.26, 0.34])
  part(body, sphere(), mat(belly, 0.4, 0.3), [0, -0.08, 0.04], [0.15, 0.15, 0.26])
  if (stripe) {
    for (const z of [0.12, -0.1]) part(body, sphere(), mat(stripe, 0.4, 0.4), [0, 0, z], [0.205, 0.25, 0.04])
  }
  part(body, cone(), skin, [0, 0.2, -0.02], [0.03, 0.16, 0.12], [-0.4, 0, 0])
  const tail = group(body, [0, 0, -0.32])
  part(tail, cone(), skin, [0, 0, 0], [0.04, 0.22, 0.2], [-Math.PI / 2, 0, 0])
  for (const sx of [-1, 1]) {
    const x = sx * 0.13
    part(body, sphere(), WHITE(), [x, 0.07, 0.2], [0.07, 0.09, 0.07])
    part(body, sphere(), INK(), [x * 1.18, 0.06, 0.22], [0.035, 0.05, 0.045])
    part(body, sphere(), WHITE(), [x * 1.3, 0.09, 0.24], 0.016)
    part(body, sphere(), PINK(), [sx * 0.16, -0.05, 0.18], [0.02, 0.03, 0.04])
  }
  return (t: number) => {
    tail.rotation.y = Math.sin(t * 6) * 0.45
    body.rotation.z = Math.sin(t * 2) * 0.06
    body.position.y = 0.35 + Math.sin(t * 2) * 0.04
  }
}

/** Tạo một mô hình. */
export function makeCritter(kind: CritterKind): CritterModel {
  const root = new THREE.Group()
  const update = BUILDERS[kind](root)
  return { root, update }
}
