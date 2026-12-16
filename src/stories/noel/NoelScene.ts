// Phim hoạt hình 3D "Ông già Noel đi thu ước mơ" (three.js), không có chữ, không có lời đọc: hình, nhạc và tiếng
// hiệu ứng kể chuyện. Chỉ được tải khi mở truyện.
//
// Kịch bản (bản nháp 1 trên Claude Design, khoảng 2 phút 50 giây):
//   1. Bắc Cực dưới cực quang · 2. Ông Noel ngủ gật, đồng hồ điểm, thức dậy, thấy ánh ước mơ bay lên, cầm lọ rỗng
//   3. Xe trượt cất cánh, bay trên mây · 4–7. Thu ước mơ ở phố nhà ống (xe đạp), làng biển (diều cá), bản núi
//   (hộp bút màu), xứ tuyết (gấu bông, bị gió cuốn quanh cây thông, đuổi theo bắt lại)
//   8. Đổ sao vào cỗ máy, quà chạy trên băng chuyền vào túi · 9–10. Tặng quà: kẹt bụng ở ban công, đặt quà cạnh
//   giường, trước cửa, trên bậc thang; chui ống khói hắt xì ra khói trái tim; ăn bánh quy, nhận tranh của bé
//   11. Bình minh: các bé chơi với quà, nhảy cẫng vẫy xe trượt · 12. Ông Noel treo tranh, ngủ; ước mơ mới bay lên.
// Mỗi đoạn quay là một hàm thuần theo thời gian (update(t)), nên tua tới đâu cũng dựng lại đúng hình.

import * as THREE from 'three'
import { buildBag, buildGift, buildJar, buildKid, buildReindeer, buildSanta, buildSleigh, buildWishBubble, buildWishItem, buildWishStar, KIDS, type Kid, type WishKind } from './characters'
import { disposeKit, glow, halo, mat, part, rbox, sphere, star5, tube, type V3 } from './kit'
import * as S from './noelSound'
import type { NoelMusic } from './noelSound'
import { buildSets, drawingMaterial, type BedroomVariant, type NoelSet, type SetKey } from './sets'

export type NoelHandle = {
  play: () => void
  pause: () => void
  restart: () => void
  /** Nhảy tới giây thứ `t` của phim. */
  seek: (t: number) => void
  readonly playing: boolean
  /** Tiến độ (0…1) của cả phim. */
  progress: () => number
  destroy: () => void
}

export type NoelEvents = {
  /** Tiến độ dựng cảnh (0…1). */
  onLoad?: (k: number) => void
  onEnd: () => void
  music: NoelMusic
}

// ---------------------------------------------------------------- Tiện ích thời gian

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))
const ease = (u: number) => u * u * (3 - 2 * u)
const easeOut = (u: number) => 1 - (1 - u) ** 3
const L = (a: number, b: number, u: number) => a + (b - a) * u
/** Lên rồi xuống (0 → 1 → 0) trong khoảng [a, b], giữ ở 1 giữa a+r và b−r. */
const hold = (t: number, a: number, b: number, r = 0.4) => ease(seg(t, a, a + r)) * (1 - ease(seg(t, b - r, b)))
const LV = (a: V3, b: V3, u: number): V3 => [L(a[0], b[0], u), L(a[1], b[1], u), L(a[2], b[2], u)]
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]

function kv(t: number, k: [number, V3][]): V3 {
  if (t <= k[0][0]) return k[0][1]
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) return LV(k[i - 1][1], k[i][1], ease((t - k[i - 1][0]) / (k[i][0] - k[i - 1][0])))
  return k[k.length - 1][1]
}

type Shot = {
  set: SetKey
  dur: number
  dawn?: boolean
  variant?: BedroomVariant
  enter: () => void
  update: (t: number) => void
  cam: (t: number) => [V3, V3, number?]
}

const KEYS: BedroomVariant[] = ['city', 'sea', 'mountain', 'snow']
const WISH: Record<BedroomVariant, WishKind> = { city: 'bike', sea: 'kite', mountain: 'crayons', snow: 'teddy' }
const GIFT: Record<BedroomVariant, [string, string]> = { city: ['#4a8fe7', '#ffd54f'], sea: ['#ffcf4a', '#e53935'], mountain: ['#5cc98a', '#7e57c2'], snow: ['#ff8fbf', '#ffffff'] }
const TOTAL_FADE_OUT = 3.5

export async function createNoelScene(canvas: HTMLCanvasElement, events: NoelEvents): Promise<NoelHandle> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  try {
    return await build(renderer, canvas, events)
  } catch (e) {
    renderer.dispose()
    disposeKit()
    throw e
  }
}

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

async function build(renderer: THREE.WebGLRenderer, canvas: HTMLCanvasElement, events: NoelEvents): Promise<NoelHandle> {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 2000)
  const resize = () => {
    const w = canvas.clientWidth || 1
    const h = canvas.clientHeight || 1
    renderer.setSize(w, h, false)
    camera.aspect = w / h
  }
  resize()
  const load = (k: number) => events.onLoad?.(k)

  // ---------------------------------------------------------------- Bối cảnh
  load(0.02)
  await frame()
  const made: THREE.BufferGeometry[] = []
  const sets = buildSets(made)
  load(0.35)
  await frame()

  // ---------------------------------------------------------------- Nhân vật
  const santa = buildSanta()
  const d1 = buildReindeer('#b07a4f', '#f3dcc4')
  const d2 = buildReindeer('#7a4e33', '#e7c9a8', '#2e7d32')
  const DEER_BASE: [typeof d1, V3][] = [
    [d1, [-0.45, 0.3, 2.3]],
    [d2, [0.45, 0.45, 2.5]],
  ]
  const team = new THREE.Group()
  team.rotation.order = 'YXZ'
  team.add(buildSleigh())
  const seat = new THREE.Object3D()
  seat.position.set(0, 0.35, -0.15)
  seat.scale.setScalar(0.82)
  team.add(seat)
  const bagSpot = new THREE.Object3D()
  bagSpot.position.set(0, 0.6, -0.75)
  bagSpot.rotation.y = 0.3
  bagSpot.scale.setScalar(0.9)
  team.add(bagSpot)
  const deer = new THREE.Group()
  team.add(deer)
  const rein = mat('#ffc531', 0.4)
  deer.add(tube([[-0.4, 0.9, 0.9], [-0.42, 0.95, 1.6], [-0.45, 1.05, 2.35]], 0.015, rein))
  deer.add(tube([[0.4, 0.9, 0.9], [0.43, 1.0, 1.7], [0.45, 1.2, 2.55]], 0.015, rein))

  // Lọ ước mơ: tối đa 4 ngôi sao.
  const jar = buildJar(0)
  const jarStars: THREE.Object3D[] = []
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4
    const s = part(star5(), glow('#ffe27a'), [Math.cos(a) * 0.05, 0.07 + (i % 3) * 0.07, Math.sin(a) * 0.05], 0.05, [0.3 * i, a, 0], false)
    jar.add(s)
    jarStars.push(s)
  }
  const jarHalo = halo('#ffd54f', 0.9, 0.55)
  jarHalo.position.y = 0.16
  jar.add(jarHalo)
  const setJar = (n: number) => {
    jarStars.forEach((s, i) => (s.visible = i < n))
    jarHalo.visible = n > 0
    jarHalo.scale.setScalar(0.5 + n * 0.15)
  }
  const bagFull = buildBag(true)
  const bagFlat = buildBag(false)
  const kidSleep = Object.fromEntries(KEYS.map((k) => [k, buildKid(KIDS[k], true)])) as Record<BedroomVariant, Kid>
  const kidAwake = Object.fromEntries(KEYS.map((k) => [k, buildKid(KIDS[k], false)])) as Record<BedroomVariant, Kid>
  const bubble = Object.fromEntries(KEYS.map((k) => [k, buildWishBubble(WISH[k], 0.55)])) as Record<BedroomVariant, THREE.Group>
  const gift = Object.fromEntries(KEYS.map((k) => [k, buildGift(GIFT[k][0], GIFT[k][1], 0.45)])) as Record<BedroomVariant, THREE.Group>
  const toy = Object.fromEntries(KEYS.map((k) => [k, buildWishItem(WISH[k])])) as Record<BedroomVariant, THREE.Group>
  const flyStar = buildWishStar(0.12)
  const pour = [0, 1, 2, 3].map(() => buildWishStar(0.1))
  const paper = part(rbox(0.5, 0.38, 0.012, 0.004), drawingMaterial(), [0, 0, 0], 1, undefined, false)
  const kidPaper = part(rbox(0.5, 0.38, 0.012, 0.004), drawingMaterial(), [0, 0, 0], 1, undefined, false)
  const kiteString = tube([[2.0, 1.2, 4.3], [2.6, 2.4, 2.4], [3.1, 3.7, 0.4], [3.4, 4.9, -1.4]], 0.01, mat('#ffffff'))
  const trail = new THREE.Group()
  const trailBits: THREE.Mesh[] = []
  for (let i = 0; i < 36; i++) {
    const b = part(sphere(), glow(i % 2 ? '#fff6c9' : '#bfe6ff'), [0, 0, 0], 0.05, undefined, false)
    trail.add(b)
    trailBits.push(b)
  }
  load(0.45)
  await frame()

  const ACTORS: THREE.Object3D[] = [team, santa.root, jar, bagFull, bagFlat, flyStar, ...pour, paper, kidPaper, kiteString, trail]
  for (const k of KEYS) ACTORS.push(kidSleep[k].root, kidAwake[k].root, bubble[k], gift[k], toy[k])

  const resetAll = () => {
    for (const a of ACTORS) {
      a.removeFromParent()
      a.position.set(0, 0, 0)
      a.rotation.set(0, 0, 0)
      a.scale.setScalar(1)
      a.visible = true
    }
    team.rotation.order = 'YXZ'
    deer.visible = true
    for (const [d, p] of DEER_BASE) {
      const r = d
      deer.add(r.root)
      r.root.position.set(...p)
      r.root.rotation.set(0, 0, 0)
      r.head.rotation.set(-0.15, 0, 0)
      r.legs.forEach((l) => l.rotation.set(0, 0, 0))
    }
    santa.armL.rotation.set(0, 0, 0)
    santa.armR.rotation.set(0, 0, 0)
    santa.head.rotation.set(0, 0, 0)
    for (const k of KEYS) {
      kidSleep[k].head.rotation.set(0, 0, 0)
      kidAwake[k].head.rotation.set(0, 0, 0)
    }
    setJar(0)
    const m = sets.inside.marks.machine
    m.position.set(1.6, 0, -3.2)
    m.scale.setScalar(0.85)
    m.userData.gearSpeed = 0.3
    sets.north.marks.dreams.visible = false
    sets.snow.marks.heart.visible = false
  }

  // ---------------------------------------------------------------- Vị trí mốc (toạ độ thế giới)
  for (const s of Object.values(sets)) s.scene.updateMatrixWorld(true)
  const W = (s: SetKey, n: string): V3 => {
    const v = sets[s].marks[n].getWorldPosition(new THREE.Vector3())
    return [v.x, v.y, v.z]
  }
  const CITY_WIN = W('city', 'window')
  const CITY_BAL = W('city', 'balcony')
  const SEA_WIN = W('sea', 'window')
  const SEA_DOOR = W('sea', 'door')
  const SEA_GIFT = W('sea', 'giftDoor')
  const MT_WIN = W('mountain', 'window')
  const MT_STEPS = W('mountain', 'steps')
  const SNOW_WIN = W('snow', 'window')
  const CHIMNEY = W('snow', 'chimney')
  const PINE = W('snow', 'pine')
  const BED_HEAD = W('bedroom', 'head')
  const BED_WIN = W('bedroom', 'window')
  const BED_GIFT = W('bedroom', 'gift')
  const PAPER = W('bedroom', 'paper')
  const MANTEL = W('inside', 'mantel')
  const FUNNEL = W('inside', 'funnel')
  const DOOR = W('inside', 'door')
  const BAG = W('inside', 'bag')
  const DEER1 = W('inside', 'deer1')
  const DEER2 = W('inside', 'deer2')

  // ---------------------------------------------------------------- Trạng thái chạy
  let cur: NoelSet = sets.north
  let tNow = 0
  let tPrev = -1
  let seeking = false
  /** Đúng khung hình vượt qua mốc `a` (dùng cho tiếng động; tắt khi tua). */
  const hit = (a: number) => !seeking && tPrev < a && tNow >= a
  const put = (o: THREE.Object3D, parent: THREE.Object3D, pos?: V3, rotY?: number, scale?: number) => {
    if (o.parent !== parent) parent.add(o)
    if (pos) o.position.set(...pos)
    if (rotY !== undefined) o.rotation.y = rotY
    if (scale !== undefined) o.scale.setScalar(scale)
    return o
  }
  const tmpV = new THREE.Vector3()
  const worldOf = (o: THREE.Object3D): V3 => {
    o.updateWorldMatrix(true, false)
    o.getWorldPosition(tmpV)
    return [tmpV.x, tmpV.y, tmpV.z]
  }

  // ---------------------------------------------------------------- Động tác

  /** Tuần lộc phi: chân đá, thân nhấp nhô, đầu gật. k = độ mạnh. */
  const gallop = (t: number, k = 1) => {
    DEER_BASE.forEach(([d, p], i) => {
      const r = d
      const w = t * 10 + i * 0.8
      r.legs[0].rotation.x = Math.sin(w) * 0.75 * k
      r.legs[1].rotation.x = Math.sin(w + 0.6) * 0.75 * k
      r.legs[2].rotation.x = Math.sin(w + Math.PI) * 0.75 * k
      r.legs[3].rotation.x = Math.sin(w + Math.PI + 0.6) * 0.75 * k
      r.root.position.y = p[1] + Math.abs(Math.sin(w)) * 0.08 * k
      r.head.rotation.x = -0.15 + Math.sin(w) * 0.1 * k
    })
  }

  /** Đặt cả đoàn xe trượt (bay thì nhấp nhô nhẹ). */
  const teamAt = (scene: THREE.Scene, t: number, p: V3, yaw: number, pitch = 0, roll = 0, bob = 0.07) => {
    put(team, scene)
    team.position.set(p[0], p[1] + Math.sin(t * 2.2) * bob, p[2])
    team.rotation.set(pitch, yaw, roll, 'YXZ')
  }

  /** Ông Noel ngồi trên xe, tay phải cầm lọ. */
  const seatSanta = (t: number, reach = 0) => {
    put(santa.root, seat, [0, 0, 0], 0, 1)
    santa.armR.rotation.set(L(-0.4, -1.0, reach), 0, L(2.2, 2.75, reach))
    santa.armL.rotation.set(-0.3, 0, -0.5)
    santa.head.rotation.set(-0.05, 0, Math.sin(t * 1.7) * 0.06)
    put(jar, santa.armR, [0.25, -0.62, 0.05], 0, 1)
  }

  /** Ông Noel đi bộ từ a tới b trong [t0, t1]; trước t0 đứng ở a, sau t1 đứng ở b. */
  const walk = (t: number, t0: number, t1: number, a: V3, b: V3, tiptoe = false) => {
    const u = seg(t, t0, t1)
    const moving = u > 0 && u < 1
    const p = LV(a, b, ease(u))
    const step = moving ? Math.abs(Math.sin((t - t0) * (tiptoe ? 7 : 9))) * (tiptoe ? 0.1 : 0.05) : 0
    santa.root.position.set(p[0], p[1] + step, p[2])
    if (moving || u === 0) santa.root.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2])
    const sw = moving ? Math.sin((t - t0) * 9) * 0.5 : 0
    santa.armL.rotation.set(sw, 0, -0.15)
    santa.armR.rotation.set(-sw, 0, 0.15)
    return moving
  }

  /** Bong bóng ước mơ: hiện ra lúc t0, bay theo pos(t); tới tc thì co lại, ngôi sao bay vào lọ (lọ đang có `base` sao). */
  const wish = (k: BedroomVariant, t: number, scene: THREE.Scene, t0: number, pos: (t: number) => V3, tc = Infinity, base = 0, exit?: number) => {
    const b = bubble[k]
    put(b, scene)
    const wob = (tt: number): V3 => {
      const p = pos(tt)
      return [p[0] + Math.sin(tt * 1.3) * 0.12, p[1] + Math.sin(tt * 1.9) * 0.1, p[2]]
    }
    const p = wob(Math.min(t, tc))
    b.position.set(...p)
    b.rotation.y = t * 0.6
    let s = easeOut(seg(t, t0, t0 + 0.7)) * (tc === Infinity ? 1 : 1 - seg(t, tc, tc + 0.45))
    if (exit !== undefined) s *= 1 - 0.7 * seg(t, exit, exit + 0.8)
    b.scale.setScalar(Math.max(1e-4, s))
    b.visible = t >= t0 && s > 0.001
    if (hit(t0 + 0.05)) S.bloop()
    if (hit(t0 + 0.35)) S.sparkle()
    if (tc === Infinity) return
    const ta = tc + 0.3
    const tb = tc + 1.1
    if (t >= ta && t < tb) {
      put(flyStar, scene)
      flyStar.visible = true
      const u = ease(seg(t, ta, tb))
      const from = wob(tc)
      const to = add(worldOf(jar), [0, 0.2, 0])
      const q = LV(from, to, u)
      flyStar.position.set(q[0], q[1] + Math.sin(u * Math.PI) * 0.7, q[2])
      flyStar.scale.setScalar(1 - u * 0.6)
    } else flyStar.visible = false
    setJar(base + (t >= tb ? 1 : 0))
    if (hit(tc)) S.bloop(1.5)
    if (hit(tb)) {
      S.ting(base)
      S.sparkle()
    }
  }

  /** Bé ngủ trên giường (đầu trên gối), thở đều. */
  const kidInBed = (k: BedroomVariant, t: number) => {
    const kid = kidSleep[k]
    put(kid.root, sets.bedroom.marks.kid, [0, 0, 0])
    kid.root.rotation.set(-Math.PI / 2, 0, 0)
    kid.head.rotation.set(0, 0, Math.sin(t * 0.8) * 0.06)
  }

  /** Xe trượt nhỏ xíu bay ngang trời bình minh. */
  const tinySleigh = (scene: THREE.Scene, t: number, from: V3, to: V3) => {
    const p = LV(from, to, t / 4)
    teamAt(scene, t, p, Math.atan2(to[0] - from[0], to[2] - from[2]), -0.1, 0, 0.1)
    team.scale.setScalar(0.4)
    gallop(t)
    seatSanta(t)
    santa.armL.rotation.set(-0.2, 0, -2.6 + Math.sin(t * 8) * 0.3)
  }

  /** Bé nhảy cẫng lên vẫy (nhìn lên trời). */
  const cheer = (kid: Kid, t: number, at: number, base: V3) => {
    const h = Math.max(0, Math.sin(seg(t, at, at + 0.5) * Math.PI)) + Math.max(0, Math.sin(seg(t, at + 0.55, at + 1.05) * Math.PI)) * 0.7
    kid.root.position.set(base[0], base[1] + h * 0.25, base[2])
    kid.head.rotation.x = -0.35 * ease(seg(t, at - 0.6, at))
    if (hit(at)) S.yay()
  }

  // ---------------------------------------------------------------- Kịch bản
  const yawLeft = -Math.PI / 2 - 0.2

  const shots: Shot[] = [
    // 1. Bắc Cực: máy quay hạ từ trời cực quang xuống xưởng.
    {
      set: 'north',
      dur: 12,
      enter: () => {
        put(team, sets.north.scene, [-3.8, 0, 1.6], 0.9)
        deer.visible = false
      },
      update: () => {},
      cam: (t) => {
        const u = ease(seg(t, 0, 11))
        return [LV([6, 26, 46], [4, 3.4, 16], u), LV([0, 32, -120], [0, 2.4, 0], u), 42]
      },
    },
    // 2. Trong xưởng: ngủ gật, đồng hồ điểm, thức dậy vươn vai cười, nhìn cửa sổ, cầm lọ rỗng và túi xẹp.
    {
      set: 'inside',
      dur: 12,
      enter: () => {
        const sc = sets.inside.scene
        put(jar, sc, MANTEL)
        put(bagFlat, sc, [-1.9, 0, -2.7], 0.4, 0.8)
        for (const [d, p, yaw] of [[d1, DEER1, 1.9], [d2, DEER2, 1.4]] as [typeof d1, V3, number][]) {
          put(d.root, sc, p, yaw)
          d.root.position.y -= 0.36
          d.legs[0].rotation.x = d.legs[1].rotation.x = -1.4
          d.legs[2].rotation.x = d.legs[3].rotation.x = 1.4
        }
      },
      update: (t) => {
        const sc = sets.inside.scene
        const sitting = t < 10.6
        if (sitting) {
          put(santa.root, sets.inside.marks.seat, [0, 0, 0], 0, 1)
          const w = ease(seg(t, 6, 6.6))
          const look = hold(t, 9.2, 10.6, 0.35)
          santa.head.rotation.set(L(0.35 + Math.sin(t * 1.3) * 0.05, -0.1, w) - look * 0.2, look * 1.0, L(0.25, 0, w))
          santa.root.scale.set(1, 1 + Math.sin(t * 1.6) * 0.02 * (1 - w), 1)
          const st = Math.sin(seg(t, 6.6, 8.0) * Math.PI)
          santa.armR.rotation.set(L(-0.6, 0, st), 0, L(0.3, 2.8, st))
          santa.armL.rotation.set(L(-0.6, 0, st), 0, -L(0.3, 2.8, st))
          const bounce = t > 8.1 && t < 9.6 ? Math.abs(Math.sin((t - 8.1) * 12)) * 0.05 : 0
          santa.root.position.y = bounce
        } else {
          put(santa.root, sc, [-2.5, 0, -2.3], 1.2, 1)
          santa.root.scale.setScalar(1)
          santa.head.rotation.set(0, 0, 0)
          const g = ease(seg(t, 10.6, 11.2))
          santa.armR.rotation.set(-0.5 * g, 0, 0.6 + 1.0 * g)
          santa.armL.rotation.set(0, 0, -0.3)
          if (t > 11) {
            put(jar, santa.armR, [0.25, -0.62, 0.05], 0, 1)
            put(bagFlat, santa.root, [-0.3, 0.75, -0.42], 0.3, 0.65)
          }
        }
        // Tuần lộc ngẩng đầu, nhổm dậy khi nghe tiếng cười.
        const up = ease(seg(t, 8.3, 8.8))
        for (const [d, i] of [[d1, 0], [d2, 1]] as [typeof d1, number][]) {
          d.head.rotation.x = L(0.55, -0.15, up) + Math.sin(t * 6 + i) * 0.04 * up
          d.root.position.y = (i ? DEER2 : DEER1)[1] - 0.36 + Math.max(0, Math.sin(seg(t, 8.9 + i * 0.2, 9.4 + i * 0.2) * Math.PI)) * 0.3
        }
        if (hit(0.6) || hit(3.0)) S.snore()
        if (hit(4.3)) S.clockChime(3)
        if (hit(6.6)) S.stretch()
        if (hit(8.1)) S.laugh('big')
        if (hit(11)) S.sparkle()
        if (hit(0.2)) S.crackle(4)
      },
      cam: (t) => {
        const base: V3 = [-3.2, 1.3, -3.7]
        let target = base
        target = LV(target, [-1.3, 3.7, -5.8], hold(t, 4.0, 6.3, 0.5))
        target = LV(target, [2.4, 3.0, -5.86], hold(t, 9.2, 10.7, 0.45))
        target = LV(target, [-2.4, 1.3, -2.3], ease(seg(t, 10.6, 11.3)))
        return [LV([-0.6, 2.3, 3.2], [-1.0, 2.0, 1.9], ease(seg(t, 0, 10))), target, 46]
      },
    },
    // 3a. Cất cánh: chạy trên tuyết rồi vút lên.
    {
      set: 'north',
      dur: 6,
      enter: () => put(bagFlat, bagSpot, [0, 0, 0], 0, 1),
      update: (t) => {
        const p = kv(t, [[0, [-14, 0, 7]], [3, [1, 0, 7]], [6, [18, 9, 1]]])
        const pitch = -0.3 * hold(t, 2.8, 6.5, 0.6)
        teamAt(sets.north.scene, t, p, Math.PI / 2 - 0.1 * seg(t, 3, 6), pitch, 0, 0)
        DEER_BASE.forEach(([d]) => (d.root.position.y = 0))
        gallop(t, 1.2)
        for (const [d] of DEER_BASE) d.root.position.y -= t < 3 ? 0.3 : 0.3 * (1 - seg(t, 3, 4))
        seatSanta(t)
        if (hit(0.2)) S.whoosh()
        if (hit(3)) S.whoosh(true)
      },
      cam: (t) => {
        const p = kv(t, [[0, [-14, 0, 7]], [3, [1, 0, 7]], [6, [18, 9, 1]]])
        return [[p[0] - 3.5, 2.0 + p[1] * 0.4, p[2] + 9], [p[0] + 1, 1 + p[1] * 0.9, p[2]], 44]
      },
    },
    // 3b. Bay trên biển mây, vệt sao lấp lánh phía sau.
    {
      set: 'flight',
      dur: 6,
      enter: () => {
        put(bagFlat, bagSpot, [0, 0, 0], 0, 1)
        put(trail, sets.flight.scene)
      },
      update: (t) => {
        const yaw = -1.25
        teamAt(sets.flight.scene, t, [0, 0, 0], yaw, -0.06, 0.05)
        gallop(t)
        seatSanta(t)
        const back = new THREE.Vector3(-Math.sin(yaw), 0.12, -Math.cos(yaw)).normalize()
        const rear: V3 = [Math.sin(yaw) * -0.8, 0.35 + Math.sin(t * 2.2) * 0.07, Math.cos(yaw) * -0.8]
        trailBits.forEach((b, i) => {
          const a = (t * 0.9 + i / trailBits.length) % 1
          const sx = Math.sin(i * 12.9898) * 0.5
          const sy = Math.cos(i * 78.233) * 0.5
          b.position.set(rear[0] + back.x * a * 7 + sx * a * 0.8, rear[1] + back.y * a * 7 + sy * a * 0.8, rear[2] + back.z * a * 7)
          b.scale.setScalar(Math.max(0.001, 0.07 * (1 - a)))
        })
        if (hit(0.4)) S.whoosh(true)
      },
      cam: (t) => [LV([0.6, 1.0, 7.2], [-2.6, 1.6, 6.2], ease(seg(t, 0, 6))), [0, 0.7, 0], 42],
    },
    // 4a. Phòng ngủ bé trai ở phố: bong bóng chiếc xe đạp hiện ra từ giấc mơ, bay ra cửa sổ.
    {
      set: 'bedroom',
      variant: 'city',
      dur: 5,
      enter: () => {},
      update: (t) => {
        kidInBed('city', t)
        wish('city', t, sets.bedroom.scene, 1.0, (tt) => kv(tt, [[1.0, BED_HEAD], [3.0, [0.5, 1.75, -1.7]], [4.8, BED_WIN]]), Infinity, 0, 4.2)
      },
      cam: (t) => [LV([1.9, 1.9, 1.9], [1.5, 1.8, 1.3], ease(seg(t, 0, 5))), LV([0.1, 0.8, -1.8], [0.9, 1.7, -2.0], ease(seg(t, 1.2, 4.5))), 46],
    },
    // 4b. Ngoài phố: xe trượt tới, Ông Noel đưa lọ, bong bóng thành ngôi sao vào lọ.
    {
      set: 'city',
      dur: 11,
      enter: () => put(bagFlat, bagSpot, [0, 0, 0], 0, 1),
      update: (t) => {
        const sc = sets.city.scene
        const hover: V3 = [4.8, 3.3, 2.4]
        const p = kv(t, [[0, [18, 5.5, 0.5]], [3.6, hover], [7.6, hover], [11, [-16, 8.5, 1]]])
        teamAt(sc, t, p, yawLeft, -0.2 * seg(t, 7.6, 8.6))
        gallop(t, t > 3.6 && t < 7.6 ? 0.45 : 1)
        seatSanta(t, hold(t, 4.4, 6.6, 0.5))
        wish('city', t, sc, 0, (tt) => kv(tt, [[0, CITY_WIN], [3.5, [1.2, 3.4, 2.0]], [5.2, [1.8, 3.6, 2.2]]]), 5.4, 0)
        if (hit(0.3) || hit(8)) S.whoosh()
        if (hit(6.8)) S.laugh('soft')
      },
      cam: (t) => [LV([-0.8, 2.6, 10.5], [-0.2, 2.8, 9.8], ease(seg(t, 0, 11))), [2.2, 3.2, 1.2], 44],
    },
    // 5a. Phòng ngủ bé gái làng biển: bong bóng diều cá.
    {
      set: 'bedroom',
      variant: 'sea',
      dur: 4,
      enter: () => {},
      update: (t) => {
        kidInBed('sea', t)
        wish('sea', t, sets.bedroom.scene, 0.6, (tt) => kv(tt, [[0.6, BED_HEAD], [2.4, [0.6, 1.7, -1.7]], [3.9, BED_WIN]]), Infinity, 0, 3.2)
      },
      cam: (t) => [LV([-1.9, 1.9, 1.8], [-1.5, 2.0, 1.4], ease(seg(t, 0, 4))), LV([0.1, 0.9, -1.8], [0.9, 1.7, -2.0], ease(seg(t, 0.8, 3.6))), 46],
    },
    // 5b. Làng biển: sóng rì rào, bắt ước mơ thứ hai.
    {
      set: 'sea',
      dur: 10,
      enter: () => put(bagFlat, bagSpot, [0, 0, 0], 0, 1),
      update: (t) => {
        const sc = sets.sea.scene
        const top = add(SEA_WIN, [1.2, 1.6, 1.4])
        const hover = add(SEA_WIN, [4.4, 1.6, 2.0])
        teamAt(sc, t, kv(t, [[0, [18, 5, 3]], [3.8, hover], [7.4, hover], [10, [-14, 9, 0]]]), yawLeft, -0.2 * seg(t, 7.4, 8.4))
        gallop(t, t > 3.8 && t < 7.4 ? 0.45 : 1)
        seatSanta(t, hold(t, 4.6, 7.0, 0.5))
        wish('sea', t, sc, 0, (tt) => kv(tt, [[0, SEA_WIN], [3.2, top], [5.6, add(top, [0.5, 0.2, 0.3])]]), 5.8, 1)
        if (hit(0.1)) S.waves(9)
        if (hit(0.4) || hit(7.6)) S.whoosh()
      },
      cam: (t) => [LV([-2.6, 2.4, 12.5], [-1.8, 2.6, 11.5], ease(seg(t, 0, 10))), [1.6, 2.4, 1.6], 42],
    },
    // 6. Bản núi: bong bóng hộp bút màu bay lên từ cửa sổ nhà sàn.
    {
      set: 'mountain',
      dur: 14,
      enter: () => put(bagFlat, bagSpot, [0, 0, 0], 0, 1),
      update: (t) => {
        const sc = sets.mountain.scene
        const hover = add(MT_WIN, [4.4, 1.9, 2.2])
        teamAt(sc, t, kv(t, [[0, [20, 7, 3]], [4.5, hover], [9.6, hover], [14, [-16, 10, -2]]]), yawLeft, -0.2 * seg(t, 9.6, 10.6))
        gallop(t, t > 4.5 && t < 9.6 ? 0.45 : 1)
        seatSanta(t, hold(t, 6.4, 8.8, 0.5))
        wish('mountain', t, sc, 0.5, (tt) => kv(tt, [[0.5, MT_WIN], [4, add(MT_WIN, [1.2, 1.4, 1.2])], [7.4, add(MT_WIN, [1.6, 1.8, 1.6])]]), 7.8, 2)
        if (hit(0.6) || hit(9.8)) S.whoosh()
      },
      cam: (t) => [LV([-3.2, 3.2, 13], [-2.4, 3.4, 11.8], ease(seg(t, 0, 14))), [2.2, 3.2, 0.8], 44],
    },
    // 7. Xứ tuyết: gió cuốn bong bóng gấu bông quanh cây thông, xe trượt đuổi theo, bắt được.
    {
      set: 'snow',
      dur: 16,
      enter: () => put(bagFlat, bagSpot, [0, 0, 0], 0, 1),
      update: (t) => {
        const sc = sets.snow.scene
        const c: V3 = [PINE[0], 0, PINE[2]]
        const a0 = 0.9
        const ang = (tt: number) => a0 + Math.max(0, tt - 3.5) * 1.15
        const circle = (a: number, r: number, h: number): V3 => [c[0] + Math.cos(a) * r, h, c[2] + Math.sin(a) * r]
        const rise = add(SNOW_WIN, [0.8, 1.8, 1.0])
        const bpos = (tt: number): V3 => {
          if (tt < 3.5) return kv(tt, [[0.5, SNOW_WIN], [3.3, rise]])
          const u = ease(seg(tt, 3.5, 4.3))
          return LV(rise, circle(ang(tt), 3.0, 4.6 + Math.sin(tt * 2) * 0.5), u)
        }
        wish('snow', t, sc, 0.5, bpos, 10.6, 3)
        // Xe trượt: bay tới, rồi đuổi vòng quanh cây (khoảng cách thu hẹp dần), bắt được thì bay vút lên.
        const lag = L(0.95, 0.22, ease(seg(t, 7, 10.4)))
        let p: V3
        let yaw: number
        if (t < 3.6) {
          p = kv(t, [[0, [-16, 7, 6]], [3.6, circle(ang(3.6) - lag, 3.7, 5.0)]])
          yaw = Math.atan2(p[0] - -16, p[2] - 6) + 0.4
        } else if (t < 11) {
          const a = ang(t) - lag
          p = circle(a, 3.7, 4.9 + Math.sin(t * 2 - 0.5) * 0.4)
          yaw = Math.atan2(-Math.sin(a), Math.cos(a))
        } else {
          const a = ang(11) - lag
          const s = circle(a, 3.7, 4.9 + Math.sin(22 - 0.5) * 0.4)
          p = kv(t, [[11, s], [16, [-22, 16, -30]]])
          yaw = Math.atan2(-22 - s[0], -30 - s[2])
        }
        teamAt(sc, t, p, yaw, t > 11 ? -0.25 : 0, t > 3.6 && t < 11 ? -0.3 : 0)
        gallop(t, 1.2)
        seatSanta(t, hold(t, 9.6, 11.4, 0.4))
        if (hit(3.5) || hit(6.8)) S.gust()
        if (hit(4.2) || hit(11.4)) S.whoosh(true)
        if (hit(11.9)) S.laugh('joy')
      },
      cam: (t) => {
        const tgt = LV([PINE[0] - 1.5, 3.8, PINE[2] + 1], [PINE[0], 4.6, PINE[2]], ease(seg(t, 2, 6)))
        return [LV([-4.2, 3.0, 11.5], [-2.0, 4.2, 12.5], ease(seg(t, 0, 16))), t > 11.5 ? LV(tgt, [-6, 8, -10], ease(seg(t, 11.5, 16))) : tgt, 46]
      },
    },
    // 8. Về xưởng: đổ sao vào phễu, cỗ máy rung, quà chạy trên băng chuyền nhảy vào túi.
    {
      set: 'inside',
      dur: 18,
      enter: () => {
        const sc = sets.inside.scene
        put(santa.root, sc, [-0.2, 0, -2.6], Math.PI / 2, 1)
        put(jar, santa.armR, [0.25, -0.62, 0.05], 0, 1)
        put(d1.root, sc, [-2.0, 0, -0.9], 2.0)
        d2.root.removeFromParent()
        for (const k of KEYS) put(gift[k], sc).visible = false
      },
      update: (t) => {
        const sc = sets.inside.scene
        const raise = hold(t, 0.6, 4.6, 0.6)
        if (t < 14.5) {
          santa.root.position.set(-0.2, 0, -2.6)
          santa.root.rotation.y = Math.PI / 2
          santa.armR.rotation.set(L(0, -0.3, raise), 0, L(0.5, 2.6, raise))
          santa.armL.rotation.set(0, 0, -0.4 - 0.4 * hold(t, 13, 14.5))
          santa.head.rotation.set(-0.3 * raise, 0, 0)
          jar.rotation.z = -1.6 * raise
        } else {
          walk(t, 14.5, 16.6, [-0.2, 0, -2.6], [5.9, 0, -0.4])
          santa.head.rotation.set(0, 0, 0)
          jar.rotation.z = 0
        }
        // Bốn ngôi sao bay từ lọ vào phễu.
        let left = 4
        pour.forEach((s, i) => {
          const ts = 1.4 + i * 0.7
          const te = ts + 0.7
          put(s, sc)
          if (t >= ts) left--
          s.visible = t >= ts && t < te
          if (s.visible) {
            const u = ease(seg(t, ts, te))
            const q = LV(worldOf(jar), FUNNEL, u)
            s.position.set(q[0], q[1] + 0.2 + Math.sin(u * Math.PI) * 0.8, q[2])
          }
          if (hit(te)) S.ting(3 - i)
        })
        setJar(left)
        // Máy rung lắc, bánh răng quay nhanh, xì hơi.
        const m = sets.inside.marks.machine
        const shake = hold(t, 4.4, 15, 0.4)
        m.position.x = 1.6 + Math.sin(t * 41) * 0.035 * shake
        m.scale.set(0.85, 0.85 * (1 + Math.sin(t * 19) * 0.03 * shake), 0.85)
        m.userData.gearSpeed = 0.3 + 4 * shake
        if (hit(4.6) || hit(5.3) || hit(6.0)) S.clank()
        if (hit(6.4)) S.steam()
        // Quà ra cửa máy, chạy trên băng chuyền, nhảy vào túi.
        let inBag = 0
        KEYS.forEach((k, i) => {
          const te = 7 + i * 2
          const g = gift[k]
          g.visible = t >= te && t < te + 2.05
          if (t >= te + 2.0) inBag++
          if (!g.visible) return
          const pop = easeOut(seg(t, te, te + 0.3))
          let p: V3 = LV(DOOR, [6.2, 0.77, -2.0], ease(seg(t, te + 0.3, te + 1.6)))
          if (t > te + 1.6) {
            const u = seg(t, te + 1.6, te + 2.0)
            p = LV([6.2, 0.77, -2.0], add(BAG, [0, 0.8, 0]), u)
            p[1] += Math.sin(u * Math.PI) * 0.8
          }
          g.position.set(...p)
          g.rotation.y = i * 0.4
          g.scale.setScalar(Math.max(0.001, pop * (t > te + 1.6 ? 1 - 0.6 * seg(t, te + 1.6, te + 2.0) : 1)))
          if (hit(te)) S.pop()
          if (hit(te + 2.0)) S.pop(1.3)
        })
        put(inBag ? bagFull : bagFlat, sc, BAG, 0, inBag ? 0.75 + inBag * 0.07 : 0.9)
        ;(inBag ? bagFlat : bagFull).removeFromParent()
        d1.root.position.y = Math.max(0, ...KEYS.map((_, i) => Math.sin(seg(t, 9 + i * 2, 9.4 + i * 2) * Math.PI))) * 0.25
        d1.head.rotation.x = -0.15 + Math.sin(t * 3) * 0.05
        if (hit(16.8)) S.yay()
      },
      cam: (t) => [LV([0.8, 3.2, 8.6], [3.0, 2.6, 6.6], ease(seg(t, 0, 18))), LV([0.9, 1.9, -2.6], [4.8, 1.0, -1.2], ease(seg(t, 6, 14))), 46],
    },
    // 9a. Phố: nhà ống không có ống khói, Ông Noel lách qua cửa ban công, kẹt bụng, rồi "bụp" lọt vào.
    {
      set: 'city',
      dur: 7,
      enter: () => {
        const sc = sets.city.scene
        teamAt(sc, 0, [6.6, 2.4, 1.6], yawLeft)
        put(santa.root, sc, CITY_BAL, Math.PI, 1)
        put(bagFull, santa.root, [0, 0.75, -0.42], 0, 0.62)
      },
      update: (t) => {
        teamAt(sets.city.scene, t, [6.6, 2.4, 1.6], yawLeft)
        gallop(t, 0.35)
        const z = L(CITY_BAL[2], 0.16, ease(seg(t, 0.2, 1.0)))
        const sq = t > 1.0 && t < 4.3 ? Math.abs(Math.sin((t - 1.0) * 4.5)) : 0
        santa.root.position.set(CITY_BAL[0], CITY_BAL[1] + sq * 0.04, t < 4.3 ? z - sq * 0.08 : -0.6)
        santa.root.scale.set(1 + sq * 0.12, 1 - sq * 0.06, 1 - sq * 0.25)
        santa.root.visible = t < 4.35
        santa.armL.rotation.set(-1.2 * sq, 0, -0.6)
        santa.armR.rotation.set(-1.2 * sq, 0, 0.6)
        for (const [d] of DEER_BASE) d.head.rotation.y = -0.6 * hold(t, 1.5, 6, 0.6)
        if (hit(1.2) || hit(2.6)) S.squeeze()
        if (hit(4.3)) S.pop(0.8)
        if (hit(4.6)) S.sparkle()
      },
      cam: () => [[1.4, 2.4, 6.2], [1.0, 2.1, 0.3], 44],
    },
    // 9b. Phòng bé trai: đi rón rén, đặt quà xe đạp cạnh giường.
    {
      set: 'bedroom',
      variant: 'city',
      dur: 4,
      enter: () => {
        put(santa.root, sets.bedroom.scene, [2.9, 0, 0.5], 0, 1)
        put(bagFull, santa.root, [0, 0.75, -0.42], 0, 0.62)
      },
      update: (t) => {
        kidInBed('city', t)
        const sc = sets.bedroom.scene
        if (t < 2.4) walk(t, 0, 1.6, [2.9, 0, 0.5], [1.7, 0, -0.3], true)
        else walk(t, 2.6, 4, [1.7, 0, -0.3], [3.2, 0, 0.9], true)
        if (t >= 1.6 && t < 2.6) santa.root.rotation.y = -2.2
        santa.armR.rotation.z += 1.2 * hold(t, 1.6, 2.4, 0.3)
        const g = gift.city
        put(g, sc, BED_GIFT, 0.4)
        g.scale.setScalar(Math.max(0.001, easeOut(seg(t, 1.9, 2.2))))
        if (hit(1.9)) S.pop()
      },
      cam: () => [[-2.6, 2.2, 3.4], [0.7, 0.8, -0.7], 46],
    },
    // 9c. Làng biển: đặt quà diều cá trước cửa.
    {
      set: 'sea',
      dur: 5,
      enter: () => {
        const sc = sets.sea.scene
        put(santa.root, sc, [3.2, 0.3, 4.6], 0, 1)
        put(bagFull, santa.root, [0, 0.75, -0.42], 0, 0.62)
      },
      update: (t) => {
        const sc = sets.sea.scene
        teamAt(sc, t, [5.6, 1.6, 5.2], yawLeft)
        gallop(t, 0.35)
        const front = add(SEA_DOOR, [0.2, 0.05, 0.5])
        if (t < 3) walk(t, 0, 2.2, [3.2, 0.3, 4.6], front)
        else walk(t, 3.6, 5.2, front, [3.6, 0.3, 4.9])
        santa.armR.rotation.z += 1.4 * hold(t, 2.2, 3.2, 0.3)
        const g = gift.sea
        put(g, sc, SEA_GIFT, 0.2)
        g.scale.setScalar(Math.max(0.001, easeOut(seg(t, 2.5, 2.8))))
        if (hit(2.5)) S.pop()
        if (hit(0.1)) S.waves(5)
      },
      cam: () => [[-0.6, 2.2, 9.6], [0.6, 1.0, 3.4], 42],
    },
    // 10a. Bản núi: đặt hộp bút màu trên bậc thang.
    {
      set: 'mountain',
      dur: 3,
      enter: () => {
        put(santa.root, sets.mountain.scene, add(MT_STEPS, [0.9, 0, 0.7]), -2.2, 1)
        put(bagFull, santa.root, [0, 0.75, -0.42], 0, 0.62)
      },
      update: (t) => {
        const sc = sets.mountain.scene
        teamAt(sc, t, add(MT_STEPS, [4.2, 1.6, 1.6]), yawLeft)
        gallop(t, 0.35)
        santa.root.position.y = MT_STEPS[1] + Math.max(0, Math.sin(seg(t, 1.8, 2.3) * Math.PI)) * 0.25
        santa.armR.rotation.set(-0.6 * hold(t, 0.4, 1.4, 0.3), 0, 0.3 + 1.0 * hold(t, 0.4, 1.4, 0.3))
        const g = gift.mountain
        put(g, sc, add(MT_STEPS, [0, 0, 0.2]), 0.5)
        g.scale.setScalar(Math.max(0.001, easeOut(seg(t, 1.0, 1.3))))
        if (hit(1.0)) S.pop()
        if (hit(1.8)) S.yay()
      },
      cam: () => [add(MT_STEPS, [-2.6, 1.8, 5.4]), add(MT_STEPS, [0.6, 0.8, 0]), 44],
    },
    // 10b. Xứ tuyết: chui ống khói, hắt xì, khói bay ra hình trái tim.
    {
      set: 'snow',
      dur: 4,
      enter: () => {
        put(santa.root, sets.snow.scene, CHIMNEY, 0.3, 0.75)
        put(bagFull, santa.root, [0, 0.75, -0.42], 0, 0.62)
      },
      update: (t) => {
        const sc = sets.snow.scene
        teamAt(sc, t, add(CHIMNEY, [-3.2, 0.9, -1.8]), Math.PI / 2 - 0.3)
        gallop(t, 0.35)
        const sink = ease(seg(t, 0.6, 1.6))
        santa.root.position.set(CHIMNEY[0], CHIMNEY[1] - sink * 1.7, CHIMNEY[2])
        santa.root.scale.set(0.75 * L(1, 0.55, seg(t, 0.4, 0.8)), 0.75, 0.75 * L(1, 0.55, seg(t, 0.4, 0.8)))
        santa.root.visible = t < 1.6
        santa.armL.rotation.set(0, 0, -2.8 * seg(t, 0.2, 0.6))
        santa.armR.rotation.set(0, 0, 2.8 * seg(t, 0.2, 0.6))
        const h = sets.snow.marks.heart
        h.visible = t > 2.35
        h.position.set(CHIMNEY[0], CHIMNEY[1] + 0.3 + seg(t, 2.35, 4) * 1.4, CHIMNEY[2])
        h.scale.setScalar(easeOut(seg(t, 2.35, 2.8)) * (1 + Math.sin(t * 8) * 0.06))
        if (hit(0.7)) S.squeeze()
        if (hit(2.0)) S.sneeze()
      },
      cam: () => [add(CHIMNEY, [2.4, 0.6, 5.6]), add(CHIMNEY, [0, 0.3, 0]), 44],
    },
    // 10c. Phòng bé gái xứ tuyết: ăn bánh quy, cầm bức tranh bé vẽ tặng, để lại gấu bông.
    {
      set: 'bedroom',
      variant: 'snow',
      dur: 7,
      enter: () => {
        const sc = sets.bedroom.scene
        put(santa.root, sc, [-2.4, 0, -0.4], Math.atan2(0.7, 0.7), 1)
        put(bagFull, santa.root, [0, 0.75, -0.42], 0, 0.62)
        put(paper, sc, PAPER).rotation.set(-Math.PI / 2, 0, 0.3)
      },
      update: (t) => {
        kidInBed('snow', t)
        const sc = sets.bedroom.scene
        const m = sets.bedroom.marks
        ;[1.0, 1.6, 2.2].forEach((a, i) => (m[`cookie${i}`].visible = t < a))
        if (t < 4.4) {
          santa.root.position.set(-2.4, 0, -0.4)
          santa.root.rotation.y = Math.atan2(0.7, 0.7)
          const eat = t > 0.8 && t < 2.6 ? Math.abs(Math.sin((t - 0.8) * 5)) : 0
          santa.armR.rotation.set(-1.6 * eat, 0, 0.5)
          santa.armL.rotation.set(-1.3 * ease(seg(t, 3.6, 4.0)), 0, -0.3)
          santa.root.position.y = t > 3.0 && t < 3.9 ? Math.abs(Math.sin((t - 3.0) * 12)) * 0.04 : 0
          santa.head.rotation.set(0.25 * hold(t, 3.4, 4.4, 0.2), 0, 0)
        } else {
          walk(t, 4.4, 5.6, [-2.4, 0, -0.4], [1.5, 0, 0.3], true)
          santa.head.rotation.set(0, 0, 0)
          if (t > 5.6) {
            santa.root.rotation.y = -2.4
            santa.armR.rotation.set(0, 0, 0.3 + 2.2 * hold(t, 6.1, 7.2, 0.3) + Math.sin(t * 14) * 0.25 * hold(t, 6.1, 7.2, 0.3))
          }
        }
        if (t >= 3.9) {
          put(paper, santa.armL, [-0.22, -0.55, 0.16], 0, 1)
          paper.rotation.set(0, 0, 0)
        } else {
          put(paper, sc, PAPER)
          paper.rotation.set(-Math.PI / 2, 0, 0.3)
        }
        const g = gift.snow
        put(g, sc, BED_GIFT, 0.3)
        g.scale.setScalar(Math.max(0.001, easeOut(seg(t, 5.8, 6.1))))
        if (hit(0.9)) S.munch()
        if (hit(1.9)) S.munch()
        if (hit(3.0)) S.laugh('soft')
        if (hit(3.9)) S.sparkle()
        if (hit(5.8)) S.pop()
      },
      cam: (t) => [LV([0.4, 1.8, 2.7], [-0.4, 1.9, 3.0], ease(seg(t, 0, 7))), LV([-1.9, 0.9, -0.1], [0.6, 0.9, -0.6], ease(seg(t, 4.2, 6))), 48],
    },
    // 11a. Bình minh ở phố: bé trai đạp xe mới.
    {
      set: 'city',
      dawn: true,
      dur: 4,
      enter: () => {},
      update: (t) => {
        const sc = sets.city.scene
        const kid = kidAwake.city
        const x = L(-3.5, 2.2, t / 4)
        put(toy.city, sc, [x, 0.1, 2.0], 0, 2.3)
        put(kid.root, sc, undefined, Math.PI / 2, 1.05)
        cheer(kid, t, 2.4, [x - 0.12, 0.58, 2.0])
        toy.city.position.y = 0.1 + (kid.root.position.y - 0.58) * 0.6
        tinySleigh(sc, t, [9, 9, -8], [-2, 10.5, -10])
        if (hit(0.8)) S.bikeBell()
      },
      cam: (t) => [[L(-2.4, 0.4, t / 4), 1.4, 7.2], [L(-1.6, 0.8, t / 4), 1.5, 1.6], 44],
    },
    // 11b. Bình minh ở làng biển: bé gái thả diều cá.
    {
      set: 'sea',
      dawn: true,
      dur: 4,
      enter: () => {
        const sc = sets.sea.scene
        put(kiteString, sc)
        put(kidAwake.sea.root, sc, undefined, 0.3, 1.2)
      },
      update: (t) => {
        const sc = sets.sea.scene
        put(toy.sea, sc, [3.4 + Math.sin(t * 1.6) * 0.15, 4.6 + Math.sin(t * 2.3) * 0.2, -1.5], -0.5, 3.0)
        toy.sea.rotation.z = Math.sin(t * 2) * 0.15
        cheer(kidAwake.sea, t, 2.2, [1.7, 0.28, 4.2])
        tinySleigh(sc, t, [10, 8, -6], [-4, 10, -9])
        if (hit(0.1)) S.waves(4)
      },
      cam: () => [[-0.6, 1.8, 10.5], [1.6, 2.4, 1.0], 44],
    },
    // 11c. Bình minh ở bản núi: bé trai khoe bức tranh tô bằng bút màu mới.
    {
      set: 'mountain',
      dawn: true,
      dur: 4,
      enter: () => {
        const sc = sets.mountain.scene
        put(kidAwake.mountain.root, sc, undefined, -0.3, 1.1)
        put(kidPaper, kidAwake.mountain.root, [0, 0.5, 0.3], 0, 0.9)
        kidPaper.rotation.x = -0.2
        put(toy.mountain, sc, add(MT_STEPS, [0.9, 0, 1.1]), 0.4, 1.6)
      },
      update: (t) => {
        cheer(kidAwake.mountain, t, 2.3, add(MT_STEPS, [0.3, 0, 0.9]))
        tinySleigh(sets.mountain.scene, t, [9, 9, -8], [-3, 10, -10])
      },
      cam: () => [add(MT_STEPS, [-0.6, 1.4, 5.2]), add(MT_STEPS, [0.4, 1.2, 0.6]), 44],
    },
    // 11d. Bình minh ở xứ tuyết: bé gái ôm gấu bông.
    {
      set: 'snow',
      dawn: true,
      dur: 4,
      enter: () => {
        const kid = kidAwake.snow
        put(kid.root, sets.snow.scene, undefined, 0.2, 1.1)
        put(toy.snow, kid.root, [0, 0.2, 0.2], 0, 1.4)
      },
      update: (t) => {
        const kid = kidAwake.snow
        cheer(kid, t, 2.4, add(SNOW_WIN, [0.6, -1.3, 1.6]))
        kid.root.rotation.z = Math.sin(t * 3) * 0.1 * (1 - seg(t, 2.2, 2.4))
        tinySleigh(sets.snow.scene, t, [8, 9, -6], [-5, 11, -9])
      },
      cam: () => [add(SNOW_WIN, [0.0, 0.2, 6.4]), add(SNOW_WIN, [0.5, -0.4, 1.2]), 44],
    },
    // 12a. Về xưởng: bức tranh treo trên tường, Ông Noel ngủ trên ghế, tuần lộc cuộn tròn bên lửa.
    {
      set: 'inside',
      dur: 6,
      enter: () => {
        const sc = sets.inside.scene
        put(paper, sets.inside.marks.frame, [0, 0, 0], 0, 1.5)
        put(santa.root, sets.inside.marks.seat, [0, 0, 0], 0, 1)
        put(jar, sc, MANTEL)
        put(bagFlat, sc, [-1.9, 0, -2.7], 0.4, 0.8)
        for (const [d, p, yaw] of [[d1, DEER1, 1.9], [d2, DEER2, 1.4]] as [typeof d1, V3, number][]) {
          put(d.root, sc, p, yaw)
          d.root.position.y -= 0.36
          d.legs[0].rotation.x = d.legs[1].rotation.x = -1.4
          d.legs[2].rotation.x = d.legs[3].rotation.x = 1.4
          d.head.rotation.x = 0.55
        }
      },
      update: (t) => {
        santa.head.rotation.set(0.35 + Math.sin(t * 1.3) * 0.05, 0, 0.25)
        santa.root.scale.set(1, 1 + Math.sin(t * 1.6) * 0.02, 1)
        santa.armR.rotation.set(-0.6, 0, 0.3)
        santa.armL.rotation.set(-0.6, 0, -0.3)
        if (hit(1.2) || hit(4.0)) S.snore()
      },
      cam: (t) => {
        const u = ease(seg(t, 0.8, 6))
        return [LV([-1.4, 3.5, -2.6], [0.6, 2.4, 3.2], u), LV([-3.4, 3.2, -5.8], [-3.0, 1.8, -3.8], u), 44]
      },
    },
    // 12b. Ngoài xưởng: những ước mơ mới lại bay lên phía xa; tối dần.
    {
      set: 'north',
      dur: 4,
      enter: () => {
        put(team, sets.north.scene, [-3.8, 0, 1.6], 0.9)
        deer.visible = false
        sets.north.marks.dreams.visible = true
      },
      update: () => {},
      cam: (t) => {
        const u = ease(seg(t, 0, 4))
        return [LV([4, 3.4, 16], [5, 5, 20], u), LV([0, 3.0, 0], [0, 12, -40], u), 42]
      },
    },
  ]
  const TOTAL = shots.reduce((s, x) => s + x.dur, 0)

  // ---------------------------------------------------------------- Chạy kịch bản
  let shotIdx = 0
  let shotT = 0
  let elapsed = 0
  let playing = false
  let ended = false

  const enterShot = (i: number) => {
    shotIdx = i
    shotT = 0
    tPrev = -1
    resetAll()
    const sh = shots[i]
    cur = sets[sh.set]
    cur.variant?.(sh.variant ?? 'city')
    cur.setDawn(sh.dawn ? 1 : 0)
    sh.enter()
  }

  const step = () => {
    tNow = shotT
    shots[shotIdx].update(shotT)
    cur.tick(elapsed)
    tPrev = tNow
  }

  const setCamera = () => {
    const [p, tg, vfov = 42] = shots[shotIdx].cam(shotT)
    camera.position.set(...p)
    const a = camera.aspect
    // Màn hình hẹp hơn 16:10 thì mở rộng góc dọc để giữ gần đủ bề ngang của cảnh.
    const k = a < 1.6 ? (1.6 / a) ** 0.75 : 1
    camera.fov = (2 * Math.atan(Math.tan((vfov * Math.PI) / 360) * k) * 180) / Math.PI
    camera.updateProjectionMatrix()
    camera.lookAt(...tg)
    // Mờ dần lúc mở đầu và kết thúc.
    const fade = Math.min(1, elapsed / 1.2 + 0.02) * clamp01((TOTAL - elapsed) / TOTAL_FADE_OUT)
    renderer.toneMappingExposure = 1.1 * fade
  }

  // Biên dịch shader của từng bối cảnh trước khi chạy (để không giật khi chuyển cảnh).
  const order: SetKey[] = ['north', 'inside', 'flight', 'city', 'bedroom', 'sea', 'mountain', 'snow']
  const used = new Set(shots.map((s) => s.set))
  for (let i = 0; i < order.length; i++) {
    const k = order[i]
    if (!used.has(k)) continue
    const first = shots.findIndex((s) => s.set === k)
    seeking = true
    enterShot(first)
    shotT = 0.01
    step()
    setCamera()
    await renderer.compileAsync(sets[k].scene, camera)
    renderer.render(sets[k].scene, camera)
    seeking = false
    load(0.45 + 0.45 * ((i + 1) / order.length))
    await frame()
  }
  await Promise.race([S.preloadLaughs(), new Promise((r) => window.setTimeout(r, 6000))])
  load(1)

  enterShot(0)
  elapsed = 0
  step()
  setCamera()

  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  let last = performance.now()
  renderer.setAnimationLoop(() => {
    const now = performance.now()
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (playing) {
      shotT += dt
      elapsed += dt
      if (shotT >= shots[shotIdx].dur) {
        if (shotIdx + 1 < shots.length) enterShot(shotIdx + 1)
        else {
          shotT = shots[shotIdx].dur
          elapsed = TOTAL
          playing = false
          ended = true
          events.onEnd()
        }
      }
      step()
    }
    events.music.tick(elapsed, playing)
    setCamera()
    renderer.render(cur.scene, camera)
  })

  const handle: NoelHandle = {
    play: () => {
      if (ended) return handle.restart()
      playing = true
    },
    pause: () => {
      playing = false
    },
    restart: () => {
      ended = false
      elapsed = 0
      enterShot(0)
      step()
      events.music.jump()
      playing = true
    },
    seek: (t: number) => {
      let i = 0
      let start = 0
      while (i < shots.length - 1 && t >= start + shots[i].dur) start += shots[i++].dur
      seeking = true
      enterShot(i)
      elapsed = start
      shotT = Math.max(0, Math.min(shots[i].dur - 0.01, t - start))
      elapsed = start + shotT
      step()
      seeking = false
      ended = false
      events.music.jump()
    },
    get playing() {
      return playing
    },
    progress: () => Math.min(1, elapsed / TOTAL),
    destroy: () => {
      renderer.setAnimationLoop(null)
      ro.disconnect()
      const seen = new Set<object>()
      const all = [...Object.values(sets).map((s) => s.scene), ...ACTORS]
      for (const root of all)
        root.traverse((o) => {
          const m = o as THREE.Mesh
          if (m.geometry && !seen.has(m.geometry)) {
            seen.add(m.geometry)
            m.geometry.dispose()
          }
          const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []
          for (const x of mats)
            if (!seen.has(x)) {
              seen.add(x)
              ;(x as THREE.Material).dispose()
            }
        })
      for (const g of made) g.dispose()
      disposeKit()
      renderer.dispose()
    },
  }
  return handle
}
