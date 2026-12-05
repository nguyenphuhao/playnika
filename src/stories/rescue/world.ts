// Cảnh nền của truyện "Máy Bay Container giải cứu thành phố": một thế giới liền mạch, camera cắt giữa các nơi.
//   x hướng đông, z hướng bắc, y lên trời. Đường lớn chạy dọc z = 0 từ trạm cứu hộ (tây) qua phố, chợ, đồng quê,
//   cây cầu qua sông (x = 150) tới nhà kho (đông). Ngọn núi có chú gấu bông bị kẹt ở phía bắc.
// Kiểu hoạt hình (AGENTS.md): trời chuyển màu, mây tròn, đồi màu phẳng; nhà Kenney City Kit Suburban, cây Quaternius
// (CC0, đã có trong public/assets/), phần còn lại vẽ bằng code. Trời đổi màu theo giờ: ngày → hoàng hôn → tối.

import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import type { AssetContainer } from '@babylonjs/core/assetContainer'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder'
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import type { Scene } from '@babylonjs/core/scene'
import { Kit } from './toonKit'

const BASE = import.meta.env.BASE_URL
const SUBURB = `${BASE}assets/demo-playcanvas/suburban`
const TREES = `${BASE}assets/quaternius`

export const STATION = new Vector3(-58, 0, -20)
export const STALL = new Vector3(10, 0, 7.5)
export const RIVER_X = 150
export const WAREHOUSE = new Vector3(242, 0, 20)
export const PEAK = new Vector3(190, 38, 100)

/** Độ cao mặt cầu (đường hơi gồ lên khi qua sông). */
export function roadY(x: number): number {
  const d = Math.abs(x - RIVER_X)
  return d < 14 ? 1.3 * Math.cos((d / 14) * (Math.PI / 2)) ** 2 : 0
}

type Tod = { top: string; mid: string; low: string; hemi: number; sun: number; sunColor: string; ground: string }
const TODS: Tod[] = [
  { top: '#3fa6ff', mid: '#8fd0ff', low: '#e6f7ff', hemi: 0.75, sun: 2.1, sunColor: '#fff3dc', ground: '#8fb06b' },
  { top: '#4a5fb8', mid: '#f08a74', low: '#ffd29a', hemi: 0.55, sun: 1.3, sunColor: '#ffb27a', ground: '#7c6a7a' },
  { top: '#0f1a4a', mid: '#2c3f86', low: '#6a74b8', hemi: 0.42, sun: 0.45, sunColor: '#9fb4ff', ground: '#3a4466' },
]

function mix(a: string, b: string, k: number): Color3 {
  return Color3.Lerp(Color3.FromHexString(a), Color3.FromHexString(b), k)
}

export type World = {
  /** 0 = ban ngày, 1 = hoàng hôn, 2 = tối. */
  setTime: (k: number) => void
  update: (dt: number, time: number) => void
  /** Đèn báo động trên nóc trạm (bật nhấp nháy đỏ). */
  alarm: (on: boolean) => void
  /** Cửa cuốn nhà kho (0 đóng … 1 mở). */
  warehouseDoor: (k: number) => void
  ready: Promise<void>
}

export function buildWorld(kit: Kit, scene: Scene, hemi: HemisphericLight, sun: DirectionalLight, onAsset: () => void): World {
  const flat = (hex: string) => kit.mat(hex, 0.92)
  const firstMesh = scene.meshes.length

  // ---------- Trời: vòm chuyển màu, mặt trời, mây tròn ----------
  const skyTex = new DynamicTexture('sky', { width: 4, height: 256 }, scene, false)
  const skyMat = new StandardMaterial('skyM', scene)
  skyMat.disableLighting = true
  skyMat.emissiveTexture = skyTex
  skyMat.diffuseColor = Color3.Black()
  skyMat.specularColor = Color3.Black()
  skyMat.backFaceCulling = false
  skyMat.fogEnabled = false
  const dome = CreateSphere('dome', { diameter: 1600, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene)
  dome.material = skyMat
  dome.infiniteDistance = true
  dome.isPickable = false

  const sunDisc = kit.sphere(30, kit.glowOwn('#fff1a8'), null, [0, 0, 0], undefined, 16, false)
  ;(sunDisc.material as StandardMaterial).fogEnabled = false
  sunDisc.infiniteDistance = true

  const cloudMat = new StandardMaterial('cloud', scene)
  cloudMat.diffuseColor = Color3.White()
  cloudMat.emissiveColor = new Color3(0.8, 0.85, 0.92)
  cloudMat.specularColor = Color3.Black()
  const clouds: TransformNode[] = []
  const puff = Mesh.MergeMeshes(
    [
      [0, 0, 0, 7],
      [5, 1.5, 0.5, 8],
      [10.5, 0, 0, 6],
      [4.5, -1, 2, 7],
      [-4, -1, 0.5, 5],
    ].map(([x, y, z, d]) => {
      const s = CreateSphere('pf', { diameter: d, segments: 10 }, scene)
      s.position.set(x, y, z)
      return s
    }),
    true,
  )!
  puff.material = cloudMat
  puff.scaling.y = 0.75
  puff.setEnabled(false)
  for (let i = 0; i < 26; i++) {
    const c = puff.createInstance(`cl${i}`)
    const s = 1 + ((i * 37) % 10) / 6
    c.scaling.set(s, s * 0.75, s)
    c.position.set(-140 + ((i * 53) % 460), 42 + ((i * 17) % 34), -120 + ((i * 71) % 300))
    clouds.push(c)
  }

  // ---------- Mặt đất, đường, vỉa hè ----------
  const ground = CreateGround('ground', { width: 1400, height: 1400 }, scene)
  const groundMat = flat('#7ccf5b')
  ground.material = groundMat
  ground.receiveShadows = true

  const roadMat = flat('#5c6474')
  const walkMat = flat('#efe3cc')
  const lineMat = kit.glow('#ffffff')
  const yellowLine = kit.glow('#ffd54a')
  const strip = (x0: number, x1: number, z: number, w: number, mat: StandardMaterial | ReturnType<typeof flat>, y = 0.02) => {
    const m = CreateGround(kit.id('st'), { width: x1 - x0, height: w }, scene)
    m.position.set((x0 + x1) / 2, y, z)
    m.material = mat
    m.receiveShadows = true
    return m
  }
  // Đường (trừ đoạn cầu, cầu vẽ riêng cho gồ lên).
  strip(-90, RIVER_X - 14, 0, 8, roadMat)
  strip(RIVER_X + 14, 275, 0, 8, roadMat)
  for (let x = -86; x < 272; x += 5) if (Math.abs(x - RIVER_X) > 15) strip(x, x + 2.4, 0, 0.25, yellowLine, 0.03)
  for (const z of [-3.7, 3.7]) {
    strip(-90, RIVER_X - 14, z, 0.18, lineMat, 0.03)
    strip(RIVER_X + 14, 275, z, 0.18, lineMat, 0.03)
  }
  // Vỉa hè ở phố.
  strip(-90, 62, 5.6, 3.2, walkMat, 0.06)
  strip(-90, 62, -5.6, 3.2, walkMat, 0.06)
  // Sân trạm cứu hộ và bãi trước nhà kho.
  strip(STATION.x - 18, STATION.x + 18, -11, 14, flat('#cfd6e3'), 0.04)
  strip(WAREHOUSE.x - 22, WAREHOUSE.x + 22, 8, 12, flat('#c9c0ae'), 0.04)

  // ---------- Trạm cứu hộ ----------
  let alarmMat: StandardMaterial
  let flagRef: Mesh | null = null
  {
    const p = STATION
    const st = kit.node(null, [p.x, 0, p.z])
    kit.roundBox(30, 9, 9, 0.6, kit.mat('#f4f6fb', 0.6), st, [0, 4.5, 0])
    kit.roundBox(31, 1.2, 10, 0.4, kit.mat('#2f6fe0', 0.5), st, [0, 9.4, 0])
    for (const x of [-9, 0, 9]) {
      kit.roundBox(7, 6, 0.2, 0.2, kit.mat('#3a4560', 0.6), st, [x, 3.2, 4.55])
      for (let k = 0; k < 5; k++) kit.roundBox(6.8, 0.12, 0.25, 0.05, kit.mat('#56627f', 0.6), st, [x, 1 + k * 1.1, 4.62])
    }
    kit.roundBox(4, 4, 0.3, 0.3, kit.mat('#e8262c', 0.4), st, [0, 12, 0])
    const badge = kit.plane(3.4, 3.4, kit.canvasMat(128, 128, (c) => {
      c.fillStyle = '#ffffff'
      c.beginPath()
      c.arc(64, 64, 58, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#ffc928'
      c.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const r = i % 2 ? 20 : 46
        c.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r)
      }
      c.fill()
    }), st, [0, 12, 0.2])
    badge.rotation.y = Math.PI
    // Đèn báo động trên nóc.
    alarmMat = kit.glowOwn('#5a1010')
    kit.cyl(1.2, 1.0, alarmMat, st, [12, 10.6, 0])
    kit.cyl(1.6, 0.3, kit.mat('#888', 0.5), st, [12, 10.0, 0])
    kit.cyl(0.25, 6, kit.mat('#d9dce4', 0.5), st, [-13, 12.5, 0])
    flagRef = kit.roundBox(2.4, 1.4, 0.1, 0.05, kit.mat('#2f6fe0', 0.5), st, [-11.7, 14.6, 0])
  }

  // ---------- Phố: nhà Kenney hai bên đường, nhà cao tầng phía sau ----------
  const towerColors = ['#ffd2a6', '#bfe3ff', '#ffc4d6', '#d9c9ff', '#c6f0c2', '#fff1a8']
  const windows = (hex: string) =>
    kit.canvasMat(
      128,
      256,
      (c) => {
        c.fillStyle = hex
        c.fillRect(0, 0, 128, 256)
        c.fillStyle = '#7fb8e8'
        for (let y = 12; y < 250; y += 30) for (let x = 12; x < 120; x += 30) c.fillRect(x, y, 18, 20)
      },
      true,
    )
  const winMats = towerColors.map(windows)
  let ti = 0
  for (const side of [-1, 1]) {
    for (let x = -95; x <= 70; x += 13) {
      const h = 18 + ((ti * 29) % 26)
      const w = 9 + (ti % 3) * 2
      const z = side * (34 + (ti % 2) * 8)
      const n = kit.node(null, [x, 0, z])
      const c = towerColors[ti % towerColors.length]
      kit.roundBox(w, h, 9, 0.8, kit.mat(c, 0.7), n, [0, h / 2, 0])
      const face = kit.plane(w - 1.4, h - 2, winMats[ti % winMats.length], n, [0, h / 2, -side * 4.55])
      face.rotation.y = side > 0 ? 0 : Math.PI
      kit.roundBox(w + 0.6, 0.8, 9.6, 0.3, kit.mat('#ffffff', 0.6), n, [0, h, 0])
      ti++
    }
  }
  // Chợ: quầy có mái sọc đỏ trắng, bàn bày đồ.
  {
    const s = kit.node(null, [STALL.x, 0, STALL.z])
    s.rotation.y = Math.PI
    kit.roundBox(5, 1.1, 1.6, 0.15, kit.mat('#c98a4b', 0.8), s, [0, 0.55, 0])
    kit.roundBox(5.2, 0.12, 1.8, 0.05, kit.mat('#f4e2c4', 0.8), s, [0, 1.15, 0])
    for (const x of [-2.4, 2.4]) for (const z of [-0.8, 1.2]) kit.cyl(0.14, 3.4, kit.mat('#ffffff', 0.5), s, [x, 1.7, z])
    const awn = kit.plane(5.6, 2.8, kit.canvasMat(128, 64, (c) => {
      for (let i = 0; i < 8; i++) {
        c.fillStyle = i % 2 ? '#ffffff' : '#ef3b4a'
        c.fillRect(i * 16, 0, 16, 64)
      }
    }, true), s, [0, 3.35, 0.2])
    awn.rotation.x = -Math.PI / 2 + 0.35
    for (let i = 0; i < 7; i++) {
      const sc = kit.sphere(0.8, kit.mat(i % 2 ? '#ffffff' : '#ef3b4a', 0.6), s, [-2.4 + i * 0.8, 2.85, 1.45], [1, 0.6, 0.3], 8, false)
      void sc
    }
  }

  // ---------- Đồng quê: núi, đồi, ruộng, sông, cầu ----------
  const mountain = (x: number, z: number, h: number, r: number, color: string, snow = true) => {
    const n = kit.node(null, [x, 0, z])
    const body = CreateCylinder(kit.id('mt'), { diameterTop: r * 0.12, diameterBottom: r * 2, height: h, tessellation: 22 }, scene)
    body.parent = n
    body.position.y = h / 2
    body.material = flat(color)
    if (snow) {
      const cap = CreateCylinder(kit.id('sn'), { diameterTop: 0.01, diameterBottom: r * 0.62, height: h * 0.3, tessellation: 22 }, scene)
      cap.parent = n
      cap.position.y = h * 0.85 + 0.2
      cap.material = flat('#ffffff')
      const top = kit.sphere(r * 0.12 + 0.5, flat('#ffffff'), n, [0, h + 0.1, 0], [1, 0.5, 1], 10, false)
      void top
    }
    return n
  }
  mountain(PEAK.x, PEAK.z, PEAK.y, 26, '#5fae74')
  const mts: [number, number, number, number, string][] = [
    [110, 90, 30, 24, '#6db37a'],
    [150, 120, 44, 30, '#86a9d6'],
    [240, 110, 34, 26, '#6db37a'],
    [80, 130, 40, 30, '#93b4dd'],
    [280, 150, 50, 36, '#93b4dd'],
    [-40, 160, 46, 40, '#a5c0e4'],
    [30, -170, 40, 40, '#a5c0e4'],
    [200, -150, 36, 34, '#a5c0e4'],
  ]
  for (const [x, z, h, r, c] of mts) mountain(x, z, h, r, c, h > 32)
  const hill = (x: number, z: number, w: number, h: number, c: string) => kit.sphere(1, flat(c), null, [x, 0, z], [w, h, w * 0.8], 18, false)
  for (const [x, z, w, h, c] of [
    [90, 40, 40, 9, '#6fc457'],
    [130, 55, 46, 12, '#8fd462'],
    [200, 55, 50, 10, '#6fc457'],
    [100, -45, 46, 10, '#8fd462'],
    [210, -50, 56, 12, '#6fc457'],
    [-20, 70, 60, 14, '#8fd462'],
    [40, 75, 50, 10, '#6fc457'],
  ] as [number, number, number, number, string][])
    hill(x, z, w, h, c)
  // Ruộng sọc.
  const fieldMat = (a: string, b: string) =>
    kit.canvasMat(64, 64, (c) => {
      for (let i = 0; i < 8; i++) {
        c.fillStyle = i % 2 ? a : b
        c.fillRect(0, i * 8, 64, 8)
      }
    }, true)
  const fm = [fieldMat('#f2d35b', '#e6c443'), fieldMat('#a6e37a', '#8fd462'), fieldMat('#ffd98f', '#f4c56b')]
  let fi = 0
  for (const [x0, x1, z0, z1] of [
    [70, 110, 7, 26],
    [112, 138, 7, 22],
    [165, 200, 7, 24],
    [70, 100, -26, -7],
    [104, 138, -22, -7],
    [165, 215, -26, -7],
  ]) {
    const f = CreateGround(kit.id('fd'), { width: x1 - x0, height: z1 - z0 }, scene)
    f.position.set((x0 + x1) / 2, 0.03, (z0 + z1) / 2)
    f.rotation.y = fi % 2 ? 0 : Math.PI / 2 > 0 ? 0 : 0
    f.material = fm[fi % fm.length]
    f.receiveShadows = true
    fi++
  }
  // Sông (uốn nhẹ) và bờ cát.
  {
    const water = kit.glowOwn('#49b6f5')
    water.emissiveColor = Color3.FromHexString('#3fa7ec')
    const sand = flat('#f1dca4')
    for (let z = -400; z < 400; z += 20) {
      const xoff = Math.sin(z / 60) * 6 * Math.min(1, Math.abs(z) / 40)
      const seg = CreateGround(kit.id('rv'), { width: 16, height: 21 }, scene)
      seg.position.set(RIVER_X + xoff, 0.05, z + 10)
      seg.material = water
      const bank = CreateGround(kit.id('bk'), { width: 21, height: 21 }, scene)
      bank.position.set(RIVER_X + xoff, 0.035, z + 10)
      bank.material = sand
    }
  }
  // Cầu: mặt cầu gồ lên, lan can trắng, vòm đỏ.
  {
    const deckMat = roadMat
    for (let x = RIVER_X - 14; x < RIVER_X + 14; x += 1) {
      const y0 = roadY(x)
      const y1 = roadY(x + 1)
      const d = kit.roundBox(1.05, 0.5, 8.6, 0.05, deckMat, null, [x + 0.5, (y0 + y1) / 2 - 0.2, 0])
      d.rotation.z = Math.atan2(y1 - y0, 1)
      d.receiveShadows = true
    }
    for (const z of [-4.6, 4.6]) {
      const pts: Vector3[] = []
      for (let x = RIVER_X - 14; x <= RIVER_X + 14; x += 1) pts.push(new Vector3(x, roadY(x) + 1.1, z))
      kit.tube(pts, 0.18, kit.mat('#ffffff', 0.5), null)
      for (let x = RIVER_X - 13; x <= RIVER_X + 13; x += 2) kit.cyl(0.14, 1.1, kit.mat('#ffffff', 0.5), null, [x, roadY(x) + 0.55, z])
      const archPts: Vector3[] = []
      for (let k = 0; k <= 24; k++) {
        const u = k / 24
        archPts.push(new Vector3(RIVER_X - 13 + 26 * u, roadY(RIVER_X - 13 + 26 * u) + 1.2 + 4.5 * Math.sin(Math.PI * u), z))
      }
      kit.tube(archPts, 0.32, kit.mat('#ef3b4a', 0.4), null)
      for (let k = 2; k < 24; k += 3) {
        const p = archPts[k]
        kit.cyl(0.1, p.y - roadY(p.x) - 1.1, kit.mat('#ef3b4a', 0.4), null, [p.x, (p.y + roadY(p.x) + 1.1) / 2, z])
      }
    }
  }

  // ---------- Nhà kho ----------
  let doorNode: TransformNode
  {
    const w = kit.node(null, [WAREHOUSE.x, 0, WAREHOUSE.z])
    kit.roundBox(22, 8, 13, 0.3, kit.mat('#8ea3bf', 0.7), w, [0, 4, 0])
    const roof = CreateCylinder(kit.id('rf'), { diameter: 13.6, height: 22.6, tessellation: 24, arc: 0.5, enclose: true }, scene)
    roof.parent = w
    roof.rotation.z = Math.PI / 2
    roof.rotation.x = Math.PI / 2
    roof.position.y = 8
    roof.scaling.set(1, 1, 0.55)
    roof.material = kit.mat('#6f86a6', 0.6)
    for (let k = -5; k <= 5; k++) kit.roundBox(0.18, 7.6, 0.2, 0.05, kit.mat('#7b90ad', 0.7), w, [k * 2, 4, -6.55])
    kit.roundBox(8.4, 6.4, 0.4, 0.2, kit.mat('#555f70', 0.6), w, [0, 3.2, -6.4])
    kit.roundBox(7.6, 6, 0.1, 0.1, kit.mat('#1e2230', 0.9), w, [0, 3, -6.55])
    doorNode = kit.node(w, [0, 6, -6.7])
    for (let k = 0; k < 10; k++) kit.roundBox(7.6, 0.55, 0.12, 0.05, kit.mat('#b7c2d3', 0.5, 0.3), doorNode, [0, -0.3 - k * 0.6, 0])
    // Thùng hàng bên ngoài.
    for (const [x, z, s] of [
      [-8, -8, 1.2],
      [-9.3, -8.2, 1],
      [-8.6, -8, 0.9],
      [8, -8.5, 1.3],
    ]) kit.roundBox(s, s, s, 0.05, kit.mat('#c9955a', 0.85), w, [x, s / 2 + (x === -8.6 ? 1.1 : 0), z])
  }

  // ---------- Cây ----------
  const treeSpots: [number, number, number][] = []
  for (let i = 0; i < 60; i++) {
    const x = -95 + ((i * 97) % 360)
    const z = (i % 2 ? 1 : -1) * (9 + ((i * 31) % 40))
    if (Math.abs(x - RIVER_X) < 14) continue
    if (x < 62 && Math.abs(z) < 30) continue // phố
    if (Math.abs(x - WAREHOUSE.x) < 16 && z > -2 && z < 32) continue
    if (Math.abs(x - STATION.x) < 22 && z < 0 && z > -30) continue
    treeSpots.push([x, z, 5 + ((i * 13) % 5)])
  }
  // Cây trong phố, trên vỉa hè.
  for (let x = -80; x < 60; x += 12) for (const z of [-7.4, 7.4]) if (Math.abs(x - STALL.x) > 6 && Math.abs(x - STATION.x) > 18) treeSpots.push([x + 3, z, 4.5])
  // Bãi cỏ phía nam chợ (không có nhà): vài cây xa.
  for (const x of [-2, 8, 18, 28]) treeSpots.push([x, -24, 6])

  // Vật đứng yên: cố định ma trận vị trí để mỗi khung hình đỡ phải tính lại (iPad).
  const moving = new Set<unknown>([dome, sunDisc, puff, flagRef, ...clouds, ...doorNode.getChildMeshes()])
  for (const m of scene.meshes.slice(firstMesh)) {
    if (moving.has(m)) continue
    m.freezeWorldMatrix()
    m.isPickable = false
  }

  const ready = (async () => {
    const load = async (url: string): Promise<AssetContainer | null> => {
      try {
        const c = await LoadAssetContainerAsync(url, scene, { pluginExtension: '.glb' })
        onAsset()
        return c
      } catch (e) {
        console.warn('Rescue: không tải được', url, e)
        onAsset()
        return null
      }
    }
    const place = (c: AssetContainer | null, x: number, z: number, h: number, ry: number) => {
      if (!c) return
      const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: false })
      const root = inst.rootNodes[0] as TransformNode
      const holder = new TransformNode(kit.id('ast'), scene)
      root.parent = holder
      const { min, max } = (root as Mesh).getHierarchyBoundingVectors(true)
      const s = h / Math.max(0.01, max.y - min.y)
      root.position.subtractInPlace(new Vector3((min.x + max.x) / 2, min.y, (min.z + max.z) / 2))
      holder.scaling.setAll(s)
      holder.position.set(x, 0, z)
      holder.rotation.y = ry
      for (const m of root.getChildMeshes()) {
        m.isPickable = false
        if (m instanceof Mesh) m.receiveShadows = true
        m.computeWorldMatrix(true)
        m.freezeWorldMatrix()
      }
    }
    const houses = await Promise.all(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => load(`${SUBURB}/building-type-${k}.glb`)))
    const trees = await Promise.all(['tree1', 'tree2', 'tree3', 'tree4'].map((k) => load(`${TREES}/${k}.glb`)))
    let hi = 0
    for (const side of [-1, 1]) {
      for (let x = -86; x <= 56; x += 10) {
        // Chừa chỗ cho quầy chợ và chỗ camera đứng (trạm cứu hộ, phía nam chợ).
        if (side > 0 && Math.abs(x - STALL.x) < 7) continue
        if (Math.abs(x - STATION.x) < 22) continue
        if (side < 0 && x > -8 && x < 30) continue
        place(houses[hi % houses.length], x, side * 16, 7 + (hi % 3), side > 0 ? Math.PI : 0)
        hi++
      }
    }
    treeSpots.forEach(([x, z, h], i) => place(trees[i % trees.length], x, z, h, i * 1.3))
  })()

  // ---------- Giờ trong ngày ----------
  let lastTime = -1
  const setTime = (k: number) => {
    k = Math.max(0, Math.min(2, k))
    if (Math.abs(k - lastTime) < 0.01) return
    lastTime = k
    const i = Math.min(1, Math.floor(k))
    const f = k - i
    const a = TODS[i]
    const b = TODS[i + 1]
    const top = mix(a.top, b.top, f)
    const mid = mix(a.mid, b.mid, f)
    const low = mix(a.low, b.low, f)
    const c = skyTex.getContext() as CanvasRenderingContext2D
    const g = c.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, top.toHexString())
    g.addColorStop(0.38, top.toHexString())
    g.addColorStop(0.5, mid.toHexString())
    g.addColorStop(0.56, low.toHexString())
    g.addColorStop(1, low.toHexString())
    c.fillStyle = g
    c.fillRect(0, 0, 4, 256)
    skyTex.update()
    scene.fogColor = low
    hemi.intensity = a.hemi + (b.hemi - a.hemi) * f
    hemi.groundColor = mix(a.ground, b.ground, f)
    sun.intensity = a.sun + (b.sun - a.sun) * f
    sun.diffuse = mix(a.sunColor, b.sunColor, f)
    cloudMat.emissiveColor = mix('#cdd8e8', k < 1 ? '#f7b9a8' : '#4a578f', Math.min(1, k < 1 ? k : k - 1 + 0.0001) * (k < 1 ? 1 : 1))
    if (k >= 1) cloudMat.emissiveColor = mix('#f7b9a8', '#4a578f', k - 1)
    const sm = sunDisc.material as StandardMaterial
    sm.emissiveColor = mix('#fff1a8', k < 1 ? '#ffb070' : '#e8eeff', k < 1 ? k : 1)
    // Mặt trời hạ dần về phía tây, buổi tối thành mặt trăng.
    const elev = k < 1 ? 0.6 - 0.5 * k : 0.55
    const dir = new Vector3(k < 1 ? -0.6 : 0.4, elev, 0.75).normalize()
    sunDisc.position.copyFrom(dir.scale(700))
    sunDisc.scaling.setAll(k < 1 ? 1 : 0.7)
    groundMat.albedoColor = mix('#7ccf5b', '#7ccf5b', 0).toLinearSpace()
  }
  setTime(0)

  let alarmOn = false
  return {
    setTime,
    update: (dt, time) => {
      for (const [i, c] of clouds.entries()) {
        c.position.x += dt * (0.6 + (i % 3) * 0.25)
        if (c.position.x > 340) c.position.x -= 480
      }
      if (flagRef) flagRef.rotation.y = 0.25 * Math.sin(time * 3)
      alarmMat.emissiveColor = alarmOn && Math.floor(time * 5) % 2 === 0 ? new Color3(1, 0.15, 0.15) : new Color3(0.35, 0.06, 0.06)
    },
    alarm: (on) => {
      alarmOn = on
    },
    warehouseDoor: (k) => {
      doorNode.scaling.y = 1 - 0.85 * Math.max(0, Math.min(1, k))
    },
    ready,
  }
}
