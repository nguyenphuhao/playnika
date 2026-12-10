// Nhân vật của truyện "Máy Bay Container giải cứu thành phố", vẽ bằng code theo kiểu đồ chơi (theo tranh của truyện):
//   - Máy Bay Container: xe container đỏ đầu bằng, mặt ở đầu xe (mắt to trên kính, đèn pha, miệng cười), thùng có gân
//     và hình hộp trắng, 6 bánh mỗi bên, hai cánh vuốt ra sau, 4 động cơ phản lực viền vàng lõi xanh phát sáng.
//     Cửa sau thùng mở ra, hạ cầu dốc.
//   - Xe Cảnh Sát: xe xanh dương, cửa trắng, đèn đỏ xanh trên nóc nhấp nháy, sao vàng trên cửa.
//   - Xe Tải Vận Chuyển: xe tải vàng, thùng hở phía sau, càng nâng phía trước để chở thùng đồ.
//   - Người: bà cụ, em bé đội mũ, chú bán hàng, hai người dân, tên trộm (mũ len đen, bịt mắt, áo sọc, bao tải).
//   - Đồ vật: gấu bông, xe đồ chơi, túi xách, bánh quy, giỏ trái cây, kẹo mút, bóng, thùng giấy.
// Mặt mọi nhân vật nhìn về phía +z của nút gốc.

import type { Material } from '@babylonjs/core/Materials/material'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { arc, Face, Kit, Squash } from './toonKit'

const TAU = Math.PI * 2

/** Phần chung của các xe: nút gốc (vị trí, hướng), thân nảy được, bánh xe quay theo tốc độ. */
export class Vehicle {
  readonly root: TransformNode
  /** Thân xe (co giãn khi nảy, nghiêng khi bay). */
  readonly body: TransformNode
  readonly face: Face
  protected wheels: TransformNode[] = []
  protected wheelR = 0.4
  private wheelA = 0
  readonly sq = new Squash()
  /** Tốc độ chạy (đơn vị/giây), để quay bánh. */
  speed = 0
  /** Nhấp nhô nhẹ khi đứng yên (thở). */
  idle = 1
  /** Độ cao nhảy thêm (do kịch bản đặt). */
  hop = 0
  protected time = Math.random() * 10

  constructor(kit: Kit, face: (body: TransformNode) => Face) {
    this.root = kit.node(null)
    this.body = kit.node(this.root)
    this.face = face(this.body)
  }

  protected addWheel(kit: Kit, parent: TransformNode, x: number, y: number, z: number, d: number, w: number, rim = '#d9dde6') {
    const n = kit.node(parent, [x, y, z])
    const tire = kit.cyl(d, w, kit.mat('#2a2d36', 0.8), n)
    tire.rotation.z = Math.PI / 2
    const hub = kit.cyl(d * 0.55, w + 0.02, kit.mat(rim, 0.3, 0.4), n)
    hub.rotation.z = Math.PI / 2
    const cap = kit.cyl(d * 0.2, w + 0.06, kit.mat('#8a90a0', 0.3, 0.5), n)
    cap.rotation.z = Math.PI / 2
    // Vạch trên mâm để thấy bánh quay.
    const spoke = kit.roundBox(w + 0.04, d * 0.5, d * 0.1, 0.02, kit.mat('#9aa1b2', 0.4), n)
    spoke.position.y = 0
    this.wheels.push(n)
    this.wheelR = d / 2
  }

  update(dt: number) {
    this.time += dt
    this.wheelA += (this.speed / this.wheelR) * dt
    for (const w of this.wheels) w.rotation.x = this.wheelA
    this.sq.update(dt)
    this.sq.apply(this.body, 0.6)
    this.body.position.y = this.hop + this.idle * 0.04 * Math.sin(this.time * 2.4)
    this.face.update(dt)
  }

  /** Đổi nét mặt (miệng ở cản trước, mỗi loại xe tự gắn). */
  setExpr(e: Parameters<Face['setExpr']>[0]) {
    void e
  }

  get pos() {
    return this.root.position
  }

  /** Đặt hướng đầu xe theo góc (radian, 0 = +z). */
  set heading(a: number) {
    this.root.rotation.y = a
  }
  get heading() {
    return this.root.rotation.y
  }
}

export class PoliceCar extends Vehicle {
  private red: StandardMaterial
  private blue: StandardMaterial
  /** Bật còi: đèn đỏ xanh nhấp nháy. */
  siren = false

  constructor(kit: Kit) {
    let bodyRef: TransformNode | null = null
    super(kit, (body) => {
      bodyRef = body
      const ws = kit.node(body, [0, 1.62, 0.78])
      ws.rotation.x = 0.42
      kit.roundBox(1.62, 0.78, 0.12, 0.08, kit.mat('#bfe6ff', 0.1), ws)
      return new Face(kit, ws, { eyeW: 0.58, eyeH: 0.62, gap: 0.68, eyeY: 0.02, mouthY: 0, mouthW: 0, z: 0.08, brows: true, browColor: '#173a7a' })
    })
    const body = bodyRef!
    const blueM = kit.mat('#2f6fe0', 0.35)
    const white = kit.mat('#f4f6fb', 0.35)
    kit.roundBox(2.1, 0.95, 4.1, 0.38, blueM, body, [0, 0.9, 0])
    kit.roundBox(2.14, 0.42, 1.9, 0.16, white, body, [0, 0.82, -0.2])
    kit.roundBox(1.8, 0.85, 2.0, 0.38, blueM, body, [0, 1.62, -0.35])
    kit.roundBox(1.84, 0.5, 1.4, 0.2, kit.mat('#bfe6ff', 0.1), body, [0, 1.68, -0.6])
    // Sao vàng trên cửa.
    const gold = kit.glow('#ffd54a')
    for (const s of [-1, 1]) {
      const star = kit.disc(0.22, gold, body, [s * 1.08, 0.86, -0.2])
      star.rotation.y = (s * Math.PI) / 2
    }
    // Đầu xe: lưới tản nhiệt, đèn pha, miệng ở cản trước.
    kit.roundBox(1.4, 0.32, 0.1, 0.08, kit.mat('#1f3f8a', 0.4), body, [0, 0.98, 2.05])
    for (const s of [-1, 1]) kit.disc(0.2, kit.glow('#fff6c2'), body, [s * 0.7, 1.02, 2.06]).rotation.y = Math.PI
    const mouth = kit.node(body, [0, 0.62, 2.08])
    this.mouthNode = mouth
    this.face2 = new Face(kit, mouth, { eyeW: 0, eyeH: 0.01, gap: 0, eyeY: 100, mouthY: 0, mouthW: 0.9, z: 0 })
    kit.roundBox(2.0, 0.22, 0.25, 0.1, kit.mat('#d7dbe5', 0.3, 0.3), body, [0, 0.52, 2.0])
    // Đèn trên nóc.
    this.red = kit.glowOwn('#ff3048')
    this.blue = kit.glowOwn('#3d7bff')
    kit.roundBox(1.2, 0.16, 0.4, 0.06, kit.mat('#e8eaf0', 0.4), body, [0, 2.1, -0.35])
    kit.roundBox(0.5, 0.24, 0.36, 0.1, this.red, body, [-0.32, 2.25, -0.35])
    kit.roundBox(0.5, 0.24, 0.36, 0.1, this.blue, body, [0.32, 2.25, -0.35])
    for (const [x, z] of [
      [-1, 1.35],
      [1, 1.35],
      [-1, -1.35],
      [1, -1.35],
    ])
      this.addWheel(kit, this.root, x * 1.0, 0.42, z, 0.84, 0.38)
  }

  /** Miệng xe (ở cản trước) tách khỏi mắt trên kính. */
  private mouthNode: TransformNode
  readonly face2: Face

  setExpr(e: Parameters<Face['setExpr']>[0]) {
    this.face2.setExpr(e)
  }

  update(dt: number) {
    super.update(dt)
    this.face2.update(dt)
    const on = this.siren ? Math.floor(this.time * 6) % 2 : -1
    this.red.emissiveColor = on === 0 ? new Color3(1, 0.25, 0.3) : new Color3(0.45, 0.1, 0.12)
    this.blue.emissiveColor = on === 1 ? new Color3(0.3, 0.55, 1) : new Color3(0.1, 0.18, 0.45)
    void this.mouthNode
  }
}

export class Truck extends Vehicle {
  readonly face2: Face
  /** Càng nâng phía trước (chở thùng đồ). */
  readonly fork: TransformNode
  /** Chỗ để đồ trên thùng xe (toạ độ theo nút gốc). */
  readonly bedSlots: Vector3[]
  readonly forkSlot: TransformNode

  constructor(kit: Kit) {
    let bodyRef: TransformNode | null = null
    super(kit, (body) => {
      bodyRef = body
      const ws = kit.node(body, [0, 2.15, 1.62])
      ws.rotation.x = 0.12
      kit.roundBox(1.9, 0.9, 0.12, 0.1, kit.mat('#c8ecff', 0.1), ws)
      return new Face(kit, ws, { eyeW: 0.66, eyeH: 0.72, gap: 0.8, eyeY: 0, mouthY: 0, mouthW: 0, z: 0.08, brows: true, browColor: '#7a5200' })
    })
    const body = bodyRef!
    const yellow = kit.mat('#ffc928', 0.35)
    const dark = kit.mat('#3a3d48', 0.6)
    // Cabin.
    kit.roundBox(2.3, 2.1, 2.0, 0.45, yellow, body, [0, 1.65, 0.75])
    kit.roundBox(2.34, 0.5, 1.4, 0.2, kit.mat('#c8ecff', 0.1), body, [0, 2.2, 0.5])
    // Đầu xe: lưới, đèn, cản.
    kit.roundBox(1.5, 0.38, 0.1, 0.08, kit.mat('#6b5a2a', 0.5), body, [0, 1.12, 1.76])
    for (const s of [-1, 1]) kit.disc(0.22, kit.glow('#fff6c2'), body, [s * 0.82, 1.18, 1.77]).rotation.y = Math.PI
    kit.roundBox(2.3, 0.26, 0.3, 0.1, kit.mat('#d7dbe5', 0.3, 0.3), body, [0, 0.62, 1.78])
    const mouth = kit.node(body, [0, 0.82, 1.8])
    this.face2 = new Face(kit, mouth, { eyeW: 0, eyeH: 0.01, gap: 0, eyeY: 100, mouthY: 0, mouthW: 1.0, z: 0 })
    // Khung gầm và thùng hở phía sau.
    kit.roundBox(2.0, 0.4, 5.6, 0.12, dark, body, [0, 0.62, -0.9])
    kit.roundBox(2.4, 0.2, 3.3, 0.06, kit.mat('#f0a818', 0.5), body, [0, 0.95, -2.05])
    for (const s of [-1, 1]) kit.roundBox(0.14, 0.6, 3.3, 0.05, kit.mat('#f0a818', 0.5), body, [s * 1.13, 1.3, -2.05])
    kit.roundBox(2.4, 0.6, 0.14, 0.05, kit.mat('#f0a818', 0.5), body, [0, 1.3, -3.65])
    this.bedSlots = [
      new Vector3(-0.5, 1.35, -1.2),
      new Vector3(0.5, 1.35, -1.2),
      new Vector3(-0.5, 1.35, -2.1),
      new Vector3(0.5, 1.35, -2.1),
      new Vector3(-0.5, 1.35, -3.0),
      new Vector3(0.5, 1.35, -3.0),
    ]
    // Càng nâng (như xe nâng trong tranh): hai thanh trước cản.
    this.fork = kit.node(body, [0, 0.7, 2.05])
    const steel = kit.mat('#596070', 0.4, 0.5)
    for (const s of [-1, 1]) {
      kit.roundBox(0.12, 1.6, 0.12, 0.04, steel, body, [s * 0.75, 1.4, 2.0])
      kit.roundBox(0.14, 0.08, 1.0, 0.03, steel, this.fork, [s * 0.4, 0, 0.5])
    }
    kit.roundBox(1.1, 0.5, 0.08, 0.03, steel, this.fork, [0, 0.25, 0.02])
    this.forkSlot = kit.node(this.fork, [0, 0.45, 0.55])
    for (const [x, z] of [
      [-1.05, 1.0],
      [1.05, 1.0],
      [-1.05, -1.8],
      [1.05, -1.8],
      [-1.05, -2.9],
      [1.05, -2.9],
    ])
      this.addWheel(kit, this.root, x, 0.5, z, 1.0, 0.42, '#f2f2f2')
  }

  setExpr(e: Parameters<Face['setExpr']>[0]) {
    this.face2.setExpr(e)
  }

  update(dt: number) {
    super.update(dt)
    this.face2.update(dt)
  }
}

export class PlaneContainer extends Vehicle {
  readonly face2: Face
  private fans: TransformNode[] = []
  private cores: StandardMaterial
  private flames: Mesh[] = []
  /** Độ mạnh động cơ (0…1): quạt quay, lõi sáng, lửa phụt sau. */
  engine = 0
  /** Đang bay: nhấp nhô kiểu lơ lửng thay vì thở. */
  flying = false
  /** Nghiêng thân theo hướng bay (radian). */
  bank = 0
  pitch = 0
  /** Cửa sau thùng (0 đóng, 1 mở) và cầu dốc. */
  door = 0
  private doors: TransformNode[] = []
  private ramp: TransformNode
  /** Chỗ để đồ trong thùng (toạ độ theo nút gốc). */
  readonly holdSlots: Vector3[]
  readonly rampFoot: Vector3

  constructor(kit: Kit) {
    let bodyRef: TransformNode | null = null
    super(kit, (body) => {
      bodyRef = body
      // Kính lớn ở đầu xe, mắt nằm trên kính như trong tranh.
      const ws = kit.node(body, [0, 2.75, 3.62])
      ws.rotation.x = 0.08
      kit.roundBox(2.5, 1.25, 0.12, 0.16, kit.mat('#2c3550', 0.15), ws)
      return new Face(kit, ws, { eyeW: 0.95, eyeH: 1.05, gap: 1.15, eyeY: 0.02, mouthY: 0, mouthW: 0, z: 0.09, brows: true, browColor: '#7a0d14' })
    })
    const body = bodyRef!
    const red = kit.mat('#e8262c', 0.32)
    const redDark = kit.mat('#b51419', 0.45)
    const gold = kit.mat('#ffb21e', 0.25, 0.6)
    const white = kit.mat('#ffffff', 0.4)
    // Đầu xe bằng (kiểu xe container), viền dưới, cản.
    kit.roundBox(3.0, 2.9, 1.9, 0.5, red, body, [0, 2.15, 2.7])
    kit.roundBox(2.6, 0.32, 0.1, 0.1, kit.mat('#7a0d14', 0.5), body, [0, 1.25, 3.66])
    for (const s of [-1, 1]) {
      kit.roundBox(0.55, 0.32, 0.1, 0.12, kit.glow('#fff1a8'), body, [s * 1.05, 1.62, 3.67])
      kit.roundBox(0.18, 0.18, 0.1, 0.08, kit.glow('#ffb300'), body, [s * 1.35, 2.0, 3.67])
    }
    kit.roundBox(3.0, 0.38, 0.4, 0.14, kit.mat('#d9dce4', 0.3, 0.4), body, [0, 0.98, 3.6])
    const mouth = kit.node(body, [0, 1.5, 3.7])
    this.face2 = new Face(kit, mouth, { eyeW: 0, eyeH: 0.01, gap: 0, eyeY: 100, mouthY: 0, mouthW: 1.25, z: 0 })
    // Thùng container dài, có gân dọc và hình hộp trắng.
    kit.roundBox(3.1, 3.0, 7.2, 0.18, red, body, [0, 2.2, -1.95])
    for (let i = 0; i < 15; i++) {
      const z = 1.3 - i * 0.46
      for (const s of [-1, 1]) kit.roundBox(0.1, 2.7, 0.14, 0.04, redDark, body, [s * 1.57, 2.2, z])
    }
    for (const s of [-1, 1]) {
      kit.roundBox(0.08, 0.16, 7.0, 0.05, redDark, body, [s * 1.57, 3.6, -1.95])
      const logo = kit.plane(1.3, 1.3, cubeLogo(kit), body, [s * 1.63, 2.25, -0.6])
      logo.rotation.y = (s * Math.PI) / 2
    }
    // Gầm: khung tối và 6 bánh mỗi bên.
    kit.roundBox(2.6, 0.45, 9.0, 0.14, kit.mat('#2e313b', 0.6), body, [0, 0.72, -1.0])
    for (let i = 0; i < 6; i++) {
      const z = 2.5 - i * 1.15 - (i > 0 ? 0.6 : 0)
      for (const s of [-1, 1]) this.addWheel(kit, this.root, s * 1.32, 0.48, z, 0.96, 0.42)
    }
    // Hai cánh vuốt ra sau, viền vàng.
    for (const s of [-1, 1]) {
      const wing = kit.node(body, [s * 1.5, 3.55, -0.6])
      wing.rotation.y = s * 0.32
      wing.rotation.z = s * 0.05
      kit.roundBox(5.2, 0.24, 1.9, 0.11, red, wing, [s * 2.5, 0, 0])
      kit.roundBox(5.0, 0.1, 0.22, 0.05, gold, wing, [s * 2.5, 0.03, 0.95])
      kit.roundBox(0.5, 0.3, 1.6, 0.12, kit.glow('#ffd36b'), wing, [s * 5.05, 0, -0.1])
    }
    // Đuôi.
    kit.roundBox(0.24, 1.5, 1.5, 0.1, red, body, [0, 4.3, -5.0]).rotation.x = -0.35
    for (const s of [-1, 1]) {
      const st = kit.roundBox(1.8, 0.16, 0.9, 0.07, red, body, [s * 1.2, 3.75, -5.2])
      st.rotation.y = s * 0.3
    }
    // Bốn động cơ phản lực: viền vàng, lõi xanh sáng, quạt quay.
    this.cores = kit.glowOwn('#7fe3ff')
    const engineAt: [number, number, number][] = [
      [-2.0, 3.95, 0.6],
      [2.0, 3.95, 0.6],
      [-4.6, 3.3, -1.0],
      [4.6, 3.3, -1.0],
    ]
    for (const [x, y, z] of engineAt) {
      const e = kit.node(body, [x, y, z])
      const shell = kit.cyl(1.25, 1.6, red, e, [0, 0, 0], 1.05)
      shell.rotation.x = Math.PI / 2
      const rim = kit.torus(1.15, 0.22, gold, e, [0, 0, 0.82])
      rim.rotation.x = Math.PI / 2
      kit.disc(0.5, this.cores, e, [0, 0, 0.84]).rotation.y = Math.PI
      const fan = kit.node(e, [0, 0, 0.8])
      for (let b = 0; b < 6; b++) {
        const blade = kit.roundBox(0.12, 0.42, 0.05, 0.02, kit.mat('#3b4150', 0.4, 0.5), fan, [0, 0.32, 0])
        const piv = kit.node(fan)
        blade.parent = piv
        piv.rotation.z = (b / 6) * TAU
      }
      this.fans.push(fan)
      const back = kit.cyl(0.7, 0.3, kit.mat('#444a58', 0.4, 0.6), e, [0, 0, -0.85])
      back.rotation.x = Math.PI / 2
      const flame = kit.cyl(0.55, 1.6, kit.glowOwn('#8fe9ff', 0.55), e, [0, 0, -1.8], 0.05)
      flame.rotation.x = -Math.PI / 2
      this.flames.push(flame)
    }
    // Cửa sau hai cánh và cầu dốc (giấu dưới sàn khi đóng).
    for (const s of [-1, 1]) {
      const hinge = kit.node(body, [s * 1.55, 2.2, -5.57])
      kit.roundBox(1.5, 2.9, 0.12, 0.06, redDark, hinge, [-s * 0.75, 0, 0])
      this.doors.push(hinge)
    }
    kit.roundBox(2.8, 2.6, 0.05, 0.02, kit.mat('#3a1416', 0.8), body, [0, 2.2, -5.5])
    this.ramp = kit.node(body, [0, 0.95, -5.5])
    kit.roundBox(1.8, 0.1, 2.6, 0.04, kit.mat('#b8bcc8', 0.35, 0.6), this.ramp, [0, 0, -1.3])
    this.holdSlots = [
      new Vector3(-0.6, 1.3, -1.0),
      new Vector3(0.6, 1.3, -1.0),
      new Vector3(-0.6, 1.3, -2.2),
      new Vector3(0.6, 1.3, -2.2),
      new Vector3(-0.6, 1.3, -3.4),
      new Vector3(0.6, 1.3, -3.4),
      new Vector3(0, 2.2, -2.0),
      new Vector3(0, 2.2, -3.2),
    ]
    this.rampFoot = new Vector3(0, 0, -8.2)
    void white
  }

  setExpr(e: Parameters<Face['setExpr']>[0]) {
    this.face2.setExpr(e)
  }

  update(dt: number) {
    if (this.flying) this.idle = 0
    super.update(dt)
    this.face2.update(dt)
    if (this.flying) this.body.position.y += 0.18 * Math.sin(this.time * 1.7)
    this.body.rotation.z = this.bank
    this.body.rotation.x = this.pitch
    for (const f of this.fans) f.rotation.z += dt * (2 + 30 * this.engine)
    const e = this.engine
    this.cores.emissiveColor = new Color3(0.25 + 0.4 * e, 0.6 + 0.35 * e, 0.8 + 0.2 * e)
    for (const fl of this.flames) {
      fl.setEnabled(e > 0.05)
      fl.scaling.y = 0.4 + e * (0.8 + 0.15 * Math.sin(this.time * 40))
      fl.position.z = -0.85 - 0.8 * fl.scaling.y
    }
    const d = Math.max(0, Math.min(1, this.door))
    this.doors.forEach((h, i) => (h.rotation.y = (i === 0 ? 1 : -1) * d * 1.9))
    this.ramp.setEnabled(d > 0.02)
    this.ramp.rotation.x = (1 - Math.max(0, d * 1.6 - 0.6)) * -1.45 + 0.32
  }
}

/** Hình hộp trắng (logo trên thùng container). */
function cubeLogo(kit: Kit): Material {
  return kit.canvasMat(
    128,
    128,
    (c) => {
      c.strokeStyle = '#ffffff'
      c.lineWidth = 9
      c.lineJoin = 'round'
      c.beginPath()
      c.moveTo(64, 14)
      c.lineTo(110, 38)
      c.lineTo(110, 90)
      c.lineTo(64, 114)
      c.lineTo(18, 90)
      c.lineTo(18, 38)
      c.closePath()
      c.moveTo(18, 38)
      c.lineTo(64, 62)
      c.lineTo(110, 38)
      c.moveTo(64, 62)
      c.lineTo(64, 114)
      c.stroke()
    },
    true,
  )
}

// ---------------------------------------------------------------- Người

export type PersonLook = {
  skin: string
  shirt: string
  pants: string
  hair: 'granny' | 'cap' | 'short' | 'pony' | 'beanie'
  hairColor: string
  scale: number
  skirt?: boolean
  apron?: string
  glasses?: boolean
  thief?: boolean
}

export class Person {
  readonly root: TransformNode
  private hips: TransformNode
  private torso: TransformNode
  readonly head: TransformNode
  readonly face: Face
  private arms: TransformNode[] = []
  private legs: TransformNode[] = []
  /** Bàn tay phải (để cầm đồ). */
  readonly hand: TransformNode
  readonly sq = new Squash()
  /** Tốc độ đi (đơn vị/giây) để vung tay chân. */
  speed = 0
  /** Các tư thế (0…1), trộn với nhau. */
  cheer = 0
  cry = 0
  surrender = 0
  bow = 0
  sit = 0
  point = 0
  hold = 0
  wave = 0
  hop = 0
  private phase = 0
  private time = Math.random() * 10
  private legLen: number

  constructor(kit: Kit, look: PersonLook) {
    const s = look.scale
    this.root = kit.node(null)
    const inner = kit.node(this.root)
    inner.scaling.setAll(s)
    this.legLen = 0.75
    this.hips = kit.node(inner, [0, this.legLen, 0])
    const shirtM = look.thief ? stripes(kit) : kit.mat(look.shirt, 0.6)
    const skinM = kit.mat(look.skin, 0.55)
    const pantsM = kit.mat(look.pants, 0.7)
    this.torso = kit.node(this.hips)
    kit.roundBox(0.78, 0.85, 0.5, 0.24, shirtM, this.torso, [0, 0.45, 0])
    if (look.skirt) kit.cyl(0.95, 0.5, pantsM, this.torso, [0, 0.05, 0], 0.7)
    if (look.apron) kit.roundBox(0.6, 0.75, 0.06, 0.05, kit.mat(look.apron, 0.6), this.torso, [0, 0.3, 0.27])
    // Đầu to.
    this.head = kit.node(this.torso, [0, 1.25, 0])
    kit.sphere(0.95, skinM, this.head, [0, 0, 0], [1, 0.96, 0.92], 18)
    kit.sphere(0.2, skinM, this.head, [0, -0.05, 0.45], [1, 0.85, 0.8], 10)
    for (const x of [-1, 1]) kit.sphere(0.2, skinM, this.head, [x * 0.47, 0, 0], [0.5, 1, 0.8], 8)
    this.face = new Face(kit, this.head, {
      eyeW: 0.22,
      eyeH: 0.26,
      gap: 0.3,
      eyeY: 0.08,
      mouthY: -0.22,
      mouthW: 0.24,
      z: 0.42,
      mouthZ: 0.43,
      brows: true,
      browColor: look.hair === 'granny' ? '#9a9a9a' : '#3b2a20',
      cheeks: true,
    })
    const hairM = kit.mat(look.hairColor, 0.7)
    if (look.hair === 'granny') {
      kit.sphere(1.0, hairM, this.head, [0, 0.1, -0.05], [1, 0.85, 1])
      kit.sphere(0.42, hairM, this.head, [0, 0.42, -0.32])
    } else if (look.hair === 'short' || look.hair === 'pony') {
      kit.sphere(1.0, hairM, this.head, [0, 0.12, -0.06], [1.0, 0.8, 0.98])
      if (look.hair === 'pony') kit.sphere(0.36, hairM, this.head, [0, 0.05, -0.55], [0.8, 1.3, 0.8])
    } else if (look.hair === 'cap') {
      kit.sphere(0.98, hairM, this.head, [0, 0.05, -0.08], [1, 0.75, 1])
      const capM = kit.mat('#2b6fe0', 0.5)
      kit.sphere(1.0, capM, this.head, [0, 0.22, -0.02], [1.02, 0.72, 1.02])
      kit.roundBox(0.72, 0.06, 0.45, 0.03, capM, this.head, [0, 0.27, 0.5]).rotation.x = -0.15
      kit.disc(0.11, kit.glow('#ffffff'), this.head, [0, 0.42, 0.4]).rotation.x = -0.8
    } else if (look.hair === 'beanie') {
      const bm = kit.mat('#23232b', 0.85)
      kit.sphere(1.0, bm, this.head, [0, 0.2, -0.02], [1.03, 0.82, 1.03])
      kit.torus(0.96, 0.16, bm, this.head, [0, 0.1, 0])
    }
    if (look.thief) {
      // Bịt mắt đen, mắt trắng nằm trên đó.
      const mask = kit.torus(0.92, 0.22, kit.mat('#121218', 0.6), this.head, [0, 0.08, 0])
      mask.scaling.set(1, 0.8, 1)
    }
    if (look.glasses) {
      const gm = kit.mat('#5a3d2b', 0.4)
      for (const x of [-1, 1]) {
        const r = kit.torus(0.27, 0.035, gm, this.head, [x * 0.15, 0.08, 0.46])
        r.rotation.x = Math.PI / 2
      }
    }
    // Tay (trục ở vai), chân (trục ở hông).
    for (const x of [-1, 1]) {
      const arm = kit.node(this.torso, [x * 0.45, 0.78, 0])
      kit.roundBox(0.22, 0.62, 0.22, 0.11, shirtM, arm, [0, -0.28, 0])
      const hand = kit.sphere(0.24, skinM, arm, [0, -0.62, 0])
      if (x === 1) this.handRef = hand
      this.arms.push(arm)
      const leg = kit.node(this.hips, [x * 0.2, 0, 0])
      kit.roundBox(0.26, 0.7, 0.26, 0.12, pantsM, leg, [0, -0.32, 0])
      kit.roundBox(0.3, 0.16, 0.42, 0.08, kit.mat('#3b2f2a', 0.6), leg, [0, -0.68, 0.06])
      this.legs.push(leg)
    }
    this.hand = this.handRef!
  }
  private handRef: TransformNode | null = null

  setExpr(e: Parameters<Face['setExpr']>[0]) {
    this.face.setExpr(e)
  }

  get pos() {
    return this.root.position
  }
  set heading(a: number) {
    this.root.rotation.y = a
  }
  get heading() {
    return this.root.rotation.y
  }

  update(dt: number) {
    this.time += dt
    this.sq.update(dt)
    this.sq.apply(this.hips, 0.5)
    const walk = Math.min(1, this.speed / 2.5)
    this.phase += dt * (3 + this.speed * 2.2)
    const sw = Math.sin(this.phase) * 0.9 * walk
    const bob = Math.abs(Math.cos(this.phase)) * 0.12 * walk
    const sitDrop = this.sit * 0.55
    this.hips.position.y = this.legLen + bob + this.hop - sitDrop + 0.02 * Math.sin(this.time * 2)
    this.torso.rotation.x = this.bow * 0.7 + walk * 0.15
    this.head.rotation.x = this.cry * 0.25 - this.bow * 0.2
    this.head.rotation.z = 0.05 * Math.sin(this.time * 1.3)
    // Chân: vung khi đi, gập ra trước khi ngồi.
    this.legs.forEach((l, i) => {
      const s = i === 0 ? 1 : -1
      l.rotation.x = s * sw * (1 - this.sit) - this.sit * 1.45
      l.rotation.z = s * this.sit * -0.15
    })
    // Tay: vung khi đi, giơ cao khi reo, che mặt khi khóc, giơ hai tay khi bị bắt, vẫy, chỉ tay, ôm đồ.
    this.arms.forEach((a, i) => {
      const s = i === 0 ? -1 : 1
      const wv = i === 1 ? this.wave : 0
      const pt = i === 1 ? this.point : 0
      let rx = -s * sw * 0.8
      let rz = s * 0.12
      const cheerZ = s * (2.5 + 0.25 * Math.sin(this.time * 9 + i))
      rz += (cheerZ - rz) * Math.max(this.cheer, this.surrender)
      rx += (-2.3 - rx) * this.cry
      rz += (-s * 0.55 - rz) * this.cry
      rx += (-1.2 - rx) * this.hold
      rz += (-s * 0.25 - rz) * this.hold
      rx += (-1.5 - rx) * pt
      rz += (s * 2.6 + 0.3 * Math.sin(this.time * 12) - rz) * wv
      rx += (-1.0 - rx) * this.sit * (1 - this.cry)
      a.rotation.x = rx
      a.rotation.z = rz
    })
    this.face.update(dt)
  }
}

/** Áo sọc đen trắng của tên trộm. */
function stripes(kit: Kit): Material {
  const m = kit.canvasMat(
    64,
    64,
    (c) => {
      c.fillStyle = '#f4f4f4'
      c.fillRect(0, 0, 64, 64)
      c.fillStyle = '#1c1c22'
      for (let y = 0; y < 64; y += 16) c.fillRect(0, y, 64, 8)
    },
    false,
  )
  return m
}

// ---------------------------------------------------------------- Đồ vật

export type ItemKind = 'teddy' | 'toycar' | 'bag' | 'cookies' | 'basket' | 'candy' | 'ball' | 'box'

export function makeItem(kit: Kit, kind: ItemKind): TransformNode {
  const n = kit.node(null)
  if (kind === 'teddy') {
    const fur = kit.mat('#c98a4b', 0.8)
    const light = kit.mat('#f1c99a', 0.8)
    kit.sphere(0.6, fur, n, [0, 0.3, 0], [1, 1.1, 0.9])
    kit.sphere(0.32, light, n, [0, 0.28, 0.2], [1, 1.1, 0.5])
    kit.sphere(0.48, fur, n, [0, 0.78, 0])
    for (const x of [-1, 1]) {
      kit.sphere(0.2, fur, n, [x * 0.2, 1.0, 0])
      kit.sphere(0.18, fur, n, [x * 0.32, 0.4, 0.08])
      kit.sphere(0.2, fur, n, [x * 0.18, 0.06, 0.12])
      kit.sphere(0.07, kit.mat('#1d1b2c', 0.2), n, [x * 0.09, 0.84, 0.22])
    }
    kit.sphere(0.18, light, n, [0, 0.72, 0.21], [1, 0.8, 0.6])
    kit.sphere(0.07, kit.mat('#1d1b2c', 0.2), n, [0, 0.75, 0.29])
    kit.torus(0.3, 0.07, kit.mat('#e8344a', 0.5), n, [0, 0.56, 0])
  } else if (kind === 'toycar') {
    kit.roundBox(0.5, 0.22, 0.85, 0.1, kit.mat('#e8262c', 0.3), n, [0, 0.2, 0])
    kit.roundBox(0.4, 0.2, 0.4, 0.1, kit.mat('#e8262c', 0.3), n, [0, 0.38, -0.05])
    kit.roundBox(0.42, 0.12, 0.3, 0.05, kit.mat('#bfe6ff', 0.1), n, [0, 0.4, 0.0])
    for (const [x, z] of [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ]) {
      const w = kit.cyl(0.18, 0.08, kit.mat('#2a2d36', 0.8), n, [x * 0.26, 0.1, z * 0.27])
      w.rotation.z = Math.PI / 2
    }
  } else if (kind === 'bag') {
    kit.roundBox(0.6, 0.45, 0.25, 0.1, kit.mat('#d94a8c', 0.4), n, [0, 0.25, 0])
    kit.roundBox(0.62, 0.12, 0.27, 0.05, kit.mat('#a8326a', 0.4), n, [0, 0.42, 0])
    kit.tube(arc(0.4, -0.25), 0.03, kit.mat('#a8326a', 0.4), n).position.y = 0.48
    kit.sphere(0.08, kit.mat('#ffd54a', 0.3, 0.6), n, [0, 0.36, 0.14])
  } else if (kind === 'cookies') {
    for (let i = 0; i < 4; i++) {
      const c = kit.cyl(0.42, 0.09, kit.mat('#d79a52', 0.8), n, [0, 0.05 + i * 0.1, 0])
      c.rotation.y = i
      for (let k = 0; k < 3; k++) kit.sphere(0.06, kit.mat('#5a3420', 0.7), n, [Math.cos(k * 2 + i) * 0.12, 0.1 + i * 0.1, Math.sin(k * 2 + i) * 0.12], undefined, 6, false)
    }
  } else if (kind === 'basket') {
    kit.cyl(0.75, 0.35, kit.mat('#b07a3c', 0.85), n, [0, 0.18, 0], 0.9)
    const fruits = ['#e8262c', '#ffb21e', '#7bc043', '#e8262c', '#ffd54a', '#8e44ad']
    fruits.forEach((f, i) => kit.sphere(0.24, kit.mat(f, 0.4), n, [Math.cos(i * 1.1) * 0.22, 0.42 + (i % 2) * 0.08, Math.sin(i * 1.1) * 0.22]))
    kit.tube(arc(0.7, -0.45), 0.03, kit.mat('#8a5a28', 0.8), n).position.y = 0.38
  } else if (kind === 'candy') {
    kit.cyl(0.05, 0.6, kit.mat('#ffffff', 0.5), n, [0, 0.3, 0])
    kit.cyl(0.42, 0.1, kit.mat('#ff5fa2', 0.3), n, [0, 0.7, 0]).rotation.x = Math.PI / 2
    kit.torus(0.26, 0.06, kit.mat('#ffffff', 0.3), n, [0, 0.7, 0.05]).rotation.x = Math.PI / 2
  } else if (kind === 'ball') {
    kit.sphere(0.5, kit.mat('#ffffff', 0.4), n, [0, 0.25, 0])
    for (const [x, y, z] of [
      [0, 0.25, 0.24],
      [0.2, 0.4, 0.08],
      [-0.2, 0.38, 0.06],
      [0, 0.02, 0.1],
    ])
      kit.sphere(0.14, kit.mat('#1d1b2c', 0.4), n, [x, y, z], [1, 1, 0.5], 8, false)
  } else {
    kit.roundBox(0.7, 0.55, 0.7, 0.04, kit.mat('#c9955a', 0.85), n, [0, 0.28, 0])
    kit.roundBox(0.72, 0.08, 0.16, 0.02, kit.mat('#e7c48f', 0.8), n, [0, 0.56, 0])
  }
  return n
}

// ---------------------------------------------------------------- Biểu tượng nổi (không có chữ)

export type IconKind = 'alert' | 'heart' | 'tear' | 'star' | 'signal' | 'warn' | 'sweat' | 'note' | 'arrow' | 'sad'

/** Biểu tượng vẽ bằng canvas, luôn quay về phía camera. */
export function iconMaterial(kit: Kit, kind: IconKind): Material {
  return kit.canvasMat(128, 128, (c) => {
    c.lineJoin = 'round'
    c.lineCap = 'round'
    const outline = (fill: string) => {
      c.fillStyle = fill
      c.strokeStyle = '#ffffff'
      c.lineWidth = 8
      c.stroke()
      c.fill()
    }
    if (kind === 'alert') {
      c.beginPath()
      c.roundRect(48, 8, 32, 78, 16)
      outline('#ff2e3d')
      c.beginPath()
      c.arc(64, 108, 14, 0, TAU)
      outline('#ff2e3d')
    } else if (kind === 'heart') {
      c.beginPath()
      c.moveTo(64, 112)
      c.bezierCurveTo(4, 70, 14, 12, 64, 38)
      c.bezierCurveTo(114, 12, 124, 70, 64, 112)
      outline('#ff4f7b')
    } else if (kind === 'tear' || kind === 'sweat') {
      c.beginPath()
      c.moveTo(64, 10)
      c.bezierCurveTo(30, 60, 26, 80, 34, 96)
      c.arc(64, 90, 32, Math.PI * 0.9, Math.PI * 0.1, true)
      c.bezierCurveTo(102, 80, 98, 60, 64, 10)
      outline(kind === 'tear' ? '#49a7ff' : '#9fdcff')
    } else if (kind === 'star') {
      c.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const r = i % 2 ? 24 : 56
        c.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r)
      }
      c.closePath()
      outline('#ffd23f')
    } else if (kind === 'signal') {
      c.strokeStyle = '#ffffff'
      c.lineWidth = 18
      for (const r of [20, 46, 72]) {
        c.beginPath()
        c.arc(64, 110, r, -Math.PI * 0.8, -Math.PI * 0.2)
        c.stroke()
      }
      c.strokeStyle = '#2ee6ff'
      c.lineWidth = 10
      for (const r of [20, 46, 72]) {
        c.beginPath()
        c.arc(64, 110, r, -Math.PI * 0.8, -Math.PI * 0.2)
        c.stroke()
      }
    } else if (kind === 'warn') {
      c.beginPath()
      c.moveTo(64, 10)
      c.lineTo(122, 112)
      c.lineTo(6, 112)
      c.closePath()
      outline('#ffcf1f')
      c.fillStyle = '#2a2a2a'
      c.beginPath()
      c.roundRect(56, 42, 16, 40, 8)
      c.fill()
      c.beginPath()
      c.arc(64, 96, 9, 0, TAU)
      c.fill()
    } else if (kind === 'note') {
      c.beginPath()
      c.ellipse(44, 96, 22, 16, -0.4, 0, TAU)
      outline('#ffffff')
      c.fillStyle = '#ffffff'
      c.fillRect(58, 18, 10, 80)
      c.fillRect(58, 18, 44, 12)
    } else if (kind === 'arrow') {
      c.beginPath()
      c.moveTo(14, 50)
      c.lineTo(70, 50)
      c.lineTo(70, 22)
      c.lineTo(118, 64)
      c.lineTo(70, 106)
      c.lineTo(70, 78)
      c.lineTo(14, 78)
      c.closePath()
      outline('#38d16a')
    } else if (kind === 'sad') {
      c.beginPath()
      c.arc(64, 64, 54, 0, TAU)
      outline('#8fb7ff')
    }
  })
}
