// Các bối cảnh của phim "Ông già Noel đi thu ước mơ". Mỗi bối cảnh là một THREE.Scene riêng (trời, đèn, sương riêng);
// phim chỉ vẽ bối cảnh của cảnh đang chiếu. Nhân vật (NoelScene.ts) được chuyển qua lại giữa các bối cảnh.
// Cảnh vật đứng yên được gộp theo vật liệu (bake) để máy yếu vẽ ít lần hơn.

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { at, buildWishStar } from './characters'
import { canvasTex, cone, cyl, glass, glow, halo, haloTex, lowSphere, mat, part, rbox, rng, sphere, star5, tube, type V3 } from './kit'
import {
  addAurora, addMoon, addNightLights, addSky, basketBoat, cabin, cloud, conveyor, DAWN, fireplace, giftMachine, hill, mountain, NIGHT, palm, pine, seaHouse,
  snowGround, stiltHouse, terraces, tubeHouse, workshop, type Sky,
} from './world'

export type SetKey = 'north' | 'inside' | 'flight' | 'city' | 'bedroom' | 'sea' | 'mountain' | 'snow'
export type BedroomVariant = 'city' | 'sea' | 'mountain' | 'snow'

export type NoelSet = {
  scene: THREE.Scene
  marks: Record<string, THREE.Object3D>
  /** 0 = đêm, 1 = bình minh (chỉ bối cảnh ngoài trời). */
  setDawn: (k: number) => void
  /** Chuyển động nền (tuyết rơi, mây trôi, lửa, kim đồng hồ) theo thời gian phim. */
  tick: (t: number) => void
  variant?: (v: BedroomVariant) => void
}

// ---------------------------------------------------------------- Tiện ích

function mark(parent: THREE.Object3D, marks: Record<string, THREE.Object3D>, name: string, pos: V3) {
  const o = new THREE.Object3D()
  o.position.set(...pos)
  parent.add(o)
  marks[name] = o
  return o
}

/** Gộp các khối đứng yên, không trong suốt, cùng vật liệu thành một khối. Trả về các hình mới tạo (để huỷ sau). */
export function bake(root: THREE.Object3D, made: THREE.BufferGeometry[]) {
  root.updateMatrixWorld(true)
  const inv = root.matrixWorld.clone().invert()
  const buckets = new Map<string, { m: THREE.Material; cast: boolean; geos: THREE.BufferGeometry[] }>()
  const removed: THREE.Mesh[] = []
  const tmp = new THREE.Matrix4()
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material)) return
    const m = mesh.material as THREE.Material
    if (m.transparent || !((m as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as THREE.MeshBasicMaterial).isMeshBasicMaterial)) return
    const src = mesh.geometry
    if (!src.attributes.normal || !src.attributes.uv) return
    const g = src.index ? src.toNonIndexed() : src.clone()
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k)
    g.clearGroups()
    g.applyMatrix4(tmp.multiplyMatrices(inv, mesh.matrixWorld))
    const key = `${m.uuid}|${mesh.castShadow}`
    let b = buckets.get(key)
    if (!b) {
      b = { m, cast: mesh.castShadow, geos: [] }
      buckets.set(key, b)
    }
    b.geos.push(g)
    removed.push(mesh)
  })
  for (const mesh of removed) mesh.removeFromParent()
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.geos, false)
    for (const g of b.geos) g.dispose()
    if (!merged) continue
    made.push(merged)
    const mesh = new THREE.Mesh(merged, b.m)
    mesh.castShadow = b.cast
    mesh.receiveShadow = true
    root.add(mesh)
  }
}

/** Tuyết rơi: hai lớp điểm chồng nhau trượt xuống theo thời gian. */
function snowfall(scene: THREE.Scene, n: number, box: V3, center: V3 = [0, 0, 0], size = 0.1) {
  const r = rng(11)
  const pos: number[] = []
  for (let i = 0; i < n; i++) pos.push(center[0] + (r() - 0.5) * box[0], center[1] + r() * box[1], center[2] + (r() - 0.5) * box[2])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const m = new THREE.PointsMaterial({ color: '#ffffff', size, map: haloTex(), transparent: true, depthWrite: false, opacity: 0.95 })
  const a = new THREE.Points(g, m)
  const b = new THREE.Points(g, m)
  scene.add(a, b)
  return (t: number) => {
    const y = -((t * 0.7) % box[1])
    a.position.set(Math.sin(t * 0.3) * 0.4, y, 0)
    b.position.set(Math.sin(t * 0.3 + 1) * 0.4, y + box[1], 0)
  }
}

type OutdoorOpts = { stars?: number; fog: [string, number, number]; sunDir: V3; intensity: number; shadow: number; center?: V3; moon?: [V3, number]; dawnSun?: V3; dawnFog?: string }

/** Trời, ánh trăng, sương, mặt trăng; trả về hàm chuyển đêm → bình minh. */
function outdoor(scene: THREE.Scene, sky: Sky, o: OutdoorOpts) {
  const skyH = addSky(scene, sky, o.stars ?? 600)
  const { hemi, sun } = addNightLights(scene, o.sunDir, o.intensity, o.shadow)
  const c = new THREE.Vector3(...(o.center ?? [0, 0, 0]))
  sun.target.position.copy(c)
  sun.position.copy(c).addScaledVector(new THREE.Vector3(...o.sunDir).normalize(), 30)
  scene.fog = new THREE.Fog(o.fog[0], o.fog[1], o.fog[2])
  const moon = o.moon ? addMoon(scene, o.moon[0], o.moon[1]) : null
  const sunDisc = new THREE.Group()
  const sp = o.dawnSun ?? [140, 25, -300]
  sunDisc.add(part(sphere(), glow('#fff0c0', 1, false, false), sp, 22, undefined, false))
  sunDisc.add(halo('#ffc98a', 220, 0.7).translateX(sp[0]).translateY(sp[1]).translateZ(sp[2]))
  sunDisc.visible = false
  scene.add(sunDisc)
  const night = {
    top: new THREE.Color(sky.top), mid: new THREE.Color(sky.mid), bottom: new THREE.Color(sky.bottom),
    hs: hemi.color.clone(), hg: hemi.groundColor.clone(), hi: hemi.intensity, sc: sun.color.clone(), si: sun.intensity, fog: new THREE.Color(o.fog[0]),
  }
  const dawn = {
    top: new THREE.Color(DAWN.top), mid: new THREE.Color(DAWN.mid), bottom: new THREE.Color(DAWN.bottom),
    hs: new THREE.Color('#ffe3d0'), hg: new THREE.Color('#8a7a9a'), hi: 2.0, sc: new THREE.Color('#ffd2a0'), si: 2.7, fog: new THREE.Color(o.dawnFog ?? '#f2c4b8'),
  }
  const fog = scene.fog as THREE.Fog
  return (k: number) => {
    skyH.uniforms.top.value.copy(night.top).lerp(dawn.top, k)
    skyH.uniforms.mid.value.copy(night.mid).lerp(dawn.mid, k)
    skyH.uniforms.bottom.value.copy(night.bottom).lerp(dawn.bottom, k)
    hemi.color.copy(night.hs).lerp(dawn.hs, k)
    hemi.groundColor.copy(night.hg).lerp(dawn.hg, k)
    hemi.intensity = night.hi + (dawn.hi - night.hi) * k
    sun.color.copy(night.sc).lerp(dawn.sc, k)
    sun.intensity = night.si + (dawn.si - night.si) * k
    fog.color.copy(night.fog).lerp(dawn.fog, k)
    skyH.stars.visible = k < 0.5
    if (moon) moon.visible = k < 0.5
    sunDisc.visible = k >= 0.5
  }
}

const noop = () => {}

// ---------------------------------------------------------------- Đồ vật trong nhà

function armchair(): THREE.Group {
  const g = new THREE.Group()
  const red = mat('#b23a48', 0.85)
  const wood = mat('#6d4c41', 0.7)
  g.add(part(rbox(1.3, 0.45, 1.0, 0.16), red, [0, 0.42, 0]))
  g.add(part(rbox(1.3, 1.2, 0.3, 0.16), red, [0, 1.0, -0.42], 1, [-0.1, 0, 0]))
  for (const sx of [-1, 1]) g.add(part(rbox(0.26, 0.4, 1.0, 0.12), red, [sx * 0.62, 0.78, 0.02]))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(part(cyl(8), wood, [sx * 0.52, 0.1, sz * 0.38], [0.06, 0.2, 0.06]))
  g.add(part(rbox(0.9, 0.12, 0.8, 0.06), mat('#d9c9a3', 0.9), [0, 0.68, 0.06]))
  return g
}

function wallClock(marks: Record<string, THREE.Object3D>): THREE.Group {
  const g = new THREE.Group()
  g.add(part(cyl(32), mat('#6d4c41', 0.6), [0, 0, 0], [0.55, 0.12, 0.55], [Math.PI / 2, 0, 0]))
  g.add(part(cyl(32), mat('#fff8e1', 0.6), [0, 0, 0.065], [0.46, 0.02, 0.46], [Math.PI / 2, 0, 0]))
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    g.add(part(sphere(), mat('#3e2723'), [Math.sin(a) * 0.38, Math.cos(a) * 0.38, 0.08], 0.025))
  }
  const hour = new THREE.Group()
  hour.position.z = 0.09
  hour.add(part(rbox(0.04, 0.22, 0.02, 0.01), mat('#3e2723'), [0, 0.1, 0]))
  const min = new THREE.Group()
  min.position.z = 0.1
  min.add(part(rbox(0.03, 0.34, 0.02, 0.01), mat('#c62828'), [0, 0.16, 0]))
  g.add(hour, min)
  marks.clockHour = hour
  marks.clockMin = min
  // Quả lắc.
  const pend = new THREE.Group()
  pend.position.y = -0.4
  pend.add(part(rbox(0.03, 0.6, 0.02, 0.01), metal(), [0, -0.3, 0]))
  pend.add(part(cyl(20), metal(), [0, -0.62, 0], [0.1, 0.03, 0.1], [Math.PI / 2, 0, 0]))
  g.add(pend)
  marks.pendulum = pend
  return g
}

function metal() {
  return mat('#ffc531', 0.35)
}

/** Ảnh bé vẽ tặng Ông Noel (vẽ bằng canvas): Ông Noel, cây thông, mặt trời, trái tim. */
export function drawingMaterial() {
  return canvasTex('kid-drawing', 256, 192, (c) => {
    c.fillStyle = '#fffdf5'
    c.fillRect(0, 0, 256, 192)
    c.lineWidth = 6
    c.lineCap = 'round'
    // Mặt trời.
    c.fillStyle = '#ffd54f'
    c.beginPath()
    c.arc(215, 40, 22, 0, Math.PI * 2)
    c.fill()
    c.strokeStyle = '#ffb300'
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      c.beginPath()
      c.moveTo(215 + Math.cos(a) * 28, 40 + Math.sin(a) * 28)
      c.lineTo(215 + Math.cos(a) * 38, 40 + Math.sin(a) * 38)
      c.stroke()
    }
    // Cây thông.
    c.fillStyle = '#43a047'
    c.beginPath()
    c.moveTo(40, 40)
    c.lineTo(10, 150)
    c.lineTo(70, 150)
    c.closePath()
    c.fill()
    // Ông Noel: thân đỏ, mặt, râu trắng, mũ.
    c.fillStyle = '#e53935'
    c.beginPath()
    c.ellipse(130, 135, 42, 40, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#ffd3b8'
    c.beginPath()
    c.arc(130, 75, 24, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.arc(130, 92, 20, 0, Math.PI)
    c.fill()
    c.fillStyle = '#e53935'
    c.beginPath()
    c.moveTo(106, 62)
    c.lineTo(154, 62)
    c.lineTo(140, 30)
    c.closePath()
    c.fill()
    c.fillStyle = '#1d1d26'
    c.beginPath()
    c.arc(122, 74, 3, 0, Math.PI * 2)
    c.arc(138, 74, 3, 0, Math.PI * 2)
    c.fill()
    // Trái tim.
    c.fillStyle = '#ff5d8f'
    c.beginPath()
    c.moveTo(200, 160)
    c.bezierCurveTo(170, 135, 185, 110, 200, 125)
    c.bezierCurveTo(215, 110, 230, 135, 200, 160)
    c.fill()
  })
}

/** Khung tranh (trống) treo tường. */
function frame(): THREE.Group {
  const g = new THREE.Group()
  g.add(part(rbox(1.0, 0.8, 0.06, 0.02), mat('#8d6e63', 0.6), [0, 0, 0]))
  g.add(part(rbox(0.86, 0.66, 0.07, 0.01), mat('#f4ead7', 0.9), [0, 0, 0.005]))
  return g
}

// ---------------------------------------------------------------- Bối cảnh

export function buildSets(made: THREE.BufferGeometry[]): Record<SetKey, NoelSet> {
  return {
    north: buildNorth(made),
    inside: buildInside(made),
    flight: buildFlight(),
    city: buildCity(made),
    bedroom: buildBedroom(made),
    sea: buildSea(made),
    mountain: buildMountain(made),
    snow: buildSnow(made),
  }
}

/** Cảnh 1, 3, 12: xưởng của Ông Noel dưới cực quang. Xưởng ở gốc toạ độ, cửa hướng +z. */
function buildNorth(made: THREE.BufferGeometry[]): NoelSet {
  const scene = new THREE.Scene()
  const marks: Record<string, THREE.Object3D> = {}
  const setDawn = outdoor(scene, NIGHT, { stars: 800, fog: ['#34548f', 30, 170], sunDir: [-0.6, 1, 0.5], intensity: 1.8, shadow: 22, center: [2, 0, 4], moon: [[220, 200, -500], 16] })
  addAurora(scene, [-40, 90, -380], 520)
  snowGround(scene)
  const stat = new THREE.Group()
  scene.add(stat)
  stat.add(at(workshop(), [0, 0, 0], -0.25))
  const hs: [number, number, number, number][] = [[-14, -20, 12, 0.45], [12, -24, 14, 0.5], [-30, -40, 18, 0.5], [26, -45, 20, 0.45], [0, -55, 22, 0.4]]
  hs.forEach(([x, z, r, s], i) => stat.add(hill(i % 2 ? '#dfe8fa' : '#e9f0ff', [x, 0, z], r, s)))
  const r = rng(9)
  for (let i = 0; i < 22; i++) {
    const a = r() * Math.PI * 2
    const d = 7 + r() * 22
    const x = Math.cos(a) * d
    const z = Math.sin(a) * d - 6
    if (z > -3 && Math.abs(x) < 10) continue
    stat.add(at(pine(2.5 + r() * 3, i === 3, i), [x, 0, z]))
  }
  stat.add(at(pine(4.2, true, 31), [5.2, 0, 0.6]))
  for (const [x, z] of [[-18, 10], [20, 12], [-24, 2], [26, -2]]) stat.add(at(pine(3.5, false, x), [x, 0, z]))
  stat.add(part(rbox(1.6, 0.05, 8, 0.02), mat('#cdd9ee', 0.9), [0.5, 0.03, 5.5], 1, [0, -0.25, 0], false))
  bake(stat, made)
  // Ước mơ mới bay lên ở xa (cảnh kết).
  const dreams = new THREE.Group()
  const rd = rng(21)
  const items: { o: THREE.Object3D; x: number; z: number; ph: number }[] = []
  for (let i = 0; i < 16; i++) {
    const o = buildWishStar(0.7 + rd() * 0.5)
    const x = -40 + rd() * 80
    const z = -25 - rd() * 40
    dreams.add(o)
    items.push({ o, x, z, ph: rd() })
  }
  dreams.visible = false
  scene.add(dreams)
  marks.dreams = dreams
  const fall = snowfall(scene, 900, [40, 14, 30])
  return {
    scene,
    marks,
    setDawn,
    tick: (t) => {
      fall(t)
      if (dreams.visible)
        for (const it of items) {
          const u = (t * 0.06 + it.ph) % 1
          it.o.position.set(it.x + Math.sin(t + it.ph * 6) * 1.5, 1 + u * 28, it.z)
          it.o.scale.setScalar(Math.sin(u * Math.PI) + 0.01)
        }
    },
  }
}

/** Trong xưởng: lò sưởi, ghế bành, đồng hồ, cửa sổ, cây thông, cỗ máy làm quà, băng chuyền. Phòng 16×12. */
function buildInside(made: THREE.BufferGeometry[]): NoelSet {
  const scene = new THREE.Scene()
  const marks: Record<string, THREE.Object3D> = {}
  scene.background = new THREE.Color('#1c2a44')
  scene.add(new THREE.HemisphereLight('#ffe9c9', '#5a4030', 1.5))
  const key = new THREE.DirectionalLight('#fff3dd', 1.8)
  key.position.set(-4, 12, 8)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  const sc = key.shadow.camera
  sc.left = sc.bottom = -10
  sc.right = sc.top = 10
  key.shadow.bias = -0.0005
  scene.add(key, key.target)
  const fire = new THREE.PointLight('#ff9a3c', 18, 12)
  fire.position.set(-5, 1.2, -4.6)
  scene.add(fire)

  const stat = new THREE.Group()
  scene.add(stat)
  // Sàn gỗ, tường giấy dán.
  const floor = canvasTex('floor', 256, 256, (c) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#c58b5a' : '#d39a66'
      c.fillRect(0, i * 32, 256, 32)
      c.fillStyle = '#a8703f'
      c.fillRect(0, i * 32 + 31, 256, 1)
    }
  }, [4, 4])
  const wall = canvasTex('wallpaper', 128, 128, (c) => {
    c.fillStyle = '#2f6f5a'
    c.fillRect(0, 0, 128, 128)
    c.fillStyle = '#3b8a70'
    for (let i = 0; i < 4; i++) c.fillRect(i * 32 + 12, 0, 8, 128)
  }, [6, 2])
  stat.add(part(rbox(16, 0.2, 12, 0.02), floor, [0, -0.1, 0], 1, undefined, false))
  stat.add(part(rbox(16, 6, 0.2, 0.02), wall, [0, 3, -6], 1, undefined, false))
  for (const sx of [-1, 1]) stat.add(part(rbox(0.2, 6, 12, 0.02), wall, [sx * 8, 3, 0], 1, undefined, false))
  stat.add(part(rbox(16, 0.3, 0.3, 0.05), mat('#6d4c41'), [0, 0.15, -5.85]))
  // Lò sưởi, thảm, đệm của tuần lộc.
  stat.add(at(fireplace(), [-5, 0, -5.6]))
  stat.add(part(cyl(32), mat('#c62828', 0.95), [-4.2, 0.01, -3.2], [2.2, 0.02, 1.5], undefined, false))
  stat.add(part(cyl(24), mat('#7e57c2', 0.95), [-6.5, 0.08, -2.6], [0.8, 0.16, 0.7]))
  stat.add(part(cyl(24), mat('#26a69a', 0.95), [-6.3, 0.08, -1.0], [0.8, 0.16, 0.7]))
  mark(scene, marks, 'deer1', [-6.5, 0.05, -2.6])
  mark(scene, marks, 'deer2', [-6.3, 0.05, -1.0])
  mark(scene, marks, 'mantel', [-5.6, 1.72, -5.45])
  // Ghế bành.
  const chair = at(armchair(), [-3.0, 0, -3.3], 0.45)
  stat.add(chair)
  mark(chair, marks, 'seat', [0, 0.18, 0.05])
  // Đồng hồ, khung tranh, dây cờ, cây thông.
  const clock = at(wallClock(marks), [-1.3, 4.0, -5.82])
  scene.add(clock)
  const fr = at(frame(), [-3.4, 3.2, -5.86])
  stat.add(fr)
  mark(fr, marks, 'frame', [0, 0, 0.05])
  for (let i = 0; i < 13; i++)
    stat.add(part(cyl(3), mat(['#e53935', '#43a047', '#ffd54f'][i % 3]), [-6 + i * 1.0, 5.2 - Math.sin((i / 12) * Math.PI) * 0.5, -5.8], [0.22, 0.04, 0.22], [Math.PI / 2, 0, Math.PI]))
  stat.add(at(pine(3.6, true, 17, false), [6.6, 0, -4.6]))
  // Cửa sổ nhìn ra trời đêm: ánh ước mơ bay lên phía xa.
  const win = new THREE.Group()
  win.position.set(2.4, 3.0, -5.86)
  win.add(part(rbox(2.6, 2.0, 0.08, 0.04), mat('#5d4037', 0.7), [0, 0, 0]))
  win.add(part(rbox(2.4, 1.8, 0.1, 0.02), glow('#203a74'), [0, 0, 0.01], 1, undefined, false))
  win.add(part(rbox(2.4, 0.5, 0.11, 0.02), glow('#dfe8fa'), [0, -0.65, 0.02], 1, undefined, false))
  win.add(part(rbox(0.06, 1.8, 0.14, 0.01), mat('#5d4037'), [0, 0, 0.03]))
  win.add(part(rbox(2.4, 0.06, 0.14, 0.01), mat('#5d4037'), [0, 0.2, 0.03]))
  stat.add(win)
  const winLights = new THREE.Group()
  winLights.position.copy(win.position).setZ(-5.76)
  const wl: { o: THREE.Object3D; x: number; ph: number }[] = []
  for (let i = 0; i < 6; i++) {
    const o = buildWishStar(0.04)
    winLights.add(o)
    wl.push({ o, x: -1 + i * 0.4, ph: i * 0.37 })
  }
  scene.add(winLights)
  marks.window = win
  // Cỗ máy làm quà, băng chuyền, chỗ để túi.
  const machine = at(giftMachine(), [1.6, 0, -3.2], 0, 0.85)
  scene.add(machine)
  marks.machine = machine
  const gears = machine.children.filter((c) => (c as THREE.Group).isGroup && c.children.length > 8)
  mark(scene, marks, 'funnel', [1.6, 2.9, -3.2])
  mark(scene, marks, 'door', [1.6, 0.77, -2.0])
  stat.add(at(conveyor(4.8), [4.0, 0, -2.0]))
  mark(scene, marks, 'bag', [7.0, 0, -1.0])
  bake(stat, made)
  return {
    scene,
    marks,
    setDawn: noop,
    tick: (t) => {
      marks.clockMin.rotation.z = -t * 0.5
      marks.clockHour.rotation.z = -t * 0.04 - 0.4
      marks.pendulum.rotation.z = Math.sin(t * 3.2) * 0.25
      fire.intensity = 16 + Math.sin(t * 13) * 2 + Math.sin(t * 7.3) * 2
      for (const it of wl) {
        const u = (t * 0.12 + it.ph) % 1
        it.o.position.set(it.x + Math.sin(t + it.ph * 9) * 0.08, -0.4 + u * 1.2, 0)
        it.o.scale.setScalar(Math.sin(u * Math.PI) + 0.01)
      }
      for (const g of gears) g.rotation.z = t * (machine.userData.gearSpeed ?? 0.2)
    },
  }
}

/** Cảnh 3: bay trên biển mây. Mây trôi ngược hướng bay. */
function buildFlight(): NoelSet {
  const scene = new THREE.Scene()
  const setDawn = outdoor(scene, NIGHT, { stars: 900, fog: ['#3a5a96', 30, 120], sunDir: [-0.5, 0.8, 0.4], intensity: 2.6, shadow: 6, moon: [[-120, 60, -400], 26] })
  const clouds: { o: THREE.Object3D; x: number }[] = []
  const r = rng(5)
  for (let i = 0; i < 18; i++) {
    const o = at(cloud(1.6 + r() * 3, i % 2 ? '#d9e4ff' : '#c4d3f5', i + 1), [0, -3 - r() * 7, 8 - r() * 45], r() * 6)
    scene.add(o)
    clouds.push({ o, x: -60 + r() * 120 })
  }
  return {
    scene,
    marks: {},
    setDawn,
    tick: (t) => {
      for (const c of clouds) c.o.position.x = ((c.x + t * 9 + 60) % 120 + 120) % 120 - 60
    },
  }
}

/** Phố nhà ống; nhà giữa (x = 0) có đèn ông sao và bé trai mơ chiếc xe đạp. */
function buildCity(made: THREE.BufferGeometry[]): NoelSet {
  const scene = new THREE.Scene()
  const marks: Record<string, THREE.Object3D> = {}
  const setDawn = outdoor(scene, NIGHT, { stars: 500, fog: ['#2c4a85', 25, 90], sunDir: [-0.4, 1, 0.8], intensity: 1.6, shadow: 14, center: [1, 0, 2], moon: [[-90, 160, -300], 14], dawnSun: [-160, 30, -260] })
  const stat = new THREE.Group()
  scene.add(stat)
  stat.add(part(rbox(80, 0.1, 30, 0.02), mat('#5d6b85', 0.9), [0, -0.05, 8], 1, undefined, false))
  stat.add(part(rbox(80, 0.18, 1.8, 0.04), mat('#9aa5b8', 0.9), [0, 0.09, 1.3], 1, undefined, false))
  const cols = ['#f7d774', '#8fd3c8', '#f4a6a6', '#b9a6f4', '#9fc8f7', '#f7c08a', '#c8e68a']
  for (let i = -5; i <= 5; i++) {
    const floors = i === 0 ? 3 : 3 + ((i * 7 + 20) % 3 === 0 ? 1 : 0)
    stat.add(at(tubeHouse(cols[(i + 7) % cols.length], floors, i + 10, i === 0), [i * 2.45, 0, 0]))
  }
  stat.add(part(rbox(0.16, 6, 0.16, 0.04), mat('#7a7f8a'), [-6.1, 3, 2.1]))
  stat.add(tube([[-20, 5.6, 2.1], [-6.1, 5.7, 2.1], [3, 5.2, 2.1], [14, 5.6, 2.1]], 0.015, mat('#222222')))
  bake(stat, made)
  mark(scene, marks, 'window', [0, 2.2, 0.3])
  mark(scene, marks, 'balcony', [0.3, 1.56, 0.42])
  return { scene, marks, setDawn, tick: noop }
}

/** Phòng ngủ của bé (dùng chung cho 4 nhà, đổi màu tường và đồ theo bé). Giường ở giữa sát tường sau. */
function buildBedroom(made: THREE.BufferGeometry[]): NoelSet {
  const scene = new THREE.Scene()
  const marks: Record<string, THREE.Object3D> = {}
  scene.background = new THREE.Color('#1a2440')
  scene.add(new THREE.HemisphereLight('#dfe6ff', '#5a5070', 1.3))
  const moon = new THREE.DirectionalLight('#cfdcff', 1.4)
  moon.position.set(3, 6, 4)
  moon.castShadow = true
  moon.shadow.mapSize.set(1024, 1024)
  const sc = moon.shadow.camera
  sc.left = sc.bottom = -4
  sc.right = sc.top = 4
  moon.shadow.bias = -0.0005
  scene.add(moon, moon.target)
  const lamp = new THREE.PointLight('#ffcf7a', 5, 5)
  lamp.position.set(-1.05, 1.0, -1.9)
  scene.add(lamp)
  const wallMat = new THREE.MeshStandardMaterial({ color: '#9cc7f0', roughness: 0.9 })
  const blanketMat = new THREE.MeshStandardMaterial({ color: '#ffd54f', roughness: 0.9 })

  const stat = new THREE.Group()
  scene.add(stat)
  stat.add(part(rbox(7, 0.2, 6, 0.02), mat('#d6a774', 0.8), [0, -0.1, 0], 1, undefined, false))
  stat.add(part(cyl(32), mat('#f6f0e6', 0.95), [0.3, 0.01, 0.2], [1.4, 0.02, 1.0], undefined, false))
  const walls = new THREE.Group()
  walls.add(part(rbox(7, 3.6, 0.2, 0.02), wallMat, [0, 1.8, -2.6], 1, undefined, false))
  for (const sx of [-1, 1]) walls.add(part(rbox(0.2, 3.6, 6, 0.02), wallMat, [sx * 3.5, 1.8, 0], 1, undefined, false))
  for (const m of walls.children) m.receiveShadow = true
  scene.add(walls)
  // Cửa sổ trời đêm có trăng và rèm.
  const win = new THREE.Group()
  win.position.set(1.6, 2.1, -2.46)
  win.add(part(rbox(1.15, 1.25, 0.08, 0.03), mat('#ffffff', 0.6), [0, 0, 0]))
  win.add(part(rbox(1.0, 1.1, 0.1, 0.02), glow('#1d3570'), [0, 0, 0.01], 1, undefined, false))
  win.add(part(sphere(), glow('#fff4d0'), [0.25, 0.28, 0.07], 0.11, undefined, false))
  for (let i = 0; i < 6; i++) win.add(part(sphere(), glow('#fff8e1'), [-0.4 + ((i * 0.37) % 0.8), -0.35 + ((i * 0.61) % 0.8), 0.07], 0.018, undefined, false))
  win.add(part(rbox(0.04, 1.1, 0.12, 0.01), mat('#ffffff'), [0, 0, 0.03]))
  for (const sx of [-1, 1]) win.add(part(rbox(0.28, 1.4, 0.06, 0.03), mat('#ff8fab', 0.95), [sx * 0.68, 0, 0.08]))
  stat.add(win)
  stat.add(halo('#9fb8ff', 2.6, 0.25).translateX(1.6).translateY(2.1).translateZ(-2.3))
  // Giường.
  stat.add(part(rbox(1.3, 0.35, 2.0, 0.08), mat('#a1887f', 0.7), [0, 0.22, -1.42]))
  stat.add(part(rbox(1.4, 1.1, 0.12, 0.1), mat('#a1887f', 0.7), [0, 0.55, -2.44]))
  stat.add(part(rbox(1.2, 0.16, 1.9, 0.07), mat('#ffffff', 0.9), [0, 0.46, -1.42]))
  stat.add(part(rbox(0.8, 0.16, 0.4, 0.08), mat('#ffffff', 0.9), [0, 0.6, -2.06]))
  const blanket = part(rbox(1.26, 0.16, 1.35, 0.07), blanketMat, [0, 0.6, -0.96])
  scene.add(blanket)
  mark(scene, marks, 'kid', [0, 0.5, -1.27])
  mark(scene, marks, 'head', [0, 0.85, -1.95])
  mark(scene, marks, 'window', [1.6, 2.1, -2.3])
  mark(scene, marks, 'gift', [1.0, 0, -0.75])
  // Tủ đầu giường, đèn ngủ ngôi sao.
  stat.add(part(rbox(0.5, 0.55, 0.45, 0.05), mat('#f4a6a6', 0.7), [-1.05, 0.28, -2.0]))
  stat.add(part(star5(0.45, 0.4), glow('#ffd56b'), [-1.05, 0.78, -2.0], 0.14, undefined, false))
  stat.add(halo('#ffd56b', 1.0, 0.6).translateX(-1.05).translateY(0.78).translateZ(-1.9))
  // Đồ chơi trên sàn.
  stat.add(part(sphere(), mat('#4fc3f7', 0.5), [2.4, 0.18, 0.6], 0.18))
  stat.add(part(rbox(0.25, 0.25, 0.25, 0.04), mat('#ffb74d'), [-2.3, 0.125, 1.0], 1, [0, 0.4, 0]))
  // Riêng nhà xứ tuyết: bàn có đĩa bánh quy, cốc sữa; cây thông nhỏ.
  const snowOnly = new THREE.Group()
  snowOnly.add(part(cyl(28), mat('#8d6e63', 0.7), [-1.7, 0.62, 0.3], [0.5, 0.05, 0.5]))
  snowOnly.add(part(cyl(12), mat('#6d4c41'), [-1.7, 0.31, 0.3], [0.07, 0.62, 0.07]))
  snowOnly.add(part(cyl(24), mat('#ffffff', 0.4), [-1.8, 0.66, 0.2], [0.2, 0.03, 0.2]))
  snowOnly.add(part(cyl(16), glass('#ffffff', 0.7), [-1.45, 0.73, 0.15], [0.05, 0.16, 0.05], undefined, false))
  snowOnly.add(part(cyl(16), mat('#fffdf5', 0.6), [-1.45, 0.7, 0.15], [0.045, 0.1, 0.045]))
  snowOnly.add(at(pine(1.6, true, 44, false), [-2.6, 0, -1.6]))
  scene.add(snowOnly)
  const cookies: THREE.Object3D[] = []
  for (let i = 0; i < 3; i++) {
    const ck = part(cyl(16), mat('#c98a4b', 0.8), [-1.86 + i * 0.07, 0.695 + i * 0.012, 0.18 + (i % 2) * 0.06], [0.07, 0.025, 0.07])
    snowOnly.add(ck)
    cookies.push(ck)
    marks[`cookie${i}`] = ck
  }
  mark(scene, marks, 'paper', [-1.55, 0.672, 0.45])
  bake(stat, made)
  const walls_ = { city: ['#9cc7f0', '#ffd54f'], sea: ['#ffe0a3', '#4fc3f7'], mountain: ['#cfe8b0', '#ff8a65'], snow: ['#f7c6d9', '#7e57c2'] } as const
  return {
    scene,
    marks,
    setDawn: noop,
    tick: (t) => {
      lamp.intensity = 5 + Math.sin(t * 2) * 0.4
    },
    variant: (v) => {
      wallMat.color.set(walls_[v][0])
      blanketMat.color.set(walls_[v][1])
      snowOnly.visible = v === 'snow'
      for (const c of cookies) c.visible = true
    },
  }
}

/** Làng biển: nhà mái ngói, dừa, thuyền thúng, vệt trăng trên biển. */
function buildSea(made: THREE.BufferGeometry[]): NoelSet {
  const scene = new THREE.Scene()
  const marks: Record<string, THREE.Object3D> = {}
  const setDawn = outdoor(scene, NIGHT, { stars: 700, fog: ['#2d4f8f', 40, 220], sunDir: [0.3, 0.9, 0.6], intensity: 2.0, shadow: 14, center: [1, 0, 2], moon: [[40, 70, -260], 16], dawnFog: '#f5cdb8' })
  const pl = new THREE.PointLight('#ffd98a', 6, 6)
  pl.position.set(0.3, 1.2, 3.2)
  scene.add(pl)
  const stat = new THREE.Group()
  scene.add(stat)
  stat.add(part(rbox(400, 0.1, 300, 0.02), mat('#1d4f8f', 0.25), [0, -0.3, -150], 1, undefined, false))
  for (let i = 0; i < 40; i++) stat.add(part(rbox(1 + (i % 5) * 0.6, 0.02, 0.15, 0.01), glow('#fff1c4'), [5 + Math.sin(i * 2.3) * (1 + i * 0.3), -0.24, -8 - i * 6], 1, undefined, false))
  stat.add(part(sphere(), mat('#f3dfb0', 0.95), [0, -18, 4], [60, 18.3, 18], undefined, false))
  const house = at(seaHouse(), [-1, 0.25, 1.5], 0.25)
  stat.add(house)
  mark(house, marks, 'window', [0.8, 1.05, 1.5])
  mark(house, marks, 'door', [-0.6, 0, 2.0])
  mark(house, marks, 'giftDoor', [-0.6, 0.06, 1.75])
  stat.add(at(palm(4.5, 0.6, 3), [-4.2, 0.2, 2.2], 0.3))
  stat.add(at(palm(5.2, 0.5, 8), [2.8, 0.2, 0.6], 2.6))
  stat.add(at(palm(4.0, 0.4, 11), [-8, 0.2, -1], 1.2))
  stat.add(at(basketBoat(), [3.4, 0.25, 4.2]))
  stat.add(at(basketBoat(), [5.0, 0.15, 3.0], 1, 0.9))
  bake(stat, made)
  return { scene, marks, setDawn, tick: noop }
}

/** Bản núi: nhà sàn, ruộng bậc thang, núi xa, sương. */
function buildMountain(made: THREE.BufferGeometry[]): NoelSet {
  const scene = new THREE.Scene()
  const marks: Record<string, THREE.Object3D> = {}
  const setDawn = outdoor(scene, { top: '#0e1f47', mid: '#2a4b86', bottom: '#6e88bd' }, { stars: 600, fog: ['#6f86b8', 16, 80], sunDir: [-0.5, 0.9, 0.6], intensity: 2.0, shadow: 14, center: [1, 0, 1], moon: [[-60, 90, -260], 20], dawnSun: [120, 30, -250], dawnFog: '#e8c2c0' })
  const stat = new THREE.Group()
  scene.add(stat)
  stat.add(part(rbox(200, 0.1, 200, 0.02), mat('#3f6b4a', 0.95), [0, -0.05, 0], 1, undefined, false))
  stat.add(at(terraces('#6fae55', 6, 12), [9, -0.2, -13]))
  stat.add(at(terraces('#79b85c', 5, 9), [-11, -0.2, -11]))
  ;([[-30, -60, 30, 22, '#5b74a8'], [10, -70, 38, 26, '#4f68a0'], [40, -55, 26, 20, '#6680b5'], [-5, -45, 18, 16, '#7189bb']] as [number, number, number, number, string][]).forEach(
    ([x, z, h, r, c]) => stat.add(at(mountain(c, h, r), [x, 0, z])),
  )
  const house = at(stiltHouse(), [0, 0, 0], 0.35)
  stat.add(house)
  mark(house, marks, 'window', [0.8, 2.3, 1.25])
  mark(house, marks, 'steps', [-0.8, 0, 2.75])
  for (const [x, z, h] of [[-4, -2, 3.4], [7.5, -4, 4], [-6, 3, 2.6], [5.5, 2, 3]] as V3[]) {
    const t = new THREE.Group()
    t.add(part(sphere(), mat('#3f7f45', 0.9), [0, h, 0], [h * 0.35, h * 0.3, h * 0.35]))
    t.add(part(rbox(0.2, h, 0.2, 0.05), mat('#5d4037'), [0, h / 2, 0]))
    stat.add(at(t, [x, 0, z]))
  }
  for (let i = 0; i < 4; i++) stat.add(at(cloud(1.6 + (i % 2) * 0.6, '#b9c8e6', i + 20), [-14 + i * 9, 1.5, -22 - (i % 2) * 5], i))
  bake(stat, made)
  return { scene, marks, setDawn, tick: noop }
}

/** Xứ tuyết: nhà gỗ có ống khói, cây thông lớn kết đèn (gió cuốn bong bóng quanh cây). */
function buildSnow(made: THREE.BufferGeometry[]): NoelSet {
  const scene = new THREE.Scene()
  const marks: Record<string, THREE.Object3D> = {}
  const setDawn = outdoor(scene, NIGHT, { stars: 700, fog: ['#3a5a96', 25, 120], sunDir: [0.5, 1, 0.6], intensity: 1.8, shadow: 16, center: [1, 0, 0], dawnSun: [-140, 28, -280] })
  const aur = addAurora(scene, [60, 80, -360], 420, '#7cffcb', '#b388ff')
  snowGround(scene)
  const stat = new THREE.Group()
  scene.add(stat)
  const house = at(cabin(), [-2.5, 0, -1], 0.35)
  stat.add(house)
  mark(house, marks, 'window', [0.8, 1.3, 1.65])
  mark(house, marks, 'chimney', [-0.9, 4.15, -0.4])
  stat.add(at(pine(7, true, 12), [3.2, 0, -2.5]))
  mark(scene, marks, 'pine', [3.2, 0, -2.5])
  const r = rng(4)
  for (let i = 0; i < 16; i++) stat.add(at(pine(2 + r() * 3, false, i + 40), [-20 + r() * 40, 0, -10 - r() * 20]))
  stat.add(hill('#e6eefc', [-14, 0, -18], 10), hill('#dde7fa', [14, 0, -20], 12))
  bake(stat, made)
  // Khói ống khói (động: phồng lên, có lúc thành trái tim).
  const smokeG = new THREE.Group()
  const puffs: THREE.Object3D[] = []
  for (let i = 0; i < 6; i++) {
    const p = part(lowSphere(), mat('#dfe6f5', 1), [0, 0, 0], 0.2, undefined, false)
    smokeG.add(p)
    puffs.push(p)
  }
  scene.add(smokeG)
  house.updateMatrixWorld(true)
  marks.chimney.getWorldPosition(smokeG.position)
  const heart = new THREE.Group()
  for (const sx of [-1, 1]) heart.add(part(sphere(), glow('#ff8fbf'), [sx * 0.16, 0.12, 0], 0.2, undefined, false))
  heart.add(part(cone(4), glow('#ff8fbf'), [0, 0.1, 0], [0.34, 0.42, 0.14], [Math.PI, Math.PI / 4, 0], false))
  heart.add(halo('#ff8fbf', 1.6, 0.5))
  heart.visible = false
  heart.position.copy(smokeG.position)
  scene.add(heart)
  marks.heart = heart
  const fall = snowfall(scene, 900, [30, 12, 20])
  return {
    scene,
    marks,
    setDawn: (k) => {
      setDawn(k)
      for (const a of aur) a.visible = k < 0.5
    },
    tick: (t) => {
      fall(t)
      puffs.forEach((p, i) => {
        const u = (t * 0.25 + i / puffs.length) % 1
        p.position.set(Math.sin(u * 5 + i) * 0.2 + u * 0.6, 0.2 + u * 2.4, 0)
        p.scale.setScalar(0.15 + u * 0.4)
      })
    },
  }
}
