// Cảnh 3D của trò "Đua thú vui" (three.js): đường đua 3 làn uốn lượn, năm cảnh (đường nhựa giữa đồng cỏ, đường đất
// trong rừng, đường đất cắt ngang mấy con suối, mặt biển, bầu trời; xem worlds.ts). Bé là một bạn thú lái xe tự chạy
// về phía trước, chuyển làn, nhảy qua khúc gỗ, nhặt táo, chạy qua tấm tăng tốc, bay lên từ dốc nhảy, và chạy qua cổng
// có câu trả lời đúng để được tăng tốc thật mạnh. Ba bạn máy chạy cùng, luôn bám sát bé (lúc vượt lúc bị vượt)
// nhưng về cuối bé gần như luôn về nhất hoặc nhì.
//
// Tài nguyên (CC0, có sẵn trong repo): xe Kenney Car Kit (/assets/race/car/), cây, bụi, đá của Quaternius
// (/assets/quaternius/), ảnh trời, cỏ, gỗ của Poly Haven (/assets/bowling/). Bạn thú vẽ bằng code (racerModels.ts).
//
// Toạ độ: đường đua là một đường cong nằm trên mặt đất (y = 0). `s` là quãng đường (m) tính từ đầu đường cong.
// Làn: -1 (trái), 0 (giữa), 1 (phải) theo hướng chạy; vị trí ngang = làn × LANE_W, dương là bên phải.

import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RACERS, racerById, type RacerId } from './characters'
import type { Outfit } from './shop'
import { buildRacerModel, CAR_LEN, disposeRacerModels, type CarId, type RacerModel } from './racerModels'
import { COLOR_HEX, type Choice, type Question } from './questions'
import { WORLDS, type WorldId } from './worlds'

// ---------- Thông số ----------

const LANE_W = 3.2
const ROAD_W = LANE_W * 3 + 1.6
/** Vạch xuất phát và vạch đích (s, m). */
const START_S = 30
export const RACE_LEN = 820
const FINISH_S = START_S + RACE_LEN
/** Chiều dài đường cong (dư sau vạch đích để các bạn chạy chậm lại). */
const PATH_LEN = FINISH_S + 140
/** Tốc độ chạy thường (m/s). Một lượt đua khoảng 70–80 giây. */
const BASE_SPEED = 11
const GRAVITY = 26
const JUMP_V = 9.5
const RAMP_V = 13.5
const RAMP_LEN = 7
const RAMP_H = 1.3
const LOG_H = 0.7
/** Thời gian tăng tốc (giây) và hệ số. */
const PAD_BOOST = { time: 1.4, mult: 1.45 }
const GATE_BOOST = { time: 2.6, mult: 1.9 }
/** Đâm khúc gỗ: chậm lại một chút, không thua. */
const BUMP = { time: 0.9, mult: 0.5 }
/** Cách cổng bao xa thì hiện câu hỏi (m). Ở tốc độ thường là khoảng 9 giây. */
export const ASK_AHEAD = 100
/** Màn suối: chỗ bắt đầu từng con suối (s, m) và bề rộng suối theo hướng chạy. */
const STREAMS = [130, 360, 580, 780]
const STREAM_W = 16
/** Bạn thú quay lại cười: thời gian (giây). */
const LOOK_TIME = 1.9

const SAMPLE = 0.5

const MODEL_BASE = '/assets/quaternius/'
const CAR_BASE = '/assets/race/car/'
const CARS = [...new Set(RACERS.map((r) => r.car).filter((c) => c !== 'kart'))] as Exclude<CarId, 'kart'>[]
const TEX_BASE = '/assets/bowling/'
const SCENERY = ['tree1', 'tree2', 'tree3', 'tree4', 'bush1', 'bush2', 'rock1', 'rock2', 'rock3'] as const
type SceneryId = (typeof SCENERY)[number]

/** Cỡ file (byte) để tính tiến độ khi máy chủ gửi file nén (không biết cỡ thật). */
const KNOWN_SIZE: Record<string, number> = {
  'sedan-sports': 177_700, suv: 207_600, taxi: 175_600, van: 175_700, police: 195_400,
  tree1: 41_000, tree2: 50_200, tree3: 33_800, tree4: 65_500, bush1: 8_200, bush2: 18_400, rock1: 3_100, rock2: 3_100, rock3: 3_100,
}

export type LoadStage = 'download' | 'scene'

export type RaceCallbacks = {
  onStage: (s: LoadStage) => void
  /** Nhặt được táo (tổng số táo của bé). */
  onApple: (total: number) => void
  /** Sắp tới cổng thứ `index`: hiện và đọc câu hỏi. */
  onApproach: (index: number) => void
  /** Bé chạy qua cổng thứ `index`. */
  onGate: (index: number, correct: boolean) => void
  onBump: () => void
  onBoost: () => void
  onJump: () => void
  /** Xe của bé xuống nước (bắn nước). */
  onSplash: () => void
  /** Bé về đích ở hạng `place` (1 = nhất). */
  onFinish: (place: number) => void
}

export type RaceStatus = {
  place: number
  /** Tiến độ (0–1) của từng bạn, bạn đầu tiên là bé. */
  progress: { id: RacerId; t: number; me: boolean }[]
}

export type RaceHandle = {
  /** Byte đã tải / tổng byte (cho màn hình tải). */
  loadProgress: () => { loaded: number; total: number }
  /** Màn chọn bạn: bạn `id` đứng ở vạch xuất phát, máy quay nhìn từ phía trước. */
  showSelect: (id: RacerId, outfit?: Outfit, world?: WorldId) => void
  /** Xếp bé và ba bạn máy vào vạch xuất phát, dựng cổng câu hỏi. Chưa chạy. */
  prepare: (id: RacerId, questions: Question[], outfit?: Outfit, world?: WorldId) => void
  /** Xuất phát (sau khi đếm 3, 2, 1). */
  go: () => void
  left: () => void
  right: () => void
  jump: () => void
  status: () => RaceStatus
  destroy: () => void
}

// ---------- Tải file (đếm byte cho thanh tiến độ) ----------

type Fetching = { loaded: number; total: number; ctrl: AbortController }

async function fetchBuffer(url: string, f: Fetching): Promise<ArrayBuffer> {
  const r = await fetch(url, { signal: f.ctrl.signal })
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`)
  if (!r.body) {
    const b = await r.arrayBuffer()
    f.loaded = b.byteLength
    return b
  }
  const reader = r.body.getReader()
  const chunks: Uint8Array[] = []
  let n = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    n += value.length
    f.loaded = n
  }
  const out = new Uint8Array(n)
  let at = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.length
  }
  f.total = n
  return out.buffer
}

// ---------- Đường đua ----------

type Track = {
  pos: Float32Array // x, z mỗi SAMPLE m
  dir: Float32Array // hướng chạy (x, z), đã chuẩn hoá
  count: number
}

/** Đường cong cố định (để cây cối không mọc trên đường): lượn trái phải nhẹ nhàng. */
function buildTrack(seed: number): Track {
  const pts: THREE.Vector3[] = []
  const step = 55
  const n = Math.ceil(PATH_LEN / step) + 3
  for (let i = 0; i < n; i++) {
    const z = i * step
    const x = i < 2 ? 0 : Math.sin(i * 0.62 + seed) * 34 + Math.sin(i * 0.23 + 1 + seed * 0.7) * 26
    pts.push(new THREE.Vector3(x, 0, z))
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
  const len = curve.getLength()
  const count = Math.floor(PATH_LEN / SAMPLE) + 1
  const pos = new Float32Array(count * 2)
  const dir = new Float32Array(count * 2)
  const p = new THREE.Vector3()
  const t = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    const u = Math.min(1, (i * SAMPLE) / len)
    curve.getPointAt(u, p)
    curve.getTangentAt(u, t)
    t.y = 0
    t.normalize()
    pos[i * 2] = p.x
    pos[i * 2 + 1] = p.z
    dir[i * 2] = t.x
    dir[i * 2 + 1] = t.z
  }
  return { pos, dir, count }
}

/** Điểm trên đường đua ở quãng `s`, lệch ngang `x` (dương là bên phải). Ghi vào `out` (y = 0), trả về góc quay. */
function trackAt(tr: Track, s: number, x: number, out: THREE.Vector3): number {
  const f = THREE.MathUtils.clamp(s / SAMPLE, 0, tr.count - 1.001)
  const i = Math.floor(f)
  const k = f - i
  const px = tr.pos[i * 2] + (tr.pos[i * 2 + 2] - tr.pos[i * 2]) * k
  const pz = tr.pos[i * 2 + 1] + (tr.pos[i * 2 + 3] - tr.pos[i * 2 + 1]) * k
  let dx = tr.dir[i * 2] + (tr.dir[i * 2 + 2] - tr.dir[i * 2]) * k
  let dz = tr.dir[i * 2 + 1] + (tr.dir[i * 2 + 3] - tr.dir[i * 2 + 1]) * k
  const l = Math.hypot(dx, dz) || 1
  dx /= l
  dz /= l
  // Bên phải khi nhìn theo hướng chạy (máy quay nhìn về +z thì bên phải màn hình là -x): R = dir × up.
  const rx = -dz
  const rz = dx
  out.set(px + rx * x, 0, pz + rz * x)
  return Math.atan2(dx, dz)
}

// ---------- Ảnh vẽ bằng canvas ----------

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  draw(g)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** Mặt đường đất nện: màu đất lốm đốm, hai vạch chia làn đứt khúc, mép cỏ. */
function roadTexture(): THREE.CanvasTexture {
  const t = canvasTexture(256, 512, (g) => {
    g.fillStyle = '#c99a63'
    g.fillRect(0, 0, 256, 512)
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 2600; i++) {
      const v = rnd()
      g.fillStyle = v < 0.5 ? `rgba(120,80,40,${0.08 + rnd() * 0.12})` : `rgba(240,210,160,${0.08 + rnd() * 0.12})`
      const r = 1 + rnd() * 4
      g.beginPath()
      g.arc(rnd() * 256, rnd() * 512, r, 0, Math.PI * 2)
      g.fill()
    }
    // Vạch chia làn (vị trí theo tỉ lệ bề ngang đường).
    g.fillStyle = 'rgba(255,255,255,0.85)'
    for (const lx of [-0.5, 0.5]) {
      const u = (lx * LANE_W) / ROAD_W + 0.5
      for (let y = 0; y < 512; y += 128) g.fillRect(u * 256 - 3, y + 20, 6, 70)
    }
    // Mép đường đỏ trắng.
    for (let y = 0; y < 512; y += 64) {
      g.fillStyle = (y / 64) % 2 ? '#ffffff' : '#e53935'
      g.fillRect(0, y, 10, 64)
      g.fillRect(246, y, 10, 64)
    }
  })
  t.wrapS = THREE.ClampToEdgeWrapping
  t.wrapT = THREE.RepeatWrapping
  return t
}

/** Mặt đường nhựa xám: vạch chia làn trắng đứt khúc, hai vạch mép trắng liền. */
function asphaltTexture(): THREE.CanvasTexture {
  const t = canvasTexture(256, 512, (g) => {
    g.fillStyle = '#62676e'
    g.fillRect(0, 0, 256, 512)
    let seed = 11
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 3000; i++) {
      g.fillStyle = rnd() < 0.5 ? `rgba(30,30,35,${0.1 + rnd() * 0.15})` : `rgba(200,200,205,${0.06 + rnd() * 0.1})`
      g.fillRect(rnd() * 256, rnd() * 512, 1 + rnd() * 2.5, 1 + rnd() * 2.5)
    }
    g.fillStyle = 'rgba(255,255,255,0.92)'
    for (const lx of [-0.5, 0.5]) {
      const u = (lx * LANE_W) / ROAD_W + 0.5
      for (let y = 0; y < 512; y += 128) g.fillRect(u * 256 - 3, y + 20, 6, 70)
    }
    g.fillRect(12, 0, 6, 512)
    g.fillRect(238, 0, 6, 512)
    g.fillStyle = '#7cb342'
    g.fillRect(0, 0, 6, 512)
    g.fillRect(250, 0, 6, 512)
  })
  t.wrapS = THREE.ClampToEdgeWrapping
  t.wrapT = THREE.RepeatWrapping
  return t
}

/** Vạch làn trên nền trong suốt (mặt biển, đường mây trên trời): `base` là màu nền, `edge` là màu mép. */
function laneTexture(base: string, line: string, edge: string): THREE.CanvasTexture {
  const t = canvasTexture(256, 512, (g) => {
    g.clearRect(0, 0, 256, 512)
    g.fillStyle = base
    g.fillRect(0, 0, 256, 512)
    g.fillStyle = line
    for (const lx of [-0.5, 0.5]) {
      const u = (lx * LANE_W) / ROAD_W + 0.5
      for (let y = 0; y < 512; y += 128) {
        g.beginPath()
        g.roundRect(u * 256 - 4, y + 20, 8, 70, 4)
        g.fill()
      }
    }
    g.fillStyle = edge
    g.fillRect(0, 0, 12, 512)
    g.fillRect(244, 0, 12, 512)
  })
  t.wrapS = THREE.ClampToEdgeWrapping
  t.wrapT = THREE.RepeatWrapping
  return t
}

/** Mặt nước: xanh, gợn sóng sáng (trôi dần cho nước có vẻ chảy). */
function waterTexture(): THREE.CanvasTexture {
  const t = canvasTexture(256, 256, (g) => {
    g.fillStyle = '#2f9be0'
    g.fillRect(0, 0, 256, 256)
    let seed = 5
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 70; i++) {
      const x = rnd() * 256
      const y = rnd() * 256
      const w = 14 + rnd() * 30
      g.strokeStyle = `rgba(255,255,255,${0.18 + rnd() * 0.3})`
      g.lineWidth = 2 + rnd() * 2
      g.lineCap = 'round'
      for (const dx of [0, -256, 256]) {
        g.beginPath()
        g.moveTo(x + dx - w / 2, y)
        g.quadraticCurveTo(x + dx, y - 5, x + dx + w / 2, y)
        g.stroke()
      }
    }
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(10,80,150,0.12)' : 'rgba(140,220,255,0.12)'
      g.fillRect(rnd() * 256, rnd() * 256, 2, 2)
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** Thanh chắn sọc đỏ trắng (vật cản ở màn đường nhựa). */
function stripeTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 32, (g) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#ffffff' : '#e53935'
      g.beginPath()
      g.moveTo(i * 32, 32)
      g.lineTo(i * 32 + 16, 0)
      g.lineTo(i * 32 + 48, 0)
      g.lineTo(i * 32 + 32, 32)
      g.fill()
    }
  })
}

function checkerTexture(cols: number, rows: number): THREE.CanvasTexture {
  return canvasTexture(cols * 32, rows * 32, (g) => {
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        g.fillStyle = (x + y) % 2 ? '#222' : '#fff'
        g.fillRect(x * 32, y * 32, 32, 32)
      }
  })
}

/** Bảng trên cổng: một vòng màu hoặc một con số to. */
function choiceTexture(c: Choice): THREE.CanvasTexture {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.roundRect(6, 6, 244, 244, 40)
    g.fill()
    if (c.kind === 'color') {
      g.fillStyle = COLOR_HEX[c.color]
      g.beginPath()
      g.arc(128, 128, 96, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = 'rgba(0,0,0,0.15)'
      g.lineWidth = 6
      g.stroke()
    } else {
      g.fillStyle = '#1e3a8a'
      g.font = 'bold 200px system-ui, sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(String(c.n), 128, 140)
    }
  })
}

function arrowTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 256, (g) => {
    g.fillStyle = 'rgba(0,0,0,0)'
    g.clearRect(0, 0, 128, 256)
    for (let i = 0; i < 3; i++) {
      const y = 200 - i * 70
      g.fillStyle = i === 1 ? '#fff59d' : '#ffeb3b'
      g.beginPath()
      g.moveTo(14, y)
      g.lineTo(64, y - 50)
      g.lineTo(114, y)
      g.lineTo(114, y + 26)
      g.lineTo(64, y - 24)
      g.lineTo(14, y + 26)
      g.closePath()
      g.fill()
    }
  })
}

// ---------- Cảnh ----------

type Item = {
  kind: 'apple' | 'log' | 'pad'
  s: number
  lane: number
  /** Độ cao (táo trên dốc nhảy bay lơ lửng). */
  y: number
  done: boolean
  /** Táo: chỉ số trong InstancedMesh. Gỗ, tấm tăng tốc: mesh riêng. */
  index: number
  mesh?: THREE.Object3D
}

type Runner = {
  id: RacerId
  me: boolean
  holder: THREE.Group
  model: RacerModel
  /** Góc quay bánh xe, vòng xoay khi đâm khúc gỗ (giây còn lại), vui khi qua cổng đúng. */
  wheelA: number
  spinT: number
  happyT: number
  s: number
  x: number
  lane: number
  y: number
  vy: number
  speed: number
  boostT: number
  boostMult: number
  bumpT: number
  finished: boolean
  finishOrder: number
  /** Bạn máy: lúc đổi làn tiếp theo, khoảng cách muốn giữ với bé. */
  thinkT: number
  gap: number
  phase: number
  lastRamp: number
  /** Phao (trên nước), cánh (trên trời): 0–1 để mọc ra từ từ. */
  boatK: number
  flyK: number
  wet: boolean
  /** Quay lại cười: giây còn lại, giây chờ tới lần sau, quay sang trái hay phải. */
  lookT: number
  lookWait: number
  lookSide: number
}

type Gate = { s: number; q: Question; group: THREE.Group; asked: boolean; passed: boolean }

/** Điều khiển lúc đang tải: `progress` được gán ngay để màn hình tải đọc số byte; huỷ `signal` thì dừng tải. */
export type RaceLoading = { signal: AbortSignal; progress?: () => { loaded: number; total: number } }

export async function createRace(canvas: HTMLCanvasElement, cb: RaceCallbacks, loading: RaceLoading): Promise<RaceHandle> {
  const fetches = new Map<string, Fetching>()
  let destroyed = false
  const onAbort = () => {
    destroyed = true
    for (const f of fetches.values()) f.ctrl.abort()
  }
  loading.signal.addEventListener('abort', onAbort)
  const loader = new GLTFLoader()

  const loadGlb = async (name: string, base = MODEL_BASE): Promise<GLTF> => {
    const f: Fetching = { loaded: 0, total: KNOWN_SIZE[name] ?? 50_000, ctrl: new AbortController() }
    fetches.set(name, f)
    if (destroyed) f.ctrl.abort()
    const buf = await fetchBuffer(`${base}${name}.glb`, f)
    return loader.parseAsync(buf, base)
  }

  const loadProgress = () => {
    let loaded = 0
    let total = 0
    for (const name of [...CARS, ...SCENERY]) {
      const f = fetches.get(name)
      const t = f ? Math.max(f.total, f.loaded) : (KNOWN_SIZE[name] ?? 50_000)
      total += t
      loaded += f ? Math.min(f.loaded, t) : 0
    }
    return { loaded, total }
  }
  loading.progress = loadProgress

  // ---- Bộ vẽ ----
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 900)
  scene.fog = new THREE.Fog('#cfe3f2', 90, 380)

  const disposables: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x)
    return x
  }

  // ---- Tải song song: mô hình, ảnh ----
  cb.onStage('download')
  const texLoader = new THREE.TextureLoader()
  const loadTex = (name: string, srgb: boolean) =>
    texLoader.loadAsync(`${TEX_BASE}${name}`).then((t) => {
      if (srgb) t.colorSpace = THREE.SRGBColorSpace
      return keep(t)
    })
  const carGltfP = Promise.all(CARS.map((c) => loadGlb(c, CAR_BASE)))
  const sceneryP = Promise.all(SCENERY.map((n) => loadGlb(n)))
  const texP = Promise.all([
    loadTex('sky.jpg', true),
    loadTex('grass-color.jpg', true),
    loadTex('grass-normal.jpg', false),
    loadTex('wood-color.jpg', true),
  ])
  let loaded: [GLTF[], GLTF[], THREE.Texture[]]
  try {
    loaded = await Promise.all([carGltfP, sceneryP, texP])
    if (destroyed) throw new Error('destroyed')
  } catch (e) {
    onAbort()
    for (const d of disposables) d.dispose()
    disposeRacerModels()
    renderer.dispose()
    throw e
  }
  const [carGltfs, sceneryGltfs, [skyTex, grassTex, grassNor, woodTex]] = loaded
  cb.onStage('scene')

  // ---- Trời, ánh sáng ----
  skyTex.mapping = THREE.EquirectangularReflectionMapping
  scene.background = skyTex
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envRT = pmrem.fromEquirectangular(skyTex)
  pmrem.dispose()
  keep(envRT)
  scene.environment = envRT.texture
  scene.environmentIntensity = 0.8

  const hemi = new THREE.HemisphereLight('#dff1ff', '#6b8e3a', 0.6)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight('#fff4dc', 2.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  const sc = sun.shadow.camera
  sc.left = -26
  sc.right = 26
  sc.top = 26
  sc.bottom = -26
  sc.near = 1
  sc.far = 120
  sun.shadow.bias = -0.0008
  sun.shadow.normalBias = 0.03
  scene.add(sun, sun.target)
  const sunOffset = new THREE.Vector3(-30, 50, -18)

  // ---- Năm cảnh: mỗi cảnh một đường cong, mặt đất, mặt đường, cây cối riêng. Dựng sẵn hết, chỉ hiện cảnh đang chơi ----
  for (const t of [grassTex, grassNor]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(260, 260)
    t.anisotropy = 4
  }
  const tmp = new THREE.Vector3()
  const tmp2 = new THREE.Vector3()
  const bigPlane = keep(new THREE.PlaneGeometry(2400, 2400))
  const grassMat = (color: string) => keep(new THREE.MeshStandardMaterial({ map: grassTex, normalMap: grassNor, roughness: 1, color }))
  const waterTex = keep(waterTexture())
  const seaTex = keep(waterTex.clone())
  seaTex.repeat.set(240, 240)
  const streamTex = keep(waterTex.clone())
  streamTex.repeat.set(36, 2)
  const waterMat = (map: THREE.Texture) =>
    keep(new THREE.MeshStandardMaterial({ map, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.94, envMapIntensity: 1.3 }))
  const unitSphere = keep(new THREE.SphereGeometry(1, 18, 12))
  const sandMat = keep(new THREE.MeshStandardMaterial({ color: '#e8d29a', roughness: 1 }))
  const cloudMat = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.28 }))

  const flatGround = (g: THREE.Group, tr: Track, mat: THREE.Material, y = 0) => {
    const mid = new THREE.Vector3()
    trackAt(tr, PATH_LEN / 2, 0, mid)
    const m = new THREE.Mesh(bigPlane, mat)
    m.rotation.x = -Math.PI / 2
    m.position.set(mid.x, y, mid.z)
    m.receiveShadow = true
    g.add(m)
  }

  /** Dải băng chạy theo đường cong (mặt đường). `skip(s)` = bỏ đoạn đó (chỗ có suối). */
  const ribbon = (g: THREE.Group, tr: Track, width: number, y: number, mat: THREE.Material, skip?: (s: number) => boolean) => {
    const n = Math.floor(PATH_LEN / 2) + 1
    const posA = new Float32Array(n * 2 * 3)
    const uvA = new Float32Array(n * 2 * 2)
    const norA = new Float32Array(n * 2 * 3)
    const idx: number[] = []
    const p = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      const s = i * 2
      for (let side = 0; side < 2; side++) {
        trackAt(tr, s, (side ? 1 : -1) * (width / 2), p)
        const k = i * 2 + side
        posA.set([p.x, y, p.z], k * 3)
        uvA.set([side, s / 12], k * 2)
        norA.set([0, 1, 0], k * 3)
      }
      if (i > 0 && !skip?.(s - 1)) {
        const a = (i - 1) * 2
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
    const geo = keep(new THREE.BufferGeometry())
    geo.setAttribute('position', new THREE.BufferAttribute(posA, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uvA, 2))
    geo.setAttribute('normal', new THREE.BufferAttribute(norA, 3))
    geo.setIndex(idx)
    const m = new THREE.Mesh(geo, mat)
    m.receiveShadow = true
    g.add(m)
    return m
  }

  // Vạch xuất phát, vạch đích, cổng đích.
  const checker = keep(checkerTexture(12, 2))
  const lineMat = keep(new THREE.MeshStandardMaterial({ map: checker, roughness: 0.8 }))
  const lineGeo = keep(new THREE.PlaneGeometry(ROAD_W, 1.4))
  const postGeo = keep(new THREE.CylinderGeometry(0.22, 0.26, 1, 12))
  const postMat = keep(new THREE.MeshStandardMaterial({ color: '#eceff1', roughness: 0.5 }))
  const bannerGeo = keep(new THREE.BoxGeometry(ROAD_W + 1.2, 1.3, 0.2))
  const bannerMat = keep(new THREE.MeshStandardMaterial({ map: keep(checkerTexture(16, 2)), roughness: 0.7 }))
  const addLines = (g: THREE.Group, tr: Track, y: number) => {
    for (const s of [START_S, FINISH_S]) {
      const yaw = trackAt(tr, s, 0, tmp)
      const m = new THREE.Mesh(lineGeo, lineMat)
      m.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ')
      m.position.set(tmp.x, y, tmp.z)
      m.receiveShadow = true
      g.add(m)
    }
    const yaw = trackAt(tr, FINISH_S, 0, tmp)
    const arch = new THREE.Group()
    arch.position.copy(tmp)
    arch.rotation.y = yaw
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, postMat)
      post.scale.y = 6.2
      post.position.set(sx * (ROAD_W / 2 + 0.4), 3.1, 0)
      post.castShadow = true
      arch.add(post)
    }
    const banner = new THREE.Mesh(bannerGeo, bannerMat)
    banner.position.y = 5.8
    banner.castShadow = true
    arch.add(banner)
    g.add(arch)
  }

  // Cây, bụi, đá (InstancedMesh cho nhẹ): chuẩn hoá mỗi mô hình một lần (cây cao 1, đá và bụi rộng 1, chân chạm đất).
  const sceneryParts = SCENERY.map((id, k) => {
    const gltf = sceneryGltfs[k]
    gltf.scene.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(gltf.scene)
    const size = box.getSize(new THREE.Vector3())
    const unit = id.startsWith('tree') ? 1 / size.y : 1 / Math.max(size.x, size.z)
    const base = new THREE.Matrix4()
      .makeScale(unit, unit, unit)
      .multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2))
    const meshes: THREE.Mesh[] = []
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.isMesh) {
        meshes.push(mesh)
        keep(mesh.geometry)
      }
    })
    return { id, base, meshes }
  })
  const scratch = new THREE.Matrix4()
  const addScenery = (g: THREE.Group, id: SceneryId, mats: THREE.Matrix4[]) => {
    if (!mats.length) return
    const sp = sceneryParts[SCENERY.indexOf(id)]
    for (const mesh of sp.meshes) {
      const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, mats.length)
      mats.forEach((m, i) => inst.setMatrixAt(i, scratch.multiplyMatrices(m, sp.base).multiply(mesh.matrixWorld)))
      inst.castShadow = id.startsWith('tree')
      inst.receiveShadow = true
      inst.computeBoundingSphere()
      g.add(inst)
    }
  }
  const instSpheres = (g: THREE.Group, mat: THREE.Material, list: THREE.Matrix4[], shadow = false) => {
    if (!list.length) return
    const inst = new THREE.InstancedMesh(unitSphere, mat, list.length)
    list.forEach((m, i) => inst.setMatrixAt(i, m))
    inst.castShadow = shadow
    inst.receiveShadow = true
    inst.computeBoundingSphere()
    g.add(inst)
  }

  type Spec = { n: number; scale: [number, number]; min: number; max: number }
  /** Rải cây cối hai bên đường. `reject(p)` = không đặt ở chỗ đó (trong suối). */
  const roadside = (g: THREE.Group, tr: Track, plan: Partial<Record<SceneryId, Spec>>, seed: number, reject?: (p: THREE.Vector3) => boolean) => {
    const near = (x: number, z: number, min: number) => {
      for (let i = 0; i < tr.count; i += 8) {
        const dx = tr.pos[i * 2] - x
        const dz = tr.pos[i * 2 + 1] - z
        if (dx * dx + dz * dz < min * min) return true
      }
      return false
    }
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const q = new THREE.Quaternion()
    const sv = new THREE.Vector3()
    for (const id of SCENERY) {
      const spec = plan[id]
      if (!spec) continue
      const mats: THREE.Matrix4[] = []
      let guard = 0
      while (mats.length < spec.n && guard++ < spec.n * 20) {
        const s = rnd() * PATH_LEN
        const side = rnd() < 0.5 ? -1 : 1
        const off = side * (ROAD_W / 2 + spec.min + rnd() * (spec.max - spec.min))
        trackAt(tr, s, off, tmp)
        if (near(tmp.x, tmp.z, ROAD_W / 2 + spec.min - 1) || reject?.(tmp)) continue
        const sc = spec.scale[0] + rnd() * (spec.scale[1] - spec.scale[0])
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rnd() * Math.PI * 2)
        mats.push(new THREE.Matrix4().compose(tmp, q, sv.set(sc, sc * (0.85 + rnd() * 0.3), sc)))
      }
      addScenery(g, id, mats)
    }
  }

  const trees = (n: number, min: number, max: number, scale: [number, number] = [2.2, 3.4]): Partial<Record<SceneryId, Spec>> => ({
    tree1: { n, scale, min, max },
    tree2: { n, scale, min, max },
    tree3: { n, scale, min, max },
    tree4: { n, scale: [scale[0] * 0.9, scale[1] * 0.9], min, max },
  })
  const bushes = (n: number, min: number, max: number): Partial<Record<SceneryId, Spec>> => ({
    bush1: { n, scale: [1.4, 2.4], min, max },
    bush2: { n, scale: [1.4, 2.4], min, max },
  })
  const rocks = (n: number, min: number, max: number): Partial<Record<SceneryId, Spec>> => ({
    rock1: { n, scale: [1, 2.4], min, max },
    rock2: { n, scale: [1, 2.4], min, max },
    rock3: { n, scale: [1, 2.4], min, max },
  })

  const dirtMat = keep(new THREE.MeshStandardMaterial({ map: keep(roadTexture()), roughness: 0.95 }))
  type Env = { group: THREE.Group; track: Track; fog: string; near: number; far: number; hemiGround: string }
  const envs = {} as Record<WorldId, Env>
  WORLDS.forEach((w, wi) => {
    const tr = buildTrack(wi * 1.7)
    const g = new THREE.Group()
    g.visible = false
    scene.add(g)
    let env: Env = { group: g, track: tr, fog: '#cfe3f2', near: 90, far: 380, hemiGround: '#6b8e3a' }
    if (w.id === 'road') {
      // Đường nhựa phẳng giữa đồng cỏ rộng, cây thưa.
      flatGround(g, tr, grassMat('#d4ec9e'))
      ribbon(g, tr, ROAD_W, 0.03, keep(new THREE.MeshStandardMaterial({ map: keep(asphaltTexture()), roughness: 0.85 })))
      addLines(g, tr, 0.05)
      roadside(g, tr, { ...trees(16, 16, 90), ...bushes(40, 9, 40), ...rocks(10, 10, 40) }, 777)
      env = { ...env, fog: '#d6e8f5', near: 120, far: 460 }
    } else if (w.id === 'forest') {
      // Đường đất xuyên rừng: cây rậm sát hai bên, sương xanh.
      flatGround(g, tr, grassMat('#9cc06e'))
      ribbon(g, tr, ROAD_W, 0.03, dirtMat)
      addLines(g, tr, 0.05)
      // Hai lớp: cây to sát đường thật rậm, thêm một lớp cây ở xa.
      roadside(g, tr, { ...trees(300, 4.5, 26, [3.4, 5.4]), ...bushes(150, 3.6, 14), ...rocks(30, 4, 24) }, 4242)
      roadside(g, tr, trees(160, 26, 90, [3.6, 5.8]), 977)
      env = { ...env, fog: '#b6d3a8', near: 45, far: 230, hemiGround: '#4f7a2e' }
    } else if (w.id === 'stream') {
      // Đường đất cắt ngang bốn con suối: xe mọc phao nổi qua suối.
      flatGround(g, tr, grassMat('#c8e6a0'))
      const inStream = (s: number) => STREAMS.some((a) => s > a && s < a + STREAM_W)
      ribbon(g, tr, ROAD_W, 0.03, dirtMat, inStream)
      addLines(g, tr, 0.05)
      const bankGeo = keep(new THREE.PlaneGeometry(300, STREAM_W + 5))
      const waterGeo = keep(new THREE.PlaneGeometry(300, STREAM_W))
      const wMat = waterMat(streamTex)
      const centers: { x: number; z: number; dx: number; dz: number }[] = []
      for (const a of STREAMS) {
        const yaw = trackAt(tr, a + STREAM_W / 2, 0, tmp)
        centers.push({ x: tmp.x, z: tmp.z, dx: Math.sin(yaw), dz: Math.cos(yaw) })
        for (const [geo, mat, y] of [[bankGeo, sandMat, 0.012], [waterGeo, wMat, 0.06]] as const) {
          const m = new THREE.Mesh(geo, mat)
          m.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ')
          m.position.set(tmp.x, y, tmp.z)
          m.receiveShadow = true
          g.add(m)
        }
      }
      const reject = (p: THREE.Vector3) =>
        centers.some((c) => {
          const along = (p.x - c.x) * c.dx + (p.z - c.z) * c.dz
          const across = (p.x - c.x) * c.dz - (p.z - c.z) * c.dx
          return Math.abs(along) < STREAM_W / 2 + 4 && Math.abs(across) < 152
        })
      roadside(g, tr, { ...trees(65, 11, 70), ...bushes(80, 8.5, 30), ...rocks(40, 8.5, 40) }, 12345, reject)
    } else if (w.id === 'sea') {
      // Mặt biển: làn đường là vạch nổi trên nước, phao cam hai bên, đảo cát có cây ở xa.
      const seaMat = waterMat(seaTex)
      seaMat.transparent = false
      flatGround(g, tr, seaMat, 0.02)
      ribbon(g, tr, ROAD_W, 0.06, keep(new THREE.MeshStandardMaterial({
        map: keep(laneTexture('rgba(255,255,255,0.16)', 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0.55)')),
        transparent: true, depthWrite: false, roughness: 0.4,
      }))).renderOrder = 1
      addLines(g, tr, 0.08)
      const buoys: THREE.Matrix4[] = []
      for (let s = 0; s < PATH_LEN; s += 7)
        for (const sx of [-1, 1]) {
          trackAt(tr, s, sx * (ROAD_W / 2 + 0.3), tmp)
          tmp.y = 0.1
          buoys.push(new THREE.Matrix4().compose(tmp, new THREE.Quaternion(), new THREE.Vector3(0.32, 0.26, 0.32)))
        }
      instSpheres(g, keep(new THREE.MeshStandardMaterial({ color: '#ff7043', roughness: 0.4 })), buoys)
      let seed = 909
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
      const isles: THREE.Matrix4[] = []
      const treeMats: Partial<Record<SceneryId, THREE.Matrix4[]>> = {}
      const q = new THREE.Quaternion()
      for (let i = 0; i < 34; i++) {
        const s = rnd() * PATH_LEN
        const side = rnd() < 0.5 ? -1 : 1
        const r = 7 + rnd() * 10
        trackAt(tr, s, side * (ROAD_W / 2 + r + 14 + rnd() * 120), tmp)
        const c = tmp.clone()
        isles.push(new THREE.Matrix4().compose(new THREE.Vector3(c.x, -0.8, c.z), q, new THREE.Vector3(r, 2.2, r)))
        const nTree = 1 + Math.floor(rnd() * 3)
        for (let k = 0; k <= nTree; k++) {
          const id = (k === nTree ? `rock${1 + Math.floor(rnd() * 3)}` : `tree${1 + Math.floor(rnd() * 4)}`) as SceneryId
          const a = rnd() * Math.PI * 2
          const d = rnd() * r * 0.5
          const y = -0.8 + 2.2 * Math.sqrt(1 - (d / r) ** 2) - 0.15
          const sc = id.startsWith('tree') ? 2.6 + rnd() * 1.4 : 1.2 + rnd()
          q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rnd() * 6)
          ;(treeMats[id] ??= []).push(new THREE.Matrix4().compose(new THREE.Vector3(c.x + Math.cos(a) * d, y, c.z + Math.sin(a) * d), q, new THREE.Vector3(sc, sc, sc)))
          q.identity()
        }
      }
      instSpheres(g, sandMat, isles)
      for (const id of SCENERY) addScenery(g, id, treeMats[id] ?? [])
      env = { ...env, fog: '#d3e9f7', near: 120, far: 520, hemiGround: '#3b8fc0' }
    } else {
      // Bầu trời: đường mây trắng, mây bồng bềnh quanh, đồng cỏ tít bên dưới.
      // Biển mây phía dưới (mặt phẳng trắng xa, chìm trong sương).
      flatGround(g, tr, keep(new THREE.MeshStandardMaterial({ color: '#f4f9ff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.2 })), -34)
      ribbon(g, tr, ROAD_W, 0.02, keep(new THREE.MeshStandardMaterial({
        map: keep(laneTexture('rgba(255,255,255,0.82)', 'rgba(255,214,79,0.95)', 'rgba(255,255,255,0.9)')),
        transparent: true, depthWrite: false, roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.15,
      }))).renderOrder = 1
      addLines(g, tr, 0.04)
      let seed = 31337
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
      const puffs: THREE.Matrix4[] = []
      const q = new THREE.Quaternion()
      const puff = (c: THREE.Vector3, size: number, n: number) => {
        for (let k = 0; k < n; k++) {
          const r = size * (0.55 + rnd() * 0.5)
          puffs.push(new THREE.Matrix4().compose(
            new THREE.Vector3(c.x + (rnd() - 0.5) * size * 2.2, c.y + (rnd() - 0.3) * size * 0.5, c.z + (rnd() - 0.5) * size * 2.2),
            q,
            new THREE.Vector3(r, r * 0.75, r),
          ))
        }
      }
      // Mây nhỏ viền hai mép đường.
      for (let s = 0; s < PATH_LEN; s += 5)
        for (const sx of [-1, 1]) {
          trackAt(tr, s, sx * (ROAD_W / 2 + 0.9), tmp)
          tmp.y = -0.25
          puffs.push(new THREE.Matrix4().compose(tmp, q, new THREE.Vector3(0.9 + rnd() * 0.4, 0.55, 1.2)))
        }
      for (let i = 0; i < 170; i++) {
        const s = rnd() * PATH_LEN
        const side = rnd() < 0.5 ? -1 : 1
        trackAt(tr, s, side * (ROAD_W / 2 + 10 + rnd() * 140), tmp)
        tmp.y = -30 + rnd() * 48
        puff(tmp, 3 + rnd() * 5, 5 + Math.floor(rnd() * 4))
      }
      instSpheres(g, cloudMat, puffs)
      env = { ...env, fog: '#d9ecfa', near: 90, far: 360, hemiGround: '#cfe6ff' }
    }
    envs[w.id] = env
  })

  let world: WorldId = 'road'
  let track: Track = envs.road.track
  /** Đang ở dưới nước (suối, biển). */
  const wetAt = (s: number) => world === 'sea' || (world === 'stream' && STREAMS.some((a) => s >= a && s <= a + STREAM_W))
  /** Phao mọc ra: trên biển, và từ trước khi tới suối một đoạn tới lúc lên bờ. */
  const boatAt = (s: number) => world === 'sea' || (world === 'stream' && STREAMS.some((a) => s >= a - 9 && s <= a + STREAM_W + 5))
  const setWorld = (w: WorldId) => {
    world = w
    const env = envs[w]
    track = env.track
    for (const x of WORLDS) envs[x.id].group.visible = x.id === w
    const fog = scene.fog as THREE.Fog
    fog.color.set(env.fog)
    fog.near = env.near
    fog.far = env.far
    hemi.groundColor.set(env.hemiGround)
  }

  // Vật cản theo cảnh: thanh chắn sọc (đường nhựa), khúc gỗ (rừng, suối, biển), đám mây mưa (trời).
  const barrierPlank = keep(new THREE.BoxGeometry(LANE_W * 0.85, 0.34, 0.12))
  const barrierMat = keep(new THREE.MeshStandardMaterial({ map: keep(stripeTexture()), roughness: 0.6 }))
  const barrierLeg = keep(new THREE.BoxGeometry(0.12, 0.6, 0.5))
  const legMat = keep(new THREE.MeshStandardMaterial({ color: '#455a64', roughness: 0.7 }))
  const rainMat = keep(new THREE.MeshStandardMaterial({ color: '#8f9bb3', roughness: 1 }))
  const dropMat = keep(new THREE.MeshStandardMaterial({ color: '#4fc3f7', roughness: 0.3, emissive: '#0277bd', emissiveIntensity: 0.3 }))

  // ---- Bạn đua: bạn thú trên xe ----
  const makeRunner = (id: RacerId, me: boolean, outfit: Outfit = {}): Runner => {
    const r = racerById(id)
    const carGltf = r.car === 'kart' ? null : carGltfs[CARS.indexOf(r.car)]
    const model = buildRacerModel(id, r.car, carGltf, outfit)
    const holder = new THREE.Group()
    holder.add(model.root)
    return {
      id, me, holder, model, wheelA: 0, spinT: 0, happyT: 0,
      s: START_S, x: 0, lane: 0, y: 0, vy: 0, speed: 0, boostT: 0, boostMult: 1, bumpT: 0,
      finished: false, finishOrder: 0, thinkT: 1, gap: 0, phase: Math.random() * 10, lastRamp: -1,
      boatK: 0, flyK: 0, wet: false, lookT: 0, lookWait: (me ? 6 : 3) + Math.random() * 8, lookSide: Math.random() < 0.5 ? -1 : 1,
    }
  }

  /** Bạn thú lắc lư, gật gù; xe nảy nhẹ; bánh quay. */
  const animateRunner = (r: Runner, dt: number, airborne: boolean) => {
    const m = r.model
    const t = time + r.phase
    const moving = r.speed > 1
    // Biến hình: gần suối, trên biển thì mọc phao; trên trời thì mọc cánh (nảy nhẹ khi mọc ra).
    const boat = boatAt(r.s) ? 1 : 0
    const fly = world === 'sky' ? 1 : 0
    r.boatK += (boat - r.boatK) * Math.min(1, dt * 5)
    r.flyK += (fly - r.flyK) * Math.min(1, dt * 5)
    const pop = (k: number) => (k < 0.01 ? 0 : k * (1 + 0.3 * Math.sin(k * Math.PI)))
    m.floats.scale.setScalar(pop(r.boatK))
    m.wings.scale.setScalar(pop(r.flyK))
    m.boatProp.rotation.z += dt * (moving ? 22 : 4) * r.boatK
    m.airProp.rotation.z += dt * (moving ? 32 : 12) * r.flyK
    if (!fly) r.wheelA += (r.speed * dt) / Math.max(0.15, m.wheelR)
    for (const w of m.wheels) w.rotation.x = r.wheelA
    const wet = wetAt(r.s) && !airborne
    m.car.position.y = fly
      ? 0.3 + Math.sin(t * 2.1) * 0.12
      : wet
        ? -0.14 + Math.sin(t * 3) * 0.05
        : !airborne && moving ? Math.abs(Math.sin(t * 9)) * 0.04 : 0
    m.car.rotation.z = fly ? Math.sin(t * 1.3) * 0.06 : wet ? Math.sin(t * 2.4) * 0.04 : 0
    m.head.rotation.z = Math.sin(t * (moving ? 5 : 2)) * (moving ? 0.08 : 0.12)
    m.head.rotation.x = Math.sin(t * 3.1) * 0.05 - (airborne ? 0.2 : 0)
    m.rider.rotation.z = Math.sin(t * 2.3) * 0.04
    // Qua cổng đúng: nhảy cẫng lên trên xe. Đâm khúc gỗ: xe xoay một vòng, đầu lắc.
    if (r.happyT > 0) {
      r.happyT -= dt
      m.rider.position.y = (m.rider.userData.baseY as number) + Math.abs(Math.sin(r.happyT * 14)) * 0.25
    } else m.rider.position.y = m.rider.userData.baseY as number
    if (r.spinT > 0) {
      r.spinT = Math.max(0, r.spinT - dt)
      m.root.rotation.y = (1 - r.spinT / BUMP.time) * Math.PI * 2
      m.head.rotation.z += Math.sin(r.spinT * 30) * 0.3
    } else m.root.rotation.y = 0
    // Thỉnh thoảng quay người lại phía sau cười toe (miệng cười to ra), rồi quay lên lái tiếp.
    let turn = 0
    if (mode === 'race' && moving && !r.finished) {
      r.lookWait -= dt
      if (r.lookWait <= 0 && r.lookT <= 0 && r.spinT <= 0 && !airborne) {
        r.lookT = LOOK_TIME
        r.lookWait = 8 + Math.random() * 9
        r.lookSide = -r.lookSide
      }
    }
    if (r.lookT > 0) {
      r.lookT = Math.max(0, r.lookT - dt)
      const u = 1 - r.lookT / LOOK_TIME
      turn = Math.min(1, Math.sin(u * Math.PI) * 1.7)
    }
    m.rider.rotation.y = turn * 2.5 * r.lookSide
    m.head.rotation.y = turn * 0.45 * r.lookSide
    m.head.rotation.z += turn * 0.15 * Math.sin(t * 10)
    m.mouth.scale.set(1 + turn * 0.7, 1 + turn * 0.9, 1)
    if (turn > 0 && r.happyT <= 0) m.rider.position.y = (m.rider.userData.baseY as number) + Math.abs(Math.sin(t * 8)) * 0.08 * turn
    // Bóng bay lắc lư, cờ bay phấp phới, sao xoay.
    for (const o of m.swing) {
      o.rotation.z = Math.sin(t * 2.2) * 0.15
      o.rotation.x = -Math.min(0.5, r.speed * 0.03) + Math.sin(t * 7) * 0.05
      o.rotation.y = Math.sin(t * 6) * 0.25
    }
  }

  let runners: Runner[] = []
  const clearRunners = () => {
    for (const r of runners) scene.remove(r.holder)
    runners = []
  }

  // ---- Vật trên đường ----
  const items: Item[] = []
  const itemGroup = new THREE.Group()
  scene.add(itemGroup)
  const APPLE_MAX = 260
  const appleBody = new THREE.InstancedMesh(
    keep(new THREE.SphereGeometry(0.42, 20, 14)),
    keep(new THREE.MeshStandardMaterial({ color: '#e53935', roughness: 0.35, emissive: '#5a0000', emissiveIntensity: 0.35 })),
    APPLE_MAX,
  )
  const appleLeaf = new THREE.InstancedMesh(
    keep(new THREE.ConeGeometry(0.14, 0.42, 6).translate(0.12, 0.5, 0).rotateZ(-0.5)),
    keep(new THREE.MeshStandardMaterial({ color: '#43a047', roughness: 0.6 })),
    APPLE_MAX,
  )
  for (const m of [appleBody, appleLeaf]) {
    m.castShadow = true
    m.count = 0
    m.frustumCulled = false
    scene.add(m)
  }
  const logGeo = keep(new THREE.CylinderGeometry(0.42, 0.42, LANE_W * 0.9, 14).rotateZ(Math.PI / 2))
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping
  const logMat = keep(new THREE.MeshStandardMaterial({ map: woodTex, color: '#a0703c', roughness: 0.85 }))
  const padGeo = keep(new THREE.PlaneGeometry(LANE_W * 0.8, 3.2).rotateX(-Math.PI / 2))
  const padMat = keep(
    new THREE.MeshStandardMaterial({ map: keep(arrowTexture()), transparent: true, emissive: '#ffd54f', emissiveIntensity: 0.9, depthWrite: false }),
  )
  const rampGeo = (() => {
    // Nêm: mặt dốc lên theo hướng chạy (+z), cao RAMP_H ở cuối.
    const w = ROAD_W - 0.6
    const g = new THREE.BufferGeometry()
    const v = [
      -w / 2, 0, 0, w / 2, 0, 0, w / 2, RAMP_H, RAMP_LEN, -w / 2, RAMP_H, RAMP_LEN, // mặt dốc
      -w / 2, 0, RAMP_LEN, w / 2, 0, RAMP_LEN, // đáy sau
    ]
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1], 2))
    g.setIndex([0, 2, 1, 0, 3, 2, 3, 5, 2, 3, 4, 5, 0, 4, 3, 1, 2, 5])
    g.computeVertexNormals()
    return keep(g)
  })()
  const rampMat = keep(new THREE.MeshStandardMaterial({ map: keep(checkerTexture(6, 4)), color: '#ffb74d', roughness: 0.6, side: THREE.DoubleSide }))
  const cloudRampMat = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.3, side: THREE.DoubleSide }))

  /** Một vật cản (bé nhảy qua hoặc đâm thì xe xoay một vòng, chậm lại), đổi kiểu theo cảnh. */
  const makeObstacle = (w: WorldId, wet: boolean): THREE.Object3D => {
    if (w === 'road') {
      const g = new THREE.Group()
      const plank = new THREE.Mesh(barrierPlank, barrierMat)
      plank.position.y = 0.52
      plank.castShadow = true
      g.add(plank)
      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(barrierLeg, legMat)
        leg.position.set(sx * LANE_W * 0.34, 0.3, 0)
        leg.castShadow = true
        g.add(leg)
      }
      return g
    }
    if (w === 'sky') {
      const g = new THREE.Group()
      for (let i = 0; i < 4; i++) {
        const c = new THREE.Mesh(unitSphere, rainMat)
        const r = i === 1 || i === 2 ? 0.62 : 0.48
        c.scale.set(r, r * 0.8, r)
        c.position.set((i - 1.5) * LANE_W * 0.24, 0.55 + (i === 1 || i === 2 ? 0.12 : 0), 0)
        c.castShadow = true
        g.add(c)
      }
      for (let i = 0; i < 5; i++) {
        const d = new THREE.Mesh(unitSphere, dropMat)
        d.scale.set(0.06, 0.12, 0.06)
        d.position.set((i - 2) * 0.45, 0.12, (i % 2) * 0.2)
        g.add(d)
      }
      return g
    }
    const m = new THREE.Mesh(logGeo, logMat)
    m.position.y = wet ? 0.24 : 0.42
    m.castShadow = true
    return m
  }
  const ramps: number[] = []
  const gates: Gate[] = []
  const gateTextures: THREE.Texture[] = []
  const gateMats: THREE.Material[] = []
  const panelGeo = keep(new THREE.PlaneGeometry(2.8, 2.8))
  const gateFrameMat = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.1 }))

  const groundY = (s: number) => {
    for (const r of ramps) if (s >= r && s <= r + RAMP_LEN) return ((s - r) / RAMP_LEN) * RAMP_H
    return 0
  }

  const clearCourse = () => {
    for (const it of items) if (it.mesh) itemGroup.remove(it.mesh)
    items.length = 0
    for (const g of gates) scene.remove(g.group)
    gates.length = 0
    for (const t of gateTextures) t.dispose()
    for (const m of gateMats) m.dispose()
    gateTextures.length = 0
    gateMats.length = 0
    ramps.length = 0
    appleBody.count = 0
    appleLeaf.count = 0
  }

  /** Bố trí đường đua cho một lượt: cổng câu hỏi, dốc nhảy, khúc gỗ, tấm tăng tốc, táo. */
  const buildCourse = (questions: Question[]) => {
    clearCourse()
    const nQ = questions.length
    const gateS = questions.map((_, i) => START_S + RACE_LEN * ((i + 1) / (nQ + 1)) + 40)
    const rampS = [START_S + 150, START_S + 410, START_S + 640].filter(
      (r) => gateS.every((g) => Math.abs(g - r) > 45) && (world !== 'stream' || STREAMS.every((a) => r + RAMP_LEN + 30 < a || r - 16 > a + STREAM_W)),
    )
    ramps.push(...rampS)
    const busy = (s: number, pad = 0) =>
      s < START_S + 45 || s > FINISH_S - 30 || gateS.some((g) => s > g - 30 - pad && s < g + 12 + pad) || rampS.some((r) => s > r - 16 - pad && s < r + RAMP_LEN + 26 + pad)

    // Dốc nhảy.
    for (const r of rampS) {
      const yaw = trackAt(track, r, 0, tmp)
      const m = new THREE.Mesh(rampGeo, world === 'sky' ? cloudRampMat : rampMat)
      m.position.copy(tmp)
      m.rotation.y = yaw
      m.castShadow = true
      m.receiveShadow = true
      itemGroup.add(m)
      items.push({ kind: 'pad', s: -999, lane: 0, y: 0, done: true, index: -1, mesh: m })
      // Táo trên đường bay (giữa đường).
      for (let i = 0; i < 6; i++) {
        const ds = 4 + i * 2.6
        const t = ds / BASE_SPEED
        const y = RAMP_H + RAMP_V * t - 0.5 * GRAVITY * t * t
        if (y > 0.4) items.push({ kind: 'apple', s: r + RAMP_LEN + ds, lane: 0, y: y + 0.4, done: false, index: -1 })
      }
    }

    // Khúc gỗ và tấm tăng tốc.
    let s = START_S + 55
    let lastLane = 0
    while (s < FINISH_S - 40) {
      if (!busy(s)) {
        const roll = Math.random()
        let lane = Math.floor(Math.random() * 3) - 1
        if (lane === lastLane) lane = ((lane + 2) % 3) - 1
        lastLane = lane
        // Tấm tăng tốc không đặt dưới nước (suối): thay bằng khúc gỗ trôi.
        items.push({ kind: roll < 0.72 || (world === 'stream' && wetAt(s)) ? 'log' : 'pad', s, lane, y: 0, done: false, index: -1 })
      }
      s += 26 + Math.random() * 22
    }

    // Táo: hàng 5 quả trên một làn, không trùng khúc gỗ.
    s = START_S + 20
    while (s < FINISH_S - 25) {
      if (!busy(s, -8)) {
        const lane = Math.floor(Math.random() * 3) - 1
        const blocked = items.some((it) => it.kind === 'log' && it.lane === lane && it.s > s - 4 && it.s < s + 16)
        if (!blocked) for (let i = 0; i < 5; i++) items.push({ kind: 'apple', s: s + i * 3, lane, y: 0.9, done: false, index: -1 })
      }
      s += 20 + Math.random() * 18
    }

    // Tạo mesh.
    let ai = 0
    for (const it of items) {
      if (it.kind === 'apple') {
        if (ai >= APPLE_MAX) {
          it.done = true
          continue
        }
        it.index = ai++
      } else if (it.s > 0) {
        const yaw = trackAt(track, it.s, it.lane * LANE_W, tmp)
        const wet = wetAt(it.s)
        let m: THREE.Object3D
        if (it.kind === 'log') {
          m = makeObstacle(world, wet)
          m.position.set(tmp.x, m.position.y, tmp.z)
        } else {
          m = new THREE.Mesh(padGeo, padMat)
          m.position.set(tmp.x, world === 'sea' ? 0.1 : 0.06, tmp.z)
          m.renderOrder = 2
        }
        m.rotation.y = yaw
        itemGroup.add(m)
        it.mesh = m
      }
    }
    appleBody.count = ai
    appleLeaf.count = ai

    // Cổng câu hỏi: mỗi làn một khung có bảng lựa chọn.
    questions.forEach((q, gi) => {
      const gs = gateS[gi]
      const group = new THREE.Group()
      const yaw = trackAt(track, gs, 0, tmp)
      group.position.copy(tmp)
      group.rotation.y = yaw
      for (let lane = 0; lane < 3; lane++) {
        // Trục +x của nhóm (đã quay theo hướng chạy) là bên TRÁI của bạn đua (bên phải là R = dir × up, xem trackAt),
        // nên lựa chọn ở làn bên phải (lane 2) đặt ở x âm.
        const x = -(lane - 1) * LANE_W
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(postGeo, gateFrameMat)
          post.scale.set(0.6, 5.9, 0.6)
          post.position.set(x + sx * (LANE_W / 2 - 0.25), 2.95, 0)
          post.castShadow = true
          group.add(post)
        }
        const tex = choiceTexture(q.choices[lane])
        gateTextures.push(tex)
        const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false })
        gateMats.push(mat)
        const panel = new THREE.Mesh(panelGeo, mat)
        // Bảng quay về phía bạn thú đang chạy tới (-z của cổng). Mặt sau lật lại cho khỏi ngược chữ.
        panel.position.set(x, 4.5, 0)
        panel.rotation.y = Math.PI
        group.add(panel)
        const bar = new THREE.Mesh(postGeo, gateFrameMat)
        bar.scale.set(0.5, LANE_W - 0.3, 0.5)
        bar.rotation.z = Math.PI / 2
        bar.position.set(x, 2.95, 0)
        group.add(bar)
      }
      scene.add(group)
      gates.push({ s: gs, q, group, asked: false, passed: false })
    })
  }

  // ---- Hạt lấp lánh (đúng cổng, nhặt táo) ----
  const SPARK_N = 160
  const sparkGeo = keep(new THREE.BufferGeometry())
  const sparkPos = new Float32Array(SPARK_N * 3)
  const sparkCol = new Float32Array(SPARK_N * 3)
  const sparkVel = new Float32Array(SPARK_N * 3)
  const sparkLife = new Float32Array(SPARK_N)
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3))
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3))
  const sparks = new THREE.Points(
    sparkGeo,
    keep(new THREE.PointsMaterial({ size: 0.35, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })),
  )
  sparks.frustumCulled = false
  scene.add(sparks)
  let sparkAt = 0
  const burst = (p: THREE.Vector3, n: number, colors: string[], power = 6) => {
    const c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const k = sparkAt++ % SPARK_N
      sparkPos.set([p.x, p.y, p.z], k * 3)
      const a = Math.random() * Math.PI * 2
      const up = Math.random()
      sparkVel.set([Math.cos(a) * power * (0.4 + Math.random()), power * (0.5 + up), Math.sin(a) * power * (0.4 + Math.random())], k * 3)
      c.set(colors[i % colors.length])
      sparkCol.set([c.r, c.g, c.b], k * 3)
      sparkLife[k] = 0.8 + Math.random() * 0.5
    }
  }

  // ---- Trạng thái ----
  type Mode = 'select' | 'ready' | 'race' | 'done'
  let mode: Mode = 'select'
  let me: Runner | null = null
  let apples = 0
  let correct = 0
  let bumps = 0
  let finishCount = 0
  let time = 0

  const showSelect = (id: RacerId, outfit: Outfit = {}, w: WorldId = world) => {
    const keepForm = me && w === world ? { boat: me.boatK, fly: me.flyK } : null
    clearRunners()
    clearCourse()
    setWorld(w)
    me = makeRunner(id, true, outfit)
    runners = [me]
    scene.add(me.holder)
    mode = 'select'
    // Đổi đồ thì giữ nguyên phao, cánh; đổi cảnh thì cho phao, cánh mọc ra.
    if (keepForm) {
      me.boatK = keepForm.boat
      me.flyK = keepForm.fly
    }
    placeRunner(me)
  }

  const prepare = (id: RacerId, questions: Question[], outfit: Outfit = {}, w: WorldId = world) => {
    clearRunners()
    setWorld(w)
    buildCourse(questions)
    me = makeRunner(id, true, outfit)
    const others = RACERS.filter((r) => r.id !== id)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3)
    // Bé ở làn giữa, các bạn máy đứng lệch phía sau hai bên.
    runners = [me, ...others.map((r) => makeRunner(r.id, false))]
    const starts = [
      { lane: 0, ds: 0 },
      { lane: -1, ds: 0 },
      { lane: 1, ds: 0 },
      { lane: 1, ds: -5.5 },
    ]
    runners.forEach((r, i) => {
      r.lane = starts[i].lane
      r.x = r.lane * LANE_W
      r.s = START_S + starts[i].ds - 0.8
      r.gap = [0, -1.5, 0, 2.5][i]
      r.boatK = boatAt(r.s) ? 1 : 0
      r.flyK = world === 'sky' ? 1 : 0
      scene.add(r.holder)
      placeRunner(r)
    })
    apples = 0
    correct = 0
    bumps = 0
    finishCount = 0
    mode = 'ready'
  }

  const go = () => {
    if (mode !== 'ready') return
    mode = 'race'
  }

  const placeRunner = (r: Runner) => {
    const yaw = trackAt(track, r.s, r.x, tmp)
    r.holder.position.set(tmp.x, r.y, tmp.z)
    r.holder.rotation.y = yaw
  }

  const steer = (d: number) => {
    if (!me || mode !== 'race') return
    me.lane = THREE.MathUtils.clamp(me.lane + d, -1, 1)
  }
  const jump = () => {
    if (!me || mode !== 'race' || me.finished) return
    if (me.y <= groundY(me.s) + 0.05) {
      me.vy = JUMP_V
      cb.onJump()
    }
  }

  const status = (): RaceStatus => {
    const place = me ? (me.finished ? me.finishOrder : 1 + runners.filter((r) => r !== me && r.s > me!.s).length) : 1
    return {
      place,
      progress: runners.map((r) => ({ id: r.id, t: THREE.MathUtils.clamp((r.s - START_S) / RACE_LEN, 0, 1), me: r.me })),
    }
  }

  // ---- Mô phỏng ----
  const hasLogAhead = (s: number, lane: number, from: number, to: number) =>
    items.some((it) => it.kind === 'log' && !it.done && it.lane === lane && it.s > s + from && it.s < s + to)

  const stepRunner = (r: Runner, dt: number) => {
    // Tốc độ mong muốn.
    let target = BASE_SPEED
    if (r.finished) target = Math.max(0, r.speed - dt * 6)
    else if (!r.me && me) {
      // Bạn máy bám theo bé: giữ khoảng cách `gap` (đổi dần theo thời gian), cuối đường lùi lại sau bé.
      const endPhase = (me.s - START_S) / RACE_LEN > 0.82 || me.finished
      // Không lùi xa phía sau bé (sẽ chắn máy quay).
      let want = Math.max(-1.5, r.gap + Math.sin(time * 0.13 + r.phase) * 4)
      if (endPhase) {
        const order = runners.indexOf(r)
        // Bé chưa trả lời đúng câu nào và đâm nhiều khúc gỗ thì có một bạn về trước bé (bé về nhì).
        const lead = correct === 0 && bumps >= 3 && order === 1
        want = lead ? 3 : -1.5 - order * 1.5
      }
      const err = me.s + want - r.s
      target = THREE.MathUtils.clamp((me.finished ? BASE_SPEED : me.speed) + err * 0.5, BASE_SPEED * 0.6, BASE_SPEED * 1.7)
    }
    if (r.boostT > 0) {
      r.boostT -= dt
      target *= r.boostMult
    }
    if (r.bumpT > 0) {
      r.bumpT -= dt
      target *= BUMP.mult
    }
    r.speed += (target - r.speed) * Math.min(1, dt * (r.bumpT > 0 ? 8 : 2.2))
    r.s = Math.min(PATH_LEN - 1, r.s + r.speed * dt)

    // Bạn máy đổi làn: tránh khúc gỗ (hoặc nhảy qua), thỉnh thoảng đổi làn cho vui.
    if (!r.me && !r.finished) {
      r.thinkT -= dt
      const logSoon = hasLogAhead(r.s, r.lane, 2, 14)
      if (logSoon && r.thinkT < 0.6) {
        if (Math.random() < 0.55) {
          const free = [-1, 0, 1].filter((l) => l !== r.lane && Math.abs(l - r.lane) === 1 && !hasLogAhead(r.s, l, -2, 16))
          if (free.length) r.lane = free[Math.floor(Math.random() * free.length)]
        }
        r.thinkT = 1.2
      }
      if (r.thinkT <= 0) {
        const opts = [-1, 0, 1].filter((l) => Math.abs(l - r.lane) === 1 && !hasLogAhead(r.s, l, -2, 18))
        // Không chen vào làn của bé khi đang ở sát bé.
        const ok = opts.filter((l) => !(me && l === me.lane && Math.abs(me.s - r.s) < 5))
        if (ok.length && Math.random() < 0.5) r.lane = ok[Math.floor(Math.random() * ok.length)]
        r.thinkT = 1.5 + Math.random() * 2.5
      }
      // Không chồng lên xe khác cùng làn: tránh sang làn trống, không có làn trống thì chạy chậm sau xe trước.
      const crowd = (lane: number) => runners.some((o) => o !== r && o.lane === lane && Math.abs(o.s - r.s) < CAR_LEN * 1.5)
      if (crowd(r.lane)) {
        const free = [-1, 0, 1].filter((l) => Math.abs(l - r.lane) === 1 && !crowd(l) && !hasLogAhead(r.s, l, -2, 10))
        if (free.length) r.lane = free[Math.floor(Math.random() * free.length)]
        else {
          const ahead = runners.find((o) => o !== r && o.lane === r.lane && o.s > r.s && o.s - r.s < CAR_LEN * 1.3)
          if (ahead) r.speed = Math.min(r.speed, ahead.speed * 0.97)
        }
      }
      // Gần khúc gỗ mà vẫn ở làn đó thì nhảy.
      if (hasLogAhead(r.s, r.lane, 0.5, 3.2) && r.y <= groundY(r.s) + 0.05) r.vy = JUMP_V
    }

    // Ngang.
    const tx = r.lane * LANE_W
    const dx = tx - r.x
    r.x += dx * Math.min(1, dt * 9)

    // Dốc nhảy, nhảy, rơi.
    const gy = groundY(r.s)
    for (const rp of ramps) {
      if (r.lastRamp !== rp && r.s >= rp + RAMP_LEN && r.s < rp + RAMP_LEN + 3 && r.y >= RAMP_H - 0.3) {
        r.lastRamp = rp
        r.vy = RAMP_V
        if (r.me) cb.onJump()
      }
    }
    if (r.vy > 0 || r.y > gy + 0.001) {
      r.vy -= GRAVITY * dt
      r.y += r.vy * dt
      if (r.y <= gy) {
        r.y = gy
        r.vy = 0
      }
    } else r.y = gy

    // Xuống nước (suối) hoặc rơi xuống biển sau khi nhảy: nước bắn tung toé.
    const wetNow = wetAt(r.s) && r.y < 0.3
    if (wetNow && !r.wet && (world === 'stream' || r.s > START_S + 2)) {
      trackAt(track, r.s, r.x, tmp2)
      tmp2.y = 0.4
      burst(tmp2, r.me ? 24 : 10, ['#ffffff', '#b3e5fc', '#4fc3f7'], 4)
      if (r.me) cb.onSplash()
    }
    r.wet = wetNow
    // Hình: vị trí, quay theo đường, nghiêng khi đổi làn, nhún khi chạy.
    const yaw = trackAt(track, r.s, r.x, tmp)
    const airborne = r.y > gy + 0.2
    r.holder.position.set(tmp.x, r.y, tmp.z)
    // Nghiêng theo dốc khi đang trên dốc nhảy, ngóc đầu khi bay lên, chúi xuống khi rơi.
    const onRamp = ramps.some((rp) => r.s >= rp && r.s <= rp + RAMP_LEN) && !airborne
    const pitch = onRamp ? -Math.atan(RAMP_H / RAMP_LEN) : airborne ? -THREE.MathUtils.clamp(r.vy * 0.025, -0.3, 0.3) : 0
    r.holder.rotation.set(pitch, yaw - dx * 0.1, -dx * 0.04, 'YXZ')
    animateRunner(r, dt, airborne)

    // Về đích.
    if (!r.finished && r.s >= FINISH_S) {
      r.finished = true
      r.finishOrder = ++finishCount
      if (r.me) {
        mode = 'done'
        cb.onFinish(r.finishOrder)
        trackAt(track, FINISH_S, 0, tmp2)
        tmp2.y = 3
        burst(tmp2, 120, ['#ffd54f', '#e53935', '#42a5f5', '#66bb6a', '#ffffff'], 9)
      }
    }
  }

  const appleMat = new THREE.Matrix4()
  const appleQ = new THREE.Quaternion()
  const appleS = new THREE.Vector3()
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0)

  const stepItems = () => {
    const spin = time * 2.2
    for (const it of items) {
      if (it.kind === 'apple' && it.index >= 0) {
        if (it.done) {
          appleBody.setMatrixAt(it.index, hidden)
          appleLeaf.setMatrixAt(it.index, hidden)
          continue
        }
        trackAt(track, it.s, it.lane * LANE_W, tmp)
        tmp.y = it.y + Math.sin(time * 3 + it.s) * 0.12
        appleQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, spin + it.s)
        appleMat.compose(tmp, appleQ, appleS.set(1, 1, 1))
        appleBody.setMatrixAt(it.index, appleMat)
        appleLeaf.setMatrixAt(it.index, appleMat)
      }
    }
    appleBody.instanceMatrix.needsUpdate = true
    appleLeaf.instanceMatrix.needsUpdate = true

    if (!me || mode !== 'race') return
    const lanePos = me.x / LANE_W
    for (const it of items) {
      if (it.done || Math.abs(it.s - me.s) > CAR_LEN * 0.45) continue
      if (Math.abs(it.lane - lanePos) > 0.55) continue
      if (it.kind === 'apple') {
        if (Math.abs(me.y + 0.9 - it.y) > 1.5) continue
        it.done = true
        apples++
        cb.onApple(apples)
        trackAt(track, it.s, it.lane * LANE_W, tmp)
        tmp.y = it.y
        burst(tmp, 6, ['#ff8a80', '#ffd54f'], 3)
      } else if (it.kind === 'log') {
        if (me.y > LOG_H) continue
        it.done = true
        bumps++
        me.bumpT = BUMP.time
        me.spinT = BUMP.time
        me.vy = 4
        cb.onBump()
        if (it.mesh) it.mesh.visible = false
        trackAt(track, it.s, it.lane * LANE_W, tmp)
        tmp.y = 0.5
        burst(tmp, 14, ['#a1887f', '#d7ccc8'], 4)
      } else if (it.kind === 'pad') {
        if (me.y > 0.5) continue
        it.done = true
        me.boostT = PAD_BOOST.time
        me.boostMult = PAD_BOOST.mult
        cb.onBoost()
      }
    }

    for (let i = 0; i < gates.length; i++) {
      const g = gates[i]
      if (!g.asked && me.s > g.s - ASK_AHEAD) {
        g.asked = true
        cb.onApproach(i)
      }
      if (!g.passed && me.s >= g.s) {
        g.passed = true
        const lane = Math.round(lanePos) + 1
        const ok = lane === g.q.answer
        if (ok) {
          correct++
          me.happyT = 1.2
          me.boostT = GATE_BOOST.time
          me.boostMult = GATE_BOOST.mult
          trackAt(track, g.s, (g.q.answer - 1) * LANE_W, tmp)
          tmp.y = 4
          burst(tmp, 70, ['#ffd54f', '#fff176', '#ffffff', '#81d4fa'], 8)
        }
        cb.onGate(i, ok)
      }
    }
  }

  const stepSparks = (dt: number) => {
    for (let k = 0; k < SPARK_N; k++) {
      if (sparkLife[k] <= 0) continue
      sparkLife[k] -= dt
      sparkVel[k * 3 + 1] -= 9 * dt
      sparkPos[k * 3] += sparkVel[k * 3] * dt
      sparkPos[k * 3 + 1] += sparkVel[k * 3 + 1] * dt
      sparkPos[k * 3 + 2] += sparkVel[k * 3 + 2] * dt
      if (sparkLife[k] <= 0) sparkPos[k * 3 + 1] = -100
    }
    sparkGeo.attributes.position.needsUpdate = true
  }

  // ---- Máy quay ----
  const camPos = new THREE.Vector3()
  const camLook = new THREE.Vector3()
  let camInit = false
  const updateCamera = (dt: number) => {
    if (!me) return
    const want = new THREE.Vector3()
    const look = new THREE.Vector3()
    const portrait = camera.aspect < 0.9
    if (mode === 'select') {
      // Nhìn bạn thú từ phía trước, xoay nhẹ quanh.
      const a = Math.sin(time * 0.4) * 0.5
      trackAt(track, me.s + 5.2 * Math.cos(a), 5.2 * Math.sin(a), want)
      want.y = 1.9
      trackAt(track, me.s, 0, look)
      look.y = 1.0
      // Màn dọc: lùi xa hơn để thấy cả con.
      if (portrait) want.lerp(look, -0.35)
    } else if (mode === 'done' && me.finished) {
      trackAt(track, me.s + 6, me.x + 2.5, want)
      want.y = 2.4
      trackAt(track, me.s, me.x, look)
      look.y = 1.1
    } else {
      const back = portrait ? 8.5 : 6.5
      trackAt(track, me.s - back, me.x * 0.6, want)
      want.y = (portrait ? 4.4 : 3.5) + me.y * 0.5
      trackAt(track, me.s + 9, me.x * 0.4, look)
      look.y = 1.2 + me.y * 0.4
    }
    if (!camInit) {
      camPos.copy(want)
      camLook.copy(look)
      camInit = true
    }
    const k = Math.min(1, dt * (mode === 'race' ? 6 : 3))
    camPos.lerp(want, k)
    camLook.lerp(look, k)
    camera.position.copy(camPos)
    camera.lookAt(camLook)
    // Bóng đổ đi theo bé.
    sun.position.copy(me.holder.position).add(sunOffset)
    sun.target.position.copy(me.holder.position)
  }

  // ---- Cỡ màn hình ----
  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth
    const h = canvas.clientHeight || window.innerHeight
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.fov = camera.aspect < 0.9 ? 72 : 60
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  resize()

  // Dựng sẵn để biên dịch shader trước khi hiện (đỡ giật lúc bắt đầu).
  showSelect(RACERS[0].id)
  prepare(RACERS[0].id, [
    { level: 'easy', choices: [{ kind: 'number', n: 1 }, { kind: 'number', n: 2 }, { kind: 'number', n: 3 }], answer: 0 },
  ])
  updateCamera(0)
  // Hiện cả năm cảnh và mọi kiểu vật cản một lúc để biên dịch hết shader.
  const warm = new THREE.Group()
  warm.add(makeObstacle('road', false), makeObstacle('sky', false), makeObstacle('forest', false), new THREE.Mesh(rampGeo, cloudRampMat))
  scene.add(warm)
  for (const x of WORLDS) envs[x.id].group.visible = true
  await renderer.compileAsync(scene, camera)
  scene.remove(warm)
  if (destroyed) throw new Error('destroyed')
  showSelect(RACERS[0].id, {}, 'road')

  // ---- Vòng lặp ----
  const timer = new THREE.Timer()
  renderer.setAnimationLoop(() => {
    timer.update()
    // Máy chậm (khung hình thưa): chia nhỏ bước mô phỏng để không chạy chậm lại hay xuyên qua khúc gỗ.
    const frameDt = Math.min(0.2, timer.getDelta())
    const steps = Math.max(1, Math.ceil(frameDt / 0.034))
    const dt = frameDt / steps
    for (let k = 0; k < steps; k++) {
      time += dt
      if (mode === 'race' || mode === 'done') for (const r of runners) stepRunner(r, dt)
      else for (const r of runners) animateRunner(r, dt, false)
      stepItems()
    }
    stepSparks(frameDt)
    // Nước suối chảy ngang đường, sóng biển trôi chậm.
    streamTex.offset.x += frameDt * 0.12
    seaTex.offset.y += frameDt * 0.015
    updateCamera(frameDt)
    renderer.render(scene, camera)
  })

  const destroy = () => {
    destroyed = true
    loading.signal.removeEventListener('abort', onAbort)
    renderer.setAnimationLoop(null)
    ro.disconnect()
    for (const f of fetches.values()) f.ctrl.abort()
    clearRunners()
    clearCourse()
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh && (m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose()
    })
    for (const d of disposables) d.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }

  return {
    loadProgress,
    showSelect,
    prepare,
    go,
    left: () => steer(-1),
    right: () => steer(1),
    jump,
    status,
    destroy,
  }
}
