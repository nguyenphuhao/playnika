// Cảnh 3D (Babylon.js) của trò "Cá lớn cá bé". Chỉ tải khi mở trò.
//
// Nhìn ngang dưới biển: máy quay đứng yên ở (0, 0, -CAM_D), nhìn theo trục +z (hệ toạ độ tay trái mặc định của
// Babylon: x sang phải, y lên trên). Cá bơi trên mặt phẳng z = 0. Phía sau là đáy cát (ảnh chất liệu Poly Haven),
// đá, rong biển đung đưa, tia nắng, bọt nước, sương nước theo màu của màn.
//
// Cách chơi: bé chạm và kéo ngón tay (hoặc rê chuột, bấm phím mũi tên), cá của bé bơi theo. Trên mỗi con cá có một
// con số; cá của bé chỉ ăn được cá có số NHỎ HƠN số của mình. Cá càng to số càng lớn. Ăn được thì hiện phép so sánh
// màu xanh (ví dụ "5 > 3"); đụng cá có số lớn hơn hoặc bằng thì bị đẩy ra, hiện "5 < 7" hoặc "5 = 5" màu cam (không
// bị thua, không mất điểm). Mỗi con ăn được thì số của cá bé tăng 1 và cá bé to dần. Ăn đủ NEED[màn] con (10, 20, 30, 40,
// 50) thì qua màn. Cá khác mang số gần số của cá bé; cỡ cá tính theo hiệu số so với cá bé lúc cá đó xuất hiện. Từ màn 2, cá lớn ở gần sẽ bơi lại phía cá của bé (đuổi nhẹ).
//
// Cá lạ siêu to (cá mập, cá mập búa, cá voi sát thủ, cá voi; mô hình dựng bằng scripts/blender/sea_giants.py): mỗi màn có
// 2 loại, thay phiên nhau bơi ngang qua màn hình theo làn của cá bé lúc đó. Trước khi tới có dấu "!" nhấp nháy ở mép màn hình
// và tiếng còi. Số của cá lạ rất lớn: đụng là bị ăn, phải né. Cá nhỏ trên đường bơi cũng bị cá lạ đớp mất.
//
// Mô hình cá, đá của Quaternius (CC0), ảnh cát của Poly Haven (CC0), xem LICENSE.txt trong từng thư mục tài nguyên.

import { Engine } from '@babylonjs/core/Engines/engine'
import { Constants } from '@babylonjs/core/Engines/constants'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Camera } from '@babylonjs/core/Cameras/camera'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration'
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder'
import { CreateRibbon } from '@babylonjs/core/Meshes/Builders/ribbonBuilder'
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem'
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup'
import type { AssetContainer } from '@babylonjs/core/assetContainer'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic'
// Các phần Babylon cần nạp trước (side effect) khi import từng file.
import '@babylonjs/core/Particles/particleSystemComponent'
import '@babylonjs/core/Animations/animatable'
import { sfxAlarm, sfxBump, sfxChime, sfxPop } from '../../audio/sfx'

export const STAGE_COUNT = 5
/** Số con cần ăn để qua từng màn. */
export const NEED = [10, 20, 30, 40, 50]
/** Số của cá bé lúc bắt đầu từng màn (ăn một con thì tăng 1). */
const START = [2, 3, 4, 5, 6]

/** Cá lạ siêu to. add: số của cá lạ lớn hơn số của cá bé lúc nó tới chừng này;
 * len: chiều dài (đơn vị cảnh, ở màn hình ngang); thick: nửa bề cao thân so với chiều dài (để tính va chạm);
 * top: chỗ đặt số trên lưng so với chiều dài; speed: tốc độ bơi. */
const GIANTS = {
  shark: { file: 'assets/sea/shark.glb', add: 10, len: 9, thick: 0.11, top: 0.2, speed: 4.2 },
  hammer: { file: 'assets/sea/hammer.glb', add: 15, len: 9.5, thick: 0.1, top: 0.2, speed: 4 },
  orca: { file: 'assets/sea/orca.glb', add: 20, len: 11, thick: 0.13, top: 0.24, speed: 3.8 },
  whale: { file: 'assets/sea/whale.glb', add: 30, len: 14, thick: 0.15, top: 0.2, speed: 3.2 },
} as const
type GiantKind = keyof typeof GIANTS
/** Hai loại cá lạ của từng màn. */
const STAGE_GIANTS: [GiantKind, GiantKind][] = [
  ['shark', 'hammer'],
  ['shark', 'orca'],
  ['hammer', 'whale'],
  ['orca', 'whale'],
  ['shark', 'whale'],
]
/** Cá lạ đầu tiên tới sau chừng này giây, các lần sau cách nhau GIANT_GAP giây (tính từ lúc con trước bơi khỏi màn hình). */
const GIANT_FIRST = 10
const GIANT_GAP: [number, number] = [9, 15]
/** Dấu "!" báo trước bao lâu (giây). */
const WARN_TIME = 2.2
/** Mức đuổi của cá lớn từng màn (0: không đuổi). */
const CHASE = [0, 0.5, 0.8, 1, 1.2]

/** Màu nước từng màn: trên mặt (sáng), giữa (trùng màu sương), dưới sâu. */
const THEMES = [
  { top: '#9df0f5', mid: '#2fa7bd', deep: '#0b5d78' },
  { top: '#8fd3ff', mid: '#2a7fc4', deep: '#0a3470' },
  { top: '#b9ecc9', mid: '#3a9c7c', deep: '#0f4a3a' },
  { top: '#c9b8ff', mid: '#5a4fb8', deep: '#1c1556' },
  { top: '#ffe0a8', mid: '#4a92b8', deep: '#0f3f6a' },
]

/** Bảng màu cho cá khác (đổi sắc độ màu gốc của mô hình), để đàn cá nhiều màu. */
const HUE_SHIFTS = [0, 0.08, 0.17, 0.33, 0.5, 0.62, 0.75, 0.88]

export type FishEvent =
  | { type: 'progress'; eaten: number; need: number }
  /** Số của cá bé vừa đổi (đầu màn: hint, hoặc vừa ăn một con). */
  | { type: 'number'; n: number; hint?: boolean }
  | { type: 'stageClear'; stage: number }
  /** Cá của bé bị cá số lớn hơn ăn mất: thua, chơi lại màn này. */
  | { type: 'lost'; stage: number; mine: number; big: number }

export type FishHandle = {
  /** Bắt đầu màn `stage`, chơi tiếp từ `eaten` con đã ăn (cá bé to sẵn theo số con đó). */
  startStage: (stage: number, eaten?: number) => void
  /** Phần trên màn hình bị thanh nút che (px), để cá không bơi dưới thanh nút. */
  setInsets: (top: number, bottom: number) => void
  /** Cần điều khiển vòng tròn: hướng đẩy (x sang phải, y lên trên), độ dài 0…1; (0, 0) khi thả tay. */
  setStick: (x: number, y: number) => void
  destroy: () => void
  /** Cho kiểm thử: vị trí trên màn hình (px CSS) của cá bé và các cá khác. */
  /** Cho kiểm thử: ép miệng cá bé há (0…1), null để trả lại bình thường. */
  debugMouth: (open: number | null) => void
  /** Cho kiểm thử: gọi cá lạ tới ngay. */
  debugGiant: () => void
  debugState: () => {
    player: { x: number; y: number; n: number }
    fish: { x: number; y: number; n: number; dir: number }[]
    giant: { kind: GiantKind; x: number; y: number } | null
    warn: boolean
  }
}

export type FishSceneOptions = {
  urls?: Map<string, string>
  onStage?: (step: 'start' | 'scene') => void
}

/** Khoảng cách máy quay tới mặt phẳng cá bơi. */
const CAM_D = 30
/** Nửa cạnh ngắn của vùng nhìn thấy (đơn vị cảnh) trên mặt phẳng cá bơi. */
const HALF_SHORT = 9.5
const MAX_SPEED = 10

const lenOf = (n: number) => 1.2 + n * 0.4
/** Cỡ cá khác so với cá bé theo hiệu số (số lớn hơn thì to hơn). */
const relSize = (diff: number) => Math.max(0.45, Math.min(1.6, 1 + diff * 0.13))
/** Cá hề của bé thân mảnh hơn cá khác: phóng thêm cho cùng số thì trông cùng cỡ. */
const PLAYER_SCALE = 1.15
/** Cá quay đầu hơi về phía máy quay (nhìn 3/4) để thấy rõ đuôi vẫy khi bơi. */
const YAW_3Q = 0.4
/** Hàm dưới của cá bé há tối đa (rad). */
const JAW_OPEN = 1.2
/** Thời gian cá bị ăn bay vào miệng (giây). */
const FLY_TIME = 0.42

function rand(a: number, b: number) {
  return a + Math.random() * (b - a)
}
function randInt(a: number, b: number) {
  return a + Math.floor(Math.random() * (b - a + 1))
}

type Fish = {
  root: TransformNode
  tilt: TransformNode
  turn: TransformNode
  meshes: AbstractMesh[]
  anim: AnimationGroup | null
  badge: Mesh
  badgeTex: DynamicTexture
  n: number
  len: number
  /** Cỡ đang hiện (tiến dần tới len khi lớn thêm). */
  shownLen: number
  vel: Vector3
  dir: 1 | -1
  yaw: number
  // Cá khác:
  speed: number
  baseY: number
  phase: number
  /** Đang bị ăn: 0…1 (0 là chưa). */
  eaten: number
  /** Chỗ bắt đầu bay vào miệng, hướng xoay lộn khi bay. */
  from: Vector3
  tumble: number
  /** Nhịp vẫy đuôi. */
  swim: number
  /** Xương hàm dưới (chỉ cá bé có) và tư thế ngậm miệng ban đầu. */
  jaw: TransformNode | null
  jawRest: Quaternion | null
  /** Miệng đang há: 0 (ngậm) … 1 (há to). */
  mouth: number
  alive: boolean
  /** Con cá đang nuốt con này (cá lạ đớp cá nhỏ); null là cá bé ăn. */
  by: Fish | null
  /** Chỗ đặt số trên lưng so với chiều dài. */
  top: number
  /** Cá lạ siêu to. */
  big: boolean
}

type Giant = { fish: Fish; kind: GiantKind; thick: number }

type Label = { mesh: Mesh; tex: DynamicTexture; life: number }

const hex = (h: string) => Color3.FromHexString(h)

export async function createFishScene(host: HTMLDivElement, onEvent: (e: FishEvent) => void, opts: FishSceneOptions = {}): Promise<FishHandle> {
  opts.onStage?.('start')
  const fileUrl = (path: string) => opts.urls?.get(path) ?? `${import.meta.env.BASE_URL}${path}`
  const font = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif'
  const canvas = document.createElement('canvas')
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.touchAction = 'none'
  canvas.style.outline = 'none'
  canvas.style.display = 'block'
  canvas.tabIndex = 0
  host.appendChild(canvas)

  const engine = new Engine(canvas, true, { stencil: false, preserveDrawingBuffer: false, alpha: false }, false)
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2))
  const scene = new Scene(engine)
  scene.skipPointerMovePicking = true
  const ip = scene.imageProcessingConfiguration
  ip.toneMappingEnabled = true
  ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES
  ip.exposure = 1.2
  ip.contrast = 1.1

  // Ánh sáng trời lọc sẵn (dùng lại của trò Thời tiết vui), không lọc ảnh HDR lúc tải (xem AGENTS.md).
  scene.environmentTexture = CubeTexture.CreateFromPrefilteredData(fileUrl('assets/weather/sky-light.env'), scene, '.env')
  scene.environmentIntensity = 0.6

  const camera = new FreeCamera('cam', new Vector3(0, 0, -CAM_D), scene)
  camera.setTarget(Vector3.Zero())
  camera.minZ = 0.5
  camera.maxZ = 400
  camera.inputs.clear()
  camera.fovMode = Camera.FOVMODE_VERTICAL_FIXED

  // Nắng từ mặt nước chiếu xuống, ánh nước xanh hắt từ dưới.
  const sun = new DirectionalLight('sun', new Vector3(0.25, -1, 0.35).normalize(), scene)
  sun.intensity = 2.4
  sun.diffuse = new Color3(1, 0.98, 0.9)
  const fill = new HemisphericLight('fill', new Vector3(0, 1, -0.4), scene)
  fill.intensity = 0.8
  fill.diffuse = new Color3(0.85, 0.95, 1)
  fill.groundColor = new Color3(0.15, 0.35, 0.45)

  scene.fogMode = Scene.FOGMODE_EXP2
  scene.fogDensity = 0.022

  // ---------- Bố cục màn hình ----------

  let halfH = HALF_SHORT
  let halfW = HALF_SHORT
  let insetTop = 0
  let insetBottom = 0
  const aspect = () => engine.getRenderWidth() / Math.max(1, engine.getRenderHeight())
  /** Đơn vị cảnh trên một px CSS, tại mặt phẳng cá bơi. */
  const unitPerPx = () => (2 * halfH) / Math.max(1, host.clientHeight)
  const floorY = () => -halfH * 0.86
  const bounds = () => {
    const m = 0.6
    return {
      minX: -halfW + m,
      maxX: halfW - m,
      minY: floorY() + 1.2 + insetBottom * unitPerPx(),
      maxY: halfH - m - insetTop * unitPerPx(),
    }
  }

  /** Chiều dài cá lạ: màn hình dọc (hẹp) thì nhỏ lại cho vừa. */
  const giantLen = (k: GiantKind) => GIANTS[k].len * Math.min(1, (2 * halfW) / 26)

  const backdrop = CreatePlane('backdrop', { size: 1 }, scene)
  const BACK_Z = 90
  backdrop.position.z = BACK_Z
  backdrop.isPickable = false

  function resize() {
    engine.resize()
    const a = aspect()
    halfH = a < 1 ? HALF_SHORT / a : HALF_SHORT
    halfW = halfH * a
    camera.fov = 2 * Math.atan(halfH / CAM_D)
    const k = (BACK_Z + CAM_D) / CAM_D
    backdrop.scaling.set(halfW * 2 * k * 1.1, halfH * 2 * k * 1.1, 1)
    bubbles.minEmitBox.set(-halfW * 2.5, floorY(), 0)
    bubbles.maxEmitBox.set(halfW * 2.5, floorY(), 40)
  }

  /** Toạ độ màn hình (px CSS) của một điểm trong cảnh. */
  const toScreen = (p: Vector3) => {
    const w = host.clientWidth
    const h = host.clientHeight
    const s = Vector3.Project(p, Matrix.IdentityReadOnly, camera.getViewMatrix().multiply(camera.getProjectionMatrix()), camera.viewport.toGlobal(w, h))
    return { x: s.x, y: s.y }
  }
  /** Điểm trên mặt phẳng cá bơi (z = 0) dưới một điểm màn hình (px CSS). */
  const toPlane = (px: number, py: number) => {
    const far = Vector3.Unproject(new Vector3(px, py, 1), host.clientWidth, host.clientHeight, Matrix.IdentityReadOnly, camera.getViewMatrix(), camera.getProjectionMatrix())
    const dir = far.subtract(camera.position)
    return camera.position.add(dir.scale(-camera.position.z / dir.z))
  }

  // ---------- Nền nước: màu theo màn, tia nắng ----------

  const backTex = new DynamicTexture('backTex', { width: 64, height: 512 }, scene, false)
  const backMat = new StandardMaterial('backMat', scene)
  backMat.disableLighting = true
  backMat.emissiveTexture = backTex
  backMat.fogEnabled = false
  backdrop.material = backMat

  const paintBack = (stage: number) => {
    const th = THEMES[stage]
    const ctx = backTex.getContext() as unknown as CanvasRenderingContext2D
    const g = ctx.createLinearGradient(0, 0, 0, 512)
    // Giữa ảnh (chân trời, chỗ đáy cát xa tan vào sương) đúng màu sương; nửa dưới bị đáy cát che.
    g.addColorStop(0, th.top)
    g.addColorStop(0.5, th.mid)
    g.addColorStop(1, th.mid)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 512)
    backTex.update()
    const fog = hex(th.mid)
    scene.fogColor = fog
    scene.clearColor = Color4.FromColor3(hex(th.deep))
    fill.groundColor = hex(th.deep).scale(1.4)
    for (const r of rays) (r.material as StandardMaterial).emissiveColor = hex(th.top)
    for (const w of weeds) w.mat.diffuseColor = w.base.scale(stage === 3 ? 0.8 : 1)
  }

  // Tia nắng: dải sáng mờ chéo xuống, đung đưa nhẹ.
  const rayTex = new DynamicTexture('rayTex', { width: 64, height: 256 }, scene, false)
  {
    const ctx = rayTex.getContext() as unknown as CanvasRenderingContext2D
    ctx.clearRect(0, 0, 64, 256)
    const gx = ctx.createLinearGradient(0, 0, 64, 0)
    gx.addColorStop(0, 'rgba(255,255,255,0)')
    gx.addColorStop(0.5, 'rgba(255,255,255,1)')
    gx.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gx
    ctx.fillRect(0, 0, 64, 256)
    ctx.globalCompositeOperation = 'destination-in'
    const gy = ctx.createLinearGradient(0, 0, 0, 256)
    gy.addColorStop(0, 'rgba(0,0,0,1)')
    gy.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = gy
    ctx.fillRect(0, 0, 64, 256)
    rayTex.hasAlpha = true
    rayTex.update()
  }
  const rays: Mesh[] = []
  for (let i = 0; i < 6; i++) {
    const r = CreatePlane(`ray${i}`, { width: rand(3, 6), height: 60 }, scene)
    const m = new StandardMaterial(`rayMat${i}`, scene)
    m.disableLighting = true
    m.diffuseTexture = rayTex
    m.opacityTexture = rayTex
    m.alphaMode = Constants.ALPHA_ADD
    m.alpha = 0.18
    m.fogEnabled = false
    m.backFaceCulling = false
    r.material = m
    r.isPickable = false
    r.position.set(rand(-40, 40), 10, rand(25, 60))
    r.rotation.z = rand(0.25, 0.4)
    r.metadata = { phase: rand(0, 6), x: r.position.x }
    rays.push(r)
  }

  // ---------- Đáy cát, đá, rong biển ----------

  const ground = CreateGround('sand', { width: 600, height: 160, subdivisions: 1 }, scene)
  ground.position.z = 60
  ground.isPickable = false
  const sand = new PBRMaterial('sandMat', scene)
  const sandTex = (path: string, linear = false) => {
    const t = new Texture(fileUrl(path), scene, { noMipmap: false, gammaSpace: !linear })
    t.uScale = 60
    t.vScale = 16
    return t
  }
  sand.albedoTexture = sandTex('assets/sea/sand-color.jpg')
  sand.bumpTexture = sandTex('assets/sea/sand-normal.jpg', true)
  sand.metallicTexture = sandTex('assets/sea/sand-arm.jpg', true)
  sand.useAmbientOcclusionFromMetallicTextureRed = true
  sand.useRoughnessFromMetallicTextureGreen = true
  sand.useMetallnessFromMetallicTextureBlue = true
  sand.albedoColor = new Color3(1, 0.97, 0.88)
  sand.environmentIntensity = 0.5
  ground.material = sand

  // Đặt đáy cát và mọi thứ trên đáy theo chiều cao màn hình (floorY), dời lại khi đổi cỡ màn hình.
  const floorItems: { node: TransformNode; dy: number }[] = []
  const placeFloor = () => {
    ground.position.y = floorY()
    for (const it of floorItems) it.node.position.y = floorY() + it.dy
  }

  registerBuiltInLoaders()
  const loadModel = (path: string) => LoadAssetContainerAsync(fileUrl(path), scene, { pluginExtension: '.glb' })
  // Cá của bé: cá hề hoạt hình dựng riêng cho trò, có xương hàm dưới (Jaw) để há miệng nuốt (xem public/assets/sea/LICENSE.txt).
  // Cá khác: hai dáng cá tròn mình cùng kiểu (fish-tall, fish-plump), đổi sắc độ màu lúc tạo để đàn cá nhiều màu.
  // Cá lạ siêu to: dựng bằng scripts/blender/sea_giants.py.
  const giantKinds = Object.keys(GIANTS) as GiantKind[]
  const [fish1, fish2, rock1, rock2, rock3, clown, ...giantModels] = await Promise.all([
    ...['sea/fish-tall', 'sea/fish-plump', 'quaternius/rock1', 'quaternius/rock2', 'quaternius/rock3'].map((f) => loadModel(`assets/${f}.glb`)),
    loadModel('assets/sea/clownfish.glb'),
    ...giantKinds.map((k) => loadModel(GIANTS[k].file)),
  ])
  const giantModel = new Map(giantKinds.map((k, i) => [k, giantModels[i]]))
  opts.onStage?.('scene')

  // Đá rải trên đáy (xa gần khác nhau, sương nước làm mờ đá xa).
  const rocks = [rock1, rock2, rock3]
  for (let i = 0; i < 26; i++) {
    const inst = rocks[i % 3].instantiateModelsToScene((n) => n, false)
    const root = inst.rootNodes[0] as TransformNode
    const z = rand(4, 70)
    root.position.set(rand(-1, 1) * (12 + z * 0.9), 0, z)
    root.rotation.y = rand(0, Math.PI * 2)
    root.scaling.scaleInPlace(rand(1.2, 3.5))
    for (const m of root.getChildMeshes(false)) m.isPickable = false
    floorItems.push({ node: root, dy: -0.3 })
  }

  // Rong biển: dải lá dài, mảnh dần lên ngọn, đung đưa theo sóng.
  type Weed = { mesh: Mesh; mat: StandardMaterial; base: Color3; x: number; z: number; h: number; w: number; phase: number; paths: Vector3[][] }
  const weeds: Weed[] = []
  const WEED_COLORS = ['#3f9b4a', '#2f7d3c', '#6aae3a', '#4f8f2a', '#b5643a', '#c0485a']
  const SEG = 10
  const weedPaths = (w: Weed, t: number) => {
    const fy = floorY()
    for (let k = 0; k <= SEG; k++) {
      const f = k / SEG
      const sway = Math.sin(t * 1.2 + w.phase + f * 2.2) * f * f * w.h * 0.18
      const half = (w.w / 2) * (1 - f * 0.8)
      w.paths[0][k].set(w.x + sway - half, fy + f * w.h, w.z)
      w.paths[1][k].set(w.x + sway + half, fy + f * w.h, w.z)
    }
  }
  for (let i = 0; i < 34; i++) {
    const z = i < 8 ? rand(1.5, 4) : rand(4, 45)
    const side = Math.random() < 0.5 ? -1 : 1
    const x = i < 8 ? side * rand(0.45, 1) * (HALF_SHORT * 2.2) : rand(-1, 1) * (14 + z * 0.9)
    const color = hex(WEED_COLORS[i % WEED_COLORS.length])
    const w: Weed = {
      mesh: null as unknown as Mesh,
      mat: new StandardMaterial(`weedMat${i}`, scene),
      base: color,
      x,
      z,
      h: rand(3, 9),
      w: rand(0.35, 0.8),
      phase: rand(0, 6),
      paths: [Array.from({ length: SEG + 1 }, () => new Vector3()), Array.from({ length: SEG + 1 }, () => new Vector3())],
    }
    weedPaths(w, 0)
    w.mesh = CreateRibbon(`weed${i}`, { pathArray: w.paths, updatable: true, sideOrientation: 2 }, scene)
    w.mat.diffuseColor = color
    w.mat.specularColor = new Color3(0.1, 0.15, 0.1)
    w.mat.emissiveColor = color.scale(0.25)
    w.mat.backFaceCulling = false
    w.mesh.material = w.mat
    w.mesh.isPickable = false
    weeds.push(w)
  }

  // ---------- Bọt nước ----------

  const bubbleTex = new DynamicTexture('bubbleTex', { width: 64, height: 64 }, scene, false)
  {
    const ctx = bubbleTex.getContext() as unknown as CanvasRenderingContext2D
    ctx.clearRect(0, 0, 64, 64)
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    ctx.beginPath()
    ctx.arc(32, 32, 26, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.95)'
    ctx.beginPath()
    ctx.arc(23, 22, 6, 0, Math.PI * 2)
    ctx.fill()
    bubbleTex.hasAlpha = true
    bubbleTex.update()
  }
  const bubbles = new ParticleSystem('bubbles', 300, scene)
  bubbles.particleTexture = bubbleTex
  bubbles.emitter = Vector3.Zero()
  bubbles.minEmitBox = new Vector3(-30, -8, 0)
  bubbles.maxEmitBox = new Vector3(30, -8, 40)
  bubbles.direction1 = new Vector3(-0.2, 1, 0)
  bubbles.direction2 = new Vector3(0.2, 1, 0)
  bubbles.minEmitPower = 1.2
  bubbles.maxEmitPower = 2.4
  bubbles.minLifeTime = 7
  bubbles.maxLifeTime = 12
  bubbles.minSize = 0.12
  bubbles.maxSize = 0.4
  bubbles.emitRate = 14
  bubbles.color1 = new Color4(1, 1, 1, 0.8)
  bubbles.color2 = new Color4(0.8, 0.95, 1, 0.6)
  bubbles.colorDead = new Color4(1, 1, 1, 0)
  bubbles.blendMode = ParticleSystem.BLENDMODE_STANDARD
  bubbles.preWarmCycles = 200
  bubbles.start()

  // Bọt bung ra khi cá bé ăn được một con.
  const burst = new ParticleSystem('burst', 80, scene)
  burst.particleTexture = bubbleTex
  burst.emitter = new Vector3()
  burst.minEmitBox = new Vector3(-0.2, -0.2, 0)
  burst.maxEmitBox = new Vector3(0.2, 0.2, 0)
  burst.direction1 = new Vector3(-1.2, 0.6, -0.3)
  burst.direction2 = new Vector3(1.2, 1.8, 0.3)
  burst.minEmitPower = 1.5
  burst.maxEmitPower = 3.5
  burst.minLifeTime = 0.6
  burst.maxLifeTime = 1.2
  burst.minSize = 0.12
  burst.maxSize = 0.35
  burst.emitRate = 0
  burst.gravity = new Vector3(0, 1.5, 0)
  burst.color1 = new Color4(1, 1, 1, 1)
  burst.color2 = new Color4(0.85, 1, 1, 0.9)
  burst.colorDead = new Color4(1, 1, 1, 0)
  burst.start()
  // Vệt bọt nhỏ sau đuôi cá bé khi bơi nhanh.
  const trail = new ParticleSystem('trail', 120, scene)
  trail.particleTexture = bubbleTex
  trail.emitter = new Vector3()
  trail.minEmitBox = new Vector3(-0.15, -0.15, 0)
  trail.maxEmitBox = new Vector3(0.15, 0.15, 0)
  trail.direction1 = new Vector3(-0.3, 0.4, -0.1)
  trail.direction2 = new Vector3(0.3, 1, 0.1)
  trail.minEmitPower = 0.3
  trail.maxEmitPower = 0.8
  trail.minLifeTime = 0.6
  trail.maxLifeTime = 1.3
  trail.minSize = 0.08
  trail.maxSize = 0.2
  trail.emitRate = 0
  trail.gravity = new Vector3(0, 1.2, 0)
  trail.color1 = new Color4(1, 1, 1, 0.9)
  trail.color2 = new Color4(0.85, 1, 1, 0.7)
  trail.colorDead = new Color4(1, 1, 1, 0)
  trail.start()

  const popBubbles = (p: Vector3, count: number) => {
    ;(burst.emitter as Vector3).copyFrom(p)
    burst.manualEmitCount = count
  }

  resize()
  placeFloor()
  const ro = new ResizeObserver(() => {
    resize()
    placeFloor()
  })
  ro.observe(host)

  // ---------- Cá ----------

  /** Số trên lưng cá: vòng tròn trắng, viền màu, chữ số đậm. */
  const paintBadge = (tex: DynamicTexture, n: number, mine: boolean, danger = false) => {
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D
    ctx.clearRect(0, 0, 128, 128)
    ctx.beginPath()
    ctx.arc(64, 64, 54, 0, Math.PI * 2)
    ctx.fillStyle = mine ? '#ffd54f' : '#ffffff'
    ctx.fill()
    ctx.lineWidth = danger ? 12 : 9
    ctx.strokeStyle = mine ? '#ff6f00' : danger ? '#d32f2f' : '#1e3a5f'
    ctx.stroke()
    ctx.fillStyle = mine ? '#4e2600' : '#14233a'
    ctx.font = `900 ${n >= 10 ? 62 : 76}px ${font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(n), 64, 70)
    tex.update()
  }

  /** Hướng mô hình: quay quanh trục y bao nhiêu thì đầu cá hướng sang phải (+x). Tính lúc nạp mô hình. */
  const faceRight = new Map<AssetContainer, number>()

  const makeFish = (container: AssetContainer, n: number, mine: boolean, hue: number, giant?: GiantKind): Fish => {
    const root = new TransformNode('fish', scene)
    const tilt = new TransformNode('fishTilt', scene)
    tilt.parent = root
    const turn = new TransformNode('fishTurn', scene)
    turn.parent = tilt
    const inst = container.instantiateModelsToScene((nm) => nm, true)
    const model = inst.rootNodes[0] as TransformNode
    model.parent = turn
    model.computeWorldMatrix(true)
    const { min, max } = model.getHierarchyBoundingVectors(true)
    const ext = max.subtract(min)
    // Cá dài 1 đơn vị (root.scaling là chiều dài thật), tâm cá ở gốc.
    const s = 1 / Math.max(ext.x, ext.z)
    model.scaling.scaleInPlace(s)
    model.position.subtractInPlace(min.add(max).scale(0.5 * s))
    if (!faceRight.has(container)) faceRight.set(container, ext.z > ext.x ? Math.PI / 2 : 0)
    const meshes = model.getChildMeshes(false)
    for (const m of meshes) {
      m.isPickable = false
      // Cá ở gần máy quay: không để sương nước làm bạc màu.
      if (m.material) m.material.fogEnabled = false
      if (hue && m.material instanceof PBRMaterial) {
        const hsv = m.material.albedoColor.toGammaSpace().toHSV()
        const c = Color3.FromHSV((hsv.r + hue * 360) % 360, Math.min(1, hsv.g * 1.1), hsv.b)
        m.material.albedoColor = c.toLinearSpace()
      }
    }
    const anim = inst.animationGroups[0] ?? null
    // Hàm dưới do code điều khiển: bỏ phần chuyển động bơi giữ hàm ở tư thế ngậm.
    const jaw = (model.getDescendants(false).find((nd) => nd.name === 'Jaw') as TransformNode | undefined) ?? null
    if (jaw && anim) for (const ta of [...anim.targetedAnimations]) if (ta.target === jaw) anim.removeTargetedAnimation(ta.animation)
    const jawRest = jaw ? (jaw.rotationQuaternion ?? Quaternion.FromEulerVector(jaw.rotation)).clone() : null
    if (anim) {
      anim.play(true)
      anim.goToFrame(Math.random() * (anim.to - anim.from) + anim.from)
    }

    const badgeTex = new DynamicTexture('badgeTex', { width: 128, height: 128 }, scene, false)
    badgeTex.hasAlpha = true
    const badge = CreatePlane('badge', { size: 1 }, scene)
    const bm = new StandardMaterial('badgeMat', scene)
    bm.disableLighting = true
    bm.emissiveTexture = badgeTex
    bm.opacityTexture = badgeTex
    bm.fogEnabled = false
    badge.material = bm
    badge.renderingGroupId = 1
    badge.isPickable = false
    paintBadge(badgeTex, n, mine, !!giant)

    const len = giant ? giantLen(giant) : mine ? baseLen() * PLAYER_SCALE : baseLen() * relSize(n - player.n)
    root.scaling.setAll(len)
    const f: Fish = {
      root,
      tilt,
      turn,
      meshes,
      anim,
      badge,
      badgeTex,
      n,
      len,
      shownLen: len,
      vel: new Vector3(),
      dir: 1,
      yaw: faceRight.get(container)!,
      speed: 0,
      baseY: 0,
      phase: rand(0, 6),
      eaten: 0,
      from: new Vector3(),
      tumble: 0,
      swim: rand(0, 6),
      jaw,
      jawRest,
      mouth: 0,
      alive: true,
      by: null,
      top: giant ? GIANTS[giant].top : 0.28,
      big: !!giant,
    }
    turn.rotation.y = f.yaw
    return f
  }

  const disposeFish = (f: Fish) => {
    f.alive = false
    f.anim?.dispose()
    f.root.dispose(false, true)
    f.badge.dispose(false, true)
  }

  /** Đặt số trên lưng cá theo vị trí, cỡ cá. Số luôn đủ to để bé đọc. */
  const placeBadge = (f: Fish) => {
    const size = Math.min(2.4, Math.max(1.25, f.shownLen * 0.42))
    f.badge.scaling.setAll(size)
    let y = f.root.position.y + f.shownLen * f.top + size * 0.45
    // Cá lạ bơi sát mép trên: hạ số xuống cho khỏi khuất.
    if (f.big) y = Math.min(y, bounds().maxY - size * 0.3)
    f.badge.position.set(f.root.position.x, y, -0.5)
  }

  /** Góc quay quanh trục y để cá nhìn 3/4 về phía máy quay, đầu hướng sang phải (dir 1) hoặc trái (dir -1). */
  const yawFor = (faceR: number, dir: 1 | -1) => (dir > 0 ? faceR - YAW_3Q : faceR + Math.PI + YAW_3Q)

  /** Vẫy mình khi bơi: thân lắc qua lại, nhún lên xuống nhẹ, chuyển động vẫy đuôi nhanh theo tốc độ. `speed01`: 0…1. */
  const swimWiggle = (f: Fish, speed01: number, dt: number) => {
    f.swim += dt * (5 + speed01 * 9)
    f.turn.rotation.y = f.yaw + Math.sin(f.swim) * (0.07 + speed01 * 0.12)
    f.tilt.position.y = Math.sin(f.swim * 0.5) * 0.025
    if (f.anim) f.anim.speedRatio = 0.7 + speed01 * 2.8
  }

  /** Quay đầu cá theo hướng bơi (dir), nghiêng theo vận tốc dọc. */
  const steer = (f: Fish, faceR: number, dt: number) => {
    const target = yawFor(faceR, f.dir)
    f.yaw += (target - f.yaw) * (1 - Math.exp(-dt * 9))
    const sp = Math.max(0.5, Math.abs(f.vel.x))
    const ang = Math.max(-0.6, Math.min(0.6, Math.atan2(f.vel.y, sp)))
    f.tilt.rotation.z += (-ang * f.dir - f.tilt.rotation.z) * (1 - Math.exp(-dt * 6))
  }

  /** Há / ngậm hàm dưới theo f.mouth. */
  const setJaw = (f: Fish) => {
    if (!f.jaw || !f.jawRest) return
    f.jaw.rotationQuaternion = f.jawRest.multiply(Quaternion.RotationAxis(Vector3.Right(), f.mouth * JAW_OPEN))
  }

  /** Vị trí miệng cá (trong cảnh). */
  const mouthOf = (f: Fish) => new Vector3(f.root.position.x + f.dir * f.shownLen * 0.5 * Math.cos(YAW_3Q), f.root.position.y - f.shownLen * 0.02, -f.shownLen * 0.5 * Math.sin(YAW_3Q))

  // ---------- Chữ so sánh nổi lên (ví dụ "5 > 3") ----------

  const labels: Label[] = []
  const showLabel = (text: string, good: boolean, at: Vector3) => {
    const tex = new DynamicTexture('labelTex', { width: 256, height: 128 }, scene, false)
    tex.hasAlpha = true
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D
    ctx.clearRect(0, 0, 256, 128)
    ctx.fillStyle = good ? '#2e7d32' : '#e65100'
    ctx.beginPath()
    ctx.roundRect(8, 14, 240, 100, 50)
    ctx.fill()
    ctx.lineWidth = 7
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.font = `900 70px ${font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 128, 68)
    tex.update()
    const mesh = CreatePlane('label', { width: 3.2, height: 1.6 }, scene)
    const m = new StandardMaterial('labelMat', scene)
    m.disableLighting = true
    m.emissiveTexture = tex
    m.opacityTexture = tex
    m.fogEnabled = false
    mesh.material = m
    mesh.renderingGroupId = 1
    mesh.isPickable = false
    const b = bounds()
    mesh.position.set(Math.max(b.minX + 1.6, Math.min(b.maxX - 1.6, at.x)), Math.min(b.maxY - 0.8, at.y), -1)
    labels.push({ mesh, tex, life: 0 })
  }

  // ---------- Dấu "!" báo cá lạ sắp tới ----------

  const warnTex = new DynamicTexture('warnTex', { width: 128, height: 128 }, scene, false)
  {
    const ctx = warnTex.getContext() as unknown as CanvasRenderingContext2D
    ctx.clearRect(0, 0, 128, 128)
    ctx.beginPath()
    ctx.arc(64, 64, 54, 0, Math.PI * 2)
    ctx.fillStyle = '#e53935'
    ctx.fill()
    ctx.lineWidth = 9
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.font = `900 84px ${font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('!', 64, 70)
    warnTex.hasAlpha = true
    warnTex.update()
  }
  const warnSign = CreatePlane('warnSign', { size: 1 }, scene)
  {
    const m = new StandardMaterial('warnMat', scene)
    m.disableLighting = true
    m.emissiveTexture = warnTex
    m.opacityTexture = warnTex
    m.fogEnabled = false
    warnSign.material = m
  }
  warnSign.renderingGroupId = 1
  warnSign.isPickable = false
  warnSign.setEnabled(false)

  // ---------- Trạng thái màn chơi ----------

  let stage = 0
  let eaten = 0
  let cleared = false
  let clearTime = 0
  /** Bị cá lớn hơn ăn: cá ăn, thời gian từ lúc bị ăn, đã báo thua chưa. */
  let eater: Fish | null = null
  let lostTime = 0
  let lostSent = false
  const lostFrom = new Vector3()
  let gulp = 0
  /** Còn bao lâu nữa thì hết ngậm miệng sau khi nuốt (giây). */
  let chomp = 0
  let forceMouth: number | null = null
  let spawnTimer = 0
  let time = 0
  const npcs: Fish[] = []
  /** Cỡ chuẩn lúc này (cá bé chưa phóng): to dần theo số con đã ăn, cuối màn gấp 1,8 lần đầu màn. */
  const baseLen = () => lenOf(START[stage]) * (1 + (0.8 * eaten) / NEED[stage])
  let player = makeFish(clown, START[0], true, 0)
  /** Cá lạ đang bơi qua (mỗi lúc chỉ một con), dấu "!" báo trước, đếm giờ tới lượt sau, lượt sau là loại nào (0/1). */
  let giant: Giant | null = null
  let warn: { kind: GiantKind; dir: 1 | -1; y: number; t: number } | null = null
  let giantTimer = GIANT_FIRST
  let giantTurn = 0
  const target = new Vector3(0, 0, 0)

  const targetCount = () => Math.round(Math.max(6, Math.min(10, (halfW * halfH) / 14)))

  const spawn = (initial = false) => {
    const p = player.n
    const edible = npcs.filter((f) => f.alive && f.eaten === 0 && f.n <= p).length
    const small = edible < 3 || Math.random() < 0.55
    let n: number
    // Cá ăn được: số nhỏ hơn, thỉnh thoảng bằng số của bé. Cá nguy hiểm: số lớn hơn.
    if (small) n = Math.random() < 0.2 ? p : randInt(Math.max(1, p - 4), p - 1)
    else n = randInt(p + 1, p + 4)
    const model = Math.random() < 0.5 ? fish1 : fish2
    const f = makeFish(model, n, false, HUE_SHIFTS[randInt(0, HUE_SHIFTS.length - 1)])
    const b = bounds()
    f.dir = Math.random() < 0.5 ? 1 : -1
    // Không sinh ra sát cá bé.
    let y = rand(b.minY + 0.5, b.maxY - 0.5)
    if (Math.abs(y - player.root.position.y) < 2.5 && !small) y = y > player.root.position.y ? Math.min(b.maxY - 0.5, y + 3) : Math.max(b.minY + 0.5, y - 3)
    const x = initial ? rand(b.minX + 2, b.maxX - 2) : f.dir > 0 ? -halfW - f.len : halfW + f.len
    if (initial && Math.abs(x - player.root.position.x) < 4 && Math.abs(y - player.root.position.y) < 3) {
      disposeFish(f)
      return
    }
    f.root.position.set(x, y, 0)
    f.baseY = y
    f.speed = rand(1.7, 2.9) * (1 - (n - p) * 0.04)
    f.vel.set(f.dir * f.speed, 0, 0)
    f.yaw = yawFor(faceRight.get(model)!, f.dir)
    f.turn.rotation.y = f.yaw
    placeBadge(f)
    npcs.push(f)
  }

  const startStage = (s: number, eaten0 = 0) => {
    stage = s
    eaten = Math.max(0, Math.min(NEED[s] - 1, Math.floor(eaten0)))
    cleared = false
    eater = null
    lostTime = 0
    lostSent = false
    stick.x = 0
    stick.y = 0
    for (const f of npcs) disposeFish(f)
    npcs.length = 0
    for (const l of labels) {
      l.mesh.dispose(false, true)
      l.tex.dispose()
    }
    labels.length = 0
    if (giant) disposeFish(giant.fish)
    giant = null
    warn = null
    warnSign.setEnabled(false)
    giantTimer = GIANT_FIRST
    giantTurn = 0
    disposeFish(player)
    player = makeFish(clown, START[s] + eaten, true, 0)
    player.root.position.set(0, 0, 0)
    player.root.scaling.setAll(player.len * 0.2)
    player.shownLen = player.len * 0.2
    target.set(0, 0, 0)
    paintBack(s)
    for (let i = 0; i < targetCount() - 1; i++) spawn(true)
    spawnTimer = 1
    onEvent({ type: 'number', n: player.n, hint: true })
    onEvent({ type: 'progress', eaten, need: NEED[s] })
  }

  /** Con cá bay tới miệng: ngậm miệng nuốt, má phồng, bọt bung ra. */
  const swallow = () => {
    gulp = 1
    chomp = 0.22
    sfxPop()
    popBubbles(mouthOf(player), 18)
  }

  const eat = (f: Fish) => {
    f.eaten = 0.0001
    f.from.copyFrom(f.root.position)
    f.tumble = (Math.random() < 0.5 ? -1 : 1) * rand(8, 14)
    eaten++
    showLabel(`${player.n} ${player.n === f.n ? '=' : '>'} ${f.n}`, true, new Vector3(player.root.position.x, player.root.position.y + player.len * 0.5 + 2, 0))
    onEvent({ type: 'progress', eaten, need: NEED[stage] })
    if (eaten >= NEED[stage]) {
      cleared = true
      clearTime = 0
      sfxChime()
      onEvent({ type: 'stageClear', stage })
    } else {
      // Ăn một con: số tăng 1, cá bé to thêm một chút.
      player.n += 1
      player.len = baseLen() * PLAYER_SCALE
      paintBadge(player.badgeTex, player.n, true)
      onEvent({ type: 'number', n: player.n })
    }
  }

  /** Đụng cá số lớn hơn: cá đó ăn cá của bé (cá bé bay vào miệng nó), rồi báo thua. */
  const lose = (f: Fish) => {
    eater = f
    lostTime = 0
    lostSent = false
    lostFrom.copyFrom(player.root.position)
    sfxBump()
    showLabel(`${player.n} < ${f.n}`, false, new Vector3(f.root.position.x, f.root.position.y + f.len * 0.5 + 2, 0))
  }

  // ---------- Điều khiển ----------

  let dragging = false
  const setTarget = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    const p = toPlane(e.clientX - r.left, e.clientY - r.top)
    target.set(p.x, p.y, 0)
  }
  const onDown = (e: PointerEvent) => {
    dragging = true
    canvas.setPointerCapture?.(e.pointerId)
    setTarget(e)
  }
  const onMove = (e: PointerEvent) => {
    if (dragging || e.pointerType === 'mouse') setTarget(e)
  }
  const onUp = () => {
    dragging = false
  }
  const keys = new Set<string>()
  const stick = { x: 0, y: 0 }
  const onKey = (e: KeyboardEvent) => {
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    if (e.type === 'keydown') keys.add(e.key)
    else keys.delete(e.key)
  }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onUp)
  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKey)

  // ---------- Cá lạ ----------

  /** Có chạm thân cá lạ không: thân coi như hình bầu dục dài theo chiều bơi. `front`: chỉ tính nửa phía đầu. */
  const hitsGiant = (g: Giant, pos: Vector3, r: number, front = false) => {
    const f = g.fish
    const dx = pos.x - f.root.position.x
    const dy = pos.y - f.root.position.y
    if (front && dx * f.dir < 0) return false
    const a = f.len * 0.46 + r
    const h = f.len * g.thick + r
    return (dx / a) ** 2 + (dy / h) ** 2 < 1
  }

  const updateGiant = (dt: number, b: ReturnType<typeof bounds>) => {
    const p = player
    // Tới lượt: hiện dấu "!" ở mép màn hình phía cá lạ sẽ bơi vào, theo làn của cá bé (lúc đầu bám theo, sau đứng yên).
    if (!giant && !warn && !cleared && !eater) {
      giantTimer -= dt
      if (giantTimer <= 0) {
        warn = { kind: STAGE_GIANTS[stage][giantTurn % 2], dir: Math.random() < 0.5 ? 1 : -1, y: p.root.position.y, t: 0 }
        warnSign.setEnabled(true)
        sfxAlarm()
      }
    }
    if (warn) {
      warn.t += dt
      if (warn.t < WARN_TIME * 0.6) warn.y += (p.root.position.y - warn.y) * (1 - Math.exp(-dt * 3))
      // Thân cá lạ nằm trọn trong màn hình.
      const half = giantLen(warn.kind) * GIANTS[warn.kind].thick
      warn.y = Math.max(b.minY + half * 0.6, Math.min(b.maxY - half, warn.y))
      const size = 1.6 + 0.25 * Math.sin(warn.t * 14)
      warnSign.scaling.setAll(size)
      warnSign.position.set(warn.dir > 0 ? b.minX + 1.2 : b.maxX - 1.2, warn.y, -1)
      warnSign.visibility = Math.sin(warn.t * 9) > -0.3 ? 1 : 0.35
      if (cleared || eater) {
        warn = null
        warnSign.setEnabled(false)
      } else if (warn.t >= WARN_TIME) {
        const k = warn.kind
        const f = makeFish(giantModel.get(k)!, player.n + GIANTS[k].add, false, 0, k)
        f.dir = warn.dir
        f.yaw = yawFor(faceRight.get(giantModel.get(k)!)!, f.dir)
        f.turn.rotation.y = f.yaw
        f.speed = GIANTS[k].speed * (f.len / GIANTS[k].len)
        f.baseY = warn.y
        f.root.position.set(f.dir > 0 ? -halfW - f.len * 0.6 : halfW + f.len * 0.6, warn.y, 0)
        placeBadge(f)
        giant = { fish: f, kind: k, thick: GIANTS[k].thick }
        giantTurn++
        warn = null
        warnSign.setEnabled(false)
      }
    }
    if (!giant) return
    const g = giant
    const f = g.fish
    if (f === eater) f.speed = Math.max(0, f.speed - dt * 8)
    else if (cleared) f.speed = Math.min(12, f.speed + dt * 4)
    const prevY = f.root.position.y
    f.root.position.x += f.dir * f.speed * dt
    f.root.position.y = f.baseY + Math.sin(time * 0.7 + f.phase) * 0.35
    f.vel.set(f.dir * f.speed, dt > 0 ? (f.root.position.y - prevY) / dt : 0, 0)
    swimWiggle(f, 0.35, dt)
    if (f.anim) f.anim.speedRatio = 0.9
    placeBadge(f)
    // Cá nhỏ trên đường bơi bị cá lạ đớp mất.
    for (const n of npcs) {
      if (!n.alive || n.eaten > 0) continue
      if (hitsGiant(g, n.root.position, n.len * 0.2, true)) {
        n.eaten = 0.0001
        n.by = f
        n.from.copyFrom(n.root.position)
        n.tumble = (Math.random() < 0.5 ? -1 : 1) * rand(8, 14)
      }
    }
    // Chạm cá bé: bị ăn.
    if (!cleared && !eater && hitsGiant(g, p.root.position, p.shownLen * 0.15)) lose(f)
    // Bơi khỏi màn hình thì hẹn lượt sau.
    if ((f.dir > 0 && f.root.position.x > halfW + f.len * 0.7) || (f.dir < 0 && f.root.position.x < -halfW - f.len * 0.7)) {
      disposeFish(f)
      giant = null
      giantTimer = rand(GIANT_GAP[0], GIANT_GAP[1])
    }
  }

  // ---------- Mỗi khung hình ----------

  const update = (dt: number) => {
    time += dt
    const b = bounds()

    // Rong biển, tia nắng.
    for (const w of weeds) {
      weedPaths(w, time)
      CreateRibbon(w.mesh.name, { pathArray: w.paths, instance: w.mesh })
    }
    for (const r of rays) {
      const md = r.metadata as { phase: number; x: number }
      r.position.x = md.x + Math.sin(time * 0.15 + md.phase) * 3
      ;(r.material as StandardMaterial).alpha = 0.1 + 0.08 * Math.sin(time * 0.5 + md.phase)
    }

    // Cá của bé.
    const p = player
    if (eater) {
      // Bị ăn: bay vào miệng cá lớn, lộn vòng, nhỏ dần rồi biến mất; cá lớn phồng má. Xong thì báo thua.
      lostTime += dt
      const t = Math.min(1, lostTime / (FLY_TIME * 1.6))
      const e = t * t * (3 - 2 * t)
      const to = mouthOf(eater)
      p.root.position.copyFrom(Vector3.Lerp(lostFrom, to, e))
      p.tilt.rotation.z += dt * 12
      p.root.scaling.setAll(p.shownLen * Math.max(0.02, 1 - 0.95 * Math.pow(t, 1.3)))
      p.badge.visibility = Math.max(0, 1 - t * 2)
      if (t >= 1) for (const m of p.meshes) m.visibility = 0
      const puff = lostTime > FLY_TIME * 1.6 ? Math.max(0, 1 - (lostTime - FLY_TIME * 1.6) * 3) : 0
      eater.root.scaling.setAll(eater.len * (1 + Math.sin(puff * Math.PI) * 0.2))
      trail.emitRate = 0
      placeBadge(p)
      if (!lostSent && lostTime > FLY_TIME * 1.6 + 0.6) {
        lostSent = true
        onEvent({ type: 'lost', stage, mine: p.n, big: eater.n })
      }
    } else {
      if (keys.size) {
        const kx = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0)
        const ky = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0)
        target.set(p.root.position.x + kx * 3, p.root.position.y + ky * 3, 0)
      } else if (stick.x !== 0 || stick.y !== 0) {
        // Cần điều khiển: đẩy càng xa tâm, cá bơi càng nhanh.
        target.set(p.root.position.x + stick.x * 4, p.root.position.y + stick.y * 4, 0)
      }
      if (cleared) {
        clearTime += dt
        target.set(0, (b.minY + b.maxY) / 2, 0)
      }
      target.x = Math.max(b.minX, Math.min(b.maxX, target.x))
      target.y = Math.max(b.minY, Math.min(b.maxY, target.y))
      const to = target.subtract(p.root.position)
      const dist = to.length()
      const want = dist > 0.05 ? to.scale(Math.min(MAX_SPEED, dist * 3.2) / dist) : Vector3.Zero()
      const k = 1 - Math.exp(-dt * 6)
      p.vel.addInPlace(want.subtract(p.vel).scale(k))
      p.root.position.addInPlace(p.vel.scale(dt))
      p.root.position.x = Math.max(b.minX, Math.min(b.maxX, p.root.position.x))
      p.root.position.y = Math.max(b.minY, Math.min(b.maxY, p.root.position.y))
      if (p.vel.x > 0.4) p.dir = 1
      else if (p.vel.x < -0.4) p.dir = -1
      steer(p, faceRight.get(clown)!, dt)
      // Lớn dần tới cỡ mới, phồng nhẹ khi vừa nuốt.
      p.shownLen += (p.len - p.shownLen) * (1 - Math.exp(-dt * 4))
      gulp = Math.max(0, gulp - dt * 4)
      const spin = cleared ? Math.min(1, clearTime / 1.2) : 0
      p.root.scaling.setAll(p.shownLen * (1 + Math.sin(gulp * Math.PI) * 0.18 + spin * 0.35))
      if (cleared) p.turn.rotation.y = p.yaw + spin * Math.PI * 4
      const speed01 = Math.min(1, p.vel.length() / MAX_SPEED)
      if (!cleared) swimWiggle(p, speed01, dt)
      // Vệt bọt sau đuôi khi bơi nhanh.
      trail.emitter = new Vector3(p.root.position.x - p.dir * p.shownLen * 0.5, p.root.position.y, 0)
      trail.emitRate = speed01 > 0.3 ? 40 * speed01 : 0
      // Há miệng khi có con ăn được ở ngay trước mặt hoặc đang bay vào miệng; ngậm lại một chút lúc nuốt.
      chomp = Math.max(0, chomp - dt)
      let wantOpen = npcs.some((f) => f.alive && f.eaten > 0 && !f.by)
      if (!wantOpen && !cleared) {
        const m = mouthOf(p)
        for (const f of npcs) {
          if (!f.alive || f.eaten > 0 || f.n > p.n) continue
          const dx = f.root.position.x - m.x
          if (dx * p.dir > -f.len * 0.6 && Math.hypot(dx, f.root.position.y - m.y) < p.shownLen * 1.3 + f.len * 0.6) {
            wantOpen = true
            break
          }
        }
      }
      const mouthTarget = forceMouth !== null ? forceMouth : chomp > 0 ? 0 : wantOpen ? 1 : 0.08 + 0.06 * Math.sin(time * 2.5)
      p.mouth += (mouthTarget - p.mouth) * (1 - Math.exp(-dt * (chomp > 0 ? 30 : 12)))
      setJaw(p)
      placeBadge(p)
    }

    // Cá khác.
    const chase = CHASE[stage]
    for (const f of npcs) {
      if (!f.alive) continue
      if (f.eaten > 0) {
        // Bay theo đường cong vào miệng cá bé, vừa bay vừa lộn vòng, nhỏ dần; tới miệng thì cá bé ngậm lại nuốt.
        f.eaten += dt / FLY_TIME
        const t = Math.min(1, f.eaten)
        const e = t * t * (3 - 2 * t)
        const to = mouthOf(f.by ?? p)
        const mid = f.from.add(to).scale(0.5)
        mid.y += 1 + Vector3.Distance(f.from, to) * 0.35
        const a = (1 - e) * (1 - e)
        const b = 2 * e * (1 - e)
        const c = e * e
        f.root.position.set(f.from.x * a + mid.x * b + to.x * c, f.from.y * a + mid.y * b + to.y * c, f.from.z * a + mid.z * b + to.z * c)
        f.tilt.rotation.z += f.tumble * dt
        f.root.scaling.setAll(f.len * Math.max(0.05, 1 - 0.9 * Math.pow(t, 1.4)))
        if (f.anim) f.anim.speedRatio = 4
        f.badge.visibility = Math.max(0, 1 - t * 2.5)
        placeBadge(f)
        if (t >= 1) {
          disposeFish(f)
          if (f.by) popBubbles(to, 10)
          else swallow()
        }
        continue
      }
      let vy = 0
      if (cleared) {
        // Qua màn: cả đàn bơi nhanh ra khỏi màn hình.
        f.speed = Math.min(9, f.speed + dt * 6)
      } else if (f === eater) {
        // Cá vừa ăn cá của bé dừng lại tại chỗ.
        f.speed = Math.max(0, f.speed - dt * 8)
      } else if (chase > 0 && f.n > p.n && !eater) {
        const dx = p.root.position.x - f.root.position.x
        const dy = p.root.position.y - f.root.position.y
        if (Math.abs(dx) < 8 && Math.abs(dy) < 5 && Math.sign(dx) === f.dir) {
          f.baseY += Math.sign(dy) * Math.min(Math.abs(dy), dt * chase * 1.4)
          vy = Math.sign(dy) * chase
        }
      }
      f.baseY = Math.max(b.minY, Math.min(b.maxY, f.baseY))
      const y = f.baseY + Math.sin(time * 0.9 + f.phase) * 0.5
      const prevY = f.root.position.y
      f.root.position.x += f.dir * f.speed * dt
      f.root.position.y = y
      f.vel.set(f.dir * f.speed, dt > 0 ? (y - prevY) / dt + vy : 0, 0)
      swimWiggle(f, Math.min(1, f.speed / 5), dt)
      f.tilt.rotation.z = -Math.max(-0.4, Math.min(0.4, Math.atan2(f.vel.y, f.speed))) * f.dir
      placeBadge(f)
      if ((f.dir > 0 && f.root.position.x > halfW + f.len + 1) || (f.dir < 0 && f.root.position.x < -halfW - f.len - 1)) {
        disposeFish(f)
        continue
      }
      // Chạm cá bé.
      if (!cleared && !eater) {
        const d = Vector3.Distance(f.root.position, p.root.position)
        if (d < (f.len + p.shownLen) * 0.3) {
          if (f.n <= p.n) eat(f)
          else lose(f)
        }
      }
    }
    for (let i = npcs.length - 1; i >= 0; i--) if (!npcs[i].alive) npcs.splice(i, 1)

    updateGiant(dt, b)

    // Sinh thêm cá.
    if (!cleared && !eater) {
      spawnTimer -= dt
      if (spawnTimer <= 0 && npcs.length < targetCount()) {
        spawn()
        spawnTimer = rand(0.6, 1.3)
      }
    }

    // Chữ so sánh nổi lên rồi mờ dần.
    for (let i = labels.length - 1; i >= 0; i--) {
      const l = labels[i]
      l.life += dt
      l.mesh.position.y += dt * 0.8
      const s = l.life < 0.2 ? l.life / 0.2 : 1
      l.mesh.scaling.setAll(0.6 + 0.4 * s)
      l.mesh.visibility = l.life > 1.2 ? Math.max(0, 1 - (l.life - 1.2) / 0.4) : 1
      if (l.life > 1.6) {
        l.mesh.dispose(false, true)
        l.tex.dispose()
        labels.splice(i, 1)
      }
    }
  }

  scene.onBeforeRenderObservable.add(() => update(Math.min(0.05, engine.getDeltaTime() / 1000)))
  engine.runRenderLoop(() => scene.render())
  paintBack(0)
  await scene.whenReadyAsync()

  return {
    startStage,
    setStick(x, y) {
      stick.x = x
      stick.y = y
      // Thả cần: cá dừng lại tại chỗ, không bơi tiếp tới điểm đích cũ.
      if (x === 0 && y === 0 && !eater && !cleared) target.copyFrom(player.root.position)
    },
    setInsets(top, bottom) {
      insetTop = top
      insetBottom = bottom
    },
    destroy() {
      ro.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      engine.stopRenderLoop()
      scene.dispose()
      engine.dispose()
      canvas.remove()
    },
    debugMouth(open) {
      forceMouth = open
    },
    debugGiant() {
      if (!giant && !warn) giantTimer = 0
    },
    debugState() {
      const s = toScreen(player.root.position)
      return {
        player: { x: s.x, y: s.y, n: player.n },
        fish: npcs.filter((f) => f.alive && f.eaten === 0).map((f) => ({ ...toScreen(f.root.position), n: f.n, dir: f.dir })),
        giant: giant ? { kind: giant.kind, ...toScreen(giant.fish.root.position) } : null,
        warn: !!warn,
      }
    },
  }
}
