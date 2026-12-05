// Bộ dựng hình hoạt hình dùng chung cho truyện "Máy Bay Container giải cứu thành phố" (Babylon.js).
// Kiểu đồ chơi theo AGENTS.md: khối tròn bo mềm, màu kẹo tươi, mắt to có chấm sáng, má hồng, miệng cười.
// Vật liệu được cache theo màu; mọi thứ thuộc về `scene` nên huỷ cùng scene khi rời truyện.

import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder'
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import { CreateSphere, CreateSphereVertexData } from '@babylonjs/core/Meshes/Builders/sphereBuilder'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder'
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'

export class Kit {
  readonly scene: Scene
  private pbrs = new Map<string, PBRMaterial>()
  private unlit = new Map<string, StandardMaterial>()
  private n = 0
  /** Mọi mesh nhân vật (để đổ bóng). */
  readonly casters: Mesh[] = []

  constructor(scene: Scene) {
    this.scene = scene
  }

  id(prefix: string) {
    return `${prefix}${this.n++}`
  }

  /** Vật liệu PBR màu phẳng (bóng vừa, như nhựa đồ chơi). */
  mat(hex: string, rough = 0.5, metal = 0): PBRMaterial {
    const key = `${hex}|${rough}|${metal}`
    let m = this.pbrs.get(key)
    if (!m) {
      m = new PBRMaterial(`m${key}`, this.scene)
      m.albedoColor = Color3.FromHexString(hex).toLinearSpace()
      m.metallic = metal
      m.roughness = rough
      this.pbrs.set(key, m)
    }
    return m
  }

  /** Vật liệu tự sáng, không chịu ánh sáng (đèn, mắt, tia sáng). */
  glow(hex: string, alpha = 1): StandardMaterial {
    const key = `${hex}|${alpha}`
    let m = this.unlit.get(key)
    if (!m) {
      m = new StandardMaterial(`g${key}`, this.scene)
      m.disableLighting = true
      m.emissiveColor = Color3.FromHexString(hex)
      m.diffuseColor = Color3.Black()
      m.specularColor = Color3.Black()
      if (alpha < 1) m.alpha = alpha
      this.unlit.set(key, m)
    }
    return m
  }

  /** Vật liệu tự sáng riêng (không cache), để đổi màu hoặc độ trong theo thời gian. */
  glowOwn(hex: string, alpha = 1): StandardMaterial {
    const m = new StandardMaterial(this.id('go'), this.scene)
    m.disableLighting = true
    m.emissiveColor = Color3.FromHexString(hex)
    m.diffuseColor = Color3.Black()
    m.specularColor = Color3.Black()
    m.alpha = alpha
    return m
  }

  private finish<T extends Mesh>(m: T, mat: Material, parent: TransformNode | null, shadow = true): T {
    m.material = mat
    if (parent) m.parent = parent
    if (shadow) this.casters.push(m)
    return m
  }

  /** Khối hộp bo tròn mọi cạnh (từ quả cầu dồn ra 8 góc). */
  roundBox(w: number, h: number, d: number, r: number, mat: Material, parent: TransformNode | null, at?: [number, number, number], seg = 10): Mesh {
    r = Math.min(r, w / 2, h / 2, d / 2)
    const vd = CreateSphereVertexData({ segments: seg, diameter: 2 })
    const pos = vd.positions!
    const nor = vd.normals!
    const ix = w / 2 - r
    const iy = h / 2 - r
    const iz = d / 2 - r
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i]
      const y = pos[i + 1]
      const z = pos[i + 2]
      const l = Math.hypot(x, y, z) || 1
      const nx = x / l
      const ny = y / l
      const nz = z / l
      pos[i] = Math.sign(nx) * ix + r * nx
      pos[i + 1] = Math.sign(ny) * iy + r * ny
      pos[i + 2] = Math.sign(nz) * iz + r * nz
      nor[i] = nx
      nor[i + 1] = ny
      nor[i + 2] = nz
    }
    const m = new Mesh(this.id('rb'), this.scene)
    vd.applyToMesh(m)
    if (at) m.position.set(...at)
    return this.finish(m, mat, parent)
  }

  sphere(d: number, mat: Material, parent: TransformNode | null, at?: [number, number, number], scale?: [number, number, number], seg = 14, shadow = true): Mesh {
    const m = CreateSphere(this.id('sp'), { diameter: d, segments: seg }, this.scene)
    if (at) m.position.set(...at)
    if (scale) m.scaling.set(...scale)
    return this.finish(m, mat, parent, shadow)
  }

  cyl(d: number, h: number, mat: Material, parent: TransformNode | null, at?: [number, number, number], top?: number, tess = 20): Mesh {
    const m = CreateCylinder(this.id('cy'), { diameterBottom: d, diameterTop: top ?? d, height: h, tessellation: tess }, this.scene)
    if (at) m.position.set(...at)
    return this.finish(m, mat, parent)
  }

  torus(d: number, thick: number, mat: Material, parent: TransformNode | null, at?: [number, number, number], tess = 24): Mesh {
    const m = CreateTorus(this.id('to'), { diameter: d, thickness: thick, tessellation: tess }, this.scene)
    if (at) m.position.set(...at)
    return this.finish(m, mat, parent)
  }

  disc(r: number, mat: Material, parent: TransformNode | null, at?: [number, number, number], arc = 1): Mesh {
    const m = CreateDisc(this.id('di'), { radius: r, tessellation: 28, arc, sideOrientation: Mesh.DOUBLESIDE }, this.scene)
    if (at) m.position.set(...at)
    return this.finish(m, mat, parent, false)
  }

  /** Ống cong theo các điểm (miệng cười, quai túi…). */
  tube(points: Vector3[], radius: number, mat: Material, parent: TransformNode | null): Mesh {
    const m = CreateTube(this.id('tu'), { path: points, radius, tessellation: 10, cap: Mesh.CAP_ALL }, this.scene)
    return this.finish(m, mat, parent, false)
  }

  node(parent: TransformNode | null, at?: [number, number, number]): TransformNode {
    const n = new TransformNode(this.id('n'), this.scene)
    if (parent) n.parent = parent
    if (at) n.position.set(...at)
    return n
  }

  /** Ảnh vẽ bằng canvas (trong suốt) dán lên mặt phẳng. */
  canvasMat(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, lit = false): StandardMaterial {
    const tex = new DynamicTexture(this.id('dt'), { width: w, height: h }, this.scene, true)
    const c = tex.getContext() as CanvasRenderingContext2D
    c.clearRect(0, 0, w, h)
    draw(c, w, h)
    tex.update()
    tex.hasAlpha = true
    const m = new StandardMaterial(this.id('cm'), this.scene)
    m.diffuseTexture = tex
    m.useAlphaFromDiffuseTexture = true
    m.specularColor = Color3.Black()
    if (!lit) {
      m.disableLighting = true
      m.emissiveTexture = tex
    }
    m.backFaceCulling = false
    return m
  }

  plane(w: number, h: number, mat: Material, parent: TransformNode | null, at?: [number, number, number]): Mesh {
    const m = CreatePlane(this.id('pl'), { width: w, height: h }, this.scene)
    if (at) m.position.set(...at)
    return this.finish(m, mat, parent, false)
  }
}

/** Cung tròn trong mặt phẳng xy (dùng cho miệng). `sag` dương: cười, âm: mếu. */
export function arc(width: number, sag: number, n = 12): Vector3[] {
  const pts: Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const u = i / n - 0.5
    pts.push(new Vector3(u * width, -sag * (1 - 4 * u * u), 0))
  }
  return pts
}

export type Expr = 'smile' | 'grin' | 'sad' | 'wow' | 'yawn' | 'worried'

/**
 * Mắt và miệng gắn lên một mặt phẳng nhìn ra phía +z của `parent`.
 * Mắt chớp tự nhiên; nhìn theo hướng (lookX, lookY); có thể mở to (ngạc nhiên) hay lim dim (buồn ngủ).
 */
export class Face {
  readonly eyes: TransformNode[] = []
  private pupils: TransformNode[] = []
  private mouths = new Map<Expr, TransformNode>()
  private brows: TransformNode[] = []
  expr: Expr = 'smile'
  lookX = 0
  lookY = 0
  /** 1 bình thường, >1 mở to, <1 lim dim. */
  open = 1
  /** Độ nghiêng lông mày: dương = lo lắng/buồn, âm = quyết tâm. */
  browTilt = 0
  private blinkT = 1 + Math.random() * 3
  private blink = 0
  private eyeH: number

  constructor(
    kit: Kit,
    parent: TransformNode,
    o: {
      eyeW: number
      eyeH: number
      gap: number
      eyeY: number
      mouthY: number
      mouthW: number
      z: number
      mouthZ?: number
      brows?: boolean
      browColor?: string
      mouthParent?: TransformNode
      cheeks?: boolean
    },
  ) {
    this.eyeH = o.eyeH
    const white = kit.mat('#ffffff', 0.25)
    const black = kit.mat('#1d1b2c', 0.2)
    const shine = kit.glow('#ffffff')
    for (const s of o.eyeW > 0 ? [-1, 1] : []) {
      const eye = kit.node(parent, [s * o.gap / 2, o.eyeY, o.z])
      kit.sphere(1, white, eye, [0, 0, 0], [o.eyeW, o.eyeH, o.eyeW * 0.35], 16, false)
      const pupil = kit.node(eye, [0, 0, o.eyeW * 0.12])
      kit.sphere(1, black, pupil, [0, 0, 0], [o.eyeW * 0.55, o.eyeH * 0.6, o.eyeW * 0.2], 12, false)
      kit.sphere(1, shine, pupil, [o.eyeW * 0.12, o.eyeH * 0.15, o.eyeW * 0.1], [o.eyeW * 0.2, o.eyeW * 0.2, o.eyeW * 0.08], 8, false)
      this.eyes.push(eye)
      this.pupils.push(pupil)
      if (o.brows) {
        const brow = kit.node(eye, [0, o.eyeH * 0.68, 0])
        kit.roundBox(o.eyeW * 0.8, o.eyeW * 0.14, o.eyeW * 0.14, o.eyeW * 0.07, kit.mat(o.browColor ?? '#3b2a20', 0.6), brow)
        brow.rotation.z = 0
        this.brows.push(brow)
      }
    }
    if (o.cheeks) {
      const pink = kit.glow('#ff9fb2', 0.75)
      for (const s of [-1, 1]) kit.sphere(1, pink, parent, [s * (o.gap / 2 + o.eyeW * 0.35), o.eyeY - o.eyeH * 0.65, o.z - o.eyeW * 0.05], [o.eyeW * 0.5, o.eyeW * 0.3, o.eyeW * 0.15], 8, false)
    }
    const mp = o.mouthParent ?? parent
    const mz = o.mouthZ ?? o.z
    const dark = kit.mat('#5a1626', 0.5)
    const tongue = kit.mat('#ff6f86', 0.5)
    const w = o.mouthW
    const make = (e: Expr, build: (n: TransformNode) => void) => {
      if (w <= 0) return
      const n = kit.node(mp, [0, o.mouthY, mz])
      build(n)
      n.setEnabled(false)
      this.mouths.set(e, n)
    }
    make('smile', (n) => kit.tube(arc(w, w * 0.28), w * 0.06, dark, n))
    make('sad', (n) => kit.tube(arc(w * 0.75, -w * 0.18), w * 0.06, dark, n).position.set(0, -w * 0.1, 0))
    make('worried', (n) => kit.tube(arc(w * 0.6, -w * 0.08), w * 0.05, dark, n))
    make('grin', (n) => {
      const d = kit.disc(w * 0.5, dark, n, [0, 0, 0], 0.5)
      d.rotation.z = Math.PI
      const t = kit.disc(w * 0.28, tongue, n, [0, -w * 0.22, 0.01], 0.5)
      t.rotation.z = 0
      t.scaling.y = 0.6
    })
    make('wow', (n) => {
      const d = kit.disc(w * 0.2, dark, n, [0, -w * 0.05, 0])
      d.scaling.y = 1.3
    })
    make('yawn', (n) => {
      const d = kit.disc(w * 0.32, dark, n, [0, -w * 0.12, 0])
      d.scaling.y = 1.5
      kit.disc(w * 0.2, tongue, n, [0, -w * 0.3, 0.01]).scaling.y = 0.6
    })
    this.setExpr('smile')
  }

  setExpr(e: Expr) {
    this.expr = e
    for (const [k, n] of this.mouths) n.setEnabled(k === e)
  }

  update(dt: number) {
    this.blinkT -= dt
    if (this.blinkT <= 0) {
      this.blink = 0.16
      this.blinkT = 2.5 + Math.random() * 3.5
    }
    this.blink = Math.max(0, this.blink - dt)
    const b = this.blink > 0 ? 0.1 : 1
    const sy = Math.max(0.08, Math.min(this.open, 1.35) * b)
    const sx = this.open > 1 ? 1 + (this.open - 1) * 0.6 : 1
    for (const eye of this.eyes) eye.scaling.set(sx, sy, 1)
    for (const p of this.pupils) {
      p.position.x = this.lookX * 0.12
      p.position.y = this.lookY * this.eyeH * 0.2
    }
    this.brows.forEach((b, i) => {
      b.rotation.z = (i === 0 ? -1 : 1) * this.browTilt * 0.5
    })
  }
}

/** Lò xo co giãn khi nhân vật nảy lên, đáp xuống. */
export class Squash {
  v = 0
  x = 0
  kick(a: number) {
    this.v += a
  }
  update(dt: number) {
    const k = 120
    const c = 9
    this.v += (-k * this.x - c * this.v) * dt
    this.x += this.v * dt
    if (Math.abs(this.x) < 1e-4 && Math.abs(this.v) < 1e-3) {
      this.x = 0
      this.v = 0
    }
  }
  apply(n: TransformNode, amount = 1) {
    const s = Math.max(-0.4, Math.min(0.4, this.x * amount))
    n.scaling.set(1 + s * 0.5, 1 - s, 1 + s * 0.5)
  }
}

export const V = (x: number, y: number, z: number) => new Vector3(x, y, z)
