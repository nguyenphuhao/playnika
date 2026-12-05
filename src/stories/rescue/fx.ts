// Hiệu ứng nổi trong truyện (không có chữ): biểu tượng (!, tim, nước mắt, sao, sóng điện thoại, cảnh báo, mũi tên),
// vòng sóng ra-đa, bụi tung, pháo giấy. Tất cả xoá khi sang cảnh mới.

import type { Material } from '@babylonjs/core/Materials/material'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { iconMaterial, type IconKind } from './characters'
import type { Kit } from './toonKit'

type Live = { mesh: Mesh; age: number; dur: number; step: (u: number, dt: number) => void }

export class Fx {
  private kit: Kit
  private live: Live[] = []
  private iconMats = new Map<IconKind, Material>()
  private confettiMats: Material[]

  constructor(kit: Kit) {
    this.kit = kit
    this.confettiMats = ['#ff4f7b', '#ffd23f', '#49a7ff', '#5fd36b', '#b67cff', '#ff9f43'].map((c) => kit.glow(c))
  }

  private iconMat(kind: IconKind) {
    let m = this.iconMats.get(kind)
    if (!m) {
      m = iconMaterial(this.kit, kind)
      this.iconMats.set(kind, m)
    }
    return m
  }

  private add(mesh: Mesh, dur: number, step: Live['step']) {
    mesh.isPickable = false
    this.live.push({ mesh, age: 0, dur, step })
    step(0, 0)
  }

  /** Biểu tượng nảy lên ở vị trí `at()` (đi theo nhân vật), rồi nhỏ dần. */
  icon(kind: IconKind, at: () => Vector3, dur = 1.8, size = 1.3) {
    const m = CreatePlane(this.kit.id('ic'), { size: 1 }, this.kit.scene)
    m.material = this.iconMat(kind)
    m.billboardMode = Mesh.BILLBOARDMODE_ALL
    m.renderingGroupId = 1
    this.add(m, dur, (u) => {
      const p = at()
      m.position.set(p.x, p.y + u * 0.4, p.z)
      const pop = u < 0.12 ? elastic(u / 0.12) : u > 0.85 ? 1 - (u - 0.85) / 0.15 : 1
      const wob = 1 + 0.06 * Math.sin(u * dur * 12)
      m.scaling.setAll(Math.max(0.001, size * pop * wob))
    })
  }

  /** Vài trái tim (hoặc sao) bay lên từ một điểm. */
  float(kind: IconKind, at: Vector3, n = 4, size = 0.7) {
    for (let i = 0; i < n; i++) {
      const m = CreatePlane(this.kit.id('fl'), { size: 1 }, this.kit.scene)
      m.material = this.iconMat(kind)
      m.billboardMode = Mesh.BILLBOARDMODE_ALL
      m.renderingGroupId = 1
      const dx = (Math.random() - 0.5) * 1.6
      const dz = (Math.random() - 0.5) * 1.0
      const delay = i * 0.12
      const dur = 1.6 + delay
      this.add(m, dur, (u) => {
        const k = Math.max(0, (u * dur - delay) / (dur - delay))
        m.position.set(at.x + dx * k + 0.15 * Math.sin(k * 9 + i), at.y + k * 2.4, at.z + dz * k)
        const s = k <= 0 ? 0.001 : (k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1) * size
        m.scaling.setAll(Math.max(0.001, s))
      })
    }
  }

  /** Nước mắt rơi từ mắt. */
  tear(at: Vector3, side: number) {
    const m = CreatePlane(this.kit.id('te'), { size: 1 }, this.kit.scene)
    m.material = this.iconMat('tear')
    m.billboardMode = Mesh.BILLBOARDMODE_ALL
    m.renderingGroupId = 1
    this.add(m, 0.8, (u) => {
      m.position.set(at.x + side * u * 0.5, at.y + 0.2 * u - 1.6 * u * u, at.z)
      m.scaling.setAll(0.28 * (u < 0.1 ? u / 0.1 : 1))
    })
  }

  /** Vòng sóng lan ra (ra-đa, điện thoại). `flat`: nằm ngang; không thì đứng, quay về camera. */
  ring(center: () => Vector3, maxD: number, dur: number, hex: string, flat = true, thick = 0.25) {
    const mat = this.kit.glowOwn(hex, 0.8) as StandardMaterial
    const m = CreateTorus(this.kit.id('rg'), { diameter: 1, thickness: thick, tessellation: 40 }, this.kit.scene)
    m.material = mat
    if (!flat) m.billboardMode = Mesh.BILLBOARDMODE_ALL
    this.add(m, dur, (u) => {
      m.position.copyFrom(center())
      if (!flat) m.rotation.x = Math.PI / 2
      const d = 0.5 + maxD * u
      m.scaling.set(d, flat ? 1 : 1, d)
      mat.alpha = 0.85 * (1 - u)
    })
  }

  /** Bụi tung (bánh xe phanh, máy bay đáp, người chạy). */
  puff(at: Vector3, n = 6, spread = 1.5) {
    const mat = this.kit.glowOwn('#f4efe6', 0.8) as StandardMaterial
    mat.emissiveColor = new Color3(0.92, 0.9, 0.86)
    for (let i = 0; i < n; i++) {
      const m = CreateSphere(this.kit.id('pu'), { diameter: 1, segments: 8 }, this.kit.scene)
      m.material = mat
      const a = (i / n) * Math.PI * 2 + Math.random()
      const dx = Math.cos(a) * spread
      const dz = Math.sin(a) * spread
      this.add(m, 0.9, (u) => {
        m.position.set(at.x + dx * u, at.y + 0.3 + u * 0.8, at.z + dz * u)
        m.scaling.setAll(0.4 + u * 1.2)
        mat.alpha = 0.8 * (1 - u)
      })
    }
  }

  /** Pháo giấy rơi quanh một điểm. */
  confetti(at: Vector3, n = 70, w = 14) {
    for (let i = 0; i < n; i++) {
      const m = CreatePlane(this.kit.id('cf'), { width: 0.25, height: 0.4, sideOrientation: Mesh.DOUBLESIDE }, this.kit.scene)
      m.material = this.confettiMats[i % this.confettiMats.length]
      const x = at.x + (Math.random() - 0.5) * w
      const z = at.z + (Math.random() - 0.5) * w * 0.6
      const y0 = at.y + 5 + Math.random() * 5
      const spin = 4 + Math.random() * 8
      const dur = 3 + Math.random() * 2
      this.add(m, dur, (u, dt) => {
        const t = u * dur
        m.position.set(x + 0.4 * Math.sin(t * 3 + i), y0 - t * 2.4, z + 0.3 * Math.cos(t * 2 + i))
        m.rotation.x += dt * spin
        m.rotation.y += dt * spin * 0.7
      })
    }
  }

  update(dt: number) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const l = this.live[i]
      l.age += dt
      const u = Math.min(1, l.age / l.dur)
      l.step(u, dt)
      if (u >= 1) {
        l.mesh.dispose()
        this.live.splice(i, 1)
      }
    }
  }

  clear() {
    for (const l of this.live) l.mesh.dispose()
    this.live = []
  }
}

/** Nảy quá một chút rồi về (easeOutBack). */
function elastic(u: number) {
  const v = u - 1
  return 1 + 2.7 * v * v * v + 1.7 * v * v
}

export const vec = (x: number, y: number, z: number) => new Vector3(x, y, z)
