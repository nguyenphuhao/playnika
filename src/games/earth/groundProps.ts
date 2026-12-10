// Đồ vẽ bằng code cho cảnh mặt đất (GroundScene.ts): nhiễu (noise), hình ảnh vẽ trên canvas, cây cỏ
// (dương xỉ, tuế, thông, mộc tặc, gò đá sinh vật, rong, bọt biển, hoa) và con vật không có mô hình sẵn
// (voi ma mút, sứa, bọ ba thùy, khủng long bay, chim, chuồn chuồn). Kiểu khối nhiều mặt phẳng (low-poly)
// cho hợp với mô hình Quaternius.

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// ---------- Nhiễu ----------

function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

/** Nhiễu giá trị 2D, 0…1. */
export function noise2(x: number, y: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const a = hash2(xi, yi)
  const b = hash2(xi + 1, yi)
  const c = hash2(xi, yi + 1)
  const d = hash2(xi + 1, yi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

/** Nhiễu nhiều tầng, khoảng -1…1. */
export function fbm(x: number, y: number, oct = 4): number {
  let s = 0
  let a = 0.5
  let f = 1
  let n = 0
  for (let i = 0; i < oct; i++) {
    s += (noise2(x * f, y * f) * 2 - 1) * a
    n += a
    a *= 0.5
    f *= 2.03
  }
  return s / n
}

/** Số ngẫu nhiên lặp lại được (cùng hạt giống cho cùng kết quả). */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s = Math.imul(s ^ (s >>> 15), 2246822507)
    s = Math.imul(s ^ (s >>> 13), 3266489909)
    s ^= s >>> 16
    return (s >>> 0) / 4294967296
  }
}

// ---------- Hình vẽ trên canvas ----------

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!]
}

/** Chấm tròn mờ (bụi, tuyết, bọt, khói). */
export function softDot(): THREE.Texture {
  const [c, ctx] = canvas(64, 64)
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.4, 'rgba(255,255,255,0.6)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

/** Lá dương xỉ: một cuống giữa, hai bên nhiều lá nhỏ (màu trắng, tô màu bằng vật liệu). */
function frondTexture(): THREE.Texture {
  const [c, ctx] = canvas(128, 512)
  ctx.clearRect(0, 0, 128, 512)
  ctx.strokeStyle = '#d8e0c8'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(64, 512)
  ctx.lineTo(64, 6)
  ctx.stroke()
  for (let y = 500; y > 12; y -= 13) {
    const t = 1 - y / 512
    const len = 58 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) + 4
    for (const side of [-1, 1]) {
      const shade = 200 + Math.floor(Math.random() * 55)
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`
      ctx.beginPath()
      ctx.moveTo(64, y)
      ctx.quadraticCurveTo(64 + side * len * 0.6, y - 10, 64 + side * len, y - 16)
      ctx.quadraticCurveTo(64 + side * len * 0.5, y - 2, 64, y + 5)
      ctx.fill()
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Mặt Trăng (biển tối và hố). */
export function moonTexture(): THREE.Texture {
  const [c, ctx] = canvas(256, 256)
  ctx.fillStyle = '#b8b6b0'
  ctx.beginPath()
  ctx.arc(128, 128, 126, 0, Math.PI * 2)
  ctx.fill()
  ctx.save()
  ctx.clip()
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = `rgba(80,80,86,${0.25 + Math.random() * 0.25})`
    ctx.beginPath()
    ctx.ellipse(40 + Math.random() * 176, 40 + Math.random() * 176, 14 + Math.random() * 34, 10 + Math.random() * 24, Math.random() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * 256
    const y = Math.random() * 256
    const r = 1.5 + Math.pow(Math.random(), 3) * 10
    ctx.fillStyle = 'rgba(70,70,72,0.4)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  // Tối dần ra mép cho tròn khối.
  const g = ctx.createRadialGradient(110, 110, 40, 128, 128, 128)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, 'rgba(0,0,0,0.35)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  ctx.restore()
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// ---------- Gió lay cây cỏ ----------

export type Shared = { uTime: { value: number } }

/** Thêm lay động theo gió cho vật liệu: đỉnh lắc nhiều, gốc đứng yên (theo chiều cao `position.y`, mét). */
export function addSway(mat: THREE.Material, shared: Shared, amp: number): void {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float swH = max(position.y, 0.0);
      float sw = ${amp.toFixed(4)} * swH * swH;
      vec4 swO = vec4(0.0, 0.0, 0.0, 1.0);
      #ifdef USE_INSTANCING
        swO = instanceMatrix * swO;
      #endif
      swO = modelMatrix * swO;
      float swP = swO.x * 0.31 + swO.z * 0.23;
      transformed.x += sin(uTime * 1.3 + swP) * sw;
      transformed.z += cos(uTime * 1.05 + swP * 1.7) * sw * 0.7;`,
    )
  }
  mat.customProgramCacheKey = () => `sway${amp}`
}

// ---------- Hình khối ----------

/** Gán màu đỉnh (vertex color) cho cả khối. */
function paint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const c = new THREE.Color(color)
  const n = g.attributes.position.count
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  return g
}

/** Bỏ thuộc tính khác để ghép được các khối với nhau. */
function clean(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color' && k !== 'uv') out.deleteAttribute(k)
  if (!out.attributes.uv) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2))
  return out
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts.map(clean))!
  g.computeVertexNormals()
  return g
}

/** Lá dài cong xuống (dương xỉ, tuế). Gốc ở (0,0,0), mọc theo hướng `yaw`, nghiêng lên góc `tilt`. */
function frond(len: number, wid: number, yaw: number, tilt: number, droop: number): THREE.BufferGeometry {
  const seg = 8
  const g = new THREE.PlaneGeometry(wid, len, 1, seg)
  g.translate(0, len / 2, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const t = y / len
    // Cong dần xuống theo chiều dài.
    const ang = tilt - droop * t * t
    const r = y
    const x = p.getX(i)
    p.setXYZ(i, x, Math.sin(ang) * r, Math.cos(ang) * r)
  }
  g.rotateY(yaw)
  g.computeVertexNormals()
  return g
}

export type PlantMesh = { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; height: number }

let frondTex: THREE.Texture | null = null
const getFrondTex = () => (frondTex ??= frondTexture())

/** Các loại cây cỏ vẽ bằng code. Kích cỡ gốc khoảng 1 (nhân thêm `scale` khi đặt). */
export function makePlant(kind: string, shared: Shared): PlantMesh[] {
  switch (kind) {
    case 'fern': {
      const parts: THREE.BufferGeometry[] = []
      const n = 9
      for (let i = 0; i < n; i++) parts.push(frond(1.3 + (i % 3) * 0.2, 0.55, (i / n) * Math.PI * 2 + (i % 2) * 0.3, 1.05 - (i % 3) * 0.15, 1.2))
      const geometry = mergeGeometries(parts)!
      const material = new THREE.MeshStandardMaterial({ color: 0x62a03a, map: getFrondTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 })
      addSway(material, shared, 0.05)
      return [{ geometry, material, height: 1 }]
    }
    case 'cycad': {
      const trunk = merge([paint(new THREE.CylinderGeometry(0.26, 0.36, 1.6, 7, 3).translate(0, 0.8, 0), 0x8a6a42)])
      const crownParts: THREE.BufferGeometry[] = []
      const n = 12
      for (let i = 0; i < n; i++) crownParts.push(frond(1.8, 0.95, (i / n) * Math.PI * 2 + (i % 2) * 0.25, 1.15 - (i % 2) * 0.4, 1.1).translate(0, 1.55, 0))
      const crown = mergeGeometries(crownParts)!
      const trunkMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 })
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x5a9a38, map: getFrondTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 })
      addSway(leafMat, shared, 0.025)
      return [
        { geometry: trunk, material: trunkMat, height: 1.6 },
        { geometry: crown, material: leafMat, height: 1.6 },
      ]
    }
    case 'pine':
    case 'snowPine': {
      const snow = kind === 'snowPine'
      const parts = [paint(new THREE.CylinderGeometry(0.12, 0.22, 2, 6).translate(0, 1, 0), 0x4a3424)]
      const tiers = 4
      for (let i = 0; i < tiers; i++) {
        const r = 1.5 - i * 0.3
        const h = 2.2 - i * 0.25
        const cone = new THREE.ConeGeometry(r, h, 7, 1).translate(0, 1.6 + i * 1.15 + h / 2, 0)
        paint(cone, 0x2c5a30)
        if (snow) {
          // Tuyết đọng trên các mặt hướng lên.
          const g = cone.toNonIndexed()
          g.computeVertexNormals()
          const col = g.attributes.color
          const nrm = g.attributes.normal
          for (let v = 0; v < col.count; v += 3) {
            const up = (nrm.getY(v) + nrm.getY(v + 1) + nrm.getY(v + 2)) / 3
            if (up > 0.35 && (v / 3) % 2 === 0) for (let k = 0; k < 3; k++) col.setXYZ(v + k, 0.92, 0.95, 0.98)
          }
          parts.push(g)
        } else parts.push(cone)
      }
      const geometry = merge(parts)
      const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 })
      addSway(material, shared, 0.0015)
      return [{ geometry, material, height: 6.5 }]
    }
    case 'horsetail': {
      const parts: THREE.BufferGeometry[] = []
      const r = rng(7)
      for (let i = 0; i < 6; i++) {
        const h = 0.9 + r() * 0.7
        const x = (r() - 0.5) * 0.4
        const z = (r() - 0.5) * 0.4
        parts.push(paint(new THREE.CylinderGeometry(0.025, 0.04, h, 5, 1).translate(x, h / 2, z), 0x5a8a3a))
        for (let y = 0.15; y < h; y += 0.18) parts.push(paint(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 5).translate(x, y, z), 0x2a3a1a))
        parts.push(paint(new THREE.ConeGeometry(0.05, 0.14, 5).translate(x, h + 0.07, z), 0x8a7a4a))
      }
      const geometry = merge(parts)
      const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 })
      addSway(material, shared, 0.06)
      return [{ geometry, material, height: 1.4 }]
    }
    case 'stromatolite': {
      const g = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62)
      const p = g.attributes.position
      const r = rng(3)
      const off = r() * 10
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i)
        const y = p.getY(i)
        const z = p.getZ(i)
        const k = 1 + fbm(x * 2 + off, z * 2 + y, 3) * 0.25
        p.setXYZ(i, x * k, y * 0.9 * k - 0.15, z * k)
      }
      const geo = g.toNonIndexed()
      geo.computeVertexNormals()
      // Các lớp vân xếp chồng.
      const col = new Float32Array(geo.attributes.position.count * 3)
      const a = new THREE.Color(0x8a7a62)
      const b = new THREE.Color(0x5e5446)
      const c = new THREE.Color()
      for (let i = 0; i < geo.attributes.position.count; i++) {
        const y = geo.attributes.position.getY(i)
        c.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(y * 18))
        col.set([c.r, c.g, c.b], i * 3)
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
      const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 })
      return [{ geometry: geo, material, height: 0.8 }]
    }
    case 'seaweed': {
      const parts: THREE.BufferGeometry[] = []
      for (let i = 0; i < 3; i++) {
        const h = 1.6 + i * 0.4
        const g = new THREE.PlaneGeometry(0.22, h, 1, 8).translate(0, h / 2, 0)
        const p = g.attributes.position
        for (let v = 0; v < p.count; v++) {
          const y = p.getY(v)
          p.setX(v, p.getX(v) * (1 - (y / h) * 0.6) + Math.sin(y * 2.4 + i) * 0.12)
        }
        g.rotateY(i * 2.1).translate((i - 1) * 0.12, 0, (i % 2) * 0.1)
        parts.push(g)
      }
      const geometry = mergeGeometries(parts)!
      geometry.computeVertexNormals()
      const material = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.7 })
      addSway(material, shared, 0.09)
      return [{ geometry, material, height: 2 }]
    }
    case 'sponge': {
      const parts: THREE.BufferGeometry[] = []
      const r = rng(11)
      for (let i = 0; i < 4; i++) {
        const h = 0.4 + r() * 0.6
        parts.push(
          new THREE.CylinderGeometry(0.11 + r() * 0.05, 0.08, h, 8, 1, true).translate((r() - 0.5) * 0.35, h / 2, (r() - 0.5) * 0.35),
        )
      }
      const geometry = merge(parts.map((p) => paint(p, 0xffffff)))
      const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true, roughness: 0.8 })
      addSway(material, shared, 0.02)
      return [{ geometry, material, height: 0.8 }]
    }
    case 'grass': {
      // Khóm cỏ: nhiều lá nhọn mọc chụm, hơi xoè ra.
      const parts: THREE.BufferGeometry[] = []
      const r = rng(5)
      for (let i = 0; i < 9; i++) {
        const h = 0.35 + r() * 0.35
        const blade = new THREE.ConeGeometry(0.03, h, 3, 1).translate(0, h / 2, 0)
        blade.rotateZ((r() - 0.5) * 0.7).rotateY(r() * Math.PI * 2)
        blade.translate((r() - 0.5) * 0.18, 0, (r() - 0.5) * 0.18)
        const shade = 0.75 + r() * 0.35
        parts.push(paint(blade, new THREE.Color(shade, shade, shade)))
      }
      const geometry = merge(parts)
      const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })
      addSway(material, shared, 0.4)
      return [{ geometry, material, height: 0.6 }]
    }
    case 'flower': {
      const stem = merge([paint(new THREE.CylinderGeometry(0.012, 0.016, 0.3, 4).translate(0, 0.15, 0), 0x5a9a3a)])
      const parts: THREE.BufferGeometry[] = []
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2
        parts.push(new THREE.CircleGeometry(0.06, 5).rotateX(-Math.PI / 2 + 0.3).translate(Math.cos(a) * 0.06, 0.31, Math.sin(a) * 0.06))
      }
      parts.push(new THREE.CircleGeometry(0.035, 6).rotateX(-Math.PI / 2).translate(0, 0.318, 0))
      const head = merge(parts.map((p) => paint(p, 0xffffff)))
      const stemMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
      const headMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 })
      addSway(stemMat, shared, 0.5)
      addSway(headMat, shared, 0.5)
      return [
        { geometry: stem, material: stemMat, height: 0.3 },
        { geometry: head, material: headMat, height: 0.3 },
      ]
    }
  }
  return []
}

// ---------- Con vật vẽ bằng code ----------

export type Creature = { root: THREE.Object3D; update: (dt: number, time: number, moving: number) => void }

const flat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.95, ...extra })

/** Voi ma mút kiểu đồ chơi: thân tròn lông xù nâu đỏ, đầu to, mắt to có chấm sáng, ngà cong, vòi đung đưa.
 *  Dài khoảng 1 (nhân scale). Mặt hướng +z. */
export function makeMammoth(): Creature {
  const root = new THREE.Group()
  const soft = (color: number, rough = 0.9) => new THREE.MeshStandardMaterial({ color, roughness: rough })
  const fur = soft(0x9a5a32)
  const furLight = soft(0xb8743f)
  const furDark = soft(0x6e3d22)
  const ivory = soft(0xfff6e0, 0.35)
  const white = soft(0xffffff, 0.3)
  const ink = soft(0x1a1418, 0.25)
  const pink = soft(0xff8f9a, 0.7)
  const ball = new THREE.SphereGeometry(1, 20, 14)
  const add = (parent: THREE.Object3D, m: THREE.Material, pos: [number, number, number], sc: [number, number, number] | number, g: THREE.BufferGeometry = ball) => {
    const mesh = new THREE.Mesh(g, m)
    mesh.position.set(...pos)
    if (typeof sc === 'number') mesh.scale.setScalar(sc)
    else mesh.scale.set(...sc)
    parent.add(mesh)
    return mesh
  }
  const bodyG = new THREE.Group()
  bodyG.position.y = 0.92
  root.add(bodyG)
  add(bodyG, fur, [0, 0, 0], [0.42, 0.4, 0.52])
  add(bodyG, furLight, [0, 0.24, 0.08], [0.34, 0.24, 0.4])
  // Lông xù rủ xuống quanh bụng.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    add(bodyG, i % 2 ? fur : furDark, [Math.cos(a) * 0.36, -0.24, Math.sin(a) * 0.44], [0.13, 0.2, 0.13])
  }
  const head = new THREE.Group()
  head.position.set(0, 1.18, 0.5)
  root.add(head)
  add(head, furLight, [0, 0, 0], [0.34, 0.34, 0.3])
  add(head, fur, [0, 0.26, -0.06], [0.2, 0.14, 0.18])
  for (const s of [-1, 1]) {
    add(head, furDark, [s * 0.32, -0.02, -0.08], [0.08, 0.2, 0.17])
    add(head, white, [s * 0.13, 0.08, 0.25], [0.085, 0.095, 0.05])
    add(head, ink, [s * 0.135, 0.07, 0.29], [0.052, 0.062, 0.03])
    add(head, white, [s * 0.135 + 0.02, 0.1, 0.315], 0.016)
    add(head, pink, [s * 0.21, -0.07, 0.22], [0.05, 0.03, 0.02])
    const tusk = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.12, -0.14, 0.2),
      new THREE.Vector3(s * 0.2, -0.36, 0.4),
      new THREE.Vector3(s * 0.26, -0.28, 0.64),
      new THREE.Vector3(s * 0.16, -0.06, 0.74),
    ])
    head.add(new THREE.Mesh(new THREE.TubeGeometry(tusk, 14, 0.045, 8), ivory))
  }
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.06, 0.24),
    new THREE.Vector3(0, -0.32, 0.34),
    new THREE.Vector3(0, -0.6, 0.34),
    new THREE.Vector3(0, -0.76, 0.42),
  ])
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 14, 0.1, 10), furLight)
  head.add(trunk)
  const legs: THREE.Object3D[] = []
  const legG = new THREE.CylinderGeometry(0.13, 0.14, 0.62, 12)
  for (const [x, z] of [
    [-0.22, 0.3],
    [0.22, 0.3],
    [-0.22, -0.3],
    [0.22, -0.3],
  ]) {
    const hip = new THREE.Group()
    hip.position.set(x, 0.66, z)
    add(hip, fur, [0, -0.33, 0], 1, legG)
    add(hip, furDark, [0, -0.64, 0.03], [0.15, 0.06, 0.16])
    root.add(hip)
    legs.push(hip)
  }
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.35, 6), furDark)
  tail.position.set(0, 0.9, -0.55)
  tail.rotation.x = 0.4
  root.add(tail)
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true
  })
  let phase = Math.random() * 10
  return {
    root,
    update(dt, time, moving) {
      phase += dt * 3.2 * moving
      legs.forEach((l, i) => (l.rotation.x = Math.sin(phase + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.35 * moving))
      head.rotation.x = Math.sin(time * 0.7) * 0.06 + (1 - moving) * 0.12
      trunk.rotation.x = Math.sin(time * 1.3) * 0.18
      trunk.rotation.z = Math.sin(time * 0.9) * 0.1
      tail.rotation.z = Math.sin(time * 2.1) * 0.3
      bodyG.position.y = 0.92 + Math.abs(Math.sin(phase)) * 0.02 * moving
    },
  }
}

/** Sứa: chuông trong mờ co bóp, xúc tu lượn. */
export function makeJellyfish(color: number): Creature {
  const root = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, transparent: true, opacity: 0.6, side: THREE.DoubleSide, roughness: 0.3, depthWrite: false })
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mat)
  root.add(bell)
  const tentacles: THREE.Mesh[] = []
  const tMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.004, 0.9, 3).translate(0, -0.45, 0), tMat)
    t.position.set(Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18)
    root.add(t)
    tentacles.push(t)
  }
  const ph = Math.random() * 10
  return {
    root,
    update(_dt, time) {
      const p = Math.sin(time * 2.2 + ph)
      bell.scale.set(1 + p * 0.12, 1 - p * 0.15, 1 + p * 0.12)
      tentacles.forEach((t, i) => {
        t.rotation.x = Math.sin(time * 1.6 + i + ph) * 0.25
        t.rotation.z = Math.cos(time * 1.3 + i * 1.7 + ph) * 0.25
      })
    },
  }
}

/** Bọ ba thùy: thân dẹt có đốt, bò dưới đáy biển. Mặt hướng +z. */
export function makeTrilobite(): Creature {
  const root = new THREE.Group()
  const shell = flat(0x7a6a5a, { roughness: 0.6 })
  const dark = flat(0x4a4038, { roughness: 0.6 })
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), shell)
  head.scale.set(1.2, 0.5, 0.8)
  head.position.z = 0.16
  root.add(head)
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.SphereGeometry(0.15 - i * 0.015, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), i % 2 ? dark : shell)
    seg.scale.set(1.1, 0.5, 0.35)
    seg.position.z = 0.04 - i * 0.065
    root.add(seg)
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 6).rotateX(-Math.PI / 2), shell)
  tail.position.z = -0.38
  tail.scale.y = 0.4
  root.add(tail)
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true
  })
  return { root, update: () => {} }
}

/** Con vật bay vỗ cánh (chim, khủng long bay, chuồn chuồn). Mặt hướng +z. */
export function makeFlyer(kind: 'bird' | 'pterosaur' | 'dragonfly'): Creature {
  const root = new THREE.Group()
  const color = kind === 'pterosaur' ? 0x8a5a3a : kind === 'bird' ? 0x2a2a30 : 0x2a7a8a
  const bodyMat = flat(color)
  const wingMat =
    kind === 'dragonfly'
      ? new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
      : flat(kind === 'pterosaur' ? 0xa0704a : 0x3a3a42, { side: THREE.DoubleSide })
  const len = kind === 'dragonfly' ? 1 : 0.6
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.025, len, 5).rotateX(Math.PI / 2), bodyMat)
  root.add(body)
  if (kind === 'pterosaur') {
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.4, 4).rotateX(-Math.PI / 2.4), bodyMat)
    crest.position.set(0, 0.06, 0.22)
    root.add(crest)
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.35, 4).rotateX(Math.PI / 2), bodyMat)
    beak.position.set(0, 0, 0.45)
    root.add(beak)
  }
  const wings: THREE.Object3D[] = []
  const pairs = kind === 'dragonfly' ? [0.12, -0.02] : [0]
  for (const z of pairs) {
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group()
      pivot.position.set(0, 0.02, z)
      const span = kind === 'dragonfly' ? 0.5 : kind === 'pterosaur' ? 1.1 : 0.55
      const shape = new THREE.Shape()
      shape.moveTo(0, 0.08)
      shape.lineTo(span, 0.02)
      shape.lineTo(span * 0.7, -0.12)
      shape.lineTo(0, -0.12)
      const wing = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), wingMat)
      wing.scale.x = s
      pivot.add(wing)
      root.add(pivot)
      wings.push(pivot)
    }
  }
  const speed = kind === 'dragonfly' ? 40 : kind === 'pterosaur' ? 2.2 : 7
  const amp = kind === 'dragonfly' ? 0.5 : kind === 'pterosaur' ? 0.45 : 0.7
  const ph = Math.random() * 10
  return {
    root,
    update(_dt, time, moving) {
      // Lúc liệng (moving nhỏ) thì vỗ cánh chậm, ít.
      const f = Math.sin(time * speed * (0.4 + moving * 0.6) + ph) * amp * (0.25 + moving * 0.75)
      wings.forEach((w, i) => (w.rotation.z = (i % 2 === 0 ? -1 : 1) * f))
    },
  }
}

/** Nhà ở làng: tường, mái dốc, cửa sổ sáng đèn ban đêm. */
export function makeHouse(windowMat: THREE.Material, r: () => number): THREE.Object3D {
  const g = new THREE.Group()
  const w = 4 + r() * 2.5
  const d = 4 + r() * 2
  const h = 2.6 + r() * 0.8
  const wallColors = [0xf0e6d2, 0xe8d8b8, 0xf4f0e8, 0xe6c89a]
  const roofColors = [0xa8442a, 0x8a3a2a, 0x5a5a62, 0xb05a32]
  const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), flat(wallColors[Math.floor(r() * 4)]))
  wall.position.y = h / 2
  g.add(wall)
  const roofShape = new THREE.Shape()
  roofShape.moveTo(-w / 2 - 0.4, 0)
  roofShape.lineTo(w / 2 + 0.4, 0)
  roofShape.lineTo(0, 1.6)
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: d + 0.6, bevelEnabled: false }), flat(roofColors[Math.floor(r() * 4)]))
  roof.position.set(0, h, -d / 2 - 0.3)
  g.add(roof)
  for (const x of [-w / 4, w / 4]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), windowMat)
    win.position.set(x, h * 0.55, d / 2 + 0.01)
    g.add(win)
  }
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.7), flat(0x5a3a24))
  door.position.set(0, 0.85, d / 2 + 0.01)
  g.add(door)
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  return g
}
