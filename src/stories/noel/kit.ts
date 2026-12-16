// Bộ dựng hình hoạt hình cho truyện "Ông già Noel đi thu ước mơ" (three.js).
// Kiểu đồ chơi theo AGENTS.md: khối tròn bo mềm, màu kẹo tươi, mắt to có chấm sáng, má hồng.
// Vật liệu và hình được cache; gọi disposeKit() khi rời truyện.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export type V3 = [number, number, number]

const mats = new Map<string, THREE.Material>()
const geos = new Map<string, THREE.BufferGeometry>()

/** Nhựa đồ chơi màu phẳng. */
export function mat(color: string, rough = 0.6): THREE.MeshStandardMaterial {
  const key = `s|${color}|${rough}`
  let m = mats.get(key) as THREE.MeshStandardMaterial | undefined
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 })
    mats.set(key, m)
  }
  return m
}

/** Kim loại bóng (chuông, khoá thắt lưng, ván trượt). */
export function metal(color: string, rough = 0.3): THREE.MeshStandardMaterial {
  const key = `m|${color}|${rough}`
  let m = mats.get(key) as THREE.MeshStandardMaterial | undefined
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.8 })
    mats.set(key, m)
  }
  return m
}

/** Tự sáng, không chịu ánh sáng (cửa sổ, đèn, sao, ước mơ). */
export function glow(color: string, opacity = 1, additive = false, fog = !additive): THREE.MeshBasicMaterial {
  const key = `g|${color}|${opacity}|${additive}|${fog}`
  let m = mats.get(key) as THREE.MeshBasicMaterial | undefined
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1 || additive, opacity, depthWrite: !additive && opacity >= 1, fog })
    if (additive) m.blending = THREE.AdditiveBlending
    mats.set(key, m)
  }
  return m
}

/** Thuỷ tinh, bong bóng (trong suốt, có vệt sáng). */
export function glass(color: string, opacity = 0.3): THREE.MeshStandardMaterial {
  const key = `q|${color}|${opacity}`
  let m = mats.get(key) as THREE.MeshStandardMaterial | undefined
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.05, metalness: 0.1, transparent: true, opacity, depthWrite: false, emissive: color, emissiveIntensity: 0.25 })
    mats.set(key, m)
  }
  return m
}

export function geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geos.get(key)
  if (!g) {
    g = make()
    geos.set(key, g)
  }
  return g
}

export const sphere = () => geo('sphere', () => new THREE.SphereGeometry(1, 32, 22))
export const lowSphere = () => geo('lowSphere', () => new THREE.SphereGeometry(1, 14, 10))
export const cone = (seg = 24) => geo(`cone${seg}`, () => new THREE.ConeGeometry(1, 1, seg).translate(0, 0.5, 0))
export const cyl = (seg = 24) => geo(`cyl${seg}`, () => new THREE.CylinderGeometry(1, 1, 1, seg))
export const torus = (tube = 0.3, arc = Math.PI * 2) => geo(`torus${tube}|${arc}`, () => new THREE.TorusGeometry(1, tube, 12, 36, arc))
/** Khối hộp bo góc 1×1×1 (bo theo tỉ lệ `r`). */
export const rbox = (w: number, h: number, d: number, r = 0.08) =>
  geo(`rbox${w}|${h}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)))

export function star5(inner = 0.45, depth = 0.25) {
  return geo(`star${inner}|${depth}`, () => {
    const s = new THREE.Shape()
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5
      const r = i % 2 === 0 ? 1 : inner
      const x = Math.cos(a) * r
      const y = Math.sin(a) * r
      if (i === 0) s.moveTo(x, y)
      else s.lineTo(x, y)
    }
    s.closePath()
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 3 })
    g.center()
    return g
  })
}

export function part(g: THREE.BufferGeometry, m: THREE.Material, pos: V3 = [0, 0, 0], scale: V3 | number = 1, rot?: V3, shadow = true): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m)
  mesh.position.set(...pos)
  if (typeof scale === 'number') mesh.scale.setScalar(scale)
  else mesh.scale.set(...scale)
  if (rot) mesh.rotation.set(...rot)
  mesh.castShadow = shadow
  mesh.receiveShadow = shadow
  return mesh
}

export function group(...children: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group()
  for (const c of children) g.add(c)
  return g
}

/** Ống tròn chạy theo các điểm (ván trượt, dây diều, gờ cửa). */
export function tube(points: V3[], radius: number, m: THREE.Material, closed = false): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed)
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(24, points.length * 12), radius, 10, closed), m)
  mesh.castShadow = true
  return mesh
}

/** Số ngẫu nhiên lặp lại được (để cảnh giống nhau mỗi lần dựng). */
export function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Ảnh vẽ bằng canvas (sọc kẹo, vân gỗ...). */
export function canvasTex(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat: [number, number] = [1, 1]) {
  const k = `tex|${key}`
  let m = mats.get(k) as THREE.MeshStandardMaterial | undefined
  if (!m) {
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    draw(cv.getContext('2d')!)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(...repeat)
    m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })
    mats.set(k, m)
  }
  return m
}

/** Đốm sáng mềm (quầng đèn, quầng trăng, ánh ước mơ). */
export function haloTex(): THREE.Texture {
  const k = 'halo'
  let m = mats.get(k) as THREE.SpriteMaterial | undefined
  if (!m) {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 128
    const c = cv.getContext('2d')!
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
    const t = new THREE.CanvasTexture(cv)
    m = new THREE.SpriteMaterial({ map: t })
    mats.set(k, m)
  }
  return m.map!
}

export function halo(color: string, size: number, opacity = 0.8): THREE.Sprite {
  const key = `h|${color}|${opacity}`
  let m = mats.get(key) as THREE.SpriteMaterial | undefined
  if (!m) {
    m = new THREE.SpriteMaterial({ map: haloTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    mats.set(key, m)
  }
  const s = new THREE.Sprite(m)
  s.scale.setScalar(size)
  return s
}

export function disposeKit() {
  for (const m of mats.values()) {
    const mm = m as THREE.MeshStandardMaterial
    mm.map?.dispose()
    m.dispose()
  }
  for (const g of geos.values()) g.dispose()
  mats.clear()
  geos.clear()
}
