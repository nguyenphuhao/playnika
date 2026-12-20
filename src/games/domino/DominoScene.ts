// Cảnh 3D trò "Đổ domino" dựng bằng Babylon.js, vật lý Havok. Chỉ được tải khi mở trò.
//   - Kiểu hoạt hình: trời chuyển màu (nền CSS sau canvas trong suốt), thảm cỏ tròn để xếp domino, đồi màu phẳng,
//     cây tròn, mây tròn. Phản chiếu nhẹ từ ảnh trời lọc sẵn (sky.env của trò bowling, Poly Haven, CC0).
//   - Quân domino là khối bo tròn màu kẹo, hai mặt rộng có mặt cười (mắt to có chấm sáng, má hồng). Đứng yên thì
//     chớp mắt; quân bên cạnh vừa đổ thì mở to mắt ngạc nhiên; nằm xuống rồi thì nhắm mắt cười.
//   - Bé kéo ngón tay trên thảm: domino mọc theo nét vẽ, cách đều SPACING. Mỗi quân quay theo hướng giữa đoạn vào và
//     đoạn ra để chuỗi đổ êm qua chỗ cong; vì vậy quân chỉ có vật lý khi bé nhấc tay (finalize). Bắt đầu kéo từ một
//     quân có sẵn thì nét vẽ nối tiếp quân đó. Chạm nhanh vào một quân (hoặc gần quân đó, GRAB_PX) thì
//     đẩy quân đó đổ về phía trước (hướng của nét vẽ). Mũi tên vàng nhấp nhô chỉ quân đầu của nét vừa vẽ.
//   - Mỗi quân đổ kêu "tách" kèm nốt nhạc cao dần, bắn vài hạt kẹo màu; camera bay theo chỗ đang đổ. Mọi quân nằm
//     yên thì báo số quân đã đổ (onRunEnd). rebuild() dựng lại mọi quân ở chỗ cũ, clear() dọn hết.
//   - Màn (setMode level, dữ liệu ở levels.ts): các dãy có sẵn, chỗ trống trắng mờ bé chạm hay kéo ngón tay qua để
//     lấp, bục gỗ dưới quân (cầu thang), quân to dần, bục, dốc, bóng, bập bênh (ván gắn bản lề Havok, có gờ giữ bóng).
//     Đích: nút đỏ, sau là cổng chuông hoặc hộp quà; quân cuối của dãy đổ, hay bóng vào vùng nút đỏ, thì tới đích.
//     Vật lý chạy bước cố định 1/60 giây để bóng, bập bênh chạy giống nhau trên mọi máy.
//   - Quân domino và mặt cười là bản sao (instance) dùng chung hình và vật liệu, nên vẽ nhiều quân vẫn nhẹ.
// Theo AGENTS.md (iPad): không dùng DefaultRenderingPipeline; màu ACES đặt ở imageProcessingConfiguration; khử răng
// cưa của canvas; mất WebGL không coi là lỗi.

import HavokPhysics from '@babylonjs/havok'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Engine } from '@babylonjs/core/Engines/engine'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator'
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent'
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration'
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import '@babylonjs/core/Materials/Textures/Loaders/envTextureLoader'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder'
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder'
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder'
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh'
import '@babylonjs/core/Meshes/instancedMesh'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { PhysicsMotionType, PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin'
import { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody'
import { HingeConstraint } from '@babylonjs/core/Physics/v2/physicsConstraint'
import { PhysicsShapeBox, PhysicsShapeContainer } from '@babylonjs/core/Physics/v2/physicsShape'
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate'
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent'
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin'
// Các phần Babylon cần nạp trước (side effect) khi import từng file: tia chạm.
import '@babylonjs/core/Culling/ray'
import { Scene } from '@babylonjs/core/scene'
import { sfxClack, sfxPlace, type ClackSound } from '../../audio/sfx'
import { havokWasmUrl, loadHavokWasm } from '../bowling/havokWasm'
import { chainSlots, LEVEL_SPACING, type DominoLevel, type LevelGoal, type Slot } from './levels'
import { SKINS, type SkinId } from './shop'

const SKY = `${import.meta.env.BASE_URL}assets/bowling`
/** Đợi ảnh và shader tối đa chừng này rồi vẽ cảnh luôn. */
const READY_TIMEOUT_MS = 6000
/** Trọng lực mạnh hơn thật để quân domino cao 1 đơn vị đổ nhanh, giống domino đồ chơi nhỏ. */
const GRAVITY = new Vector3(0, -24, 0)

// Kích thước quân domino (đơn vị cảnh): cao, rộng, dày.
const H = 1
const W = 0.56
const D = 0.17
/** Khoảng cách giữa hai quân liền nhau trên nét vẽ. */
const SPACING = 0.6
/** Hai quân không được đứng gần nhau hơn chừng này (trừ quân liền trước trên cùng nét vẽ). */
const MIN_GAP = 0.46
/** Bán kính thảm cỏ, chỗ được xếp domino. */
const FIELD_R = 4.8
/** Số quân tối đa (vật lý nặng trên iPad nếu nhiều hơn). */
export const MAX_DOMINOES = 120
/** Lực đẩy vào đỉnh quân domino khi bé chạm. */
const PUSH = 0.55
/** Nghiêng quá góc này (radian) thì tính là đã đổ. */
const FALL_TILT = 0.45
/** Đổ liên tiếp mà không quân nào đổ thêm trong chừng này (ms) và mọi quân nằm yên thì hết lượt. */
const QUIET_MS = 1100
/** Chạm trong khoảng này (px) mà không kéo xa thì là chạm để đẩy. */
const TAP_PX = 12
/** Chạm cách quân domino (trên màn hình) không quá chừng này (px) thì vẫn tính là chạm trúng quân đó. */
const GRAB_PX = 34

// Màu kẹo tươi: đỏ hồng, cam, vàng, xanh lá, xanh dương, tím. Quân nối tiếp đổi màu như cầu vồng.
const PALETTE = ['#ff5d73', '#ff9f43', '#ffd23f', '#5fd36b', '#4aa8ff', '#b67cff']

type Expr = 'smile' | 'blink' | 'surprised' | 'happy'
const EXPRS: Expr[] = ['smile', 'blink', 'surprised', 'happy']

/** Chế độ chơi: idle (thảm trống, không chạm được, sau bản đồ màn), free (sân chơi tự do), level (một màn). */
export type DominoMode = { kind: 'idle' } | { kind: 'free' } | { kind: 'level'; level: DominoLevel }

export type DominoHandle = {
  /** Đổi chế độ chơi: dọn thảm rồi dựng màn mới (hoặc để trống). */
  setMode: (mode: DominoMode) => void
  /** Dựng lại mọi quân ở chỗ cũ (sau một lượt đổ), cho xếp tiếp. */
  rebuild: () => void
  /** Dọn hết domino. */
  clear: () => void
  /** Cho phép hoặc chặn vẽ, đẩy (ví dụ khi đang hiện thẻ kết quả). */
  setEnabled: (on: boolean) => void
  /** Chỗ bị thẻ kính che ở trên và dưới (px), để camera đặt thảm cỏ vào phần còn trống. */
  setInsets: (top: number, bottom: number) => void
  /** Bộ domino (màu, hoa văn) và bộ tiếng khi đổ, chọn trong cửa hàng. Bộ domino áp dụng từ lần setMode tiếp theo. */
  setSkin: (skin: SkinId) => void
  setSound: (sound: ClackSound) => void
  /** Bắn pháo kẹo ở chỗ quân đổ cuối cùng (khi đổ hết hoặc phá kỷ lục). */
  celebrate: () => void
  destroy: () => void
}

export type DominoEvents = {
  /** Bước đang làm khi dựng cảnh, cho màn hình tải: đợi vật lý (wasm), rồi dựng cảnh. */
  onStage?: (stage: 'physics' | 'scene') => void
  /** Số quân trên thảm vừa đổi. */
  onCount: (n: number) => void
  /** Bé bắt đầu hoặc thôi kéo ngón tay vẽ. */
  onDrawing?: (on: boolean) => void
  /** Bé vừa đẩy một quân, chuỗi bắt đầu đổ. */
  onRunStart: () => void
  /** Thêm một quân đổ trong lượt này (n: số quân đã đổ). */
  onFall: (n: number) => void
  /** Trong màn: quân cuối đè nút đỏ, chuông rung. */
  onGoal?: () => void
  /** Mọi quân đã nằm yên: số quân đổ trong lượt, tổng số quân, và có tới đích không (chỉ trong màn). */
  onRunEnd: (fallen: number, total: number, goal: boolean) => void
}

type Domino = {
  body: InstancedMesh
  /** Thân vật lý. Quân đang vẽ dở (bé chưa nhấc tay) chưa có, để còn xoay theo đường cong. */
  agg: PhysicsAggregate | null
  /** Hiệu ứng mọc lên (0 → 1). */
  grow: number
  faces: InstancedMesh[]
  expr: Expr
  color: number
  x: number
  z: number
  yaw: number
  dir: Vector3
  /** Dãy và thứ tự trên dãy trong màn (-1: sân chơi tự do). */
  chain: number
  slot: number
  /** Độ cao bục dưới quân và cỡ quân (so với quân thường). */
  lift: number
  scale: number
  fallen: boolean
  surprisedUntil: number
  blinkAt: number
  blinkUntil: number
}

/**
 * Khối hộp bo tròn các cạnh (w × h × d, bán kính bo r). Mỗi mặt là lưới điểm trên hộp đầy đủ; điểm được kéo vào
 * lõi hộp thu nhỏ rồi đẩy ra đúng r theo hướng từ lõi: phần giữa mặt giữ phẳng, cạnh và góc tròn.
 */
function roundedBox(name: string, w: number, h: number, d: number, r: number, scene: Scene): Mesh {
  const half = [w / 2, h / 2, d / 2]
  const inner = half.map((v) => v - r)
  const steps = 4
  // Toạ độ theo một trục: phần bo bên âm, rồi phần bo bên dương (phần phẳng ở giữa là một ô).
  const axis = (k: number) => {
    const out: number[] = []
    for (let i = 0; i <= steps; i++) out.push(-inner[k] - r * Math.cos((i / steps) * (Math.PI / 2)))
    for (let i = 0; i <= steps; i++) out.push(inner[k] + r * Math.sin((i / steps) * (Math.PI / 2)))
    return out
  }
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  // Mỗi mặt: trục pháp tuyến n (dấu s), hai trục u, v trên mặt.
  const faces: [number, number, number, number][] = [
    [0, 1, 1, 2],
    [0, -1, 2, 1],
    [1, 1, 2, 0],
    [1, -1, 0, 2],
    [2, 1, 0, 1],
    [2, -1, 1, 0],
  ]
  for (const [n, s, u, v] of faces) {
    const us = axis(u)
    const vs = axis(v)
    const base = positions.length / 3
    for (const vv of vs) {
      for (const uu of us) {
        const p = [0, 0, 0]
        p[n] = s * half[n]
        p[u] = uu
        p[v] = vv
        const c = p.map((x, k) => Math.max(-inner[k], Math.min(inner[k], x)))
        const dx = p[0] - c[0]
        const dy = p[1] - c[1]
        const dz = p[2] - c[2]
        const len = Math.hypot(dx, dy, dz) || 1
        positions.push(c[0] + (dx / len) * r, c[1] + (dy / len) * r, c[2] + (dz / len) * r)
        normals.push(dx / len, dy / len, dz / len)
      }
    }
    const cols = us.length
    for (let j = 0; j < vs.length - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const a = base + j * cols + i
        indices.push(a, a + 1, a + cols + 1, a, a + cols + 1, a + cols)
      }
    }
  }
  const mesh = new Mesh(name, scene)
  const vd = new VertexData()
  vd.positions = positions
  vd.normals = normals
  vd.indices = indices
  vd.applyToMesh(mesh)
  return mesh
}

/** Vẽ mặt cười lên ảnh trong suốt (256 × 256): mắt to có chấm sáng, má hồng, miệng theo nét mặt. */
function faceTexture(scene: Scene, expr: Expr): DynamicTexture {
  const tex = new DynamicTexture(`face-${expr}`, { width: 256, height: 256 }, scene, true)
  tex.hasAlpha = true
  const c = tex.getContext() as CanvasRenderingContext2D
  c.clearRect(0, 0, 256, 256)
  const ink = '#2a2140'
  // Má hồng.
  c.fillStyle = 'rgba(255, 120, 150, 0.55)'
  for (const x of [52, 204]) {
    c.beginPath()
    c.ellipse(x, 150, 24, 16, 0, 0, Math.PI * 2)
    c.fill()
  }
  c.lineCap = 'round'
  c.lineJoin = 'round'
  // Mắt.
  for (const x of [86, 170]) {
    if (expr === 'blink' || expr === 'happy') {
      c.strokeStyle = ink
      c.lineWidth = 11
      c.beginPath()
      if (expr === 'happy') c.arc(x, 112, 20, Math.PI * 1.15, Math.PI * 1.85)
      else c.arc(x, 96, 22, Math.PI * 0.2, Math.PI * 0.8)
      c.stroke()
      continue
    }
    const r = expr === 'surprised' ? 36 : 30
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.ellipse(x, 100, r * 0.86, r, 0, 0, Math.PI * 2)
    c.fill()
    c.strokeStyle = ink
    c.lineWidth = 5
    c.stroke()
    const pr = expr === 'surprised' ? 13 : 19
    c.fillStyle = ink
    c.beginPath()
    c.arc(x + 2, 106, pr, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.arc(x + 8, 97, pr * 0.38, 0, Math.PI * 2)
    c.fill()
  }
  // Miệng.
  c.strokeStyle = ink
  c.fillStyle = ink
  c.lineWidth = 10
  if (expr === 'surprised') {
    c.beginPath()
    c.ellipse(128, 180, 17, 22, 0, 0, Math.PI * 2)
    c.fill()
  } else if (expr === 'happy') {
    c.beginPath()
    c.moveTo(92, 160)
    c.quadraticCurveTo(128, 222, 164, 160)
    c.closePath()
    c.fill()
    c.fillStyle = '#ff7a9a'
    c.beginPath()
    c.ellipse(128, 190, 15, 9, 0, 0, Math.PI * 2)
    c.fill()
  } else {
    c.beginPath()
    c.arc(128, 150, 32, Math.PI * 0.2, Math.PI * 0.8)
    c.stroke()
  }
  tex.update()
  return tex
}

/**
 * Hoa văn của bộ domino, vẽ lên ảnh trong suốt cỡ mặt rộng của quân (256 × 456). Chừa vùng giữa phía trên cho mặt cười
 * (khoảng y 60–290): hoa văn nằm ở mép trên và nửa dưới.
 */
function patternTexture(scene: Scene, skin: SkinId): DynamicTexture {
  const tex = new DynamicTexture(`pattern-${skin}`, { width: 256, height: 456 }, scene, true)
  tex.hasAlpha = true
  const c = tex.getContext() as CanvasRenderingContext2D
  c.clearRect(0, 0, 256, 456)
  if (skin === 'candy') {
    // Sọc chéo nhạt như kẹo que.
    c.strokeStyle = 'rgba(255, 255, 255, 0.28)'
    c.lineWidth = 16
    for (let i = -6; i < 12; i++) {
      c.beginPath()
      c.moveTo(i * 52, 456)
      c.lineTo(i * 52 + 160, 296)
      c.stroke()
    }
  } else if (skin === 'fruit') {
    // Hạt nhỏ hình giọt nước, kiểu hạt dâu.
    c.fillStyle = 'rgba(70, 40, 20, 0.55)'
    const seeds = [
      [40, 320], [110, 330], [180, 318], [222, 360], [70, 372], [140, 380], [36, 420], [100, 432], [172, 424],
      [224, 430], [60, 30], [128, 22], [196, 32],
    ]
    for (const [x, y] of seeds) {
      c.beginPath()
      c.ellipse(x, y, 6, 10, 0.3, 0, Math.PI * 2)
      c.fill()
    }
  } else if (skin === 'dino') {
    // Gai trên đỉnh và đốm tròn nhạt ở nửa dưới.
    c.fillStyle = 'rgba(0, 0, 0, 0.18)'
    for (let i = 0; i < 4; i++) {
      c.beginPath()
      c.moveTo(16 + i * 58, 48)
      c.lineTo(45 + i * 58, 4)
      c.lineTo(74 + i * 58, 48)
      c.closePath()
      c.fill()
    }
    c.fillStyle = 'rgba(255, 255, 255, 0.3)'
    for (const [x, y, r] of [[60, 340, 26], [170, 330, 18], [120, 410, 30], [214, 420, 16], [34, 430, 14]]) {
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fill()
    }
  } else {
    // Sao nhỏ và vành đai như sao Thổ.
    c.fillStyle = 'rgba(255, 255, 255, 0.85)'
    for (const [x, y, r] of [[30, 30, 5], [120, 20, 4], [210, 40, 6], [40, 430, 4], [220, 440, 5], [130, 440, 3]]) {
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fill()
    }
    c.strokeStyle = 'rgba(255, 255, 255, 0.45)'
    c.lineWidth = 12
    c.beginPath()
    c.ellipse(128, 360, 150, 34, -0.18, 0, Math.PI * 2)
    c.stroke()
  }
  tex.update()
  return tex
}

export async function createDominoScene(canvas: HTMLCanvasElement, events: DominoEvents): Promise<DominoHandle> {
  // Mất WebGL giữa chừng thì Babylon tự dựng lại khi trình duyệt trả WebGL, nên không coi là lỗi. Lỗi thật khi dựng
  // cảnh thì giải phóng WebGL rồi báo ra để trò hiện nút "Thử lại".
  const engine = new Engine(canvas, true, { stencil: false, preserveDrawingBuffer: false, alpha: true }, false)
  try {
    return await buildScene(engine, canvas, events)
  } catch (e) {
    engine.dispose()
    throw e
  }
}

/** Khởi tạo Havok: dùng file wasm DominoGame đã tải trước; lỗi thì để Havok tự tải. */
function initHavok() {
  return loadHavokWasm()
    .then((wasmBinary) => HavokPhysics({ wasmBinary }))
    .catch((e) => {
      console.warn('Domino: Havok từ wasm tải trước lỗi, thử tải lại', e)
      return HavokPhysics({ locateFile: () => havokWasmUrl })
    })
}

async function buildScene(engine: Engine, canvas: HTMLCanvasElement, events: DominoEvents): Promise<DominoHandle> {
  const havokReady = initHavok()
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2))

  const scene = new Scene(engine)
  // Trong suốt: trời chuyển màu là nền CSS phía sau canvas.
  scene.clearColor = new Color4(0, 0, 0, 0)
  scene.skipPointerMovePicking = true

  scene.environmentTexture = CubeTexture.CreateFromPrefilteredData(`${SKY}/sky.env`, scene)
  scene.environmentIntensity = 0.6
  const ip = scene.imageProcessingConfiguration
  ip.toneMappingEnabled = true
  ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES
  ip.exposure = 1.15
  ip.contrast = 1.05

  const camera = new FreeCamera('cam', new Vector3(0, 12, -10), scene)
  camera.minZ = 0.1
  camera.maxZ = 400
  camera.fov = 0.75
  camera.inputs.clear()

  const sun = new DirectionalLight('sun', new Vector3(0.4, -0.85, 0.35), scene)
  sun.position = new Vector3(-12, 26, -10)
  sun.intensity = 2.2
  sun.shadowMinZ = 1
  sun.shadowMaxZ = 60
  const fill = new HemisphericLight('fill', new Vector3(0, 1, -0.3), scene)
  fill.intensity = 0.55
  fill.groundColor = new Color3(0.6, 0.75, 0.55)
  const shadows = new ShadowGenerator(1024, sun)
  shadows.usePercentageCloserFiltering = true
  shadows.bias = 0.004
  shadows.setDarkness(0.45)

  // ---------- Vật liệu ----------
  const pbr = (name: string, hex: string, rough = 0.8) => {
    const m = new PBRMaterial(name, scene)
    m.albedoColor = Color3.FromHexString(hex).toLinearSpace()
    m.metallic = 0
    m.roughness = rough
    return m
  }
  const flat = (name: string, hex: string, glow = 0.25) => {
    const m = new StandardMaterial(name, scene)
    const c = Color3.FromHexString(hex)
    m.diffuseColor = c
    m.emissiveColor = c.scale(glow)
    m.specularColor = Color3.Black()
    return m
  }

  // ---------- Cảnh: cỏ, thảm cỏ tròn, đồi, cây, mây ----------
  const ground = CreateGround('ground', { width: 300, height: 300 }, scene)
  ground.material = pbr('grass', '#6cc95a', 0.95)
  ground.receiveShadows = true
  ground.isPickable = false

  const rug = CreateDisc('rug', { radius: FIELD_R + 0.4, tessellation: 72 }, scene)
  rug.rotation.x = Math.PI / 2
  rug.position.y = 0.006
  rug.material = pbr('rug', '#9be37c', 0.95)
  rug.receiveShadows = true
  rug.isPickable = false
  const rim = CreateTorus('rim', { diameter: (FIELD_R + 0.4) * 2, thickness: 0.28, tessellation: 72 }, scene)
  rim.position.y = 0.02
  rim.scaling.y = 0.35
  rim.material = pbr('rim', '#fff1c1', 0.6)
  rim.receiveShadows = true
  rim.isPickable = false

  // Đồi tròn màu phẳng ở xa.
  const hillMats = [pbr('hill1', '#57b947', 0.95), pbr('hill2', '#7fd35f', 0.95), pbr('hill3', '#46a83f', 0.95)]
  ;[
    [-34, 46, 18, 0],
    [-6, 58, 24, 1],
    [26, 50, 20, 2],
    [52, 30, 16, 1],
    [-56, 20, 16, 2],
    [44, 62, 20, 0],
  ].forEach(([x, z, r, k], i) => {
    const h = CreateSphere(`hill${i}`, { diameter: r * 2, segments: 16 }, scene)
    h.scaling.y = 0.42
    h.position.set(x, -r * 0.08, z)
    h.material = hillMats[k]
    h.isPickable = false
  })

  // Cây tròn: thân nâu, tán xanh hai quả cầu. Dùng chung hình (instance).
  const trunk = CreateCylinder('trunk', { height: 1.6, diameterTop: 0.35, diameterBottom: 0.5, tessellation: 10 }, scene)
  trunk.material = pbr('trunk', '#a8714a')
  trunk.position.y = 0.8
  const crown = CreateSphere('crown', { diameter: 2.2, segments: 14 }, scene)
  crown.material = pbr('crown', '#3fae4c', 0.9)
  crown.position.y = 2.3
  const crown2 = CreateSphere('crown2', { diameter: 1.5, segments: 12 }, scene)
  crown2.material = pbr('crown2', '#5fca5a', 0.9)
  crown2.position.set(0.5, 3.1, -0.3)
  const tree = Mesh.MergeMeshes([trunk, crown, crown2], true, true, undefined, false, true)!
  tree.isPickable = false
  tree.setEnabled(false)
  const treeSpots: [number, number, number][] = [
    [-7.6, 4, 1.1],
    [-8.4, -1.5, 0.9],
    [7.8, 4.6, 1.2],
    [8.6, -0.8, 0.85],
    [-5, 9, 1.3],
    [5.4, 9.6, 1],
    [0, 12, 1.4],
    [-11, 9, 1.2],
    [11, 8, 1.1],
  ]
  treeSpots.forEach(([x, z, s], i) => {
    const t = tree.createInstance(`tree${i}`)
    t.position.set(x, 0, z)
    t.scaling.setAll(s)
    t.rotation.y = i * 1.7
    shadows.addShadowCaster(t)
  })

  // Hoa nhỏ quanh thảm.
  const flower = CreateSphere('flower', { diameter: 0.22, segments: 6 }, scene)
  flower.material = flat('flower', '#ffffff', 0.4)
  flower.isPickable = false
  flower.setEnabled(false)
  const flowerPink = flower.clone('flowerPink')
  flowerPink.material = flat('flowerPink', '#ff9ec4', 0.4)
  for (let i = 0; i < 46; i++) {
    const a = i * 2.399
    const r = FIELD_R + 1.2 + ((i * 37) % 50) / 10
    const f = (i % 3 ? flower : flowerPink).createInstance(`fl${i}`)
    f.position.set(Math.cos(a) * r, 0.08, Math.sin(a) * r)
  }

  // Mây tròn trôi chậm.
  const cloudBase = Mesh.MergeMeshes(
    [
      [0, 0, 1.6],
      [1.7, 0.5, 2],
      [3.6, 0, 1.4],
      [-1.5, -0.1, 1.2],
      [1, -0.3, 1.4],
    ].map(([x, y, r], i) => {
      const m = CreateSphere(`cl${i}`, { diameter: r * 2, segments: 12 }, scene)
      m.position.set(x, y, 0)
      return m
    }),
    true,
  )!
  cloudBase.material = flat('cloud', '#ffffff', 0.8)
  cloudBase.isPickable = false
  cloudBase.setEnabled(false)
  const clouds = [
    [-30, 26, 70],
    [10, 32, 80],
    [40, 24, 66],
    [-60, 30, 50],
  ].map(([x, y, z], i) => {
    const c = cloudBase.createInstance(`cloud${i}`)
    c.position.set(x, y, z)
    c.scaling.set(2, 1.4, 1.4)
    return c
  })

  // ---------- Quân domino: thân bo tròn (mỗi màu một bản gốc), mặt cười (mỗi nét mặt một bản gốc) ----------
  // Bản gốc thân quân theo màu và cỡ (quân to dần ở màn domino khổng lồ), tạo khi cần.
  // Bộ domino đang dùng (cửa hàng). Vật liệu, bản gốc thân quân, hoa văn tạo khi cần cho từng bộ.
  let skin: SkinId = 'candy'
  let sound: ClackSound = 'piano'
  const dominoMats = new Map<string, PBRMaterial>()
  const matFor = (color: number) => {
    const key = `${skin}|${color}`
    let mat = dominoMats.get(key)
    if (!mat) {
      const palette = SKINS.find((k) => k.id === skin)?.palette ?? PALETTE
      mat = pbr(`dominoMat${key}`, palette[color % palette.length], 0.35)
      mat.clearCoat.isEnabled = true
      mat.clearCoat.intensity = 0.6
      mat.backFaceCulling = false
      dominoMats.set(key, mat)
    }
    return mat
  }
  const patternSrcs = new Map<SkinId, Mesh>()
  const patternFor = () => {
    let m = patternSrcs.get(skin)
    if (!m) {
      m = CreatePlane(`pattern-${skin}`, { width: W - 0.02, height: H - 0.02 }, scene)
      const mat = new StandardMaterial(`patternMat-${skin}`, scene)
      mat.diffuseTexture = patternTexture(scene, skin)
      mat.useAlphaFromDiffuseTexture = true
      mat.emissiveColor = new Color3(0.4, 0.4, 0.4)
      mat.specularColor = Color3.Black()
      m.material = mat
      m.isPickable = false
      m.setEnabled(false)
      patternSrcs.set(skin, m)
    }
    return m
  }
  const bodySrcs = new Map<string, Mesh>()
  const bodyFor = (color: number, scale: number) => {
    const key = `${skin}|${color}|${scale}`
    let m = bodySrcs.get(key)
    if (!m) {
      m = roundedBox(`domino${key}`, W * scale, H * scale, D * scale, 0.07 * scale, scene)
      m.material = matFor(color)
      m.isPickable = true
      m.setEnabled(false)
      shadows.addShadowCaster(m)
      m.receiveShadows = true
      bodySrcs.set(key, m)
    }
    return m
  }
  const faceSrc = Object.fromEntries(
    EXPRS.map((expr) => {
      const m = CreatePlane(`face-${expr}`, { size: 0.46 }, scene)
      const mat = new StandardMaterial(`faceMat-${expr}`, scene)
      mat.diffuseTexture = faceTexture(scene, expr)
      mat.useAlphaFromDiffuseTexture = true
      mat.emissiveColor = new Color3(0.35, 0.35, 0.35)
      mat.specularColor = Color3.Black()
      m.material = mat
      m.isPickable = false
      m.setEnabled(false)
      return [expr, m]
    }),
  ) as Record<Expr, Mesh>

  // Mũi tên vàng nhấp nhô chỉ quân cần chạm để đẩy: hình phẳng luôn quay về phía camera, viền trắng cho dễ thấy.
  const arrowTex = new DynamicTexture('arrowTex', { width: 128, height: 160 }, scene, true)
  arrowTex.hasAlpha = true
  {
    const c = arrowTex.getContext() as CanvasRenderingContext2D
    c.clearRect(0, 0, 128, 160)
    c.beginPath()
    c.moveTo(64, 150)
    c.lineTo(118, 84)
    c.lineTo(84, 84)
    c.lineTo(84, 12)
    c.lineTo(44, 12)
    c.lineTo(44, 84)
    c.lineTo(10, 84)
    c.closePath()
    c.lineJoin = 'round'
    c.lineWidth = 14
    c.strokeStyle = '#ffffff'
    c.stroke()
    c.fillStyle = '#ffb300'
    c.fill()
    arrowTex.update()
  }
  const arrow = CreatePlane('arrow', { width: 0.64, height: 0.8 }, scene)
  const arrowMat = new StandardMaterial('arrowMat', scene)
  arrowMat.diffuseTexture = arrowTex
  arrowMat.emissiveTexture = arrowTex
  arrowMat.useAlphaFromDiffuseTexture = true
  arrowMat.disableLighting = true
  arrowMat.backFaceCulling = false
  arrow.material = arrowMat
  arrow.billboardMode = Mesh.BILLBOARDMODE_ALL
  arrow.isPickable = false
  arrow.setEnabled(false)

  // Chỗ trống trong màn: quân domino trắng mờ nhấp nháy, bé chạm (hoặc kéo ngón tay qua) để lấp.
  const ghostMat = new StandardMaterial('ghostMat', scene)
  ghostMat.diffuseColor = new Color3(1, 1, 1)
  ghostMat.emissiveColor = new Color3(0.8, 0.9, 1)
  ghostMat.specularColor = Color3.Black()
  ghostMat.alpha = 0.6
  ghostMat.backFaceCulling = false
  const ghostSrcs = new Map<number, Mesh>()
  const ghostFor = (scale: number) => {
    let m = ghostSrcs.get(scale)
    if (!m) {
      m = roundedBox(`ghost${scale}`, W * scale, H * scale, D * scale, 0.07 * scale, scene)
      m.material = ghostMat
      m.isPickable = false
      m.setEnabled(false)
      ghostSrcs.set(scale, m)
    }
    return m
  }

  // Đích của màn: nút đỏ trên thảm (quân cuối hay quả bóng đè lên), sau nút là cổng gỗ treo chuông, hoặc hộp quà.
  // Tới đích thì chuông rung (hộp quà bật nắp), nút lún xuống.
  const padBaseMat = pbr('padBase', '#fff1c1', 0.6)
  const padBtnMat = pbr('padBtn', '#ff4d5e', 0.35)
  const archMat = pbr('arch', '#c98a5a', 0.7)
  const bellMat = pbr('bellMat', '#ffc83d', 0.3)
  bellMat.metallic = 0.4
  const clapperMat = pbr('clapper', '#b87a1f', 0.4)
  const giftMat = pbr('gift', '#ff7eb6', 0.5)
  const ribbonMat = pbr('ribbon', '#ffd23f', 0.4)
  const bellShape = [
    [0, 0],
    [0.08, 0],
    [0.14, -0.06],
    [0.19, -0.22],
    [0.23, -0.4],
    [0.32, -0.52],
    [0.3, -0.56],
    [0, -0.56],
  ].map(([r, y]) => new Vector3(r, y, 0))
  type Goal = { def: LevelGoal; root: TransformNode; at: Vector3; hit: boolean; t: number; anim: (t: number) => void; reset: () => void }
  const makeGoal = (def: LevelGoal, x: number, z: number, yaw: number): Goal => {
    const root = new TransformNode('goal', scene)
    root.position.set(x, 0, z)
    root.rotation.y = yaw
    const meshes: Mesh[] = []
    const add = (m: Mesh, parent: TransformNode = root) => {
      m.parent = parent
      m.isPickable = false
      m.receiveShadows = true
      shadows.addShadowCaster(m)
      meshes.push(m)
      return m
    }
    const padBase = add(CreateCylinder('padBase', { height: 0.08, diameter: 0.9, tessellation: 32 }, scene))
    padBase.material = padBaseMat
    padBase.position.y = 0.04
    const padBtn = add(CreateCylinder('padBtn', { height: 0.14, diameter: 0.62, tessellation: 32 }, scene))
    padBtn.material = padBtnMat
    padBtn.position.y = 0.12
    let anim: (t: number) => void
    let reset: () => void
    if (def.look === 'gift') {
      const box = add(CreateBox('giftBox', { width: 0.9, height: 0.75, depth: 0.9 }, scene))
      box.material = giftMat
      box.position.set(0, 0.375, 1)
      const band1 = add(CreateBox('band1', { width: 0.94, height: 0.77, depth: 0.16 }, scene))
      band1.material = ribbonMat
      band1.position.set(0, 0.375, 1)
      const band2 = add(CreateBox('band2', { width: 0.16, height: 0.77, depth: 0.94 }, scene))
      band2.material = ribbonMat
      band2.position.set(0, 0.375, 1)
      const lid = new TransformNode('lid', scene)
      lid.parent = root
      lid.position.set(0, 0.8, 1)
      const lidBox = add(CreateBox('lidBox', { width: 1, height: 0.18, depth: 1 }, scene), lid)
      lidBox.material = giftMat
      const bow = add(CreateTorus('bow', { diameter: 0.32, thickness: 0.1, tessellation: 20 }, scene), lid)
      bow.material = ribbonMat
      bow.rotation.x = Math.PI / 2
      bow.position.y = 0.2
      anim = (t) => {
        // Nắp bật lên, xoay, rồi rơi lệch sang bên.
        const up = Math.min(1, t / 0.35)
        lid.position.y = 0.8 + Math.sin(up * Math.PI * 0.5) * 1.1 - Math.max(0, t - 0.6) * 0.9
        lid.position.y = Math.max(0.12, lid.position.y)
        lid.position.x = Math.min(1.1, t * 1.4)
        lid.rotation.z = -Math.min(1.4, t * 2.2)
        padBtn.scaling.y = 0.35
      }
      reset = () => {
        lid.position.set(0, 0.8, 1)
        lid.rotation.z = 0
        padBtn.scaling.y = 1
      }
    } else {
      const posts = [-0.75, 0.75].map((px, i) => {
        const m = add(CreateCylinder(`post${i}`, { height: 2.3, diameter: 0.16, tessellation: 12 }, scene))
        m.material = archMat
        m.position.set(px, 1.15, 0.7)
        return m
      })
      void posts
      const beam = add(CreateCylinder('beam', { height: 1.75, diameter: 0.16, tessellation: 12 }, scene))
      beam.material = archMat
      beam.rotation.z = Math.PI / 2
      beam.position.set(0, 2.3, 0.7)
      const pivot = new TransformNode('bellPivot', scene)
      pivot.parent = root
      pivot.position.set(0, 2.25, 0.7)
      const bell = add(CreateLathe('bell', { shape: bellShape, tessellation: 32, sideOrientation: Mesh.DOUBLESIDE }, scene), pivot)
      bell.material = bellMat
      const clapper = add(CreateSphere('clapper', { diameter: 0.13, segments: 10 }, scene), pivot)
      clapper.material = clapperMat
      clapper.position.y = -0.56
      anim = (t) => {
        pivot.rotation.x = Math.sin(t * 14) * 0.6 * Math.exp(-t * 1.2)
        padBtn.scaling.y = 0.35
      }
      reset = () => {
        pivot.rotation.x = 0
        padBtn.scaling.y = 1
      }
    }
    return { def, root, at: new Vector3(x, 0, z), hit: false, t: 0, anim, reset }
  }

  // Hạt kẹo màu bay lên khi quân đổ.
  const sparkSrc = PALETTE.map((hex, i) => {
    const m = CreateSphere(`spark${i}`, { diameter: 0.14, segments: 6 }, scene)
    m.material = flat(`sparkMat${i}`, hex, 0.7)
    m.isPickable = false
    m.setEnabled(false)
    return m
  })
  type Spark = { mesh: InstancedMesh; v: Vector3; life: number; max: number }
  const sparks: Spark[] = []
  const burst = (at: Vector3, n: number, power: number) => {
    for (let i = 0; i < n; i++) {
      if (sparks.length > 120) sparks.shift()?.mesh.dispose()
      const mesh = sparkSrc[(Math.random() * sparkSrc.length) | 0].createInstance('spark')
      mesh.position.copyFrom(at)
      const a = Math.random() * Math.PI * 2
      const s = (0.6 + Math.random()) * power
      const max = 0.7 + Math.random() * 0.5
      sparks.push({ mesh, v: new Vector3(Math.cos(a) * s, (2.5 + Math.random() * 2) * power, Math.sin(a) * s), life: max, max })
    }
  }

  // ---------- Vật lý ----------
  events.onStage?.('physics')
  const havok = await havokReady
  events.onStage?.('scene')
  scene.enablePhysics(GRAVITY, new HavokPlugin(true, havok))
  // Bước vật lý cố định 1/60 giây (chạy nhiều bước trong một khung hình nếu máy chậm): cùng một màn thì quả bóng,
  // tấm bập bênh chạy giống nhau trên mọi máy, không phụ thuộc số khung hình mỗi giây.
  scene.getPhysicsEngine()?.setSubTimeStep(1000 / 60)
  const floor = CreateGround('floor', { width: 80, height: 80 }, scene)
  floor.isVisible = false
  floor.isPickable = false
  new PhysicsAggregate(floor, PhysicsShapeType.BOX, { mass: 0, friction: 0.7, restitution: 0.05 }, scene)

  // ---------- Domino ----------
  let dominoes: Domino[] = []
  let colorCounter = 0
  const tmpV = new Vector3()

  const setExpr = (d: Domino, expr: Expr) => {
    if (d.expr === expr) return
    d.expr = expr
    d.faces.forEach((f) => f.dispose())
    d.faces = makeFaces(d.body, expr, d.scale)
  }
  const makeFaces = (body: InstancedMesh, expr: Expr, scale: number) =>
    [1, -1].map((side) => {
      const f = faceSrc[expr].createInstance('face')
      f.parent = body
      f.scaling.setAll(scale)
      f.position.set(0, 0.12 * scale, side * ((D / 2) * scale + 0.004))
      // Mặt phẳng mặc định quay về -z: mặt phía +z xoay nửa vòng.
      f.rotation.y = side > 0 ? Math.PI : 0
      return f
    })

  const makeBody = (d: Domino) => {
    d.body.position.set(d.x, d.lift + (H / 2) * d.scale + 0.002, d.z)
    d.body.rotationQuaternion = Quaternion.FromEulerAngles(0, d.yaw, 0)
    return new PhysicsAggregate(
      d.body,
      PhysicsShapeType.BOX,
      { mass: d.scale ** 3, friction: 0.45, restitution: 0.02, extents: new Vector3(W, H, D).scale(d.scale) },
      scene,
    )
  }

  /** Thêm một quân đang vẽ dở: đứng trên thảm, chưa có vật lý (finalize() gắn sau khi bé nhấc tay). */
  type Place = { chain?: number; slot?: number; lift?: number; scale?: number; sound?: boolean }
  const addDomino = (x: number, z: number, dir: Vector3, step: number, opt: Place = {}): Domino => {
    const { chain = -1, slot = -1, lift = 0, scale = 1, sound = true } = opt
    // Trong màn: màu theo thứ tự trên dãy (lấp chỗ trống vẫn đúng màu cầu vồng).
    const color = slot >= 0 ? (slot + chain * 2) % PALETTE.length : colorCounter++ % PALETTE.length
    const yaw = Math.atan2(dir.x, dir.z)
    const body = bodyFor(color, scale).createInstance(`d${colorCounter}`)
    body.isPickable = true
    body.position.set(x, lift + (H / 2) * scale + 0.002, z)
    body.rotationQuaternion = Quaternion.FromEulerAngles(0, yaw, 0)
    body.scaling.setAll(0.2)
    const now = performance.now()
    const d: Domino = {
      body,
      agg: null,
      grow: 0,
      faces: makeFaces(body, 'smile', scale),
      expr: 'smile',
      color,
      x,
      z,
      yaw,
      dir: dir.clone(),
      chain,
      slot,
      lift,
      scale,
      fallen: false,
      surprisedUntil: 0,
      blinkAt: now + 1500 + Math.random() * 4000,
      blinkUntil: 0,
    }
    body.metadata = { domino: d }
    // Hoa văn của bộ domino trên hai mặt rộng (nằm sau mặt cười).
    for (const side of [1, -1]) {
      const pm = patternFor().createInstance('pattern')
      pm.parent = body
      pm.scaling.setAll(scale)
      pm.position.set(0, 0, side * ((D / 2) * scale + 0.002))
      pm.rotation.y = side > 0 ? Math.PI : 0
    }
    dominoes.push(d)
    if (sound) sfxPlace(step)
    events.onCount(dominoes.length)
    return d
  }

  const turnTo = (d: Domino, dir: Vector3) => {
    d.yaw = Math.atan2(dir.x, dir.z)
    d.dir.set(Math.sin(d.yaw), 0, Math.cos(d.yaw))
    d.body.rotationQuaternion = Quaternion.FromEulerAngles(0, d.yaw, 0)
  }

  /** Bé nhấc tay: gắn thân vật lý cho các quân vừa vẽ. */
  const finalize = (list: Domino[]) => {
    for (const d of list) {
      if (d.agg || !dominoes.includes(d)) continue
      d.grow = 1
      d.body.scaling.setAll(1)
      d.agg = makeBody(d)
    }
  }

  const canPlace = (x: number, z: number) => {
    if (dominoes.length >= MAX_DOMINOES) return false
    if (Math.hypot(x, z) > FIELD_R - 0.35) return false
    for (const d of dominoes) if (Math.hypot(d.x - x, d.z - z) < MIN_GAP) return false
    return true
  }

  // ---------- Trạng thái ----------
  // build: đang xếp (vẽ, đẩy được); run: chuỗi đang đổ; done: đã nằm yên, chờ trò gọi rebuild() hoặc clear().
  let phase: 'build' | 'run' | 'done' = 'build'
  let enabled = true
  let chain = 0
  let lastFall = 0
  let runStart = 0
  let hint: Domino | null = null
  // Quân bé đẩy ở lượt trước: dựng lại thì mũi tên chỉ lại quân này.
  let lastPushed: Domino | null = null
  const focus = new Vector3(0, 0, 0)
  let lastFallen: Domino | null = null
  let insets = { top: 0, bottom: 0 }
  let mode: DominoMode['kind'] = 'idle'
  // Màn đang chơi: chỗ của từng quân, chỗ trống còn lại, thứ tự quân cuối, đã tới đích chưa.
  type Ghost = { mesh: InstancedMesh; chain: number; slot: number; at: Slot }
  let ghosts: Ghost[] = []
  let goals: Goal[] = []
  // Quân cuối của từng dãy (đích kiểu "domino").
  let chainEnds: number[] = []
  // Đồ vật của màn: bóng (theo thứ tự trong props), và những thứ cần dọn hay đặt lại.
  type Ball = { mesh: Mesh; agg: PhysicsAggregate; home: Vector3; r: number }
  let balls: (Ball | null)[] = []
  let propCleanup: (() => void)[] = []
  let propReset: (() => void)[] = []
  let propBodies: PhysicsBody[] = []

  const push = (d: Domino) => {
    phase = 'run'
    chain = 0
    lastFall = performance.now()
    runStart = lastFall
    hint = null
    lastPushed = d
    focus.set(d.x, 0, d.z)
    const top = d.body.position.add(new Vector3(0, H * 0.45 * d.scale, 0))
    d.agg?.body.applyImpulse(d.dir.scale(PUSH * d.scale ** 3), top)
    events.onRunStart()
  }

  // ---------- Chạm và kéo ----------
  const groundPoint = (clientX: number, clientY: number): Vector3 | null => {
    const rect = canvas.getBoundingClientRect()
    const ray = scene.createPickingRay(clientX - rect.left, clientY - rect.top, Matrix.Identity(), camera)
    if (ray.direction.y > -1e-4) return null
    const t = -ray.origin.y / ray.direction.y
    return ray.origin.add(ray.direction.scale(t))
  }
  const pickDomino = (clientX: number, clientY: number): Domino | null => {
    const rect = canvas.getBoundingClientRect()
    const x = clientX - rect.left
    const y = clientY - rect.top
    const hit = scene.pick(x, y, (m) => !!m.metadata?.domino)
    const picked = hit?.pickedMesh?.metadata?.domino as Domino | undefined
    if (picked && !picked.fallen) return picked
    // Ngón tay bé to, quân domino nhỏ: chạm gần quân nào nhất (trên màn hình) thì lấy quân đó.
    const level = engine.getHardwareScalingLevel()
    const vp = camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight())
    const tm = scene.getTransformMatrix()
    let best: Domino | null = null
    let bestD = GRAB_PX
    for (const d of dominoes) {
      if (d.fallen) continue
      for (const hy of [0.2, 0.5, 0.85]) {
        const sp = Vector3.Project(new Vector3(d.x, H * hy, d.z), Matrix.IdentityReadOnly, tm, vp)
        const dist = Math.hypot(sp.x * level - x, sp.y * level - y)
        if (dist < bestD) {
          bestD = dist
          best = d
        }
      }
    }
    return best
  }

  /** Khoảng cách từ điểm (px, pz) tới đoạn thẳng (ax, az) – (bx, bz). */
  const segDist = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
    const dx = bx - ax
    const dz = bz - az
    const len2 = dx * dx + dz * dz
    const u = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2)) : 0
    return Math.hypot(px - (ax + dx * u), pz - (az + dz * u))
  }

  /** Lấp chỗ trống: quân mới mọc lên đúng chỗ, có vật lý luôn. */
  const fillGhost = (g: Ghost) => {
    ghosts = ghosts.filter((o) => o !== g)
    g.mesh.dispose()
    const d = addDomino(g.at.x, g.at.z, new Vector3(Math.sin(g.at.yaw), 0, Math.cos(g.at.yaw)), g.slot, {
      chain: g.chain,
      slot: g.slot,
      lift: g.at.lift,
      scale: g.at.scale,
    })
    finalize([d])
    d.grow = 0
  }
  /** Chỗ trống gần chỗ chạm nhất: trên mặt đất (cách không quá 0,5) hoặc trên màn hình (cách không quá GRAB_PX). */
  const ghostAt = (clientX: number, clientY: number): Ghost | null => {
    const p = groundPoint(clientX, clientY)
    if (p) {
      for (const g of ghosts) if (Math.hypot(g.at.x - p.x, g.at.z - p.z) < 0.5) return g
    }
    const rect = canvas.getBoundingClientRect()
    const level = engine.getHardwareScalingLevel()
    const vp = camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight())
    const tm = scene.getTransformMatrix()
    let best: Ghost | null = null
    let bestD = GRAB_PX
    for (const g of ghosts) {
      const sp = Vector3.Project(new Vector3(g.at.x, g.at.lift + H * 0.5 * g.at.scale, g.at.z), Matrix.IdentityReadOnly, tm, vp)
      const dist = Math.hypot(sp.x * level - (clientX - rect.left), sp.y * level - (clientY - rect.top))
      if (dist < bestD) {
        bestD = dist
        best = g
      }
    }
    return best
  }

  type Stroke = {
    id: number
    sx: number
    sy: number
    tap: Domino | null
    start: Vector3 | null
    /** Chỗ quân cuối cùng trên nét vẽ (kể cả chỗ bỏ trống vì trùng quân khác), để đo khoảng cách quân tiếp theo. */
    last: { x: number; z: number } | null
    /** Quân vừa đặt trên nét vẽ (chưa có vật lý), để xoay theo đường cong khi có quân sau. */
    prev: Domino | null
    prevIn: Vector3 | null
    pending: Domino[]
    step: number
    first: Domino | null
  }
  let stroke: Stroke | null = null

  const place = (s: Stroke, x: number, z: number, dir: Vector3) => {
    if (!canPlace(x, z)) {
      s.prev = null
      s.last = { x, z }
      return
    }
    // Quân trước quay theo hướng giữa đoạn vào và đoạn ra (đường phân giác), để chuỗi đổ êm qua chỗ cong.
    if (s.prev) turnTo(s.prev, s.prevIn ? s.prevIn.add(dir) : dir)
    const d = addDomino(x, z, dir, s.step++)
    s.pending.push(d)
    s.first ??= d
    s.prev = d
    s.prevIn = s.last ? dir.clone() : null
    s.last = { x, z }
  }

  // Quân mới đặt cách quân trước đúng SPACING, theo hướng tới chỗ ngón tay đang chạm.
  const feed = (s: Stroke, p: Vector3) => {
    if (!s.last) {
      if (!s.start || Math.hypot(p.x - s.start.x, p.z - s.start.z) < SPACING * 0.5) return
      place(s, s.start.x, s.start.z, new Vector3(p.x - s.start.x, 0, p.z - s.start.z).normalize())
      if (!s.last) s.last = { x: s.start.x, z: s.start.z }
    }
    for (let guard = 0; guard < 40; guard++) {
      const last: { x: number; z: number } = s.last!
      const dx = p.x - last.x
      const dz = p.z - last.z
      const len = Math.hypot(dx, dz)
      if (len < SPACING) break
      const dir = new Vector3(dx / len, 0, dz / len)
      // Chỗ không đặt được (trùng quân khác, ra ngoài thảm) thì bỏ qua nhưng vẫn đi tiếp theo nét vẽ.
      place(s, last.x + dir.x * SPACING, last.z + dir.z * SPACING, dir)
    }
  }

  const onDown = (e: PointerEvent) => {
    if (stroke || !enabled || phase !== 'build' || !e.isPrimary || mode === 'idle') return
    canvas.setPointerCapture(e.pointerId)
    if (mode === 'level') {
      const g = ghostAt(e.clientX, e.clientY)
      if (g) fillGhost(g)
    }
    const tap = pickDomino(e.clientX, e.clientY)
    const p = groundPoint(e.clientX, e.clientY)
    const start = p && Math.hypot(p.x, p.z) <= FIELD_R ? p : null
    stroke = { id: e.pointerId, sx: e.clientX, sy: e.clientY, tap, start, last: null, prev: null, prevIn: null, pending: [], step: 0, first: null }
  }
  const onMove = (e: PointerEvent) => {
    const s = stroke
    if (!s || s.id !== e.pointerId) return
    // Trong màn không vẽ tự do: kéo ngón tay qua chỗ trống nào thì lấp chỗ đó.
    if (mode === 'level') {
      if (Math.hypot(e.clientX - s.sx, e.clientY - s.sy) >= TAP_PX) s.tap = null
      const p = groundPoint(e.clientX, e.clientY)
      if (!p) return
      // Ngón tay kéo nhanh thì hai lần chạm cách xa nhau: xét cả đoạn giữa hai lần chạm.
      const a = s.start ?? p
      for (const g of [...ghosts]) if (segDist(g.at.x, g.at.z, a.x, a.z, p.x, p.z) < 0.45) fillGhost(g)
      s.start = p
      return
    }
    if (s.tap) {
      if (Math.hypot(e.clientX - s.sx, e.clientY - s.sy) < TAP_PX) return
      // Kéo từ một quân có sẵn: nét vẽ nối tiếp quân đó.
      s.last = { x: s.tap.x, z: s.tap.z }
      s.tap = null
    }
    const p = groundPoint(e.clientX, e.clientY)
    if (!p) return
    // Bắt đầu kéo ngoài thảm: nét vẽ tính từ chỗ ngón tay vào tới thảm.
    if (!s.start && !s.last) {
      if (Math.hypot(p.x, p.z) > FIELD_R - 0.35) return
      s.start = p
    }
    if (s.step === 0) events.onDrawing?.(true)
    feed(s, p)
  }
  const onUp = (e: PointerEvent) => {
    const s = stroke
    if (!s || s.id !== e.pointerId) return
    stroke = null
    events.onDrawing?.(false)
    finalize(s.pending)
    if (s.tap && !s.tap.fallen && enabled && phase === 'build') {
      push(s.tap)
      return
    }
    if (s.first) hint = s.first
  }
  const onCancel = (e: PointerEvent) => {
    if (stroke?.id !== e.pointerId) return
    finalize(stroke.pending)
    stroke = null
    events.onDrawing?.(false)
  }
  // Bàn phím: Space hoặc Enter đẩy quân mũi tên đang chỉ (trong màn: khi đã lấp đủ chỗ trống).
  const onKey = (e: KeyboardEvent) => {
    if ((e.key !== ' ' && e.key !== 'Enter') || !enabled || phase !== 'build' || stroke) return
    const target =
      mode === 'level' ? (ghosts.length ? null : dominoes.find((d) => d.chain === 0 && d.slot === 0)) : mode === 'free' ? hint : null
    if (!target || target.fallen) return
    e.preventDefault()
    push(target)
  }
  window.addEventListener('keydown', onKey)
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onCancel)

  // ---------- Camera ----------
  // Nhìn xiên xuống thảm cỏ từ phía trước. Lúc đổ thì lại gần và bay theo chỗ đang đổ.
  const PITCH = 0.72
  const camTarget = new Vector3(0, 0, 0)
  let camDist = 20
  const homeView = () => {
    const w = engine.getRenderWidth()
    const h = engine.getRenderHeight()
    const level = engine.getHardwareScalingLevel()
    const cssH = h * level
    const tanV = Math.tan(camera.fov / 2)
    const tanH = tanV * (w / h)
    const frac = Math.max(0.4, (cssH - insets.top - insets.bottom) / cssH)
    const R = FIELD_R + 0.8
    const dist = Math.max(R / tanH, (R * Math.sin(PITCH) + 1.2) / (tanV * frac)) * 1.02
    // Dời tâm nhìn để thảm nằm giữa phần không bị thẻ kính che.
    const shift = ((insets.top - insets.bottom) / cssH) * dist * tanV
    return { target: new Vector3(0, 0, shift / Math.sin(PITCH)), dist }
  }
  {
    const v = homeView()
    camTarget.copyFrom(v.target)
    camDist = v.dist
  }
  const placeCamera = () => {
    camera.position.set(camTarget.x, camTarget.y + Math.sin(PITCH) * camDist, camTarget.z - Math.cos(PITCH) * camDist)
    camera.setTarget(camTarget)
  }
  placeCamera()

  const reachGoal = (g: Goal) => {
    g.hit = true
    g.t = 0
    tmpV.copyFrom(g.at)
    tmpV.y += 1.6
    burst(tmpV, 30, 1.4)
    events.onGoal?.()
  }

  // ---------- Mỗi khung hình ----------
  const lin = new Vector3()
  const ang = new Vector3()
  let t = 0
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.05, engine.getDeltaTime() / 1000)
    t += dt
    const now = performance.now()
    let moving = false

    for (const d of dominoes) {
      if (d.grow < 1) {
        // Mọc lên, nảy nhẹ (ease-out-back).
        d.grow = Math.min(1, d.grow + dt * 6)
        const u = d.grow - 1
        d.body.scaling.setAll(1 + 2.4 * u * u * u + 1.4 * u * u)
      }
      const q = d.body.rotationQuaternion!
      const upY = 1 - 2 * (q.x * q.x + q.z * q.z)
      const tilt = Math.acos(Math.max(-1, Math.min(1, upY)))
      if (phase === 'run' && !d.fallen && tilt > FALL_TILT) {
        d.fallen = true
        chain++
        lastFall = now
        lastFallen = d
        if (mode === 'level') {
          for (const g of goals) {
            if (!g.hit && g.def.kind === 'domino' && d.chain === g.def.chain && d.slot === chainEnds[g.def.chain]) reachGoal(g)
          }
        }
        sfxClack(chain - 1, sound)
        events.onFall(chain)
        tmpV.copyFrom(d.body.position)
        tmpV.y += 0.4
        burst(tmpV, 3, 1)
        // Quân đứng gần quân vừa đổ mở to mắt ngạc nhiên.
        for (const o of dominoes) {
          if (!o.fallen && Math.hypot(o.x - d.x, o.z - d.z) < SPACING * 1.8 * Math.max(d.scale, o.scale)) o.surprisedUntil = now + 1400
        }
        focus.x += (d.body.position.x - focus.x) * 0.5
        focus.z += (d.body.position.z - focus.z) * 0.5
      }
      let expr: Expr = 'smile'
      if (d.fallen && d.agg) {
        d.agg.body.getLinearVelocityToRef(lin)
        d.agg.body.getAngularVelocityToRef(ang)
        const still = lin.lengthSquared() < 0.04 && ang.lengthSquared() < 0.2
        if (!still) moving = true
        expr = tilt > 1.1 && still ? 'happy' : 'surprised'
      } else if (tilt > 0.12 || d.surprisedUntil > now) {
        expr = 'surprised'
      } else {
        if (now > d.blinkAt) {
          d.blinkUntil = now + 140
          d.blinkAt = now + 2500 + Math.random() * 4500
        }
        if (now < d.blinkUntil) expr = 'blink'
      }
      setExpr(d, expr)
    }

    if (phase === 'run') {
      // Bóng, tấm bập bênh còn chạy thì chưa hết lượt; bóng vào vùng nút đỏ thì tới đích.
      for (const b of propBodies) {
        b.getLinearVelocityToRef(lin)
        // Bóng lăn ra quá xa thảm thì thôi chờ.
        const far = b.transformNode.position.length() > FIELD_R + 4
        if (!far && lin.lengthSquared() > 0.05) {
          moving = true
          lastFall = Math.max(lastFall, now - QUIET_MS + 300)
        }
      }
      for (const g of goals) {
        if (g.def.kind !== 'ball') continue
        const b = balls[g.def.ball]
        if (g.hit) {
          // Bóng đã vào: trôi êm vào giữa nút đỏ.
          if (b && g.t < 1.2) {
            const p = b.mesh.position
            b.agg.body.setLinearVelocity(new Vector3((g.at.x - p.x) * 4, Math.min(0, (b.r + 0.16 - p.y) * 4), (g.at.z - p.z) * 4))
            b.agg.body.setAngularVelocity(Vector3.Zero())
          }
          continue
        }
        if (b && b.mesh.position.y < 1 && Math.hypot(b.mesh.position.x - g.at.x, b.mesh.position.z - g.at.z) < 0.6) {
          // Bóng vào nút đỏ: dừng lại ngay trên nút.
          b.agg.body.setLinearVelocity(Vector3.Zero())
          b.agg.body.setAngularVelocity(Vector3.Zero())
          reachGoal(g)
        }
      }
      const quiet = now - lastFall
      if ((quiet > QUIET_MS && !moving) || quiet > 6000 || now - runStart > 90000) {
        phase = 'done'
        events.onRunEnd(chain, dominoes.length, goals.length > 0 && goals.every((g) => g.hit))
      }
    }

    // Hạt kẹo.
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life -= dt
      if (s.life <= 0) {
        s.mesh.dispose()
        sparks.splice(i, 1)
        continue
      }
      s.v.y -= 9 * dt
      s.mesh.position.addInPlace(s.v.scale(dt))
      s.mesh.scaling.setAll(Math.min(1, (s.life / s.max) * 1.6))
    }

    // Mũi tên chỉ chỗ cần chạm: trong màn là chỗ trống đầu tiên còn lại, lấp đủ rồi thì quân đầu dãy đầu tiên.
    let hintAt: { x: number; z: number; top: number } | null = null
    if (phase === 'build' && enabled && mode !== 'idle') {
      if (mode === 'level') {
        const g = ghosts.reduce<Ghost | null>((a, o) => (!a || o.chain < a.chain || (o.chain === a.chain && o.slot < a.slot) ? o : a), null)
        const first = dominoes.find((d) => d.chain === 0 && d.slot === 0)
        if (g) hintAt = { x: g.at.x, z: g.at.z, top: g.at.lift + H * g.at.scale }
        else if (first && !first.fallen) hintAt = { x: first.x, z: first.z, top: first.lift + H * first.scale }
      } else if (!stroke && hint && !hint.fallen && dominoes.includes(hint)) {
        hintAt = { x: hint.body.position.x, z: hint.body.position.z, top: H }
      }
    }
    arrow.setEnabled(!!hintAt)
    if (hintAt) arrow.position.set(hintAt.x, hintAt.top + 0.6 + Math.abs(Math.sin(t * 4)) * 0.3, hintAt.z)

    // Chỗ trống nhấp nháy; đích đã tới thì chuông rung (hộp quà bật nắp).
    ghostMat.alpha = 0.55 + 0.2 * Math.sin(t * 5)
    for (const g of goals) {
      if (!g.hit || g.t > 5) continue
      g.t += dt
      g.anim(g.t)
    }

    // Mây trôi.
    clouds.forEach((c, i) => {
      c.position.x += dt * (0.5 + i * 0.15)
      if (c.position.x > 80) c.position.x = -80
    })

    // Camera: lúc đổ thì lại gần chỗ đang đổ; còn lại nhìn cả thảm.
    const home = homeView()
    const wantTarget = phase === 'run' ? focus : home.target
    const wantDist = phase === 'run' ? Math.min(home.dist, Math.max(8, home.dist * 0.55)) : home.dist
    const k = 1 - Math.exp(-dt * (phase === 'run' ? 2.4 : 1.6))
    Vector3.LerpToRef(camTarget, wantTarget, k, camTarget)
    camDist += (wantDist - camDist) * k
    placeCamera()
  })

  // Đợi shader sẵn sàng, nhưng không quá READY_TIMEOUT_MS.
  await Promise.race([scene.whenReadyAsync().catch(() => {}), new Promise((r) => window.setTimeout(r, READY_TIMEOUT_MS))])
  engine.runRenderLoop(() => scene.render())
  const onResize = () => engine.resize()
  window.addEventListener('resize', onResize)

  const removeAll = () => {
    dominoes.forEach((d) => {
      d.agg?.dispose()
      d.faces.forEach((f) => f.dispose())
      d.body.dispose()
    })
    dominoes = []
    ghosts.forEach((g) => g.mesh.dispose())
    ghosts = []
    goals.forEach((g) => g.root.dispose())
    goals = []
    propCleanup.forEach((f) => f())
    propCleanup = []
    propReset = []
    propBodies = []
    balls = []
    chainEnds = []
  }

  // ---------- Đồ vật của màn ----------
  const woodMat = pbr('wood', '#e9c58f', 0.75)
  const plankMat = pbr('plank', '#4aa8ff', 0.5)
  const ballMat = pbr('ball', '#ff9f43', 0.35)
  ballMat.clearCoat.isEnabled = true

  /** Khối gỗ tĩnh (bục, dốc, bậc thang) có vật lý. */
  const staticBox = (w: number, h: number, l: number, pos: Vector3, yaw: number, pitch = 0) => {
    const m = CreateBox('wood', { width: w, height: h, depth: l }, scene)
    m.material = woodMat
    m.position.copyFrom(pos)
    m.rotationQuaternion = Quaternion.FromEulerAngles(pitch, yaw, 0)
    m.receiveShadows = true
    m.isPickable = false
    shadows.addShadowCaster(m)
    const agg = new PhysicsAggregate(m, PhysicsShapeType.BOX, { mass: 0, friction: 0.6, restitution: 0.05 }, scene)
    propCleanup.push(() => {
      agg.dispose()
      m.dispose()
    })
  }

  const buildLevel = (level: DominoLevel) => {
    // Các dãy domino, chỗ trống, bục cao dưới quân.
    level.chains.forEach((c, ci) => {
      const slots = chainSlots(c)
      chainEnds[ci] = slots.length - 1
      slots.forEach((at, i) => {
        if (at.lift > 0) staticBox(W * at.scale + 0.5, at.lift, LEVEL_SPACING * at.scale + 0.02, new Vector3(at.x, at.lift / 2, at.z), at.yaw)
        if (c.gaps?.includes(i)) {
          const mesh = ghostFor(at.scale).createInstance(`ghost${ci}-${i}`)
          mesh.position.set(at.x, at.lift + (H / 2) * at.scale + 0.002, at.z)
          mesh.rotation.y = at.yaw
          ghosts.push({ mesh, chain: ci, slot: i, at })
          return
        }
        const d = addDomino(at.x, at.z, new Vector3(Math.sin(at.yaw), 0, Math.cos(at.yaw)), 0, {
          chain: ci,
          slot: i,
          lift: at.lift,
          scale: at.scale,
          sound: false,
        })
        finalize([d])
      })
    })

    // Đồ vật.
    for (const p of level.props ?? []) {
      if (p.kind === 'block') {
        staticBox(p.w, p.h, p.l, new Vector3(p.at[0], p.h / 2, p.at[1]), p.yaw)
        balls.push(null)
      } else if (p.kind === 'ramp') {
        const dx = p.to[0] - p.from[0]
        const dz = p.to[1] - p.from[1]
        const run = Math.hypot(dx, dz)
        const len = Math.hypot(run, p.h)
        const pitch = Math.atan2(p.h, run)
        const th = 0.12
        // Mặt trên của dốc đi từ độ cao h ở `from` xuống mặt đất ở `to`.
        const mid = new Vector3((p.from[0] + p.to[0]) / 2, p.h / 2 - (th / 2) * Math.cos(pitch), (p.from[1] + p.to[1]) / 2)
        staticBox(p.w, th, len, mid, Math.atan2(dx, dz), pitch)
        balls.push(null)
      } else if (p.kind === 'ball') {
        const mesh = CreateSphere('ball', { diameter: p.r * 2, segments: 20 }, scene)
        mesh.material = ballMat
        mesh.isPickable = false
        mesh.receiveShadows = true
        shadows.addShadowCaster(mesh)
        const home = new Vector3(p.at[0], (p.y ?? 0) + p.r + 0.01, p.at[1])
        mesh.position.copyFrom(home)
        const make = () => {
          const agg = new PhysicsAggregate(mesh, PhysicsShapeType.SPHERE, { mass: 0.25, friction: 0.5, restitution: 0.2 }, scene)
          agg.body.setLinearDamping(0.1)
          agg.body.setAngularDamping(0.3)
          return agg
        }
        const ball: Ball = { mesh, agg: make(), home, r: p.r }
        balls.push(ball)
        propBodies.push(ball.agg.body)
        propReset.push(() => {
          propBodies = propBodies.filter((b) => b !== ball.agg.body)
          ball.agg.dispose()
          mesh.position.copyFrom(home)
          mesh.rotationQuaternion = Quaternion.Identity()
          ball.agg = make()
          propBodies.push(ball.agg.body)
        })
        propCleanup.push(() => {
          ball.agg.dispose()
          mesh.dispose()
        })
      } else if (p.kind === 'seesaw') {
        // Trục tĩnh (khối tam giác) và tấm ván quay quanh trục; đầu trước có gờ nhỏ giữ quả bóng.
        const ph = 0.35
        const half = p.len / 2
        const tilt = Math.asin((ph - 0.04) / half)
        const fulcrum = CreateCylinder('fulcrum', { height: 0.6, diameter: ph * 2.2, tessellation: 3 }, scene)
        fulcrum.material = woodMat
        // Lăng trụ tam giác nằm ngang, trục theo bề ngang tấm ván.
        fulcrum.rotationQuaternion = Quaternion.FromEulerAngles(0, p.yaw, Math.PI / 2)
        fulcrum.position.set(p.at[0], ph * 0.55, p.at[1])
        fulcrum.isPickable = false
        fulcrum.receiveShadows = true
        shadows.addShadowCaster(fulcrum)
        const plank = new Mesh('plank', scene)
        const board = CreateBox('board', { width: 0.7, height: 0.1, depth: p.len }, scene)
        const lip = CreateBox('lip', { width: 0.7, height: 0.22, depth: 0.08 }, scene)
        lip.position.set(0, 0.1, half - 0.04)
        ;[board, lip].forEach((m) => {
          m.parent = plank
          m.material = plankMat
          m.isPickable = false
          m.receiveShadows = true
          shadows.addShadowCaster(m)
        })
        const pivotWorld = new Vector3(p.at[0], ph, p.at[1])
        const pose = () => {
          plank.position.copyFrom(pivotWorld)
          plank.rotationQuaternion = Quaternion.FromEulerAngles(tilt, p.yaw, 0)
        }
        pose()
        // Trục: vật tĩnh vô hình ngay tâm ván; ván gắn bản lề quanh trục ngang (vuông góc với hướng ván).
        const anchor = new TransformNode('anchor', scene)
        anchor.position.copyFrom(pivotWorld)
        let anchorBody: PhysicsBody
        let plankBody: PhysicsBody
        let shapes: PhysicsShapeContainer
        let hinge: HingeConstraint
        const make = () => {
          anchorBody = new PhysicsBody(anchor, PhysicsMotionType.STATIC, false, scene)
          anchorBody.shape = new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), new Vector3(0.05, 0.05, 0.05), scene)
          plankBody = new PhysicsBody(plank, PhysicsMotionType.DYNAMIC, false, scene)
          shapes = new PhysicsShapeContainer(scene)
          shapes.addChild(new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), new Vector3(0.7, 0.1, p.len), scene))
          shapes.addChild(new PhysicsShapeBox(new Vector3(0, 0.1, half - 0.04), Quaternion.Identity(), new Vector3(0.7, 0.22, 0.08), scene))
          shapes.material = { friction: 0.6, restitution: 0.05 }
          plankBody.shape = shapes
          plankBody.setMassProperties({ mass: 0.3 })
          // Trục bản lề: bề ngang tấm ván (trục x của ván; phía trục tĩnh không xoay nên tính theo hướng thế giới).
          const axisWorld = new Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw))
          hinge = new HingeConstraint(Vector3.Zero(), Vector3.Zero(), axisWorld, new Vector3(1, 0, 0), scene)
          anchorBody.addConstraint(plankBody, hinge)
          // Tắt va chạm giữa trục và ván (đặt sau khi gắn bản lề: trước đó bản lề chưa có trong vật lý).
          hinge.isCollisionsEnabled = false
          propBodies.push(plankBody)
        }
        make()
        const dispose = () => {
          propBodies = propBodies.filter((b) => b !== plankBody)
          hinge.dispose()
          plankBody.dispose()
          anchorBody.dispose()
          shapes.dispose()
        }
        propReset.push(() => {
          dispose()
          pose()
          make()
        })
        propCleanup.push(() => {
          dispose()
          plank.dispose(false, true)
          anchor.dispose()
          fulcrum.dispose()
        })
        balls.push(null)
      }
    }

    // Đích.
    for (const g of level.goals) {
      if (g.kind === 'domino') {
        const slots = chainSlots(level.chains[g.chain])
        const end = slots[slots.length - 1]
        const ahead = 0.95 * end.scale
        goals.push(makeGoal(g, end.x + Math.sin(end.yaw) * ahead, end.z + Math.cos(end.yaw) * ahead, end.yaw))
      } else {
        goals.push(makeGoal(g, g.at[0], g.at[1], g.yaw))
      }
    }
  }

  const setMode = (m: DominoMode) => {
    removeAll()
    stroke = null
    hint = null
    lastPushed = null
    lastFallen = null
    colorCounter = 0
    chain = 0
    phase = 'build'
    mode = m.kind
    if (m.kind === 'level') buildLevel(m.level)
    events.onCount(dominoes.length)
  }

  return {
    setMode,
    rebuild: () => {
      const now = performance.now()
      for (const d of dominoes) {
        d.agg?.dispose()
        d.agg = makeBody(d)
        d.fallen = false
        d.surprisedUntil = 0
        d.blinkAt = now + 800 + Math.random() * 3000
        setExpr(d, 'smile')
      }
      hint = lastPushed && dominoes.includes(lastPushed) ? lastPushed : null
      propReset.forEach((f) => f())
      goals.forEach((g) => {
        g.hit = false
        g.t = 0
        g.reset()
      })
      chain = 0
      phase = 'build'
      events.onCount(dominoes.length)
    },
    clear: () => {
      removeAll()
      hint = null
      lastPushed = null
      colorCounter = 0
      chain = 0
      phase = 'build'
      events.onCount(0)
    },
    setEnabled: (on: boolean) => {
      enabled = on
    },
    setSkin: (k: SkinId) => {
      skin = k
    },
    setSound: (k: ClackSound) => {
      sound = k
    },
    setInsets: (top: number, bottom: number) => {
      insets = { top, bottom }
    },
    celebrate: () => {
      const at = lastFallen ? lastFallen.body.position.clone() : new Vector3(0, 0, 0)
      at.y += 0.5
      burst(at, 40, 1.6)
    },
    destroy: () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('keydown', onKey)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onCancel)
      engine.stopRenderLoop()
      scene.dispose()
      engine.dispose()
    },
  }
}
