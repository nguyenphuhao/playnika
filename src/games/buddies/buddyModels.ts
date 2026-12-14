// Hình các bạn khối của trò "Khối số vui", vẽ bằng code (three.js), theo thiết kế đã duyệt trên canvas:
// mỗi viên là khối vuông bo góc, nhựa bóng màu kẹo; viên trên cùng có mặt (mắt to có chấm sáng, má hồng, miệng cười);
// tay chân nhỏ hình viên nang; đồ đội đầu gợi con số (1 cọng tóc mầm, 2 tai thỏ, 3 mũ tiệc…).
//
// Toạ độ một bạn khối: gốc ở giữa chân, chạm đất ở y = 0, mặt nhìn về +z (về phía camera), x sang phải.
// Viên thứ i (từ 0, dưới cùng) có tâm ở y = FOOT + i + 0.5. Hình và vật liệu dùng chung (cache), huỷ khi rời trò.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

/** Mười bạn khối: tên, màu thân (bảng màu tự làm, không theo chương trình nào có sẵn). */
export const BUDDIES: { name: string; nameEn: string; color: string }[] = [
  { name: 'Một', nameEn: 'One', color: '#5fd3b0' },
  { name: 'Hai', nameEn: 'Two', color: '#a98be0' },
  { name: 'Ba', nameEn: 'Three', color: '#f27ba6' },
  { name: 'Bốn', nameEn: 'Four', color: '#5aaef0' },
  { name: 'Năm', nameEn: 'Five', color: '#f5d63d' },
  { name: 'Sáu', nameEn: 'Six', color: '#f8a05a' },
  { name: 'Bảy', nameEn: 'Seven', color: '#b9773f' },
  { name: 'Tám', nameEn: 'Eight', color: '#9bd447' },
  { name: 'Chín', nameEn: 'Nine', color: '#f2665a' },
  { name: 'Mười', nameEn: 'Ten', color: '#2f4a8c' },
]

/** Chân ló ra dưới viên dưới cùng một chút. */
export const FOOT = 0.1
const CUBE = 0.94

// ---------- Vật liệu, hình dùng chung ----------

const matCache = new Map<string, THREE.Material>()
function mat(color: string, rough = 0.38, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}|${JSON.stringify(extra)}`
  let m = matCache.get(key) as THREE.MeshStandardMaterial | undefined
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra })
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
const cubeGeo = () => geo('cube', () => new RoundedBoxGeometry(CUBE, CUBE, CUBE, 4, 0.16))
const sphere = () => geo('sphere', () => new THREE.SphereGeometry(1, 24, 16))
const capsule = () => geo('capsule', () => new THREE.CapsuleGeometry(1, 2, 6, 12))
const cone = () => geo('cone', () => new THREE.ConeGeometry(1, 1, 20).translate(0, 0.5, 0))
const cyl = () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 16).translate(0, 0.5, 0))
const disc = () => geo('disc', () => new THREE.CircleGeometry(1, 20))
const smile = () => geo('smile', () => new THREE.TorusGeometry(0.1, 0.024, 8, 20, Math.PI).rotateZ(Math.PI))
const starGeo = () =>
  geo('star', () => {
    const s = new THREE.Shape()
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.45 : 1
      const a = Math.PI / 2 + (i * Math.PI) / 5
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      else s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    return new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3 }).center()
  })

export function disposeBuddyModels() {
  for (const m of matCache.values()) m.dispose()
  for (const g of geoCache.values()) g.dispose()
  matCache.clear()
  geoCache.clear()
}

function part(
  g: THREE.BufferGeometry,
  m: THREE.Material,
  pos: [number, number, number],
  scale: [number, number, number] | number,
  rot?: [number, number, number],
): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m)
  mesh.position.set(...pos)
  if (typeof scale === 'number') mesh.scale.setScalar(scale)
  else mesh.scale.set(...scale)
  if (rot) mesh.rotation.set(...rot)
  mesh.castShadow = true
  return mesh
}

/** Màu sáng hơn / tối hơn một chút (dl: -1…1, cộng vào độ sáng HSL). */
export function shade(color: string, dl: number): string {
  const c = new THREE.Color(color)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl)
  c.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l + dl, 0, 1))
  return `#${c.getHexString()}`
}

// ---------- Đồ đội đầu (gợi con số), đặt trên mặt viên trên cùng ----------

function accessory(n: number, color: string): THREE.Group {
  const g = new THREE.Group()
  const ink = mat('#1d2433', 0.5)
  if (n === 1) {
    const green = mat('#3e9a52', 0.5)
    g.add(part(cyl(), green, [0, 0, 0], [0.025, 0.3, 0.025]))
    g.add(part(sphere(), mat('#55c06a', 0.45), [-0.1, 0.3, 0], [0.13, 0.05, 0.07], [0, 0, 0.5]))
    g.add(part(sphere(), mat('#6fd27f', 0.45), [0.1, 0.33, 0], [0.13, 0.05, 0.07], [0, 0, -0.5]))
  } else if (n === 2) {
    for (const s of [-1, 1]) {
      const ear = new THREE.Group()
      ear.position.set(s * 0.18, 0, 0)
      ear.rotation.z = -s * 0.22
      ear.add(part(capsule(), mat(color), [0, 0.3, 0], [0.09, 0.14, 0.07]))
      ear.add(part(capsule(), mat('#ffc2d6', 0.5), [0, 0.3, 0.05], [0.045, 0.1, 0.03]))
      g.add(ear)
    }
  } else if (n === 3) {
    ;[
      [-0.24, 0.26, '#ffd84d'],
      [0, 0.36, '#5aaef0'],
      [0.24, 0.26, '#7ee0a0'],
    ].forEach(([x, h, c]) => {
      g.add(part(cone(), mat(c as string, 0.45), [x as number, 0, 0], [0.11, h as number, 0.11]))
      g.add(part(sphere(), mat('#ffffff', 0.5), [x as number, (h as number) + 0.02, 0], 0.045))
    })
  } else if (n === 4) {
    const green = mat('#3fae5a', 0.45)
    g.add(part(cyl(), mat('#2f8a47', 0.5), [0, 0, 0], [0.025, 0.25, 0.025]))
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      g.add(part(sphere(), green, [dx * 0.075, 0.32 + dy * 0.075, 0], [0.1, 0.1, 0.04]))
  } else if (n === 5) {
    g.add(part(starGeo(), mat('#ff8a3d', 0.45), [0, 0.22, 0], [0.18, 0.18, 0.18]))
  } else if (n === 6) {
    g.add(part(cyl(), mat('#3e9a52', 0.5), [0, 0, 0], [0.025, 0.28, 0.025]))
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      g.add(part(sphere(), mat('#fff4f8', 0.5), [Math.cos(a) * 0.1, 0.34 + Math.sin(a) * 0.1, 0], [0.08, 0.05, 0.03], [0, 0, a]))
    }
    g.add(part(sphere(), mat('#ffd23f', 0.45), [0, 0.34, 0.02], 0.055))
  } else if (n === 7) {
    const cap = part(sphere(), mat('#e53b3b', 0.35), [0, 0, 0], [0.3, 0.2, 0.3])
    g.add(cap)
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      const r = i === 0 ? 0 : 0.17
      const y = i === 0 ? 0.2 : 0.13
      g.add(part(sphere(), ink, [Math.cos(a) * r, y, Math.sin(a) * r], 0.04))
    }
  } else if (n === 8) {
    const c = mat(shade(color, -0.12))
    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) * 0.08
      g.add(part(capsule(), c, [x, 0.1, 0], [0.035, 0.07, 0.035], [0, 0, -x * 1.6]))
    }
  } else if (n === 9) {
    const c = mat(shade(color, -0.1))
    for (const s of [-1, 1]) {
      g.add(part(cone(), c, [s * 0.3, 0, 0], [0.14, 0.3, 0.07]))
      g.add(part(cone(), mat('#ffb3c4', 0.5), [s * 0.3, 0.02, 0.04], [0.07, 0.18, 0.04]))
    }
  } else if (n === 10) {
    const gold = mat('#ffc93c', 0.3)
    g.add(part(cyl(), gold, [0, 0, 0], [0.28, 0.12, 0.28]))
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      g.add(part(cone(), gold, [Math.cos(a) * 0.26, 0.12, Math.sin(a) * 0.26], [0.04, 0.1, 0.04]))
      g.add(part(starGeo(), mat('#ffffff', 0.4), [Math.cos(a) * 0.29, 0.06, Math.sin(a) * 0.29], 0.025, [0, -a + Math.PI / 2, 0]))
    }
  }
  return g
}

// ---------- Một bạn khối ----------

export type BuddyModel = {
  root: THREE.Group
  /** Nhóm thân (nhún, nghiêng); các viên, tay, chân, mặt nằm trong đây. */
  body: THREE.Group
  /** Các viên từ dưới lên (để tách ra bay từng viên khi làm cầu). */
  cubes: THREE.Mesh[]
  /** Mặt và đồ đội đầu, gắn theo viên trên cùng. */
  head: THREE.Group
  eyes: THREE.Object3D[]
  mouth: THREE.Mesh
  mouthOpen: THREE.Mesh
  arms: THREE.Object3D[]
  legs: THREE.Object3D[]
  count: number
}

/** Dựng bạn khối n viên (1…10), xếp thành cột. */
export function createBuddy(n: number): BuddyModel {
  const info = BUDDIES[n - 1]
  const color = info.color
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)
  const bodyMat = mat(color)
  const limbMat = mat(shade(color, -0.12), 0.45)

  const cubes: THREE.Mesh[] = []
  for (let i = 0; i < n; i++) {
    const c = part(cubeGeo(), bodyMat, [0, FOOT + i + 0.5, 0], 1)
    c.receiveShadow = true
    body.add(c)
    cubes.push(c)
  }

  // Mặt: gắn vào viên trên cùng (toạ độ theo tâm viên đó).
  const top = cubes[n - 1]
  const head = new THREE.Group()
  top.add(head)
  const white = mat('#ffffff', 0.25)
  const ink = mat('#1d2433', 0.3)
  const eyes: THREE.Object3D[] = []
  for (const s of [-1, 1]) {
    const eye = new THREE.Group()
    eye.position.set(s * 0.17, 0.08, CUBE / 2)
    eye.add(part(sphere(), white, [0, 0, 0], [0.13, 0.16, 0.05]))
    eye.add(part(sphere(), ink, [0.01, -0.02, 0.035], [0.075, 0.09, 0.03]))
    eye.add(part(sphere(), white, [0.04, 0.03, 0.06], 0.026))
    head.add(eye)
    eyes.push(eye)
    const cheek = part(disc(), mat('#ff6f93', 0.6, { transparent: true, opacity: 0.5 }), [s * 0.3, -0.1, CUBE / 2 + 0.005], [0.075, 0.05, 1])
    cheek.castShadow = false
    head.add(cheek)
  }
  const mouth = part(smile(), ink, [0, -0.1, CUBE / 2 + 0.01], 1)
  head.add(mouth)
  const mouthOpen = part(sphere(), ink, [0, -0.13, CUBE / 2], [0.07, 0.08, 0.03])
  mouthOpen.visible = false
  head.add(mouthOpen)
  const acc = accessory(n, color)
  acc.position.y = CUBE / 2 - 0.02
  head.add(acc)

  // Tay ở hai bên viên thứ hai (Một thì viên duy nhất), chân dưới viên dưới cùng.
  const armY = FOOT + Math.min(1, n - 1) + 0.45
  const arms: THREE.Object3D[] = []
  for (const s of [-1, 1]) {
    const arm = new THREE.Group()
    arm.position.set(s * 0.5, armY, 0)
    arm.add(part(capsule(), limbMat, [s * 0.05, -0.16, 0], [0.075, 0.09, 0.075], [0, 0, s * 0.3]))
    body.add(arm)
    arms.push(arm)
  }
  const legs: THREE.Object3D[] = []
  for (const s of [-1, 1]) {
    const leg = new THREE.Group()
    leg.position.set(s * 0.2, FOOT + 0.12, 0)
    leg.add(part(capsule(), limbMat, [0, -0.08, 0], [0.085, 0.06, 0.085]))
    leg.add(part(sphere(), mat(shade(color, -0.22), 0.5), [0, -0.14, 0.05], [0.11, 0.06, 0.14]))
    body.add(leg)
    legs.push(leg)
  }

  return { root, body, cubes, head, eyes, mouth, mouthOpen, arms, legs, count: n }
}

/** Huỷ một bạn khối khỏi cảnh (hình, vật liệu dùng chung nên không huỷ ở đây). */
export function removeBuddy(b: BuddyModel) {
  b.root.removeFromParent()
}

/** Ngôi sao vàng để nhặt. */
export function createStar(): THREE.Mesh {
  const m = part(starGeo(), mat('#ffd23f', 0.25, { emissive: '#7a5200', emissiveIntensity: 0.35 }), [0, 0, 0], 0.32)
  return m
}

/** Bong bóng nhốt viên Một ở cuối màn. */
export function createBubble(): THREE.Mesh {
  const m = new THREE.Mesh(
    sphere(),
    mat('#bfe6ff', 0.05, { transparent: true, opacity: 0.32, depthWrite: false, emissive: '#5aaef0', emissiveIntensity: 0.15 }),
  )
  m.scale.setScalar(0.85)
  return m
}
