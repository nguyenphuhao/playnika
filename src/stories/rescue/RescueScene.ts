// Truyện hoạt hình 3D "Máy Bay Container giải cứu thành phố" (Babylon.js), không có chữ, không có lời đọc: hình
// chuyển động và tiếng hiệu ứng kể chuyện. Chỉ được tải khi mở truyện.
//
// Kịch bản theo truyện của phụ huynh (nhân vật theo tranh): 19 cảnh nối nhau, mỗi cảnh có thời lượng, việc nhân vật
// làm theo thời gian và đường đi của camera. Camera cắt giữa các nơi trong cùng một thế giới (world.ts).
//   1. Giới thiệu đội giải cứu · 2–4. Chợ sáng, tên trộm lấy đồ cho vào bao, bà cụ và em bé khóc
//   5–7. Xe Cảnh Sát bật còi, Máy Bay Container cất cánh, Xe Tải vàng lên đường
//   8–11. Bay qua núi, sông, đồng; tìm thấy bao tải ở nhà kho; gọi bạn; Xe Cảnh Sát chặn tên trộm
//   12–13. Thu hồi đồ vào thùng; đoàn xe qua cầu về phố
//   14–16. Trả đồ cho mọi người, mọi người reo mừng, tên trộm xin lỗi
//   17–19. Buổi tối về trạm (ngáp, cười), chuông báo: gấu bông kẹt trên núi, cả đội lại xuất phát.
// Theo AGENTS.md (iPad): không dùng DefaultRenderingPipeline; màu ACES ở imageProcessingConfiguration; khử răng cưa
// của canvas; ánh sáng trời từ sky.env lọc sẵn (trò bowling); mất WebGL không coi là lỗi.

import { Camera } from '@babylonjs/core/Cameras/camera'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Engine } from '@babylonjs/core/Engines/engine'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator'
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent'
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration'
import { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture'
import '@babylonjs/core/Materials/Textures/Loaders/envTextureLoader'
import '@babylonjs/core/Materials/standardMaterial'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import '@babylonjs/core/Meshes/instancedMesh'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import '@babylonjs/core/Culling/ray'
import { Scene } from '@babylonjs/core/scene'
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic'
import { makeItem, Person, PlaneContainer, PoliceCar, Truck, Vehicle, type ItemKind } from './characters'
import { Fx } from './fx'
import * as sfx from './rescueSfx'
import { Kit } from './toonKit'
import { buildWorld, PEAK, roadY, STATION, STALL, WAREHOUSE } from './world'

const SKY = `${import.meta.env.BASE_URL}assets/bowling`
const READY_TIMEOUT_MS = 12000
/** Số tệp mô hình tải (8 nhà + 4 cây), cộng ảnh trời. */
const ASSET_COUNT = 13

export type RescueHandle = {
  play: () => void
  pause: () => void
  restart: () => void
  /** Nhảy tới giây thứ `t` của truyện (chạy nhanh kịch bản của cảnh đó cho đúng trạng thái). */
  seek: (t: number) => void
  readonly playing: boolean
  /** Tiến độ (0…1) của cả truyện. */
  progress: () => number
  destroy: () => void
}

export type RescueEvents = {
  /** Tiến độ dựng cảnh (0…1), để màn hình tải nhích theo. */
  onLoad?: (k: number) => void
  onEnd: () => void
}

// ---------------------------------------------------------------- Tiện ích thời gian
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))
const ease = (u: number) => u * u * (3 - 2 * u)
const easeOut = (u: number) => 1 - (1 - u) ** 3
const L = (a: number, b: number, u: number) => a + (b - a) * u
const V = (x: number, y: number, z: number) => new Vector3(x, y, z)
const LV = (a: Vector3, b: Vector3, u: number) => Vector3.Lerp(a, b, u)
/** Điểm trên đường parabol từ a tới b, cao thêm h ở giữa. */
const arcPos = (a: Vector3, b: Vector3, u: number, h: number) => LV(a, b, u).addInPlaceFromFloats(0, 4 * h * u * (1 - u), 0)
/** Hướng (heading) nhìn theo vector (dx, dz). */
const dirTo = (dx: number, dz: number) => Math.atan2(dx, dz)
const E = Math.PI / 2 // hướng đông (+x)
const W = -Math.PI / 2 // hướng tây
const N = 0 // hướng bắc (+z)
const S = Math.PI // hướng nam

/** Nội suy theo bảng mốc [thời gian, giá trị]. */
function keys(t: number, k: [number, number][]): number {
  if (t <= k[0][0]) return k[0][1]
  for (let i = 1; i < k.length; i++) {
    if (t <= k[i][0]) return L(k[i - 1][1], k[i][1], ease((t - k[i - 1][0]) / (k[i][0] - k[i - 1][0])))
  }
  return k[k.length - 1][1]
}

type Shot = {
  dur: number
  tod?: (t: number) => number
  cast: string[]
  enter?: () => void
  update: (t: number, dt: number) => void
  cam: (t: number) => [Vector3, Vector3]
}

export async function createRescueScene(canvas: HTMLCanvasElement, events: RescueEvents): Promise<RescueHandle> {
  const engine = new Engine(canvas, true, { stencil: false, preserveDrawingBuffer: false }, false)
  try {
    return await buildScene(engine, canvas, events)
  } catch (e) {
    engine.dispose()
    throw e
  }
}

async function buildScene(engine: Engine, canvas: HTMLCanvasElement, events: RescueEvents): Promise<RescueHandle> {
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.5))
  registerBuiltInLoaders()
  let loaded = 0
  const onAsset = () => {
    loaded++
    events.onLoad?.(Math.min(1, loaded / ASSET_COUNT))
  }

  const scene = new Scene(engine)
  scene.clearColor = new Color4(0.55, 0.78, 0.98, 1)
  scene.skipPointerMovePicking = true
  scene.fogMode = Scene.FOGMODE_LINEAR
  scene.fogStart = 160
  scene.fogEnd = 650
  const env = CubeTexture.CreateFromPrefilteredData(`${SKY}/sky.env`, scene)
  env.onLoadObservable.addOnce(onAsset)
  scene.environmentTexture = env
  scene.environmentIntensity = 0.65
  const ip = scene.imageProcessingConfiguration
  ip.toneMappingEnabled = true
  ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES
  ip.exposure = 1.15

  const camera = new FreeCamera('cam', V(0, 10, -30), scene)
  camera.minZ = 0.3
  camera.maxZ = 2000
  camera.inputs.clear()
  camera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED

  const hemi = new HemisphericLight('hemi', V(0.2, 1, -0.3), scene)
  hemi.specular = Color3.Black()
  const sun = new DirectionalLight('sun', V(0.5, -0.85, 0.45).normalize(), scene)
  sun.autoUpdateExtends = false
  sun.autoCalcShadowZBounds = false
  sun.orthoLeft = -32
  sun.orthoRight = 32
  sun.orthoTop = 32
  sun.orthoBottom = -32
  sun.shadowMinZ = 1
  sun.shadowMaxZ = 160
  const shadows = new ShadowGenerator(2048, sun)
  shadows.usePercentageCloserFiltering = true
  shadows.filteringQuality = ShadowGenerator.QUALITY_LOW
  shadows.bias = 0.0015
  shadows.normalBias = 0.02
  shadows.setDarkness(0.35)

  const kit = new Kit(scene)
  if (import.meta.env.DEV) (window as unknown as { __rescueScene?: Scene }).__rescueScene = scene
  const world = buildWorld(kit, scene, hemi, sun, onAsset)
  const fx = new Fx(kit)

  // ---------------------------------------------------------------- Nhân vật
  const plane = new PlaneContainer(kit)
  const police = new PoliceCar(kit)
  const truck = new Truck(kit)
  const granny = new Person(kit, { skin: '#ffd9c2', shirt: '#a45cc4', pants: '#7d4a9e', hair: 'granny', hairColor: '#ececec', scale: 0.95, skirt: true, glasses: true })
  const kid = new Person(kit, { skin: '#ffd2b0', shirt: '#2b6fe0', pants: '#2c3e66', hair: 'cap', hairColor: '#6b3e1e', scale: 0.72 })
  const shop = new Person(kit, { skin: '#f1c09c', shirt: '#ffffff', pants: '#3b5aa0', hair: 'short', hairColor: '#3b2a20', scale: 1, apron: '#3fae6a' })
  const woman = new Person(kit, { skin: '#ffd9c2', shirt: '#ff7aa8', pants: '#4a4a8a', hair: 'pony', hairColor: '#5a3420', scale: 0.94 })
  const man = new Person(kit, { skin: '#e8b58f', shirt: '#ffd54a', pants: '#3b5aa0', hair: 'short', hairColor: '#2a1c14', scale: 1, apron: '#3b5aa0' })
  const thief = new Person(kit, { skin: '#ffd2b0', shirt: '#000', pants: '#2a2a33', hair: 'beanie', hairColor: '#222', scale: 0.95, thief: true })
  const people = [granny, kid, shop, woman, man, thief]
  const vehicles: Vehicle[] = [plane, police, truck]
  const actors: Record<string, { root: TransformNode }> = { plane, police, truck, granny, kid, shop, woman, man, thief }

  // Bao tải của tên trộm: to dần mỗi lần bỏ đồ vào.
  const sack = kit.node(null)
  const sackBody = kit.node(sack)
  kit.sphere(1, kit.mat('#9a6a3a', 0.9), sackBody, [0, 0.5, 0], [1, 1.05, 0.95], 16)
  kit.sphere(0.35, kit.mat('#7a4f28', 0.9), sackBody, [0, 1.05, 0], [1, 0.7, 1], 10)
  kit.torus(0.3, 0.08, kit.mat('#d9b27a', 0.8), sackBody, [0, 0.95, 0])

  const ITEM_KINDS: ItemKind[] = ['bag', 'toycar', 'basket', 'teddy', 'cookies', 'candy', 'ball', 'box', 'box']
  const items = ITEM_KINDS.map((k) => makeItem(kit, k))
  const [bag, toycar, basket, teddy, cookies, candy, ball, box1, box2] = items
  const teddyPeak = makeItem(kit, 'teddy')
  teddyPeak.scaling.setAll(1.8)
  for (const m of kit.casters) shadows.addShadowCaster(m, false)

  // ---------------------------------------------------------------- Đồ vật: cầm, bay, ẩn
  type Hold = { node: TransformNode; off: Vector3 }
  const held = new Map<TransformNode, Hold>()
  const hold = (it: TransformNode, node: TransformNode, off: Vector3) => {
    held.set(it, { node, off })
    it.setEnabled(true)
  }
  const putAt = (it: TransformNode, p: Vector3, ry = 0) => {
    held.delete(it)
    it.setEnabled(true)
    it.position.copyFrom(p)
    it.rotation.set(0, ry, 0)
  }
  const hide = (it: TransformNode) => {
    held.delete(it)
    it.setEnabled(false)
  }
  const worldOf = (node: TransformNode, off: Vector3) => {
    const chain: TransformNode[] = []
    for (let n: TransformNode | null = node; n; n = n.parent as TransformNode | null) chain.unshift(n)
    for (const n of chain) n.computeWorldMatrix(true)
    return Vector3.TransformCoordinates(off, node.getWorldMatrix())
  }
  const yawOf = (node: TransformNode) => {
    let n: TransformNode = node
    while (n.parent) n = n.parent as TransformNode
    return n.rotation.y
  }
  const resolveHeld = () => {
    for (const [it, h] of held) {
      it.position.copyFrom(worldOf(h.node, h.off))
      it.rotation.set(0, yawOf(h.node), 0)
    }
  }
  /** Đồ đang bay: từ chỗ hiện tại (lúc bắt đầu bay) tới `to()`, xong thì gọi `done`. */
  type Flight = { it: TransformNode; t0: number; dur: number; h: number; to: () => Vector3; done?: () => void; from?: Vector3; spin: number }
  let flights: Flight[] = []
  const fly = (it: TransformNode, t0: number, dur: number, to: () => Vector3, done?: () => void, h = 1.6) => flights.push({ it, t0, dur, h, to, done, spin: 6 + Math.random() * 4 })
  const runFlights = (t: number) => {
    flights = flights.filter((f) => {
      if (t < f.t0) return true
      if (!f.from) {
        f.from = f.it.position.clone()
        held.delete(f.it)
        f.it.setEnabled(true)
        sfx.whoosh()
      }
      const u = seg(t, f.t0, f.t0 + f.dur)
      f.it.position.copyFrom(arcPos(f.from, f.to(), u, f.h))
      f.it.rotation.y += 0.016 * f.spin
      if (u >= 1) {
        f.done?.()
        return false
      }
      return true
    })
  }

  // ---------------------------------------------------------------- Đặt lại mỗi cảnh
  const reset = () => {
    for (const p of people) {
      p.cheer = p.cry = p.surrender = p.bow = p.sit = p.point = p.hold = p.wave = p.hop = 0
      p.setExpr('smile')
      p.face.open = 1
      p.face.browTilt = 0
      p.face.lookX = p.face.lookY = 0
      p.root.position.y = 0
    }
    for (const v of vehicles) {
      v.hop = 0
      v.idle = 1
      v.face.open = 1
      v.face.browTilt = 0
      v.face.lookX = v.face.lookY = 0
      v.root.position.y = 0
    }
    police.setExpr('smile')
    truck.setExpr('smile')
    plane.setExpr('smile')
    police.siren = false
    plane.engine = 0
    plane.flying = false
    plane.bank = plane.pitch = 0
    plane.door = 0
    truck.fork.position.y = 0.7
    world.alarm(false)
    world.warehouseDoor(0)
    flights = []
    fx.clear()
    teddyPeak.setEnabled(false)
    for (const it of items) hide(it)
    sack.setEnabled(false)
    held.delete(sack)
    sackBody.scaling.setAll(1)
  }
  const place = (a: { root: TransformNode }, x: number, z: number, heading: number, y = 0) => {
    a.root.position.set(x, y, z)
    a.root.rotation.y = heading
  }
  const above = (a: { root: TransformNode }, h: number) => () => a.root.position.add(V(0, h, 0))
  const headOf = (p: Person, h = 0.9) => () => worldOf(p.head, V(0, h, 0))
  const cry = (p: Person, t: number, dt: number) => {
    if (Math.floor(t * 3) !== Math.floor((t - dt) * 3)) {
      const side = Math.floor(t * 3) % 2 ? 1 : -1
      fx.tear(worldOf(p.head, V(side * 0.15, 0.05, 0.45)), side)
    }
  }
  let sackSize = 0.5
  const growSack = () => {
    sackSize = Math.min(1.7, sackSize + 0.14)
    sfx.plop(0.8 + Math.random() * 0.4)
    sack.scaling.setAll(sackSize)
    sackBody.scaling.set(1.15, 0.85, 1.15)
  }
  const sackOnBack = () => hold(sack, thief.root, V(0.05, 1.25, -0.75))

  // Cửa hàng và chỗ đồ vật lúc đầu (cảnh chợ).
  const homeItems = () => {
    hold(bag, granny.hand, V(0, -0.35, 0.1))
    hold(toycar, kid.hand, V(0, -0.25, 0.25))
    putAt(basket, V(STALL.x - 1.6, 1.22, STALL.z - 0.2))
    putAt(teddy, V(STALL.x, 1.22, STALL.z - 0.2), S)
    putAt(cookies, V(STALL.x + 1.4, 1.22, STALL.z - 0.2))
    hold(candy, woman.hand, V(0, -0.2, 0.1))
    hold(ball, man.hand, V(0, -0.15, 0.25))
    putAt(box1, V(STALL.x + 3.6, 0, STALL.z - 0.6), 0.3)
    putAt(box2, V(STALL.x + 4.4, 0, STALL.z - 0.3), -0.2)
  }
  const truckSlot = (i: number) => () => worldOf(truck.root, truck.bedSlots[i])
  const planeSlot = (i: number) => () => worldOf(plane.root, plane.holdSlots[i])
  const peoplePos = { granny: V(6.5, 0, 4.6), kid: V(8.8, 0, 4.4), shop: V(STALL.x, 0, STALL.z + 1.3), woman: V(16.5, 0, 4.6), man: V(19.5, 0, 4.8) }
  const marketPeople = () => {
    place(granny, peoplePos.granny.x, peoplePos.granny.z, S)
    place(kid, peoplePos.kid.x, peoplePos.kid.z, S)
    place(shop, peoplePos.shop.x, peoplePos.shop.z, S)
    place(woman, peoplePos.woman.x, peoplePos.woman.z, S)
    place(man, peoplePos.man.x, peoplePos.man.z, S)
  }
  const parkAtStation = () => {
    place(plane, STATION.x - 11, -8, N)
    place(police, STATION.x, -7, N)
    place(truck, STATION.x + 10, -6.5, N)
  }

  // Hàm gọi một lần khi thời gian cảnh đi qua mốc `at`.
  let tPrev = -1
  let tNow = 0
  const once = (at: number, fn: () => void) => {
    if (tPrev < at && tNow >= at) fn()
  }

  // ---------------------------------------------------------------- Kịch bản
  const shots: Shot[] = [
    // 1. Giới thiệu: ba bạn trên đường phố, chào nhau.
    {
      dur: 7,
      cast: ['plane', 'police', 'truck'],
      enter: () => {
        place(plane, 9, 0, W, 0)
        place(police, -1, -2.1, W)
        place(truck, 0, 2.2, W)
        plane.flying = true
        plane.engine = 0.5
      },
      update: (t) => {
        plane.root.position.y = 5
        once(1.4, () => {
          police.sq.kick(-4)
          sfx.boing(1)
          police.siren = true
        })
        once(2.2, () => {
          truck.sq.kick(-4)
          sfx.horn()
          truck.setExpr('grin')
        })
        once(3.0, () => {
          plane.sq.kick(-3)
          plane.setExpr('grin')
          sfx.whoosh(true)
        })
        police.hop = Math.max(0, Math.sin(seg(t, 1.4, 2.0) * Math.PI)) * 0.8
        truck.hop = Math.max(0, Math.sin(seg(t, 2.2, 2.8) * Math.PI)) * 0.8
        plane.engine = 0.5 + 0.5 * Math.sin(seg(t, 3, 4) * Math.PI)
        plane.bank = 0.12 * Math.sin(t * 1.3)
        once(4.5, () => police.setExpr('grin'))
      },
      cam: (t) => {
        const u = ease(seg(t, 0, 7))
        return [V(L(-30, -10, u), L(9, 3.2, u), L(-6, -3.5, u)), V(2, L(5, 3.2, u), 0)]
      },
    },
    // 2. Chợ buổi sáng: mọi người vui vẻ mua sắm.
    {
      dur: 7,
      cast: ['granny', 'kid', 'shop', 'woman', 'man'],
      enter: () => {
        marketPeople()
        place(granny, 2, 4.6, E)
        homeItems()
      },
      update: (t) => {
        granny.root.position.x = L(2, peoplePos.granny.x, ease(seg(t, 0, 3)))
        if (t > 3) granny.heading = L(E, S, ease(seg(t, 3, 3.6)))
        kid.hold = 0.6
        kid.hop = Math.max(0, Math.sin(t * 5)) * 0.15 * (t > 1 ? 1 : 0)
        shop.wave = seg(t, 1.5, 2) * (1 - seg(t, 4.5, 5))
        woman.heading = L(S, W, seg(t, 2, 2.5) * (1 - seg(t, 4, 4.5)))
        man.hold = 0.6
        once(2.0, () => sfx.laugh())
        once(5.0, () => fx.icon('note', above(shop, 3.2), 1.6, 0.9))
      },
      cam: (t) => {
        const u = ease(seg(t, 0, 7))
        return [V(L(7, 13, u), 2.8, -7.5), V(L(9, 13, u), 1.7, 5)]
      },
    },
    // 3. Tên trộm chạy qua, lấy túi xách, xe đồ chơi, giỏ trái cây, gấu bông, bánh, kẹo, bóng… bỏ vào bao.
    {
      dur: 11,
      cast: ['granny', 'kid', 'shop', 'woman', 'man', 'thief'],
      enter: () => {
        marketPeople()
        homeItems()
        place(thief, -4, 2.8, E)
        sackSize = 0.5
        sack.scaling.setAll(sackSize)
        sackOnBack()
        thief.setExpr('grin')
        // Thời điểm lấy từng món: [giây, đồ, người bị lấy].
        const grabs: [number, TransformNode, Person | null][] = [
          [1.8, bag, granny],
          [2.9, toycar, kid],
          [3.7, basket, shop],
          [4.0, teddy, shop],
          [4.3, cookies, shop],
          [5.3, box1, null],
          [5.6, box2, null],
          [6.5, candy, woman],
          [7.4, ball, man],
        ]
        for (const [at, it, who] of grabs) {
          fly(it, at, 0.55, () => sack.position.add(V(0, 1.1 * sackSize, 0)), () => {
            hide(it)
            growSack()
          })
          if (who) {
            const p = who
            pending.push([at, () => {
              p.setExpr('wow')
              p.face.open = 1.35
              p.sq.kick(-3)
              fx.icon('alert', headOf(p), 1.6, 1.0)
              sfx.gasp()
            }])
            pending.push([at + 0.9, () => {
              p.setExpr('sad')
              p.face.open = 1
              p.face.browTilt = 0.7
            }])
          }
        }
      },
      update: (t) => {
        const x = keys(t, [
          [0, -4],
          [1.6, 5.5],
          [2.2, 5.8],
          [2.8, 8.4],
          [3.2, 8.6],
          [3.6, 10],
          [4.6, 10.4],
          [5.2, 13.2],
          [5.8, 13.6],
          [6.4, 16],
          [6.8, 16.2],
          [7.3, 19],
          [7.8, 19.4],
          [10.5, 46],
        ])
        thief.root.position.x = x
        thief.heading = E + (t > 1.5 && t < 7.9 ? -0.5 * Math.abs(Math.sin(t * 2)) : 0)
        // Mọi người quay theo tên trộm.
        for (const p of [granny, kid, shop, woman, man]) {
          if (p.face.expr !== 'smile') p.heading = dirTo(thief.root.position.x - p.root.position.x, thief.root.position.z - p.root.position.z)
        }
        kid.hold = held.has(toycar) ? 0.6 : 0
        man.hold = held.has(ball) ? 0.6 : 0
        once(8.2, () => sfx.laugh())
        if (Math.floor(t * 3.2) !== Math.floor((t - 0.016) * 3.2) && thief.speed > 1) sfx.step()
      },
      cam: (t) => {
        const tx = Math.max(6, Math.min(21, thief.root.position.x))
        void t
        return [V(tx - 1, 3.0, -8.5), V(tx + 1, 1.5, 4)]
      },
    },
    // 4. Bà cụ và em bé khóc.
    {
      dur: 6,
      cast: ['granny', 'kid', 'shop'],
      enter: () => {
        place(granny, 6, 4.4, S - 0.2)
        place(kid, 8.4, 4.2, S + 0.2)
        place(shop, STALL.x, STALL.z + 1.3, S)
        for (const p of [granny, kid, shop]) {
          p.setExpr('sad')
          p.face.browTilt = 0.8
        }
        for (const it of items) hide(it)
      },
      update: (t, dt) => {
        granny.cry = ease(seg(t, 0.2, 0.8))
        kid.cry = ease(seg(t, 2.6, 3.2))
        if (t > 0.5) cry(granny, t, dt)
        if (t > 2.8) cry(kid, t, dt)
        once(0.6, () => sfx.cry())
        once(3.0, () => {
          sfx.cry()
          kid.sq.kick(-2)
        })
        shop.face.lookX = Math.sin(t)
      },
      cam: (t) => {
        const u = ease(seg(t, 0, 6))
        return [V(L(5, 8.5, u), 1.9, L(-1.5, -0.8, u)), V(L(6.4, 8, u), 1.6, 4.3)]
      },
    },
    // 5. Ở trạm, Xe Cảnh Sát bật còi rồi lên đường.
    {
      dur: 6,
      cast: ['plane', 'police', 'truck'],
      enter: () => {
        parkAtStation()
        police.face.browTilt = -0.6
      },
      update: (t) => {
        once(0.7, () => {
          police.siren = true
          sfx.siren(2.6)
          police.sq.kick(-4)
          fx.icon('alert', above(police, 3.4), 1.4, 1.1)
        })
        police.hop = Math.max(0, Math.sin(seg(t, 0.7, 1.2) * Math.PI)) * 0.6
        // Chạy ra đường rồi rẽ về phía đông.
        const u = ease(seg(t, 3.4, 6))
        police.root.position.z = L(-7, 2, Math.min(1, u * 1.6))
        police.root.position.x = STATION.x + L(0, 14, Math.max(0, u * 1.6 - 0.6))
        police.heading = L(N, E, seg(u, 0.25, 0.55))
        police.setExpr(t > 2 ? 'grin' : 'smile')
        plane.face.lookX = police.root.position.x > STATION.x + 2 ? 1 : 0.4
        truck.face.lookX = -0.6
      },
      cam: (t) => {
        const u = ease(seg(t, 0, 6))
        return [V(STATION.x + L(1, 4, u), 2.4, L(2.5, 4, u)), V(STATION.x + L(0, 3, u), 1.4, -7)]
      },
    },
    // 6. Máy Bay Container bật động cơ, bay vút lên.
    {
      dur: 7,
      cast: ['plane', 'truck'],
      enter: () => {
        parkAtStation()
        plane.face.browTilt = -0.5
      },
      update: (t, dt) => {
        plane.engine = ease(seg(t, 0.4, 2.2))
        once(2.4, () => {
          plane.flying = true
          sfx.whoosh(true)
          fx.puff(plane.root.position.add(V(0, 0, -1)), 10, 4)
          plane.setExpr('grin')
        })
        const up = easeOut(seg(t, 2.4, 6.5))
        plane.root.position.y = 16 * up * up
        plane.root.position.z = -8 + 8 * up
        plane.pitch = -0.18 * Math.sin(seg(t, 2.4, 6.5) * Math.PI)
        plane.bank = 0.06 * Math.sin(t * 2)
        if (t > 2.4 && t < 3.2) plane.sq.kick(-dt * 30)
        truck.face.lookY = up
        truck.face.lookX = -0.5
      },
      cam: (t) => {
        const up = easeOut(seg(t, 2.4, 6.5))
        return [V(STATION.x + 3, 3 + up * 3, 7), V(STATION.x - 10, 3 + up * 13, -6)]
      },
    },
    // 7. Xe Tải vàng nâng càng, bấm còi, rồi cả đội lên đường.
    {
      dur: 7,
      cast: ['plane', 'police', 'truck'],
      enter: () => {
        parkAtStation()
        truck.face.browTilt = -0.3
        plane.flying = true
        plane.engine = 1
      },
      update: (t) => {
        truck.fork.position.y = 0.7 + 1.1 * Math.sin(seg(t, 0.4, 2.0) * Math.PI)
        once(0.5, () => sfx.clank())
        once(1.7, () => sfx.clank())
        once(2.2, () => {
          sfx.horn()
          truck.sq.kick(-4)
          truck.setExpr('grin')
        })
        // Xe tải chạy ra đường, rẽ đông.
        const u = ease(seg(t, 3, 7))
        truck.root.position.z = L(-6.5, -1.8, Math.min(1, u * 1.8))
        truck.root.position.x = STATION.x + 10 + L(0, 26, Math.max(0, u * 1.6 - 0.6))
        truck.heading = L(N, E, seg(u, 0.2, 0.5))
        // Xe Cảnh Sát chạy ngang trên đường, Máy Bay bay qua trên cao.
        place(police, L(STATION.x - 20, STATION.x + 40, seg(t, 1.5, 7)), 1.8, E)
        police.siren = true
        once(1.6, () => sfx.siren(2.5))
        place(plane, L(STATION.x - 30, STATION.x + 45, seg(t, 0.5, 7)), -2, E, 14)
        plane.bank = -0.1
      },
      cam: (t) => {
        const u = ease(seg(t, 0, 7))
        return [V(STATION.x + L(16, 22, u), L(2.4, 4, u), L(4, 9, u)), V(STATION.x + L(10, 18, u), L(1.6, 4, u), -4)]
      },
    },
    // 8. Máy Bay bay qua núi, sông, cánh đồng.
    {
      dur: 11,
      cast: ['plane'],
      enter: () => {
        plane.flying = true
        plane.engine = 0.85
      },
      update: (t) => {
        const x = L(60, 226, seg(t, 0, 11))
        place(plane, x, 2 + 4 * Math.sin(t * 0.5), E, 22 + 2 * Math.sin(t * 0.7))
        plane.bank = -0.18 * Math.cos(t * 0.5)
        once(5, () => sfx.whoosh(true))
      },
      cam: (t) => {
        const p = plane.root.position
        return [V(p.x + 13 - t * 0.6, p.y + 3, p.z - 14), V(p.x - 3, p.y - 1, p.z + 6)]
      },
    },
    // 9. Ra-đa quét thấy bao tải khổng lồ trước nhà kho.
    {
      dur: 8,
      cast: ['plane'],
      enter: () => {
        place(plane, WAREHOUSE.x - 20, 2, E, 16)
        plane.flying = true
        plane.engine = 0.6
        sack.setEnabled(true)
        held.delete(sack)
        sack.position.set(WAREHOUSE.x - 2, 0, WAREHOUSE.z - 8.5)
        sack.rotation.set(0, 0, 0)
        sack.scaling.setAll(1.7)
        world.warehouseDoor(0.25)
        plane.face.lookY = -1
      },
      update: (t) => {
        plane.bank = 0.05 * Math.sin(t * 2)
        const center = () => V(WAREHOUSE.x - 6, 0.3, WAREHOUSE.z - 9)
        for (const at of [0.8, 1.8, 2.8]) once(at, () => {
          sfx.radar()
          fx.ring(center, 26, 1.6, '#2ee6ff')
        })
        once(3.9, () => {
          fx.icon('alert', above(plane, 6.5), 2.4, 2.2)
          sfx.gasp()
          plane.setExpr('grin')
          plane.face.open = 1.3
          plane.sq.kick(-4)
        })
        once(4.6, () => sfx.boing(0.8))
      },
      cam: (t) => {
        const u = ease(seg(t, 0, 8))
        return [V(L(WAREHOUSE.x - 38, WAREHOUSE.x - 30, u), L(24, 17, u), L(-20, -12, u)), V(WAREHOUSE.x - 4, L(6, 5, u), WAREHOUSE.z - 6)]
      },
    },
    // 10. Máy Bay gọi bạn (sóng điện thoại); Xe Cảnh Sát và Xe Tải nhận tin, tăng tốc.
    {
      dur: 6.5,
      cast: ['plane', 'police', 'truck'],
      enter: () => {
        place(plane, WAREHOUSE.x - 20, 2, W, 16)
        plane.flying = true
        plane.engine = 0.6
        plane.setExpr('grin')
      },
      update: (t) => {
        once(0.3, () => {
          sfx.ring()
          fx.icon('signal', above(plane, 7), 2.2, 2.4)
        })
        for (const at of [0.4, 0.9, 1.4]) once(at, () => fx.ring(() => plane.root.position.add(V(0, 3, 0)), 18, 1.2, '#2ee6ff'))
        once(1.5, () => sfx.ring())
        // Phần sau: hai xe trên đường.
        const x = L(92, 128, seg(t, 2.6, 6.5) ** 1.3)
        place(police, x + 6, -1.8, E)
        place(truck, x - 3, -1.8, E)
        once(3.0, () => {
          fx.icon('alert', above(police, 3.4), 1.4, 1.1)
          fx.icon('alert', above(truck, 4.2), 1.4, 1.1)
          sfx.gasp()
          police.sq.kick(-3)
          truck.sq.kick(-3)
          police.face.browTilt = -0.6
          truck.face.browTilt = -0.6
        })
        once(3.4, () => {
          police.siren = true
          sfx.siren(3)
          police.setExpr('grin')
          truck.setExpr('grin')
        })
      },
      cam: (t) => {
        if (t < 2.6) {
          const p = plane.root.position
          return [V(p.x - 13, p.y + 3, p.z + 2.5), V(p.x, p.y + 2.8, p.z)]
        }
        const x = police.root.position.x
        return [V(x - 8, 3.2, -12), V(x - 2, 1.6, 0)]
      },
    },
    // 11. Tên trộm lén ra, ôm bao chạy; Xe Cảnh Sát phanh kít chặn lại; tên trộm giơ tay, ngồi xuống.
    {
      dur: 10,
      cast: ['plane', 'police', 'thief'],
      enter: () => {
        place(plane, WAREHOUSE.x - 2, -6, W, 15)
        plane.flying = true
        plane.engine = 0.5
        place(thief, WAREHOUSE.x, WAREHOUSE.z - 7, S)
        thief.setExpr('grin')
        sack.setEnabled(true)
        held.delete(sack)
        sack.position.set(WAREHOUSE.x - 2, 0, WAREHOUSE.z - 8.5)
        sack.scaling.setAll(1.7)
        place(police, WAREHOUSE.x - 40, -1.8, E)
      },
      update: (t, dt) => {
        world.warehouseDoor(L(0.25, 1, seg(t, 0.1, 0.9)))
        once(0.9, () => sfx.sneak())
        // Bước ra, nghe tiếng động cơ, hoảng hốt.
        if (t < 2.3) thief.root.position.z = L(WAREHOUSE.z - 7, WAREHOUSE.z - 10, ease(seg(t, 0.9, 2.0)))
        once(2.0, () => {
          thief.setExpr('wow')
          thief.face.open = 1.4
          thief.face.lookY = 1
          thief.sq.kick(-4)
          fx.icon('alert', headOf(thief), 1.4, 1.1)
          sfx.gasp()
        })
        once(2.6, () => {
          sackSize = 1.7
          sack.scaling.setAll(1.2)
          sackOnBack()
          thief.setExpr('worried')
          thief.face.lookY = 0
          thief.face.browTilt = 0.7
        })
        if (t > 2.6 && t < 4.3) {
          thief.heading = W
          thief.root.position.x = L(WAREHOUSE.x, WAREHOUSE.x - 7, ease(seg(t, 2.6, 4.3)))
          if (Math.floor(t * 6) !== Math.floor((t - dt) * 6)) sfx.step()
        }
        // Xe Cảnh Sát lao tới, rẽ chặn đầu.
        const pu = seg(t, 2.4, 4.2)
        police.root.position.x = L(WAREHOUSE.x - 40, WAREHOUSE.x - 11.5, easeOut(pu))
        police.root.position.z = L(-1.8, WAREHOUSE.z - 10, ease(seg(pu, 0.55, 1)))
        police.heading = E - 0.6 * Math.sin(seg(pu, 0.55, 1) * Math.PI)
        if (t > 2.4) police.siren = true
        once(2.5, () => sfx.siren(4))
        once(3.9, () => {
          sfx.brake()
          fx.puff(police.root.position.clone(), 8, 2.5)
        })
        once(4.3, () => {
          thief.sq.kick(-5)
          thief.setExpr('wow')
          fx.icon('sweat', headOf(thief, 0.6), 1.6, 0.8)
          police.face.browTilt = -0.7
          police.sq.kick(-3)
          police.setExpr('smile')
        })
        thief.surrender = ease(seg(t, 4.5, 5)) * (1 - ease(seg(t, 6.6, 7.2)))
        thief.sit = ease(seg(t, 6.8, 7.6))
        once(6.8, () => {
          held.delete(sack)
          sack.position.copyFrom(thief.root.position.add(V(1.4, 0, 0.4)))
          sack.scaling.setAll(1.6)
          sfx.plop(0.5)
          thief.setExpr('sad')
          thief.face.browTilt = 0.8
          sfx.sorry()
        })
      },
      cam: (t) => {
        const u = ease(seg(t, 0, 10))
        return [V(WAREHOUSE.x - L(16, 13, u), 3.6, WAREHOUSE.z - 21), V(WAREHOUSE.x - L(5, 6, u), 1.7, WAREHOUSE.z - 9)]
      },
    },
    // 12. Thu hồi đồ: Máy Bay đáp xuống, mở cửa thùng, hạ cầu dốc; đồ nhảy từ bao vào thùng xe tải và thùng container.
    {
      dur: 11,
      cast: ['plane', 'police', 'truck', 'thief'],
      enter: () => {
        place(plane, WAREHOUSE.x + 12, WAREHOUSE.z - 13, E, 7)
        plane.flying = true
        plane.engine = 0.6
        place(truck, WAREHOUSE.x - 4.5, WAREHOUSE.z - 13.5, W)
        place(police, WAREHOUSE.x - 14, WAREHOUSE.z - 9, E)
        place(thief, WAREHOUSE.x - 11, WAREHOUSE.z - 6.5, S)
        thief.sit = 1
        thief.setExpr('sad')
        thief.face.browTilt = 0.8
        sack.setEnabled(true)
        held.delete(sack)
        sack.position.set(WAREHOUSE.x - 8, 0, WAREHOUSE.z - 10)
        sack.scaling.setAll(1.6)
        // Đồ trong bao: hiện lần lượt, bay vào thùng.
        const order: [TransformNode, () => Vector3][] = [
          [bag, truckSlot(0)],
          [toycar, truckSlot(1)],
          [basket, truckSlot(2)],
          [candy, truckSlot(3)],
          [ball, truckSlot(4)],
          [teddy, planeSlot(0)],
          [cookies, planeSlot(1)],
          [box1, planeSlot(2)],
          [box2, planeSlot(3)],
        ]
        order.forEach(([it, to], i) => {
          const at = 3.4 + i * 0.7
          putAt(it, sack.position.add(V(0, 1.2, 0)))
          it.setEnabled(false)
          pending.push([at - 0.01, () => {
            it.setEnabled(true)
            sackBody.scaling.set(1.15, 0.85, 1.15)
            sack.scaling.setAll(Math.max(0.6, 1.6 - i * 0.11))
          }])
          fly(it, at, 0.6, to, () => {
            sfx.plop(1 + i * 0.05)
            const target = to()
            if (i < 5) hold(it, truck.root, truck.bedSlots[i])
            else hold(it, plane.root, plane.holdSlots[i - 5])
            fx.float('star', target, 2, 0.5)
          }, 2.2)
        })
      },
      update: (t) => {
        const land = ease(seg(t, 0, 2))
        plane.root.position.y = 7 * (1 - land)
        if (t > 2) {
          plane.flying = false
          plane.engine = Math.max(0, 0.6 - (t - 2))
        }
        once(2.0, () => {
          sfx.boing(0.6)
          fx.puff(plane.root.position.clone(), 12, 5)
          plane.sq.kick(-4)
        })
        plane.door = ease(seg(t, 2.3, 3.3))
        once(2.4, () => sfx.clank())
        once(3.0, () => sfx.clank())
        truck.fork.position.y = 0.7 + 0.4 * Math.abs(Math.sin(t * 2.5)) * seg(t, 3.4, 4) * (1 - seg(t, 9.5, 10))
        truck.setExpr(t > 3.4 ? 'grin' : 'smile')
        police.face.lookX = -0.5
        once(10.2, () => {
          sfx.sparkle()
          sack.setEnabled(false)
          truck.sq.kick(-3)
          plane.setExpr('grin')
        })
      },
      cam: (t) => {
        const u = ease(seg(t, 0, 11))
        return [V(WAREHOUSE.x - L(2, 6, u), L(7, 5.5, u), WAREHOUSE.z - 30), V(WAREHOUSE.x + L(3, 1, u), 2, WAREHOUSE.z - 12)]
      },
    },
    // 13. Đoàn xe chở đồ qua cầu về phố; Máy Bay bay phía trên chỉ đường.
    {
      dur: 9,
      cast: ['plane', 'police', 'truck'],
      enter: () => {
        plane.flying = true
        plane.engine = 0.7
        truck.setExpr('grin')
        police.siren = true
        hold(bag, truck.root, truck.bedSlots[0])
        hold(toycar, truck.root, truck.bedSlots[1])
        hold(basket, truck.root, truck.bedSlots[2])
        hold(candy, truck.root, truck.bedSlots[3])
        hold(ball, truck.root, truck.bedSlots[4])
        for (const [i, it] of [teddy, cookies, box1, box2].entries()) hold(it, plane.root, plane.holdSlots[i])
      },
      update: (t) => {
        const p = L(176, 124, seg(t, 0, 9))
        place(police, p, -1.8, W, roadY(p))
        place(truck, p + 9, -1.8, W, roadY(p + 9))
        place(plane, p + 4, -1, W, 7.5 + 0.5 * Math.sin(t))
        police.root.rotation.z = Math.atan2(roadY(p - 1) - roadY(p + 1), 2) * -1
        truck.root.rotation.z = Math.atan2(roadY(p + 8) - roadY(p + 10), 2) * -1
        once(1.4, () => {
          fx.icon('arrow', above(plane, 6.5), 2.4, 2.0)
          sfx.sparkle()
        })
        once(4.5, () => {
          sfx.horn()
          truck.sq.kick(-3)
        })
        once(5.5, () => sfx.laugh())
      },
      cam: () => {
        const c = police.root.position.x + 5
        return [V(c - 4, 8.5, 30), V(c, 4.5, 0)]
      },
    },
    // 14. Về phố: mọi người ùa ra, đồ bay về tay chủ.
    {
      dur: 9,
      cast: ['plane', 'police', 'truck', 'granny', 'kid', 'shop', 'woman', 'man'],
      enter: () => {
        police.root.rotation.z = truck.root.rotation.z = 0
        hold(bag, truck.root, truck.bedSlots[0])
        hold(toycar, truck.root, truck.bedSlots[1])
        hold(basket, truck.root, truck.bedSlots[2])
        hold(candy, truck.root, truck.bedSlots[3])
        hold(ball, truck.root, truck.bedSlots[4])
        for (const [i, it] of [teddy, cookies, box1, box2].entries()) hold(it, plane.root, plane.holdSlots[i])
        place(granny, 7, 5.4, S)
        place(kid, 9.4, 5.6, S)
        place(shop, 11.6, 5.8, S)
        place(woman, 14, 5.6, S)
        place(man, 16.2, 5.6, S)
        for (const p of [granny, kid, shop, woman, man]) {
          p.setExpr('sad')
          p.face.browTilt = 0.5
        }
        plane.flying = true
        plane.engine = 0.6
        police.siren = true
        const gives: [number, TransformNode, Person, Vector3, number][] = [
          [3.6, bag, granny, V(0, -0.35, 0.1), 0],
          [4.6, toycar, kid, V(0, -0.05, 0.3), 1],
          [5.6, basket, shop, V(0, -0.2, 0.3), 0.8],
          [6.4, candy, woman, V(0, -0.2, 0.1), 0],
          [7.2, ball, man, V(0, -0.15, 0.25), 0.6],
        ]
        for (const [at, it, p, off, h] of gives) {
          fly(it, at, 0.7, () => worldOf(p.hand, off), () => {
            hold(it, p.hand, off)
            p.hold = h
            p.setExpr('grin')
            p.face.browTilt = 0
            p.sq.kick(-4)
            fx.float('heart', worldOf(p.head, V(0, 0.6, 0)), 4)
            sfx.sparkle()
          }, 2.4)
        }
      },
      update: (t) => {
        const u = easeOut(seg(t, 0, 2.6))
        place(truck, L(44, 18.5, u), -1.6, W)
        place(police, L(32, -3, u), -1.8, W)
        place(plane, L(44, 25, u), -1, W, L(10, 6, u))
        if (t > 2.6) police.siren = false
        once(2.4, () => sfx.brake())
        once(2.6, () => sfx.horn())
        // Mọi người chạy ra đón.
        for (const [p, z0] of [
          [granny, 5.4],
          [kid, 5.6],
          [shop, 5.8],
          [woman, 5.6],
          [man, 5.6],
        ] as [Person, number][]) {
          p.root.position.z = L(z0, 3.0, ease(seg(t, 1.2, 2.8)))
          if (p.face.expr === 'grin') p.hop = Math.max(0, Math.sin(t * 7)) * 0.35
        }
        once(1.4, () => fx.icon('alert', headOf(granny), 1.2, 0.9))
      },
      cam: (t) => {
        const u = ease(seg(t, 0, 9))
        return [V(L(4, 6, u), L(4.4, 4, u), -9.5), V(L(10, 11, u), 1.8, 2.8)]
      },
    },
    // 15. Mọi người reo mừng, cảm ơn Đội Giải Cứu; gấu bông và bánh bay về quầy.
    {
      dur: 7,
      cast: ['plane', 'police', 'truck', 'granny', 'kid', 'shop', 'woman', 'man'],
      enter: () => {
        place(truck, 22, -1.6, W)
        place(police, 1, -1.8, W)
        place(plane, 27, -1, W, 6)
        plane.flying = true
        plane.engine = 0.6
        plane.door = 1
        place(granny, 7, 3, S)
        place(kid, 9.4, 3, S)
        place(shop, 11.6, 3, S)
        place(woman, 14, 3, S)
        place(man, 16.2, 3, S)
        hold(bag, granny.hand, V(0, -0.35, 0.1))
        hold(toycar, kid.hand, V(0, -0.25, 0.25))
        hold(basket, shop.hand, V(0, -0.2, 0.3))
        hold(candy, woman.hand, V(0, -0.2, 0.1))
        hold(ball, man.hand, V(0, -0.15, 0.25))
        for (const [i, it] of [teddy, cookies, box1, box2].entries()) hold(it, plane.root, plane.holdSlots[i])
        for (const p of [granny, kid, shop, woman, man]) p.setExpr('grin')
        for (const v of vehicles) v.setExpr('grin')
        fly(teddy, 0.6, 0.9, () => V(STALL.x, 1.22, STALL.z - 0.2), () => putAt(teddy, V(STALL.x, 1.22, STALL.z - 0.2), S), 3)
        fly(cookies, 1.0, 0.9, () => V(STALL.x + 1.4, 1.22, STALL.z - 0.2), () => putAt(cookies, V(STALL.x + 1.4, 1.22, STALL.z - 0.2)), 3)
        fly(box1, 1.4, 0.9, () => V(STALL.x + 3.6, 0, STALL.z - 0.6), () => putAt(box1, V(STALL.x + 3.6, 0, STALL.z - 0.6)), 3)
        fly(box2, 1.8, 0.9, () => V(STALL.x + 4.4, 0, STALL.z - 0.3), () => putAt(box2, V(STALL.x + 4.4, 0, STALL.z - 0.3)), 3)
      },
      update: (t) => {
        for (const [i, p] of [granny, kid, shop, woman, man].entries()) {
          p.cheer = ease(seg(t, 2.2 + i * 0.1, 2.6 + i * 0.1)) * (i === 1 ? 0.6 : 1)
          p.hop = t > 2.2 ? Math.max(0, Math.sin(t * 7 + i)) * 0.5 : 0
          p.heading = S + 0.3 * Math.sin(t * 2 + i)
        }
        police.hop = t > 2.4 ? Math.max(0, Math.sin(t * 6)) * 0.5 : 0
        truck.hop = t > 2.6 ? Math.max(0, Math.sin(t * 6 + 1)) * 0.5 : 0
        plane.bank = t > 2.4 ? 0.2 * Math.sin(t * 3) : 0
        police.siren = t > 2.4
        once(2.2, () => {
          sfx.cheer()
          fx.confetti(V(10, 0, 1), 90, 22)
        })
        once(3.4, () => {
          for (const p of [granny, kid, shop, woman, man]) fx.float('heart', worldOf(p.head, V(0, 0.6, 0)), 3)
        })
        once(4.6, () => sfx.horn())
        once(5.0, () => fx.float('star', plane.root.position.add(V(0, 5, 0)), 6, 0.9))
      },
      cam: (t) => {
        const a = L(-0.35, 0.25, ease(seg(t, 0, 7)))
        return [V(11 + Math.sin(a) * 11.5, 4.2, 1.5 - Math.cos(a) * 11.5), V(11, 2.8, 2)]
      },
    },
    // 16. Tên trộm cúi đầu xin lỗi; mọi người tha thứ; Xe Cảnh Sát gật đầu, đưa tên trộm đi.
    {
      dur: 8,
      cast: ['police', 'thief', 'granny', 'kid', 'shop', 'woman', 'man'],
      enter: () => {
        place(thief, 9, 0.6, N)
        place(police, 4.6, -0.6, E)
        place(granny, 6.6, 3.6, S + 0.3)
        place(kid, 8.3, 3.9, S + 0.1)
        place(shop, 10.4, 3.9, S - 0.1)
        place(woman, 12.2, 3.6, S - 0.3)
        place(man, 14, 3.4, S - 0.5)
        hold(bag, granny.hand, V(0, -0.35, 0.1))
        hold(toycar, kid.hand, V(0, -0.25, 0.25))
        kid.hold = 0.6
        hide(basket)
        hide(candy)
        hide(ball)
        putAt(teddy, V(STALL.x, 1.22, STALL.z - 0.2), S)
        putAt(cookies, V(STALL.x + 1.4, 1.22, STALL.z - 0.2))
        putAt(box1, V(STALL.x + 3.6, 0, STALL.z - 0.6))
        putAt(box2, V(STALL.x + 4.4, 0, STALL.z - 0.3))
        thief.setExpr('sad')
        thief.face.browTilt = 0.8
        for (const p of [granny, kid, shop, woman, man]) {
          p.setExpr('worried')
          p.face.browTilt = -0.2
        }
        police.face.browTilt = -0.4
      },
      update: (t) => {
        thief.bow = ease(seg(t, 0.5, 1.1)) * (1 - ease(seg(t, 2.8, 3.3)))
        once(0.6, () => {
          sfx.sorry()
          fx.icon('sweat', headOf(thief, 0.7), 1.8, 0.8)
        })
        once(3.4, () => {
          police.sq.kick(-3)
          sfx.boing(0.7)
        })
        once(3.9, () => {
          police.sq.kick(-3)
          sfx.boing(0.7)
          police.face.browTilt = 0
        })
        once(4.6, () => {
          for (const p of [granny, kid, shop, woman, man]) {
            p.setExpr('smile')
            p.face.browTilt = 0
          }
          fx.float('heart', worldOf(granny.head, V(0, 0.6, 0)), 4)
          fx.float('heart', worldOf(kid.head, V(0, 0.6, 0)), 3)
          sfx.sparkle()
          thief.setExpr('worried')
        })
        granny.wave = seg(t, 4.8, 5.2)
        // Tên trộm đi theo Xe Cảnh Sát.
        const u = seg(t, 5.8, 8)
        if (u > 0) {
          thief.heading = W
          thief.root.position.x = L(9, 3, u)
          police.root.position.x = L(4.6, -2, u)
          police.heading = W
          police.setExpr('smile')
        }
      },
      cam: () => [V(10.5, 2.6, -6.5), V(8.2, 1.6, 1.8)],
    },
    // 17. Buổi tối về trạm: Máy Bay ngáp, Xe Tải cười.
    {
      dur: 8,
      tod: (t) => L(0.3, 1, seg(t, 0, 8)),
      cast: ['plane', 'police', 'truck'],
      enter: () => {
        parkAtStation()
      },
      update: (t) => {
        const u = ease(seg(t, 0, 3))
        plane.root.position.y = 8 * (1 - u)
        plane.flying = t < 3
        plane.engine = t < 3 ? 0.5 : Math.max(0, 0.5 - (t - 3))
        once(3.0, () => {
          sfx.boing(0.6)
          plane.sq.kick(-3)
        })
        police.root.position.z = L(4, -7, ease(seg(t, 0, 2.5)))
        police.heading = S
        truck.root.position.z = L(3, -6.5, ease(seg(t, 0.4, 3)))
        truck.heading = S
        // Quay đầu xe ra đường sau khi đỗ.
        if (t > 2.5) police.heading = L(S, N, ease(seg(t, 2.5, 3.3)))
        if (t > 3) truck.heading = L(S, N, ease(seg(t, 3, 3.8)))
        once(3.9, () => {
          plane.setExpr('yawn')
          plane.face.open = 0.35
          sfx.yawn()
        })
        once(5.3, () => {
          plane.setExpr('smile')
          plane.face.open = 0.7
        })
        once(5.6, () => {
          truck.setExpr('grin')
          sfx.laugh()
        })
        truck.hop = t > 5.6 && t < 7 ? Math.max(0, Math.sin(t * 10)) * 0.3 : 0
        once(6.4, () => police.setExpr('grin'))
      },
      cam: (t) => {
        const u = ease(seg(t, 0, 8))
        return [V(STATION.x - 3, L(4.8, 3.8, u), L(11, 9.5, u)), V(STATION.x - 3, 2.4, -8)]
      },
    },
    // 18. Chuông báo khẩn cấp: gấu bông bị kẹt trên đỉnh núi.
    {
      dur: 8,
      tod: () => 1.3,
      cast: ['plane', 'police', 'truck'],
      enter: () => {
        parkAtStation()
        plane.face.open = 0.6
        teddyPeak.setEnabled(true)
        teddyPeak.position.copyFrom(PEAK.add(V(0, 0.6, 0)))
        teddyPeak.rotation.y = S + 0.5
      },
      update: (t) => {
        once(0.7, () => {
          world.alarm(true)
          sfx.beeps()
        })
        once(1.3, () => {
          for (const v of vehicles) {
            v.face.open = 1.4
            v.sq.kick(-4)
            v.setExpr('wow')
          }
          fx.icon('alert', above(plane, 6.8), 1.8, 1.8)
          fx.icon('alert', above(police, 3.4), 1.8, 1.1)
          fx.icon('alert', above(truck, 4.2), 1.8, 1.2)
          sfx.gasp()
        })
        once(2.0, () => sfx.beeps())
        // Ngọn núi: gấu bông lắc lư, cảnh báo, khóc.
        teddyPeak.rotation.z = 0.15 * Math.sin(t * 6)
        once(3.4, () => {
          fx.icon('warn', () => teddyPeak.position.add(V(0, 3.6, 0)), 4.4, 2.2)
          sfx.beeps()
        })
        once(4.0, () => sfx.cry())
        if (t > 3.6 && Math.floor(t * 2.5) !== Math.floor((t - 0.016) * 2.5)) fx.tear(teddyPeak.position.add(V(0.3 * Math.sin(t * 9), 1.5, 0.4)), Math.sin(t * 9) > 0 ? 1 : -1)
      },
      cam: (t) => {
        if (t < 3.2) {
          const u = ease(seg(t, 0, 3.2))
          return [V(STATION.x - 3, 3.6, L(11.5, 9.5, u)), V(STATION.x - 3, 2.8, -8)]
        }
        const u = ease(seg(t, 3.2, 8))
        return [V(PEAK.x - L(13, 7, u), PEAK.y + L(5, 2.6, u), PEAK.z - L(13, 7, u)), V(PEAK.x, PEAK.y + 2, PEAK.z)]
      },
    },
    // 19. Cả đội lại xuất phát!
    {
      dur: 9,
      tod: (t) => L(1.3, 1.5, seg(t, 0, 9)),
      cast: ['plane', 'police', 'truck'],
      enter: () => {
        parkAtStation()
        for (const v of vehicles) {
          v.setExpr('grin')
          v.face.browTilt = -0.5
        }
        world.alarm(true)
      },
      update: (t) => {
        plane.engine = ease(seg(t, 0.3, 1.4))
        once(1.4, () => {
          plane.flying = true
          sfx.whoosh(true)
          fx.puff(plane.root.position.clone(), 10, 4)
        })
        const up = ease(seg(t, 1.4, 4.5))
        plane.root.position.y = 14 * up
        const go = ease(seg(t, 4, 9))
        plane.root.position.x = STATION.x - 11 + 60 * go
        plane.root.position.z = -8 + 40 * go
        plane.heading = L(N, dirTo(60, 40), seg(t, 3.5, 4.5))
        plane.bank = -0.25 * Math.sin(seg(t, 3.5, 6) * Math.PI)
        once(1.0, () => {
          police.siren = true
          sfx.siren(4)
        })
        const pu = ease(seg(t, 2, 7))
        police.root.position.z = L(-7, 2, Math.min(1, pu * 1.8))
        police.root.position.x = STATION.x + L(0, 30, Math.max(0, pu * 1.6 - 0.6))
        police.heading = L(N, E, seg(pu, 0.25, 0.55))
        once(2.6, () => sfx.horn())
        const tu = ease(seg(t, 2.8, 8))
        truck.root.position.z = L(-6.5, -1.8, Math.min(1, tu * 1.8))
        truck.root.position.x = STATION.x + 10 + L(0, 24, Math.max(0, tu * 1.6 - 0.6))
        truck.heading = L(N, E, seg(tu, 0.2, 0.5))
        once(5, () => fx.float('star', plane.root.position.add(V(0, 5, 0)), 6, 1))
      },
      cam: (t) => {
        const u = ease(seg(t, 0, 9))
        const p = plane.root.position
        return [V(STATION.x + L(4, 2, u), L(3.6, 6, u), L(11, 13, u)), V(L(STATION.x - 6, p.x, ease(seg(t, 1, 5))), L(2.6, p.y + 2, ease(seg(t, 1, 5))), L(-8, p.z, ease(seg(t, 1, 5))))]
      },
    },
  ]
  const TOTAL = shots.reduce((s, x) => s + x.dur, 0)

  // Việc hẹn giờ trong cảnh (đặt lúc vào cảnh).
  let pending: [number, () => void][] = []

  // ---------------------------------------------------------------- Chạy kịch bản
  let shotIdx = -1
  let shotT = 0
  let elapsed = 0
  let playing = false
  let ended = false
  const jet = new sfx.Jet()
  const lastPos = new Map<object, Vector3>()

  const enterShot = (i: number) => {
    shotIdx = i
    shotT = 0
    tPrev = -1
    pending = []
    reset()
    const sh = shots[i]
    for (const [k, a] of Object.entries(actors)) a.root.setEnabled(sh.cast.includes(k))
    if (!sh.cast.includes('thief')) {
      if (held.get(sack)?.node === thief.root) sack.setEnabled(false)
    }
    world.setTime(0)
    sh.enter?.()
    lastPos.clear()
  }

  const step = (dt: number) => {
    const sh = shots[shotIdx]
    tNow = shotT
    world.setTime(sh.tod ? sh.tod(shotT) : 0)
    pending = pending.filter(([at, fn]) => {
      if (tNow >= at) {
        fn()
        return false
      }
      return true
    })
    sh.update(shotT, dt)
    runFlights(shotT)
    tPrev = tNow
    // Tốc độ chạy suy từ quãng đường đi được (để quay bánh, vung tay chân).
    for (const a of [...vehicles, ...people]) {
      const p = a.root.position
      const last = lastPos.get(a)
      if (last && dt > 0) {
        const dx = p.x - last.x
        const dz = p.z - last.z
        const fwd = Math.sin(a.root.rotation.y) * dx + Math.cos(a.root.rotation.y) * dz
        const sp = Math.min(40, Math.hypot(dx, dz) / dt)
        if (a instanceof Vehicle) a.speed = Math.sign(fwd) * sp
        else a.speed = sp
      }
      lastPos.set(a, p.clone())
    }
    // Âm thanh động cơ phản lực theo máy bay (khi có mặt trong cảnh).
    jet.set(sh.cast.includes('plane') ? plane.engine * 0.8 : 0)
  }

  const animate = (dt: number) => {
    for (const v of vehicles) v.update(dt)
    for (const p of people) p.update(dt)
    resolveHeld()
    if (sack.isEnabled()) {
      // Bao tải lắc nhẹ, bẹp ra rồi phồng lại.
      sackBody.scaling = Vector3.Lerp(sackBody.scaling, V(1, 1, 1), Math.min(1, dt * 8))
    }
    fx.update(dt)
  }

  const setCamera = () => {
    const sh = shots[shotIdx]
    const [pos, target] = sh.cam(shotT)
    camera.position.copyFrom(pos)
    camera.setTarget(target)
    const aspect = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight())
    // Màn hình ngang: giữ góc nhìn dọc; màn hình dọc: giữ bề ngang như màn hình gần vuông.
    const vfov = 0.78
    camera.fov = 2 * Math.atan(Math.tan(vfov / 2) * Math.max(aspect, 1.05))
    // Bóng đổ quanh chỗ camera đang nhìn.
    sun.position.copyFrom(target.subtract(sun.direction.scale(80)))
  }

  const ro = new ResizeObserver(() => engine.resize())
  ro.observe(canvas)

  enterShot(0)
  step(0)
  animate(0)
  setCamera()

  // Đợi mô hình, ảnh và shader (tối đa READY_TIMEOUT_MS) rồi mới chạy.
  await Promise.race([Promise.all([world.ready, scene.whenReadyAsync()]), new Promise((r) => window.setTimeout(r, READY_TIMEOUT_MS))])
  events.onLoad?.(1)

  let time = 0
  engine.runRenderLoop(() => {
    const dt = Math.min(0.05, engine.getDeltaTime() / 1000)
    time += dt
    if (playing) {
      shotT += dt
      elapsed += dt
      if (shotT >= shots[shotIdx].dur) {
        if (shotIdx + 1 < shots.length) {
          enterShot(shotIdx + 1)
        } else {
          shotT = shots[shotIdx].dur
          playing = false
          ended = true
          jet.set(0)
          events.onEnd()
        }
      }
      step(dt)
      animate(dt)
    } else {
      // Tạm dừng: nhân vật vẫn chớp mắt, thở nhẹ, nhưng kịch bản đứng yên.
      for (const v of vehicles) v.face.update(dt)
      for (const p of people) p.face.update(dt)
    }
    world.update(playing ? dt : 0, time)
    setCamera()
    scene.render()
  })

  const handle: RescueHandle = {
    play: () => {
      if (ended) return handle.restart()
      playing = true
    },
    pause: () => {
      playing = false
      jet.set(0)
    },
    restart: () => {
      ended = false
      elapsed = 0
      enterShot(0)
      playing = true
    },
    seek: (t: number) => {
      let i = 0
      let start = 0
      while (i < shots.length - 1 && t >= start + shots[i].dur) start += shots[i++].dur
      enterShot(i)
      elapsed = start
      const target = Math.min(shots[i].dur - 0.01, t - start)
      while (shotT < target) {
        const dt = Math.min(1 / 30, target - shotT)
        shotT += dt
        elapsed += dt
        step(dt)
        animate(dt)
      }
      ended = false
    },
    get playing() {
      return playing
    },
    progress: () => Math.min(1, elapsed / TOTAL),
    destroy: () => {
      jet.stop()
      ro.disconnect()
      engine.stopRenderLoop()
      scene.dispose()
      engine.dispose()
    },
  }
  return handle
}
