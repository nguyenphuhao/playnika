// Cảnh 3D của trò "Khối số vui" (three.js). File này (cùng three.js) chỉ được tải khi mở trò.
//
// - Nhìn ngang như trò đi màn: dải đất từng ô (mỗi ô cỏ một màu xen kẽ để bé đếm được), đồi màu phẳng, mây tròn,
//   trời chuyển màu. Không dùng ảnh chụp thật (nhân vật hoạt hình thì cảnh cũng hoạt hình, AGENTS.md).
// - Bạn khối tự chạy sang phải; gặp bậc hay hố thì dừng, chờ bé chạm. Chạm chỗ khác thì nhảy.
// - Bám lên bậc, ngả người làm cầu qua hố rồi từng viên nhảy sang xếp lại, cứu viên Một trong bong bóng rồi ghép vào:
//   các chuyển động đều chạy trong vòng vẽ ở đây. Luật (đủ cao, đủ dài) ở levels.ts.
// - React (BuddiesGame.tsx) lo màn hình tải, bản đồ chọn màn, điểm, giọng đọc; cảnh báo cho React qua `events`.

import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { FOOT, createBubble, createBuddy, createStar, disposeBuddyModels, removeBuddy, type BuddyModel } from './buddyModels'
import { GRAVITY, JUMP_SPEED, RUN_SPEED, canPass, obstacleAt, supportUnder, type Level, type Obstacle } from './levels'

export type BuddiesEvents = {
  /** Nhặt thêm sao. */
  onStar: (got: number, total: number) => void
  /** Bạn khối dừng trước chướng ngại (null: chạy tiếp). */
  onHalt: (o: Obstacle | null, n: number) => void
  /** Chạm bạn khối mà chưa đủ cao / đủ dài. */
  onNotEnough: () => void
  /** Vượt xong chướng ngại. */
  onPassed: (o: Obstacle) => void
  /** Viên Một vừa ghép vào: bạn khối từ n thành n + 1. */
  onMerge: (from: number, to: number) => void
  /** Hết màn (sau khi mừng). */
  onLevelDone: (stats: { stars: number; total: number; seconds: number }) => void
}

export type BuddiesHandle = {
  /** Bắt đầu một màn với bạn khối n viên. */
  startLevel: (level: Level, n: number) => void
  /** Dừng mọi chuyển động (đang ở bản đồ hay thẻ kết quả). */
  setPaused: (on: boolean) => void
  /** Bé chạm màn hình. */
  tap: (clientX: number, clientY: number) => void
  /** Bàn phím: nhảy, hoặc vượt chướng ngại đang chắn. */
  jump: () => void
  act: () => void
  setInsets: (top: number, bottom: number) => void
  destroy: () => void
}

type Mode = 'idle' | 'run' | 'halt' | 'climb' | 'bridge' | 'wobble' | 'rescue' | 'done'

const DEPTH = 3 // độ dày dải đất (theo z)
const FLOOR = -16 // đáy dải đất
const BUBBLE_UP = 1.05 // tâm bong bóng cao hơn mặt đất

function skyTexture(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = 4
  c.height = 256
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, '#6bb8ff')
  grad.addColorStop(0.62, '#bfe3ff')
  grad.addColorStop(1, '#fff1c2')
  g.fillStyle = grad
  g.fillRect(0, 0, 4, 256)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

export async function createBuddiesScene(host: HTMLElement, canvas: HTMLCanvasElement, events: BuddiesEvents): Promise<BuddiesHandle> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  const sky = skyTexture()
  scene.background = sky
  scene.fog = new THREE.Fog('#cfeaff', 30, 70)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = envTexture
  scene.environmentIntensity = 0.45

  const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 200)

  scene.add(new THREE.HemisphereLight(0xffffff, 0x9ccf7a, 0.9))
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.1)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -8, near: 1, far: 60 })
  sun.shadow.bias = -0.0006
  sun.shadow.radius = 3
  scene.add(sun, sun.target)

  // Những thứ phải huỷ khi rời trò (ngoài hình, vật liệu của bạn khối: buddyModels.ts tự huỷ).
  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []
  const keepG = <T extends THREE.BufferGeometry>(g: T) => (geometries.push(g), g)
  const keepM = <T extends THREE.Material>(m: T) => (materials.push(m), m)

  // ---------- Phông nền: đồi, mây (dựng một lần, đủ dài cho màn dài nhất) ----------
  const back = new THREE.Group()
  scene.add(back)
  const ball = keepG(new THREE.SphereGeometry(1, 24, 16))
  const hillMats = ['#a8dd8f', '#98d482', '#b4e49b'].map((c) => keepM(new THREE.MeshStandardMaterial({ color: c, roughness: 1 })))
  for (let i = 0; i < 14; i++) {
    const h = new THREE.Mesh(ball, hillMats[i % 3])
    h.position.set(-10 + i * 7.5 + (i % 2) * 2, -2.5, -22 - (i % 3) * 4)
    h.scale.set(7 + (i % 3) * 2, 5 + (i % 4), 3)
    back.add(h)
  }
  const cloudMat = keepM(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.35 }))
  const clouds: THREE.Group[] = []
  for (let i = 0; i < 10; i++) {
    const cl = new THREE.Group()
    for (const [dx, dy, r] of [
      [0, 0, 1],
      [0.9, -0.2, 0.75],
      [-0.9, -0.25, 0.7],
      [0.35, 0.4, 0.7],
    ]) {
      const m = new THREE.Mesh(ball, cloudMat)
      m.position.set(dx, dy, 0)
      m.scale.set(r, r * 0.85, r * 0.6)
      cl.add(m)
    }
    cl.position.set(-6 + i * 9, 8 + (i % 3) * 1.4, -14 - (i % 2) * 3)
    cl.scale.setScalar(1.1 + (i % 3) * 0.3)
    back.add(cl)
    clouds.push(cl)
  }

  // ---------- Dải đất của màn (dựng lại mỗi màn) ----------
  const dirtGeo = keepG(new THREE.BoxGeometry(1, 1, DEPTH))
  const grassGeo = keepG(new RoundedBoxGeometry(1, 0.34, DEPTH + 0.1, 3, 0.08))
  const dirtMat = keepM(new THREE.MeshStandardMaterial({ color: '#c98a4b', roughness: 0.95 }))
  const dirtMat2 = keepM(new THREE.MeshStandardMaterial({ color: '#b97c40', roughness: 0.95 }))
  const grassMat = keepM(new THREE.MeshStandardMaterial({ color: '#7fcf5f', roughness: 0.8 }))
  const grassMat2 = keepM(new THREE.MeshStandardMaterial({ color: '#93d973', roughness: 0.8 }))
  // Đồng cỏ phía sau dải đất, và nước dưới đáy hố (chỉ trong bề dày dải đất).
  const meadow = new THREE.Mesh(keepG(new THREE.PlaneGeometry(400, 40)), keepM(new THREE.MeshStandardMaterial({ color: '#a8dd8f', roughness: 1 })))
  meadow.rotation.x = -Math.PI / 2
  meadow.position.set(60, 0.3, -DEPTH / 2 - 20.05)
  meadow.receiveShadow = true
  scene.add(meadow)
  const water = new THREE.Mesh(keepG(new THREE.PlaneGeometry(400, DEPTH)), keepM(new THREE.MeshStandardMaterial({ color: '#4f9fe6', roughness: 0.25 })))
  water.rotation.x = -Math.PI / 2
  water.position.set(60, -1.6, 0)
  scene.add(water)
  const flowerGeo = keepG(new THREE.SphereGeometry(0.09, 10, 8))
  const flowerMats = ['#ffffff', '#ffb3c9', '#ffe36b'].map((c) => keepM(new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })))
  const bushMat = keepM(new THREE.MeshStandardMaterial({ color: '#5cb85c', roughness: 0.85 }))
  const ringMat = keepM(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false }))
  const ringGeo = keepG(new THREE.TorusGeometry(1, 0.06, 8, 40))
  const world = new THREE.Group()
  scene.add(world)

  // ---------- Trạng thái chơi ----------
  let level: Level | null = null
  let ground: (number | null)[] = []
  let n = 1
  let buddy: BuddyModel | null = null
  let captive: BuddyModel | null = null
  let bubble: THREE.Mesh | null = null
  let stars: { mesh: THREE.Mesh; got: boolean; x: number; y: number; t: number }[] = []
  let starCount = 0
  let mode: Mode = 'idle'
  let paused = true
  let x = 1.5
  let y = 1
  let vy = 0
  let grounded = true
  let safe = { x: 1.5, y: 1 }
  let obstacle: Obstacle | null = null
  let haltT = 0
  let anim = { t: 0, from: new THREE.Vector2(), to: new THREE.Vector2(), stage: 0 }
  let startTime = 0
  let spent = 0
  let camX = 0
  let camY = 0
  let insets = { top: 0, bottom: 0 }
  const hint = new THREE.Mesh(ringGeo, ringMat)
  hint.visible = false
  scene.add(hint)

  // Mảnh sao lấp lánh khi nhặt sao, ghép viên.
  const sparkGeo = keepG(new THREE.OctahedronGeometry(0.08))
  const sparkMat = keepM(new THREE.MeshBasicMaterial({ color: '#ffe36b' }))
  const sparks: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = []
  const burst = (px: number, py: number, count = 10) => {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(sparkGeo, sparkMat)
      m.position.set(px, py, 0.6)
      scene.add(m)
      const a = Math.random() * Math.PI * 2
      sparks.push({ m, v: new THREE.Vector3(Math.cos(a) * 3, Math.sin(a) * 3 + 2, (Math.random() - 0.5) * 2), life: 0.6 + Math.random() * 0.3 })
    }
  }

  const buildWorld = () => {
    world.clear()
    for (let c = -6; c < ground.length + 14; c++) {
      const g = c < 0 ? ground[0] : c >= ground.length ? ground[ground.length - 1] : ground[c]
      if (g == null) continue
      const h = g - 0.3 - FLOOR
      const d = new THREE.Mesh(dirtGeo, c % 2 ? dirtMat : dirtMat2)
      d.scale.y = h
      d.position.set(c + 0.5, FLOOR + h / 2, 0)
      d.receiveShadow = true
      world.add(d)
      const gr = new THREE.Mesh(grassGeo, c % 2 ? grassMat : grassMat2)
      gr.position.set(c + 0.5, g - 0.17, 0)
      gr.receiveShadow = true
      world.add(gr)
      if ((c * 7) % 5 === 0) {
        const f = new THREE.Mesh(flowerGeo, flowerMats[Math.abs(c) % 3])
        f.position.set(c + 0.3, g + 0.06, -1.1)
        world.add(f)
      }
      if ((c * 3) % 11 === 0) {
        const b = new THREE.Mesh(ball, bushMat)
        b.position.set(c + 0.5, g + 0.1, -1.35)
        b.scale.set(0.55, 0.45, 0.3)
        b.castShadow = true
        world.add(b)
      }
    }
  }

  const placeBuddy = () => {
    if (!buddy) return
    buddy.root.position.set(x, y, 0)
    buddy.root.rotation.set(0, 0, 0)
  }

  const swapBuddy = (count: number) => {
    if (buddy) removeBuddy(buddy)
    buddy = createBuddy(count)
    buddy.root.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : null))
    scene.add(buddy.root)
    placeBuddy()
  }

  const setFace = (open: boolean) => {
    if (!buddy) return
    buddy.mouth.visible = !open
    buddy.mouthOpen.visible = open
  }

  const startLevel = (lv: Level, count: number) => {
    level = lv
    ground = lv.ground
    n = count
    buildWorld()
    for (const s of stars) s.mesh.removeFromParent()
    stars = lv.stars.map(([sx, sy], i) => {
      const mesh = createStar()
      mesh.position.set(sx, sy, 0)
      world.add(mesh)
      return { mesh, got: false, x: sx, y: sy, t: i * 0.7 }
    })
    starCount = 0
    if (captive) removeBuddy(captive)
    bubble?.removeFromParent()
    const by = (ground[lv.rescueX] ?? 1) + BUBBLE_UP
    bubble = createBubble()
    bubble.position.set(lv.rescueX + 0.5, by, 0)
    world.add(bubble)
    captive = createBuddy(1)
    captive.root.position.set(lv.rescueX + 0.5, by - 0.55, 0)
    captive.root.scale.setScalar(0.8)
    scene.add(captive.root)
    captive.mouth.visible = false
    captive.mouthOpen.visible = true
    x = 1.5
    y = ground[1] ?? 1
    vy = 0
    grounded = true
    safe = { x, y }
    obstacle = null
    swapBuddy(n)
    camX = x + 2
    camY = y + 2
    mode = 'run'
    startTime = performance.now()
    spent = 0
    events.onStar(0, stars.length)
  }

  // ---------- Camera ----------
  let width = 1
  let height = 1
  const fitCamera = (snap = false) => {
    const aspect = width / height
    camera.aspect = aspect
    const halfV = THREE.MathUtils.degToRad(camera.fov / 2)
    const usable = Math.max(0.4, (height - insets.top - insets.bottom) / height)
    const needH = (6.5 + n * 0.75) / usable
    // Màn dọc hẹp: nhìn ít ô hơn theo chiều ngang để bạn khối không bé quá.
    const needW = aspect < 0.8 ? 6.2 + n * 0.3 : 9.5 + n * 0.4
    const dist = Math.max(needH / 2 / Math.tan(halfV), needW / 2 / (Math.tan(halfV) * aspect))
    const wide = aspect > 1.2
    const tx = x + (wide ? 2.6 : 1.4)
    const ty = y + n * 0.5 + 0.9
    if (snap) {
      camX = tx
      camY = ty
    }
    camera.position.set(camX, camY + 0.6, dist)
    camera.lookAt(camX, camY, 0)
    camera.setViewOffset(width, height, 0, -(insets.top - insets.bottom) / 2, width, height)
    camera.updateProjectionMatrix()
    sun.position.set(camX - 6, camY + 12, 10)
    sun.target.position.set(camX, camY - 2, 0)
  }
  const resize = () => {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    renderer.setSize(width, height, false)
    fitCamera(true)
  }
  const observer = new ResizeObserver(() => resize())
  observer.observe(host)
  resize()

  // ---------- Chạy, nhảy, chạm ----------
  const onSolid = () => supportUnder(ground, x - 0.5, x + 0.5)

  const halt = (o: Obstacle) => {
    mode = 'halt'
    obstacle = o
    haltT = 0
    vy = 0
    events.onHalt(o, n)
  }

  const stepRun = (dt: number) => {
    const speed = RUN_SPEED
    let nx = x + speed * dt
    if (grounded) {
      // Mép trước sắp sang cột mới: xem cột đó có gì.
      const frontCol = Math.ceil(x + 0.5 - 1e-6)
      if (nx + 0.5 > frontCol - 1e-6 && x + 0.5 <= frontCol + 1e-6) {
        const o = obstacleAt(ground, frontCol, y)
        if (o && !(level && frontCol > level.rescueX)) {
          x = frontCol - 0.5
          placeBuddy()
          halt(o)
          return
        }
      }
    } else {
      // Đang bay: đụng vách cao hơn chân thì dừng ngang.
      const c = Math.floor(nx + 0.5 - 1e-6)
      const g = ground[c]
      if (g != null && g > y + 0.05 && c >= Math.ceil(x + 0.5 - 1e-6)) nx = c - 0.5
    }
    x = nx
    const sup = onSolid()
    if (grounded && sup < y - 1e-3) grounded = false
    if (!grounded) {
      vy -= GRAVITY * dt
      y += vy * dt
      if (vy <= 0 && y <= sup) {
        y = sup
        vy = 0
        grounded = true
        if (buddy) buddy.body.scale.set(1.12, 0.86, 1.12)
      }
      if (y < -3) {
        // Rơi xuống hố: hiện lại chỗ an toàn gần nhất.
        x = safe.x
        y = safe.y
        vy = 0
        grounded = true
        burst(x, y + 0.5, 8)
      }
    } else if (supportUnder(ground, x - 0.5, x + 0.5) === y && ground[Math.floor(x)] != null) {
      safe = { x, y }
    }
    // Tới bong bóng: cứu viên Một.
    if (level && grounded && x + 0.5 >= level.rescueX - 0.05) {
      x = level.rescueX - 0.5
      mode = 'rescue'
      anim = { t: 0, from: new THREE.Vector2(), to: new THREE.Vector2(), stage: 0 }
      spent = (performance.now() - startTime) / 1000
      if (buddy) buddy.root.rotation.set(0, 0, 0)
    }
    placeBuddy()
  }

  const jump = () => {
    if ((mode === 'run' || mode === 'halt') && grounded) {
      vy = JUMP_SPEED
      grounded = false
      if (mode === 'halt') {
        // Nhảy tại chỗ ở mép hố / chân bậc; rơi xuống thì vẫn đứng chờ.
        mode = 'run'
        obstacle = null
        events.onHalt(null, n)
      }
    }
  }

  const actOnObstacle = () => {
    if (mode !== 'halt' || !obstacle) return
    if (!canPass(n, obstacle)) {
      mode = 'wobble'
      anim = { t: 0, from: new THREE.Vector2(), to: new THREE.Vector2(), stage: 0 }
      setFace(true)
      events.onNotEnough()
      return
    }
    hint.visible = false
    if (obstacle.kind === 'step') {
      mode = 'climb'
      anim = { t: 0, from: new THREE.Vector2(x, y), to: new THREE.Vector2(x + 1, y + obstacle.height), stage: 0 }
    } else {
      mode = 'bridge'
      anim = { t: 0, from: new THREE.Vector2(x, y), to: new THREE.Vector2(obstacle.col + n + 0.5, obstacle.far), stage: 0 }
      if (buddy) {
        for (const o of [...buddy.arms, ...buddy.legs]) o.visible = false
      }
    }
    setFace(true)
  }

  const tmp = new THREE.Vector3()
  const tap = (clientX: number, clientY: number) => {
    if (paused) return
    // Chạm trúng bạn khối (nới rộng ra cho ngón tay bé) thì vượt chướng ngại; chạm chỗ khác thì nhảy.
    const box = canvas.getBoundingClientRect()
    const toScreen = (wx: number, wy: number) => {
      tmp.set(wx, wy, 0.5).project(camera)
      return { sx: box.left + ((tmp.x + 1) / 2) * box.width, sy: box.top + ((1 - tmp.y) / 2) * box.height }
    }
    const a = toScreen(x - 0.6, y)
    const b = toScreen(x + 0.6, y + n + 0.4)
    const pad = 28
    const hit = clientX >= a.sx - pad && clientX <= b.sx + pad && clientY <= a.sy + pad && clientY >= b.sy - pad
    if (hit && mode === 'halt') actOnObstacle()
    else jump()
  }

  // ---------- Chuyển động từng chế độ ----------
  const stepClimb = (dt: number) => {
    anim.t += dt / 0.7
    const t = clamp01(anim.t)
    const up = easeInOut(clamp01(t / 0.6))
    const fwd = easeInOut(clamp01((t - 0.45) / 0.55))
    x = anim.from.x + (anim.to.x - anim.from.x) * fwd
    y = anim.from.y + (anim.to.y - anim.from.y) * up
    placeBuddy()
    if (buddy) for (const arm of buddy.arms) arm.rotation.z = (arm.position.x < 0 ? -1 : 1) * Math.PI * 0.8 * Math.sin(Math.PI * t)
    if (t >= 1) finishObstacle()
  }

  const stepBridge = (dt: number) => {
    if (!buddy || !obstacle) return
    const pivot = new THREE.Vector2(anim.from.x + 0.5, anim.from.y)
    const lying = (i: number) => new THREE.Vector2(pivot.x + FOOT + i + 0.5, pivot.y + 0.5)
    if (anim.stage === 0) {
      // Ngả người về phía trước, quay quanh góc trước dưới chân.
      anim.t += dt / 0.55
      const t = clamp01(anim.t)
      const th = -(Math.PI / 2) * (t * t)
      const ox = anim.from.x - pivot.x
      const oy = anim.from.y - pivot.y
      buddy.root.position.set(pivot.x + ox * Math.cos(th) - oy * Math.sin(th), pivot.y + ox * Math.sin(th) + oy * Math.cos(th), 0)
      buddy.root.rotation.z = th
      if (t >= 1) {
        anim.stage = 1
        anim.t = 0
        burst(pivot.x + n / 2, pivot.y + 0.5, 8)
      }
    } else if (anim.stage === 1) {
      // Nằm làm cầu một chút cho bé thấy thân dài vắt qua hố.
      anim.t += dt / 0.45
      if (anim.t >= 1) {
        anim.stage = 2
        anim.t = 0
        // Dựng lại gốc ở bờ bên kia; các viên giữ nguyên chỗ nằm rồi nhảy sang từng viên.
        buddy.root.rotation.set(0, 0, 0)
        buddy.root.position.set(anim.to.x, anim.to.y, 0)
        buddy.cubes.forEach((c, i) => {
          const p = lying(i)
          c.position.set(p.x - anim.to.x, p.y - anim.to.y, 0)
          c.rotation.z = -Math.PI / 2
        })
      }
    } else {
      // Từng viên (từ viên chân) nhảy vòng sang bờ bên kia, xếp chồng lên nhau.
      const hop = 0.24
      anim.t += dt
      let done = true
      buddy.cubes.forEach((c, i) => {
        const t = clamp01((anim.t - i * hop) / hop)
        if (t < 1) done = false
        const s = lying(i)
        const sx = s.x - anim.to.x
        const sy = s.y - anim.to.y
        const ex = 0
        const ey = FOOT + i + 0.5
        c.position.set(sx + (ex - sx) * t, sy + (ey - sy) * t + Math.sin(Math.PI * t) * 1.2, 0)
        c.rotation.z = -Math.PI / 2 + (Math.PI / 2) * t
      })
      if (done) {
        buddy.cubes.forEach((c, i) => {
          c.position.set(0, FOOT + i + 0.5, 0)
          c.rotation.z = 0
        })
        for (const o of [...buddy.arms, ...buddy.legs]) o.visible = true
        x = anim.to.x
        y = anim.to.y
        finishObstacle()
      }
    }
  }

  const finishObstacle = () => {
    const o = obstacle
    obstacle = null
    mode = 'run'
    grounded = true
    vy = 0
    safe = { x, y }
    setFace(false)
    placeBuddy()
    if (buddy) for (const arm of buddy.arms) arm.rotation.z = 0
    if (o) events.onPassed(o)
  }

  const stepWobble = (dt: number) => {
    anim.t += dt / 0.6
    const t = clamp01(anim.t)
    if (buddy) buddy.root.rotation.z = Math.sin(t * Math.PI * 4) * 0.12 * (1 - t)
    if (t >= 1) {
      if (buddy) buddy.root.rotation.z = 0
      setFace(false)
      mode = 'halt'
      haltT = 0
    }
  }

  const stepRescue = (dt: number) => {
    if (!buddy || !level) return
    anim.t += dt
    const top = y + FOOT + n
    if (anim.stage < 3 && !captive) return
    if (anim.stage === 0 && captive) {
      // Bong bóng phồng lên rồi vỡ.
      const t = clamp01(anim.t / 0.35)
      if (bubble) bubble.scale.setScalar(0.85 + 0.25 * t)
      if (t >= 1) {
        bubble?.removeFromParent()
        bubble = null
        burst(level.rescueX + 0.5, (ground[level.rescueX] ?? 1) + BUBBLE_UP, 14)
        anim.stage = 1
        anim.t = 0
        captive.mouthOpen.visible = false
        captive.mouth.visible = true
        anim.from.set(captive.root.position.x, captive.root.position.y)
      }
    } else if (anim.stage === 1 && captive) {
      // Viên Một nhảy vòng lên đỉnh bạn khối.
      const t = clamp01(anim.t / 0.7)
      const e = easeInOut(t)
      captive.root.position.set(anim.from.x + (x - anim.from.x) * e, anim.from.y + (top - anim.from.y) * e + Math.sin(Math.PI * t) * 1.6, 0)
      captive.root.scale.setScalar(0.8 + 0.2 * t)
      if (t >= 1) {
        anim.stage = 2
        anim.t = 0
      }
    } else if (anim.stage === 2 && captive) {
      // Ép bẹp như kẹo dẻo, nháy sáng, rồi thành bạn mới.
      const t = clamp01(anim.t / 0.35)
      buddy.body.scale.set(1 + 0.2 * t, 1 - 0.25 * t, 1 + 0.2 * t)
      captive.root.scale.set(1 + 0.2 * t, 1 - 0.3 * t, 1 + 0.2 * t)
      captive.root.position.y = top - 0.25 * t * (n + 1)
      if (t >= 1) {
        removeBuddy(captive)
        captive = null
        const from = n
        n = Math.min(10, n + 1)
        swapBuddy(n)
        buddy.body.scale.set(1.25, 0.7, 1.25)
        burst(x, y + n / 2, 22)
        setFace(true)
        events.onMerge(from, n)
        anim.stage = 3
        anim.t = 0
        vy = 0
      }
    } else if (anim.stage === 3) {
      // Mừng: nhảy cẫng, vẫy tay.
      const t = anim.t
      const hop = Math.abs(Math.sin(t * Math.PI * 1.6)) * 0.8 * Math.max(0, 1 - t / 2.6)
      buddy.root.position.y = y + hop
      for (const arm of buddy.arms) arm.rotation.z = (arm.position.x < 0 ? -1 : 1) * (Math.PI * 0.75 + Math.sin(t * 10) * 0.25)
      if (t >= 2.8) {
        anim.stage = 4
        mode = 'done'
        setFace(false)
        events.onLevelDone({ stars: starCount, total: stars.length, seconds: spent })
      }
    }
  }

  // Bạn khối luôn chuyển động nhẹ: nhún, chớp mắt, đung đưa tay chân khi chạy.
  let blinkAt = 1.5
  const animateBuddy = (dt: number, time: number) => {
    if (!buddy) return
    const b = buddy
    b.body.scale.lerp(new THREE.Vector3(1, 1, 1), 1 - Math.exp(-dt * 10))
    const running = mode === 'run' && grounded
    const sw = running ? Math.sin(time * 14) : 0
    if (mode === 'run' || mode === 'halt') {
      b.legs[0].rotation.x = sw * 0.6
      b.legs[1].rotation.x = -sw * 0.6
      if (mode === 'run') {
        b.arms[0].rotation.x = -sw * 0.5
        b.arms[1].rotation.x = sw * 0.5
      }
      b.body.position.y = running ? Math.abs(Math.sin(time * 14)) * 0.05 : Math.sin(time * 3) * 0.02
    }
    if (mode === 'halt') {
      // Đứng chờ: vẫy tay gọi bé chạm.
      haltT += dt
      b.arms[1].rotation.z = Math.PI * 0.7 + Math.sin(time * 8) * 0.3
    } else if (mode === 'run') b.arms[1].rotation.z = 0
    blinkAt -= dt
    const blink = blinkAt < 0.12 && blinkAt > 0 ? 0.15 : 1
    if (blinkAt < 0) blinkAt = 2 + Math.random() * 2.5
    for (const e of b.eyes) e.scale.y = blink
    if (captive) {
      captive.root.position.y += Math.sin(time * 2.5) * 0.002
      for (const e of captive.eyes) e.scale.y = blink
    }
  }

  // Shader biên dịch trước để lúc chơi không giật.
  startLevel({ id: 0, ground: Array(20).fill(1), stars: [[4, 2]], rescueX: 16 }, 3)
  try {
    await renderer.compileAsync(scene, camera)
  } finally {
    mode = 'idle'
  }

  // ---------- Vòng vẽ ----------
  let last = performance.now()
  let raf = 0
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const time = now / 1000
    if (!paused) {
      if (mode === 'run') stepRun(dt)
      else if (mode === 'climb') stepClimb(dt)
      else if (mode === 'bridge') stepBridge(dt)
      else if (mode === 'wobble') stepWobble(dt)
      else if (mode === 'rescue') stepRescue(dt)
    }
    animateBuddy(dt, time)

    // Sao xoay, nhặt khi chạm thân bạn khối.
    for (const s of stars) {
      if (s.got) {
        s.t += dt
        s.mesh.position.y += dt * 3
        s.mesh.scale.setScalar(Math.max(0, 0.32 * (1 - s.t * 2)))
        if (s.t > 0.5) s.mesh.visible = false
        continue
      }
      s.mesh.rotation.y = time * 2 + s.t
      s.mesh.position.y = s.y + Math.sin(time * 2 + s.t) * 0.06
      if (mode !== 'idle' && Math.abs(s.x - x) < 0.8 && s.y > y - 0.3 && s.y < y + n + 0.35) {
        s.got = true
        s.t = 0
        starCount++
        burst(s.x, s.y, 8)
        events.onStar(starCount, stars.length)
      }
    }
    if (bubble) {
      bubble.rotation.y = time * 0.6
      bubble.position.y += Math.sin(time * 2.5) * 0.002
    }

    // Vòng sáng quanh bạn khối khi bé chờ lâu mà chưa chạm (gợi ý: chạm vào bạn).
    if (mode === 'halt' && obstacle && haltT > 2.2) {
      hint.visible = true
      const k = 1 + 0.12 * Math.sin(time * 6)
      hint.position.set(x, y + n / 2 + FOOT, 0.7)
      hint.scale.set(0.9 * k, (n / 2 + 0.6) * k, 1)
      ringMat.opacity = 0.5 + 0.35 * Math.sin(time * 6)
    } else hint.visible = false

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life -= dt
      s.v.y -= 9 * dt
      s.m.position.addScaledVector(s.v, dt)
      s.m.rotation.x += dt * 8
      s.m.scale.setScalar(Math.max(0.01, s.life * 1.5))
      if (s.life <= 0) {
        s.m.removeFromParent()
        sparks.splice(i, 1)
      }
    }
    for (const [i, cl] of clouds.entries()) cl.position.x += dt * (0.15 + (i % 3) * 0.05)

    // Camera đi theo mượt; khung nhìn rộng ra khi bạn khối cao lên.
    const wide = width / height > 1.2
    const tx = x + (wide ? 2.6 : 1.4)
    const ty = y + n * 0.5 + 0.9
    camX += (tx - camX) * (1 - Math.exp(-dt * 3))
    camY += (ty - camY) * (1 - Math.exp(-dt * 2.5))
    fitCamera()
    renderer.render(scene, camera)
  }
  raf = requestAnimationFrame(loop)

  return {
    startLevel(lv, count) {
      startLevel(lv, count)
      fitCamera(true)
      paused = false
    },
    setPaused(on) {
      paused = on
      if (!on) last = performance.now()
    },
    tap,
    jump: () => !paused && jump(),
    act: () => !paused && actOnObstacle(),
    setInsets(top, bottom) {
      insets = { top, bottom }
      fitCamera()
    },
    destroy() {
      cancelAnimationFrame(raf)
      observer.disconnect()
      if (buddy) removeBuddy(buddy)
      if (captive) removeBuddy(captive)
      geometries.forEach((g) => g.dispose())
      materials.forEach((m) => m.dispose())
      sky.dispose()
      envTexture.dispose()
      pmrem.dispose()
      disposeBuddyModels()
      renderer.dispose()
    },
  }
}
