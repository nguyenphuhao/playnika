// Cảnh 3D (three.js) của trò "Trái Đất ra đời". Chỉ tải khi mở trò.
//
// - Hành tinh vẽ bằng shader (shaders.ts): lục địa thật lấy từ dữ liệu bản đồ (planetData.ts) trôi theo thời
//   gian (rời rạc → Pangaea → ngày nay), biển có độ sâu, rừng, sa mạc, núi tuyết, băng hai cực, mây trôi,
//   quầng khí quyển, đèn thành phố bên phần đêm. Các thời kỳ xưa: biển đá nóng chảy, vỏ đá nứt phát sáng,
//   đảo núi lửa, Trái Đất băng giá.
// - Góc cắt bên trong: một nêm được khoét khỏi quả cầu, hai mặt cắt cho thấy lõi, lớp phủ, vỏ (vẽ bằng shader,
//   có giọt sắt chìm xuống và dòng đối lưu).
// - Đám mây bụi khí quanh Mặt Trời non, bụi đá gom lại thành Trái Đất, thiên thạch, hành tinh Theia va chạm,
//   mảnh vỡ gom thành Mặt Trăng, thiên thạch lớn thời khủng long.
// - Sinh vật (emoji) đứng trên bề mặt, đi theo mảng lục địa khi lục địa trôi.
// - Bước 'ground': đứng trên mặt đất của thời kỳ đó (GroundScene.ts), dùng chung bộ vẽ; chuyển cảnh bằng màn tối.
// - Bước 'cosmos': Trái Đất trong Hệ Mặt Trời (CosmosScene.ts), cũng dùng chung bộ vẽ và màn tối.
// Bé kéo một ngón để xoay Trái Đất (ở mặt đất: nhìn quanh), chụm / mở hai ngón (hoặc lăn chuột) để phóng to, thu nhỏ.

import * as THREE from 'three'
import { sfxOutput } from '../../audio/audio'
import { createCosmos, type CosmosHandle, type CosmosNames } from './CosmosScene'
import { createGround, type GroundHandle, type ModelLoadState } from './GroundScene'
import { disposeCritterModels, makeCritter, type CritterModel } from './critterModels'
import { createPost } from './post'
import { buildPlanetData, dirOf, PLATE_COUNT, Plates } from './planetData'
import {
  ATMO_FRAG,
  ATMO_VERT,
  CLOUD_FRAG,
  CLOUD_VERT,
  INTERIOR_FRAG,
  INTERIOR_VERT,
  NEBULA_FRAG,
  NEBULA_VERT,
  PLANET_FRAG,
  PLANET_VERT,
  STAR_FRAG,
  STAR_VERT,
} from './shaders'
import { CHAPTERS, type Critter, type Look, type Spot, type StepDef, type View } from './story'

export type LayerLabels = { core: string; mantle: string; crust: string }
export type SceneLabels = LayerLabels & CosmosNames

export type EarthHandle = {
  /** Chuyển sang một bước của câu chuyện (instant: không chuyển cảnh, dùng lúc mở trò). */
  setStep: (step: StepDef & { look: Look; chapter?: number }, instant?: boolean) => void
  /** Chạy lại hoạt cảnh của bước hiện tại. */
  replay: () => void
  setLabels: (labels: SceneLabels) => void
  /** Chỗ bị thẻ chữ (trên, hoặc bên trái khi màn ngang thấp) và thanh thời kỳ (dưới) che, để đặt Trái Đất vào giữa phần còn lại. */
  setInsets: (top: number, bottom: number, left?: number) => void
  /** Đang ở cảnh mặt đất: tình trạng tải mô hình của thời kỳ (cho màn hình tải); cảnh khác: null. */
  groundLoad: () => ModelLoadState | null
  /** Tải lại các mô hình của cảnh mặt đất bị kẹt hoặc lỗi. */
  retryGround: () => void
  /** Mô hình cảnh mặt đất của chương (id trong story.ts) đã tải xong. */
  groundReady: (chapterId: string) => boolean
  destroy: () => void
}

const DEG = Math.PI / 180
const SUN_POS = new THREE.Vector3(-80, 0, 60)
const SUN_DIR = SUN_POS.clone().normalize()
const UP = new THREE.Vector3(0, 1, 0)
const MOON_ORBIT = 2.7
const ATMO_OUTER = 1.16
const LOOK_RATE = 1.4 // tốc độ chuyển trạng thái (càng lớn càng nhanh)
const CAM_RATE = 1.6
const DRIFT_MS = 9000
const CUT_HALF = 0.8 // nửa góc nêm cắt (radian)
const CUT_TURN = 0.35 // lệch nêm sang phải một chút để thấy hai mặt cắt khác nhau
const USER_HOLD_MS = 6000 // sau khi bé xoay tay, chờ chừng này mới tự quay lại

/** Nảy to dần (vượt lên rồi về đúng cỡ) cho sinh vật hiện ra. */
function popScale(t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  const c = 2.2
  const u = t - 1
  return 1 + (c + 1) * u * u * u + c * u * u
}
const critterTmp = {
  up: new THREE.Vector3(),
  upv: new THREE.Vector3(),
  right: new THREE.Vector3(),
  toCam: new THREE.Vector3(),
  world: new THREE.Vector3(),
  m: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  q2: new THREE.Quaternion(),
  inv: new THREE.Quaternion(),
  e: new THREE.Euler(),
}

function glowTexture(inner: string, outer: string): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, inner)
  g.addColorStop(0.25, inner)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function labelTexture(text: string): { tex: THREE.Texture; aspect: number } {
  const c = document.createElement('canvas')
  const ctx = c.getContext('2d')!
  const font = '700 56px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
  ctx.font = font
  const w = Math.ceil(ctx.measureText(text).width) + 64
  const h = 96
  c.width = w
  c.height = h
  ctx.font = font
  ctx.fillStyle = 'rgba(20,30,75,0.62)'
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.roundRect(2, 2, w - 4, h - 4, 44)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, w / 2, h / 2 + 3)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return { tex, aspect: w / h }
}

function moonTexture(): THREE.Texture {
  const w = 512
  const h = 256
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#9a9894'
  ctx.fillRect(0, 0, w, h)
  // Biển tối trên Mặt Trăng.
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = `rgba(60,60,64,${0.25 + Math.random() * 0.25})`
    ctx.beginPath()
    ctx.ellipse(Math.random() * w, 40 + Math.random() * (h - 80), 20 + Math.random() * 50, 14 + Math.random() * 30, Math.random() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  // Hố.
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * w
    const y = Math.random() * h
    const r = 1.5 + Math.pow(Math.random(), 3) * 14
    ctx.fillStyle = 'rgba(50,50,52,0.45)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(210,208,200,0.45)'
    ctx.lineWidth = Math.max(1, r / 5)
    ctx.beginPath()
    ctx.arc(x - r * 0.15, y - r * 0.15, r, Math.PI * 0.9, Math.PI * 1.9)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Tiếng ầm trầm (va chạm). */
function rumble(strength = 1) {
  const o = sfxOutput()
  if (!o || o.ctx.state !== 'running') return
  const { ctx, out } = o
  const len = Math.floor(ctx.sampleRate * 2.6)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buf.getChannelData(0)
  let last = 0
  for (let i = 0; i < len; i++) {
    last = (last + 0.03 * (Math.random() * 2 - 1)) / 1.03
    data[i] = last * 4
  }
  const src = ctx.createBufferSource()
  src.buffer = buf
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 260
  const g = ctx.createGain()
  const t = ctx.currentTime
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(1.3 * strength, t + 0.04)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5)
  src.connect(filter).connect(g).connect(out)
  src.start(t)
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

export function createEarthScene(host: HTMLElement): EarthHandle {
  const disposables: { dispose: () => void }[] = []
  const track = <T extends { dispose: () => void }>(o: T) => {
    disposables.push(o)
    return o
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1
  const post = createPost(renderer)
  host.appendChild(renderer.domElement)
  renderer.domElement.style.touchAction = 'none'
  renderer.domElement.style.display = 'block'

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x02030a)
  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 3000)

  scene.add(new THREE.AmbientLight(0xffffff, 0.04))
  const sunLight = new THREE.DirectionalLight(0xffffff, 2.4)
  sunLight.position.copy(SUN_DIR)
  scene.add(sunLight)

  // ---------- Sao nền ----------
  {
    const N = 3200
    const pos = new Float32Array(N * 3)
    const size = new Float32Array(N)
    const color = new Float32Array(N * 3)
    const v = new THREE.Vector3()
    const band = new THREE.Vector3(0.3, 0.9, 0.3).normalize()
    for (let i = 0; i < N; i++) {
      v.randomDirection()
      // Thêm sao dày quanh một dải (như dải Ngân Hà).
      if (i % 3 === 0) {
        v.addScaledVector(band, -v.dot(band) * 0.85).normalize()
      }
      v.multiplyScalar(900)
      pos.set([v.x, v.y, v.z], i * 3)
      size[i] = 1 + Math.pow(Math.random(), 6) * 3.2
      const t = Math.random()
      const c = t < 0.15 ? [1, 0.82, 0.65] : t < 0.3 ? [0.72, 0.82, 1] : [1, 1, 1]
      const b = 0.35 + Math.random() * 0.65
      color.set([c[0] * b, c[1] * b, c[2] * b], i * 3)
    }
    const geo = track(new THREE.BufferGeometry())
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3))
    const mat = track(
      new THREE.ShaderMaterial({
        vertexShader: STAR_VERT,
        fragmentShader: STAR_FRAG,
        uniforms: { uScale: { value: renderer.getPixelRatio() } },
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    )
    const stars = new THREE.Points(geo, mat)
    stars.frustumCulled = false
    scene.add(stars)
  }

  // ---------- Mặt Trời ----------
  const sunTex = track(glowTexture('rgba(255,250,235,1)', 'rgba(255,170,60,0)'))
  const sunHaloTex = track(glowTexture('rgba(255,190,90,0.55)', 'rgba(255,120,40,0)'))
  const sunCore = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: sunTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })))
  const sunHalo = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: sunHaloTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })))
  sunCore.position.copy(SUN_POS)
  sunHalo.position.copy(SUN_POS)
  scene.add(sunHalo, sunCore)

  // ---------- Đám mây bụi khí (tinh vân) ----------
  const nebulaMat = track(
    new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERT,
      fragmentShader: NEBULA_FRAG,
      uniforms: { uTime: { value: 0 }, uScale: { value: 1 }, uOpacity: { value: 1 } },
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  )
  {
    const N = 14000
    const radius = new Float32Array(N)
    const angle = new Float32Array(N)
    const height = new Float32Array(N)
    const size = new Float32Array(N)
    const color = new Float32Array(N * 3)
    const inner = new THREE.Color(1, 0.78, 0.45)
    const mid = new THREE.Color(0.85, 0.36, 0.3)
    const outer = new THREE.Color(0.35, 0.3, 0.75)
    const c = new THREE.Color()
    for (let i = 0; i < N; i++) {
      const r = 6 + Math.pow(Math.random(), 0.8) * 160
      const arm = (i % 3) * ((Math.PI * 2) / 3)
      radius[i] = r
      angle[i] = arm + Math.log(r) * 2.2 + (Math.random() - 0.5) * (1.1 + r / 200)
      height[i] = (Math.random() - 0.5) * (2 + r * 0.12) * Math.random()
      const dust = Math.random() < 0.82
      size[i] = dust ? 60 + Math.random() * 120 : 500 + Math.random() * 900
      const k = Math.min(1, r / 150)
      c.copy(inner).lerp(mid, Math.min(1, k * 1.6))
      if (k > 0.55) c.lerp(outer, (k - 0.55) / 0.45)
      const b = dust ? 0.5 + Math.random() * 0.5 : 0.05 + Math.random() * 0.05
      color.set([c.r * b, c.g * b, c.b * b], i * 3)
    }
    const geo = track(new THREE.BufferGeometry())
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    geo.setAttribute('aRadius', new THREE.BufferAttribute(radius, 1))
    geo.setAttribute('aAngle', new THREE.BufferAttribute(angle, 1))
    geo.setAttribute('aHeight', new THREE.BufferAttribute(height, 1))
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3))
    const nebula = new THREE.Points(geo, nebulaMat)
    nebula.frustumCulled = false
    nebula.position.copy(SUN_POS)
    scene.add(nebula)
  }

  // ---------- Hành tinh ----------
  const data = buildPlanetData()
  disposables.push(data.plates0, data.plates1, data.aux)
  const plates = new Plates(data.centers)

  const pivot = new THREE.Group() // xoay hành tinh (bé kéo tay / tự quay)
  scene.add(pivot)

  const planetUniforms = {
    tP0: { value: data.plates0 },
    tP1: { value: data.plates1 },
    tAux: { value: data.aux },
    uRot: { value: plates.toPresent },
    uSun: { value: SUN_DIR.clone() },
    uCenter: { value: new THREE.Vector3() },
    uTime: { value: 0 },
    uMolten: { value: 1 },
    uGlow: { value: 0 },
    uSea: { value: 0 },
    uCont: { value: 0 },
    uVeg: { value: 0 },
    uIceLat: { value: 90 },
    uGlacier: { value: 0 },
    uArid: { value: 0 },
    uCity: { value: 0 },
    uDust: { value: 0 },
    uOxygen: { value: 0 },
    uAtmoColor: { value: new THREE.Color() },
    uAtmo: { value: 0 },
    uImpact: { value: 0 },
    uImpactDir: { value: new THREE.Vector3(1, 0, 0) },
    uCut: { value: 0 },
    uCutDir: { value: new THREE.Vector3(0, 0, 1) },
  }
  const planetMat = track(new THREE.ShaderMaterial({ vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG, uniforms: planetUniforms }))
  const planetGeo = track(new THREE.SphereGeometry(1, 160, 112))
  const planet = new THREE.Mesh(planetGeo, planetMat)
  pivot.add(planet)

  const cloudUniforms = {
    uSun: planetUniforms.uSun,
    uCenter: planetUniforms.uCenter,
    uTime: { value: 0 },
    uCloud: { value: 0 },
    uGray: { value: 0 },
    uFlash: { value: 0 },
    uFlashDir: { value: new THREE.Vector3(0, 0, 1) },
    uDust: planetUniforms.uDust,
    uCut: planetUniforms.uCut,
    uCutDir: planetUniforms.uCutDir,
  }
  const clouds = new THREE.Mesh(
    track(new THREE.SphereGeometry(1.012, 128, 96)),
    track(
      new THREE.ShaderMaterial({
        vertexShader: CLOUD_VERT,
        fragmentShader: CLOUD_FRAG,
        uniforms: cloudUniforms,
        transparent: true,
        depthWrite: false,
      }),
    ),
  )
  pivot.add(clouds)
  // Bóng mây in trên mặt đất (cùng hình mây, vẽ sát mặt đất, lệch về phía Mặt Trời).
  const cloudShadowUniforms = { ...cloudUniforms, uSunLocal: { value: new THREE.Vector3(1, 0, 0) } }
  const cloudShadow = new THREE.Mesh(
    track(new THREE.SphereGeometry(1.002, 128, 96)),
    track(
      new THREE.ShaderMaterial({
        vertexShader: CLOUD_VERT,
        fragmentShader: CLOUD_FRAG,
        uniforms: cloudShadowUniforms,
        defines: { SHADOW: '' },
        transparent: true,
        depthWrite: false,
      }),
    ),
  )
  cloudShadow.renderOrder = -1
  pivot.add(cloudShadow)

  const atmoUniforms = {
    uSun: planetUniforms.uSun,
    uCenter: planetUniforms.uCenter,
    uColor: { value: new THREE.Color() },
    uStrength: { value: 0 },
    uOuter: { value: ATMO_OUTER },
    uWarm: { value: 0 },
  }
  const atmo = new THREE.Mesh(
    track(new THREE.SphereGeometry(ATMO_OUTER, 96, 64)),
    track(
      new THREE.ShaderMaterial({
        vertexShader: ATMO_VERT,
        fragmentShader: ATMO_FRAG,
        uniforms: atmoUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  )
  scene.add(atmo)

  // Hai mặt cắt (nửa hình tròn) của nêm khoét.
  const interiorUniforms = {
    uTime: { value: 0 },
    uLayers: { value: 0 },
    uMolten: { value: 1 },
    uCrust: { value: 0 },
    uSink: { value: 0 },
    uConv: { value: 0 },
    uSea: planetUniforms.uSea,
  }
  const interiorMat = (side: number) =>
    track(
      new THREE.ShaderMaterial({
        vertexShader: INTERIOR_VERT,
        fragmentShader: INTERIOR_FRAG,
        uniforms: { ...interiorUniforms, uSide: { value: side } },
        side: THREE.DoubleSide,
      }),
    )
  const halfDisc = track(new THREE.CircleGeometry(1, 96, -Math.PI / 2, Math.PI))
  const faceA = new THREE.Mesh(halfDisc, interiorMat(0))
  const faceB = new THREE.Mesh(halfDisc, interiorMat(1))
  faceA.visible = faceB.visible = false
  scene.add(faceA, faceB)

  // Tên các lớp.
  const labelSprites: Record<keyof LayerLabels, THREE.Sprite> = {
    core: new THREE.Sprite(track(new THREE.SpriteMaterial({ depthTest: false, transparent: true, opacity: 0 }))),
    mantle: new THREE.Sprite(track(new THREE.SpriteMaterial({ depthTest: false, transparent: true, opacity: 0 }))),
    crust: new THREE.Sprite(track(new THREE.SpriteMaterial({ depthTest: false, transparent: true, opacity: 0 }))),
  }
  for (const s of Object.values(labelSprites)) {
    s.renderOrder = 10
    s.visible = false
    scene.add(s)
  }

  // ---------- Mặt Trăng ----------
  const moonTex = track(moonTexture())
  const moon = new THREE.Mesh(track(new THREE.SphereGeometry(0.27, 64, 48)), track(new THREE.MeshStandardMaterial({ map: moonTex, roughness: 1 })))
  moon.visible = false
  scene.add(moon)

  // ---------- Bụi đá gom lại thành Trái Đất ----------
  const SWARM = 2600
  const swarmGeo = track(new THREE.BufferGeometry())
  const swarmPos = new Float32Array(SWARM * 3)
  const swarmSeed = Array.from({ length: SWARM }, () => ({
    r: 1.4 + Math.pow(Math.random(), 0.7) * 5.5,
    a: Math.random() * Math.PI * 2,
    y: (Math.random() - 0.5) * 0.9,
    s: 0.6 + Math.random() * 0.8,
  }))
  swarmGeo.setAttribute('position', new THREE.BufferAttribute(swarmPos, 3))
  const dotTex = track(glowTexture('rgba(255,210,160,1)', 'rgba(255,120,40,0)'))
  const swarmMat = track(
    new THREE.PointsMaterial({ map: dotTex, size: 0.09, color: 0xffb27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  )
  const swarm = new THREE.Points(swarmGeo, swarmMat)
  swarm.frustumCulled = false
  scene.add(swarm)

  // ---------- Mảnh vỡ va chạm (Theia) ----------
  const DEBRIS = 1600
  const debrisGeo = track(new THREE.BufferGeometry())
  const debrisPos = new Float32Array(DEBRIS * 3)
  debrisGeo.setAttribute('position', new THREE.BufferAttribute(debrisPos, 3))
  const debrisSeed = Array.from({ length: DEBRIS }, () => ({
    v: new THREE.Vector3().randomDirection(),
    sp: 0.8 + Math.random() * 1.8,
    ringR: 2.2 + Math.random() * 1.1,
    ringA: Math.random() * Math.PI * 2,
    ringY: (Math.random() - 0.5) * 0.12,
    w: 0.5 + Math.random() * 0.3,
  }))
  const debrisMat = track(
    new THREE.PointsMaterial({ map: dotTex, size: 0.07, color: 0xffa060, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  )
  const debris = new THREE.Points(debrisGeo, debrisMat)
  debris.frustumCulled = false
  scene.add(debris)

  const theiaUniforms = { ...planetUniforms, uMolten: { value: 0.55 }, uCont: { value: 0 }, uSea: { value: 0 }, uImpact: { value: 0 }, uCut: { value: 0 }, uAtmo: { value: 0 } }
  const theia = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.5, 64, 48)),
    track(new THREE.ShaderMaterial({ vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG, uniforms: theiaUniforms })),
  )
  theia.visible = false
  scene.add(theia)

  // ---------- Thiên thạch, chớp sáng ----------
  const meteorTex = track(glowTexture('rgba(255,240,200,1)', 'rgba(255,120,30,0)'))
  type Meteor = { head: THREE.Sprite; trail: THREE.Sprite[]; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; big: boolean; active: boolean }
  const meteors: Meteor[] = []
  const makeMeteor = (): Meteor => {
    const head = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: meteorTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })))
    head.visible = false
    scene.add(head)
    const trail: THREE.Sprite[] = []
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: meteorTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })))
      s.visible = false
      scene.add(s)
      trail.push(s)
    }
    return { head, trail, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, dur: 1, big: false, active: false }
  }
  for (let i = 0; i < 10; i++) meteors.push(makeMeteor())

  type Flash = { sprite: THREE.Sprite; t: number; dur: number; size: number; active: boolean }
  const flashTex = track(glowTexture('rgba(255,250,230,1)', 'rgba(255,140,40,0)'))
  const flashes: Flash[] = []
  for (let i = 0; i < 8; i++) {
    const sprite = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })))
    sprite.visible = false
    scene.add(sprite)
    flashes.push({ sprite, t: 0, dur: 1, size: 1, active: false })
  }
  const flashAt = (pos: THREE.Vector3, size: number, dur: number) => {
    const f = flashes.find((x) => !x.active) ?? flashes[0]
    f.sprite.position.copy(pos)
    f.t = 0
    f.dur = dur
    f.size = size
    f.active = true
    f.sprite.visible = true
  }

  const worldOfLocal = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).applyQuaternion(pivot.quaternion)

  const launchMeteor = (big: boolean, targetLocal?: THREE.Vector3) => {
    const m = meteors.find((x) => !x.active)
    if (!m) return
    const local = targetLocal ? targetLocal.clone() : new THREE.Vector3().randomDirection()
    // Chỉ bắn vào nửa nhìn thấy để bé thấy chỗ rơi.
    const w = worldOfLocal(local)
    if (!targetLocal && w.dot(camera.position.clone().normalize()) < 0.2) {
      w.addScaledVector(camera.position.clone().normalize(), 0.9).normalize()
    }
    m.to.copy(w)
    const side = new THREE.Vector3().randomDirection().cross(w).normalize()
    m.from.copy(w).multiplyScalar(big ? 7 : 4.5).addScaledVector(side, big ? 3 : 2.2)
    m.t = 0
    m.dur = big ? 3.2 : 0.9 + Math.random() * 0.5
    m.big = big
    m.active = true
    m.head.visible = true
    m.trail.forEach((s) => (s.visible = true))
  }

  // ---------- Sinh vật trên bề mặt ----------
  // Mô hình hoạt hình vẽ bằng code (critterModels.ts), đứng trên mặt hành tinh, quay mặt về phía máy quay
  // (hơi nghiêng để thấy dáng 3D). Hiện ra bằng cách nảy to dần khi máy quay tới gần.
  type Live = { model: CritterModel; spot: Critter; phase: number; heading: number; pop: number }
  let critters: Live[] = []
  const critterGroup = new THREE.Group()
  pivot.add(critterGroup)
  const clearCritters = () => {
    for (const c of critters) critterGroup.remove(c.model.root)
    critters = []
  }
  const spotLocal = (s: Spot, out = new THREE.Vector3()) => {
    dirOf(s.lon, s.lat, out)
    if (s.plate >= 0 && s.plate < PLATE_COUNT) out.applyQuaternion(plates.forward[s.plate])
    return out
  }
  const setCritters = (list: Critter[] | undefined) => {
    clearCritters()
    for (const [i, spot] of (list ?? []).entries()) {
      const model = makeCritter(spot.kind)
      model.root.visible = false
      critterGroup.add(model.root)
      // Con lẻ quay sang trái, con chẵn sang phải một chút; thả xuống lần lượt.
      critters.push({ model, spot, phase: Math.random() * Math.PI * 2, heading: (i % 2 ? -1 : 1) * (0.35 + Math.random() * 0.25), pop: -i * 0.12 })
    }
  }

  // ---------- Trạng thái ----------
  const look: Look = {
    nebula: 1,
    sun: 0.15,
    size: 0,
    molten: 1,
    glow: 0,
    sea: 0,
    cont: 0,
    drift: 0,
    veg: 0,
    iceLat: 90,
    glacier: 0,
    arid: 0,
    city: 0,
    cloud: 0,
    cloudGray: 0,
    oxygen: 0,
    dust: 0,
    moon: 0,
    layers: 0,
    crust: 0,
  }
  let target: Look = { ...look }
  let step: (StepDef & { look: Look }) | null = null
  let stepTime = 0 // giây từ đầu bước
  let view: View = 'nebula'

  // Cảnh mặt đất (tạo khi cần) và màn tối để chuyển cảnh.
  let ground: GroundHandle | null = null
  let groundOn = false
  let groundEra = ''
  let fadeTimer = 0
  // Cảnh Hệ Mặt Trời (tạo khi cần).
  let cosmos: CosmosHandle | null = null
  let cosmosOn = false
  let cosmosStage = ''
  let names: CosmosNames | null = null
  const getCosmos = () => {
    if (!cosmos) {
      cosmos = createCosmos(renderer)
      cosmos.resize(width, height)
      cosmos.setInsets(insetTop, insetBottom, insetLeft)
      if (names) cosmos.setNames(names)
    }
    return cosmos
  }
  /** Cảnh đang thay cho hành tinh (mặt đất hoặc Hệ Mặt Trời), nếu có. */
  const side = () => (groundOn ? ground : cosmosOn ? cosmos : null)
  const getGround = () => {
    if (!ground) {
      ground = createGround(renderer)
      ground.resize(width, height)
      ground.setInsets(insetTop, insetBottom, insetLeft)
    }
    return ground
  }
  const veil = document.createElement('div')
  Object.assign(veil.style, { position: 'absolute', inset: '0', background: '#000', opacity: '0', transition: 'opacity 0.35s ease', pointerEvents: 'none' })
  host.appendChild(veil)

  // Máy quay: nhìn về `camLook`, theo hướng `camDir`, cách `camDist` (nội suy theo log để bay mượt).
  const camLook = new THREE.Vector3().copy(SUN_POS)
  const camDir = new THREE.Vector3(0, 0.62, 0.78).normalize()
  let camLogDist = Math.log(260)
  let zoom = 1
  let insetTop = 0
  let insetBottom = 0
  let insetLeft = 0
  let width = 1
  let height = 1

  let cut = 0
  let labelsOn = 0
  let userUntil = 0

  const fitDist = (radius: number) => {
    const free = Math.max(0.3, (height - insetTop - insetBottom) / height)
    const halfV = Math.atan(Math.tan((camera.fov * DEG) / 2) * free)
    const freeW = Math.max(0.3, (width - insetLeft) / width)
    const halfH = Math.atan(Math.tan((camera.fov * DEG) / 2) * camera.aspect * freeW)
    return radius / Math.sin(Math.min(halfV, halfH))
  }

  const viewTarget = (v: View): { look: THREE.Vector3; dir: THREE.Vector3; dist: number } => {
    const az = (step?.camAz ?? 0) * DEG
    const dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize().applyAxisAngle(UP, az)
    switch (v) {
      case 'nebula':
        return { look: SUN_POS.clone(), dir: new THREE.Vector3(0.1, 0.62, 0.78).normalize(), dist: 270 }
      case 'forming':
        return { look: new THREE.Vector3(), dir: dir(0.15, 0.32, 1), dist: Math.max(8, fitDist(3.2)) }
      case 'inside':
        return { look: new THREE.Vector3(), dir: dir(0, 0.62, 1), dist: fitDist(1.12) }
      case 'surface':
        return { look: new THREE.Vector3(), dir: dir(0, 0.18, 1), dist: Math.max(1.9, fitDist(0.78)) }
      default:
        return { look: new THREE.Vector3(), dir: dir(0, 0.2, 1), dist: fitDist(1.32) }
    }
  }

  // Hướng hành tinh để điểm `local` quay ra phía máy quay, cực bắc hướng lên.
  const facing = (local: THREE.Vector3, toward: THREE.Vector3) => {
    const f = local.clone().normalize()
    const nl = UP.clone().addScaledVector(f, -f.y)
    if (nl.lengthSq() < 1e-6) nl.set(0, 0, 1)
    nl.normalize()
    const a = new THREE.Matrix4().makeBasis(f, nl, new THREE.Vector3().crossVectors(f, nl))
    const c = toward.clone().normalize()
    const up = UP.clone().addScaledVector(c, -c.y).normalize()
    const b = new THREE.Matrix4().makeBasis(c, up, new THREE.Vector3().crossVectors(c, up))
    return new THREE.Quaternion().setFromRotationMatrix(b.multiply(a.transpose()))
  }

  // Hướng xoay mặc định: nghiêng trục một chút cho đẹp.
  pivot.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -18 * DEG)

  // ---------- Hoạt cảnh theo bước ----------
  let accrete = 1
  let impact = 0
  let flashCloud = 0
  let nextMeteor = 0
  let nextBolt = 0
  let theiaHit = false
  let asteroidHit = false
  let driftFrom = 0
  let sinkAmt = 0
  let convAmt = 0

  const startAction = () => {
    stepTime = 0
    theiaHit = false
    asteroidHit = false
    nextMeteor = 0.3
    nextBolt = 0.6
    const a = step?.action
    if (a === 'accrete') {
      accrete = 0
      look.size = 0.12
    }
    if (a === 'sunIgnite') look.sun = 0.15
    if (a === 'fillSea') look.sea = 0
    if (a === 'drift') {
      driftFrom = step?.driftFrom ?? look.drift
      look.drift = driftFrom
    }
    if (a === 'sink') look.layers = 0
    if (a === 'theia') {
      theia.visible = true
      look.moon = 0
    }
    if (a === 'moonForm') look.moon = 0
  }

  const setStep = (s: StepDef & { look: Look; chapter?: number }, instant = false) => {
    const prevView = view
    // Mặt đất: tải trước mô hình của thời kỳ này; vào / ra cảnh mặt đất qua màn tối.
    const chapterId = s.chapter !== undefined ? CHAPTERS[s.chapter]?.id : undefined
    if (chapterId && CHAPTERS[s.chapter!].steps.some((x) => x.view === 'ground')) getGround().preload(chapterId)
    const wantGround = s.view === 'ground' && !!chapterId
    const wantCosmos = s.view === 'cosmos' && !!s.cosmos
    if (wantGround !== groundOn || (wantGround && chapterId !== groundEra) || wantCosmos !== cosmosOn || (wantCosmos && s.cosmos !== cosmosStage)) {
      const apply = () => {
        groundOn = wantGround
        cosmosOn = wantCosmos
        if (wantGround && chapterId) {
          groundEra = chapterId
          getGround().setEra(chapterId)
        }
        if (wantCosmos && s.cosmos) {
          cosmosStage = s.cosmos
          getCosmos().setStage(s.cosmos)
        }
      }
      clearTimeout(fadeTimer)
      if (instant) apply()
      else {
        veil.style.opacity = '1'
        fadeTimer = window.setTimeout(() => {
          apply()
          veil.style.opacity = '0'
        }, 380)
      }
    }
    step = s
    view = s.view
    target = { ...s.look }
    zoom = 1
    userUntil = 0
    // Thiên thạch, chớp sáng của bước trước không bay sang bước này.
    for (const m of meteors) {
      m.active = false
      m.head.visible = false
      m.trail.forEach((t) => (t.visible = false))
    }
    for (const f of flashes) {
      f.active = false
      f.sprite.visible = false
    }
    impact = 0
    if (instant) {
      Object.assign(look, target)
      const vt = viewTarget(view)
      camLook.copy(vt.look)
      camDir.copy(vt.dir)
      camLogDist = Math.log(vt.dist)
      if (view === 'nebula') camLogDist = Math.log(vt.dist * 1.4)
    }
    labelsOn = s.labels ? labelsOn : 0
    setCritters(s.critters)
    if (s.action !== 'theia') theia.visible = false
    if (prevView === 'nebula' && view !== 'nebula') nextMeteor = 0
    startAction()
  }

  const setLabels = (labels: SceneLabels) => {
    names = labels
    cosmos?.setNames(labels)
    for (const key of Object.keys(labelSprites) as (keyof LayerLabels)[]) {
      const sprite = labelSprites[key]
      const { tex, aspect } = labelTexture(labels[key])
      sprite.material.map?.dispose()
      sprite.material.map = tex
      sprite.material.needsUpdate = true
      sprite.userData.aspect = aspect
    }
  }

  // ---------- Điều khiển: kéo xoay, chụm phóng to ----------
  const pointers = new Map<number, { x: number; y: number }>()
  let drag: { id: number; x: number; y: number } | null = null
  let pinch: { d: number; zoom: number } | null = null
  const vel = new THREE.Vector2()
  const pinchDist = () => {
    const [a, b] = [...pointers.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const rotateBy = (dx: number, dy: number) => {
    const k = (Math.PI / Math.max(320, Math.min(width, height))) * 1.1
    const qy = new THREE.Quaternion().setFromAxisAngle(UP, dx * k)
    const right = new THREE.Vector3().crossVectors(UP, camera.position.clone().normalize()).normalize()
    const qx = new THREE.Quaternion().setFromAxisAngle(right, -dy * k)
    pivot.quaternion.premultiply(qy).premultiply(qx)
  }
  const onPointerDown = (ev: PointerEvent) => {
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
    renderer.domElement.setPointerCapture(ev.pointerId)
    if (pointers.size === 2) {
      pinch = { d: pinchDist(), zoom }
      drag = null
      return
    }
    drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY }
    vel.set(0, 0)
  }
  const onPointerMove = (ev: PointerEvent) => {
    const pt = pointers.get(ev.pointerId)
    if (!pt) return
    pt.x = ev.clientX
    pt.y = ev.clientY
    if (pinch && pointers.size >= 2) {
      if (side()) {
        const d = pinchDist()
        side()?.zoom(pinch.d / Math.max(10, d))
        pinch.d = d
        return
      }
      zoom = THREE.MathUtils.clamp((pinch.zoom * pinch.d) / Math.max(10, pinchDist()), 0.45, 2.4)
      return
    }
    if (!drag || ev.pointerId !== drag.id || (view === 'nebula' && !side())) return
    const dx = ev.clientX - drag.x
    const dy = ev.clientY - drag.y
    drag.x = ev.clientX
    drag.y = ev.clientY
    if (side()) {
      side()?.look(dx, dy)
      return
    }
    rotateBy(dx, dy)
    vel.set(dx, dy)
    userUntil = performance.now() + USER_HOLD_MS
  }
  const onPointerUp = (ev: PointerEvent) => {
    pointers.delete(ev.pointerId)
    if (pointers.size < 2) pinch = null
    if (drag && ev.pointerId === drag.id) drag = null
  }
  const onWheel = (ev: WheelEvent) => {
    ev.preventDefault()
    if (side()) {
      side()?.zoom(Math.exp(ev.deltaY * 0.001))
      return
    }
    zoom = THREE.MathUtils.clamp(zoom * Math.exp(ev.deltaY * 0.001), 0.45, 2.4)
  }
  renderer.domElement.addEventListener('pointerdown', onPointerDown)
  renderer.domElement.addEventListener('pointermove', onPointerMove)
  renderer.domElement.addEventListener('pointerup', onPointerUp)
  renderer.domElement.addEventListener('pointercancel', onPointerUp)
  renderer.domElement.addEventListener('wheel', onWheel, { passive: false })

  // ---------- Kích thước ----------
  const applyOffset = () => {
    const shift = (insetTop - insetBottom) / 2
    camera.setViewOffset(width, height, -insetLeft / 2, -shift, width, height)
  }
  const resize = () => {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    renderer.setSize(width, height, false)
    post.resize(width, height)
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    applyOffset()
    ground?.resize(width, height)
    cosmos?.resize(width, height)
    nebulaMat.uniforms.uScale.value = renderer.getPixelRatio() * (height / 800) * 10
  }
  const ro = new ResizeObserver(resize)
  ro.observe(host)
  resize()

  // ---------- Vòng vẽ ----------
  const timer = new THREE.Timer()
  const tmp = new THREE.Vector3()
  const tmp2 = new THREE.Vector3()
  let raf = 0

  const tick = (now?: number) => {
    raf = requestAnimationFrame(tick)
    timer.update(now)
    const dt = Math.min(0.1, timer.getDelta())
    const time = timer.getElapsed()
    const sideScene = side()
    if (sideScene) {
      if (groundOn) post.setBloom(0.42, 1.15)
      else post.setBloom(0.3, 1.05)
      post.render(() => sideScene.render(dt), dt)
      return
    }
    stepTime += dt
    const k = 1 - Math.exp(-dt * LOOK_RATE)
    const action = step?.action

    // Trạng thái hành tinh tiến dần tới đích.
    for (const key of Object.keys(target) as (keyof Look)[]) {
      if (key === 'drift' && action === 'drift') continue
      if (key === 'size' && action === 'accrete') continue
      if (key === 'sea' && action === 'fillSea') continue
      if (key === 'layers' && action === 'sink') continue
      if (key === 'sun' && action === 'sunIgnite') continue
      if (key === 'moon' && (action === 'moonForm' || action === 'theia')) continue
      if (key === 'dust' && action === 'asteroid') continue
      const rate = key === 'iceLat' ? k * 0.6 : key === 'drift' ? k * 1.5 : k
      look[key] += (target[key] - look[key]) * rate
    }
    if (action === 'drift') look.drift = driftFrom + (target.drift - driftFrom) * ease((stepTime * 1000 - 600) / DRIFT_MS)
    if (action === 'fillSea') look.sea = target.sea * ease((stepTime - 0.5) / 7)
    if (action === 'sink') look.layers = target.layers * ease((stepTime - 0.8) / 7)
    if (action === 'sunIgnite') look.sun = 0.15 + (target.sun - 0.15) * ease((stepTime - 0.5) / 3.5)
    if (action === 'accrete') {
      accrete = ease((stepTime - 0.4) / 7.5)
      look.size = 0.12 + (target.size - 0.12) * accrete
    }

    // Trôi lục địa.
    plates.set(look.drift)

    // Mặt Trời.
    const sunB = look.sun
    sunCore.scale.setScalar(8 + 22 * sunB)
    sunHalo.scale.setScalar(30 + 140 * sunB)
    sunCore.material.opacity = 0.25 + 0.75 * sunB
    sunHalo.material.opacity = sunB * (0.35 + 0.05 * Math.sin(time * 2))
    sunLight.intensity = 0.4 + 2.2 * sunB

    // Tinh vân.
    nebulaMat.uniforms.uTime.value = time
    nebulaMat.uniforms.uOpacity.value = look.nebula

    // Hành tinh.
    const size = Math.max(0.001, look.size)
    pivot.scale.setScalar(size)
    pivot.visible = look.size > 0.01
    const u = planetUniforms
    u.uTime.value = time
    u.uMolten.value = look.molten
    u.uGlow.value = look.glow
    u.uSea.value = look.sea
    u.uCont.value = look.cont
    u.uVeg.value = look.veg
    u.uIceLat.value = look.iceLat
    u.uGlacier.value = look.glacier
    u.uArid.value = look.arid
    u.uCity.value = look.city
    u.uDust.value = look.dust
    u.uOxygen.value = look.oxygen
    const atmoCol = new THREE.Color().setRGB(0.95, 0.55, 0.3).lerp(new THREE.Color(0.3, 0.58, 1.0), look.oxygen)
    if (look.molten > 0.5) atmoCol.lerp(new THREE.Color(1, 0.4, 0.1), (look.molten - 0.5) * 2)
    u.uAtmoColor.value.copy(atmoCol)
    const atmoStrength = (1 - look.nebula * 0.8) * (0.35 + 0.65 * Math.max(look.oxygen, look.cloud * 0.6, 0.3))
    u.uAtmo.value = atmoStrength * (1 - cut / CUT_HALF)
    atmoUniforms.uColor.value.copy(atmoCol)
    atmoUniforms.uStrength.value = atmoStrength * 1.25 * (1 - cut / CUT_HALF) * (pivot.visible ? 1 : 0)
    atmo.scale.setScalar(size)
    atmo.visible = pivot.visible
    cloudUniforms.uTime.value = time
    cloudUniforms.uCloud.value = look.cloud
    cloudUniforms.uGray.value = look.cloudGray
    clouds.visible = look.cloud > 0.01 || look.dust > 0.01
    clouds.rotation.y = time * 0.006
    cloudShadow.visible = look.cloud > 0.04 && clouds.visible
    cloudShadow.rotation.y = clouds.rotation.y
    // Hướng Mặt Trời trong toạ độ riêng của lớp mây.
    critterTmp.inv.copy(pivot.quaternion).multiply(clouds.quaternion).invert()
    cloudShadowUniforms.uSunLocal.value.copy(cloudUniforms.uSun.value).normalize().applyQuaternion(critterTmp.inv)
    atmoUniforms.uWarm.value = look.oxygen

    // Bên trong.
    interiorUniforms.uTime.value = time
    interiorUniforms.uLayers.value = look.layers
    interiorUniforms.uMolten.value = 1 - Math.min(1, look.layers * 1.6)
    interiorUniforms.uCrust.value = look.crust
    sinkAmt += ((action === 'sink' ? 1 : 0) - sinkAmt) * k
    convAmt += ((action === 'convection' ? 1 : 0) - convAmt) * k
    interiorUniforms.uSink.value = sinkAmt
    interiorUniforms.uConv.value = convAmt

    // Máy quay.
    const vt = viewTarget(view)
    const kc = 1 - Math.exp(-dt * CAM_RATE)
    camLook.lerp(vt.look, kc)
    camDir.lerp(vt.dir, kc).normalize()
    const wantDist = view === 'nebula' ? vt.dist : vt.dist * zoom
    camLogDist += (Math.log(Math.max(1.12, wantDist)) - camLogDist) * kc
    const camDist = Math.exp(camLogDist)
    camera.position.copy(camLook).addScaledVector(camDir, camDist)
    camera.lookAt(camLook)
    camera.near = Math.max(0.005, camDist * 0.02)
    camera.far = camDist + 1500
    camera.updateProjectionMatrix()
    applyOffset()

    // Nêm cắt hướng về máy quay.
    const wantCut = view === 'inside' ? CUT_HALF : 0
    cut += (wantCut - cut) * (1 - Math.exp(-dt * 2.2))
    if (Math.abs(cut - wantCut) < 0.002) cut = wantCut
    const cutDir = tmp.set(camera.position.x, 0, camera.position.z)
    if (cutDir.lengthSq() < 1e-6) cutDir.set(0, 0, 1)
    cutDir.normalize().applyAxisAngle(UP, CUT_TURN)
    u.uCut.value = cut
    u.uCutDir.value.copy(cutDir)
    const showFaces = cut > 0.01 && pivot.visible
    faceA.visible = faceB.visible = showFaces
    if (showFaces) {
      const azC = Math.atan2(cutDir.x, cutDir.z)
      // Nửa hình tròn nằm theo trục +x của nó; xoay quanh trục đứng để +x chỉ theo hướng mép nêm.
      faceA.rotation.set(0, azC - Math.PI / 2 + cut, 0)
      faceB.rotation.set(0, azC - Math.PI / 2 - cut, 0)
      faceA.scale.setScalar(size)
      faceB.scale.setScalar(size)
    }

    // Tên các lớp.
    labelsOn += ((step?.labels && cut > CUT_HALF * 0.9 ? 1 : 0) - labelsOn) * (1 - Math.exp(-dt * 3))
    {
      const azC = Math.atan2(cutDir.x, cutDir.z)
      const edge = (a: number, r: number, y: number, out: THREE.Vector3) => out.set(Math.sin(a) * r, y, Math.cos(a) * r)
      const aA = azC + cut * 0.9
      const place = (s: THREE.Sprite, a: number, r: number, y: number, h: number) => {
        edge(a, r, y, s.position)
        s.position.multiplyScalar(size)
        const asp = (s.userData.aspect as number) ?? 3
        const scale = h * (camDist / 3)
        s.scale.set(scale * asp, scale, 1)
        s.material.opacity = labelsOn
        s.visible = labelsOn > 0.02
      }
      place(labelSprites.core, aA, 0.22, 0.04, 0.11)
      place(labelSprites.mantle, aA, 0.66, -0.42, 0.11)
      // Vỏ: phía trên quả cầu, gần mép cắt, để không tràn ra ngoài màn hình hẹp.
      place(labelSprites.crust, azC, 0.35, 1.12, 0.11)
    }

    // Xoay hành tinh: theo bé kéo, hoặc tự quay chỗ cần xem ra giữa, hoặc tự quay chậm.
    if (performance.now() < userUntil || drag) {
      if (!drag && vel.lengthSq() > 0.01) {
        rotateBy(vel.x, vel.y)
        vel.multiplyScalar(0.92)
      }
    } else if (step?.focus && view !== 'nebula') {
      const local = spotLocal(step.focus, tmp2)
      const want = facing(local, camDir.clone().applyAxisAngle(UP, 0))
      pivot.quaternion.slerp(want, 1 - Math.exp(-dt * 1.6))
    } else {
      const north = tmp2.set(0, 1, 0).applyQuaternion(pivot.quaternion)
      const sp = view === 'inside' ? 0.05 : 0.09
      pivot.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(north, sp * dt))
    }

    // Mặt Trăng.
    const moonA = time * 0.12
    moon.position.set(Math.cos(moonA) * MOON_ORBIT, Math.sin(moonA) * 0.25, -Math.sin(moonA) * MOON_ORBIT)
    if (view === 'inside' || view === 'surface') moon.position.multiplyScalar(1.6)
    moon.scale.setScalar(Math.max(0.001, look.moon))
    moon.visible = look.moon > 0.01
    moon.rotation.y = -moonA

    // Bụi đá gom lại.
    const swarmOn = action === 'accrete' ? 1 - ease((accrete - 0.75) / 0.25) : 0
    swarmMat.opacity += (swarmOn - swarmMat.opacity) * k * 2
    swarm.visible = swarmMat.opacity > 0.01
    if (swarm.visible) {
      for (let i = 0; i < SWARM; i++) {
        const s = swarmSeed[i]
        const r = Math.max(look.size * 1.02, s.r * (1 - accrete * 0.85))
        const a = s.a + time * (1.6 / Math.pow(s.r, 1.2)) * s.s
        swarmPos[i * 3] = Math.cos(a) * r
        swarmPos[i * 3 + 1] = s.y * r * 0.3 * (1 - accrete)
        swarmPos[i * 3 + 2] = Math.sin(a) * r
      }
      swarmGeo.attributes.position.needsUpdate = true
    }

    // Va chạm Theia → mảnh vỡ → vành đai → Mặt Trăng.
    const impactDir = tmp2.set(0.55, 0.25, 0.8).normalize()
    if (action === 'theia') {
      const T = 3.2
      const p = Math.min(1, stepTime / T)
      const start = new THREE.Vector3(6.5, 1.4, -3)
      const end = impactDir.clone().multiplyScalar(1.3)
      theia.position.copy(start).lerp(end, p * p)
      theia.visible = p < 1
      theiaUniforms.uTime.value = time
      if (p >= 1 && !theiaHit) {
        theiaHit = true
        flashAt(impactDir.clone().multiplyScalar(1.1), 5, 1.6)
        impact = 1
        rumble(1)
        look.molten = Math.max(look.molten, 0.9)
      }
    }
    impact = Math.max(0, impact - dt * 0.18)
    u.uImpact.value = impact
    u.uImpactDir.value.copy(impactDir).applyQuaternion(pivot.quaternion.clone().invert())

    let debrisOn = 0
    if (action === 'theia' && theiaHit) debrisOn = 1
    if (action === 'moonForm') debrisOn = 1 - ease((stepTime - 4) / 2)
    debrisMat.opacity += (debrisOn - debrisMat.opacity) * Math.min(1, dt * 4)
    debris.visible = debrisMat.opacity > 0.01
    if (debris.visible) {
      const te = action === 'theia' ? Math.max(0, stepTime - 3.2) : 6 + stepTime
      const toRing = ease((te - 0.8) / 3.5)
      const gather = action === 'moonForm' ? ease((stepTime - 0.5) / 4.5) : 0
      for (let i = 0; i < DEBRIS; i++) {
        const s = debrisSeed[i]
        const ej = tmp.copy(impactDir).multiplyScalar(1.05).addScaledVector(s.v, Math.min(te, 1.2) * s.sp * 0.9)
        const ra = s.ringA + time * s.w * 0.6
        const rx = Math.cos(ra) * s.ringR
        const rz = -Math.sin(ra) * s.ringR
        let x = ej.x + (rx - ej.x) * toRing
        let y = ej.y + (s.ringY - ej.y) * toRing
        let z = ej.z + (rz - ej.z) * toRing
        if (gather > 0) {
          x += (moon.position.x + s.v.x * 0.25 * (1 - gather) - x) * gather
          y += (moon.position.y + s.v.y * 0.25 * (1 - gather) - y) * gather
          z += (moon.position.z + s.v.z * 0.25 * (1 - gather) - z) * gather
        }
        debrisPos[i * 3] = x
        debrisPos[i * 3 + 1] = y
        debrisPos[i * 3 + 2] = z
      }
      debrisGeo.attributes.position.needsUpdate = true
    }
    if (action === 'moonForm') look.moon = ease((stepTime - 2.5) / 3.5)
    else if (action === 'theia') look.moon = 0

    // Thiên thạch.
    if (action === 'meteors' || (action === 'accrete' && accrete > 0.5)) {
      nextMeteor -= dt
      if (nextMeteor <= 0) {
        launchMeteor(false)
        nextMeteor = 0.25 + Math.random() * 0.5
      }
    }
    if (action === 'asteroid' && !asteroidHit && stepTime > 0.8 && !meteors.some((m) => m.active && m.big)) {
      const local = spotLocal({ lon: -89.5, lat: 21.3, plate: 0 }, new THREE.Vector3())
      launchMeteor(true, local)
      asteroidHit = true
    }
    for (const m of meteors) {
      if (!m.active) continue
      m.t += dt / m.dur
      const p = Math.min(1, m.t)
      const pos = tmp.copy(m.from).lerp(m.to, p * p)
      const sz = m.big ? 0.45 : 0.12
      m.head.position.copy(pos)
      m.head.scale.setScalar(sz)
      m.trail.forEach((s, i) => {
        const q = Math.max(0, p - (i + 1) * 0.025)
        s.position.copy(m.from).lerp(m.to, q * q)
        s.scale.setScalar(sz * (1 - i / 9))
        s.material.opacity = 0.7 * (1 - i / 8)
      })
      if (p >= 1) {
        m.active = false
        m.head.visible = false
        m.trail.forEach((s) => (s.visible = false))
        flashAt(m.to.clone().multiplyScalar(1.01), m.big ? 3 : 0.35, m.big ? 2.2 : 0.6)
        if (m.big && action === 'asteroid') {
          rumble(1)
          look.dust = 1
          target.dust = 0
          impact = 0.8
          u.uImpactDir.value.copy(m.to).applyQuaternion(pivot.quaternion.clone().invert())
        }
      }
    }
    // Sau va chạm: bụi mù tan dần.
    if (action === 'asteroid' && asteroidHit && look.dust > 0) look.dust = Math.max(0, look.dust - dt * 0.06)

    for (const f of flashes) {
      if (!f.active) continue
      f.t += dt / f.dur
      const a = 1 - f.t
      f.sprite.scale.setScalar(f.size * (0.4 + f.t * 0.9))
      f.sprite.material.opacity = Math.max(0, a)
      if (f.t >= 1) {
        f.active = false
        f.sprite.visible = false
      }
    }

    // Sấm chớp trong mây (mưa rất nhiều năm).
    if (action === 'storm') {
      nextBolt -= dt
      if (nextBolt <= 0) {
        const d = new THREE.Vector3().randomDirection()
        const w = worldOfLocal(d.clone())
        if (w.dot(camera.position.clone().normalize()) < 0.3) d.copy(camera.position).normalize().applyQuaternion(pivot.quaternion.clone().invert()).add(new THREE.Vector3().randomDirection().multiplyScalar(0.6)).normalize()
        cloudUniforms.uFlashDir.value.copy(d)
        flashCloud = 1
        nextBolt = 0.4 + Math.random() * 1.1
      }
    }
    flashCloud = Math.max(0, flashCloud - dt * 5)
    cloudUniforms.uFlash.value = flashCloud * (0.6 + 0.4 * Math.random())

    // Sinh vật.
    const near = THREE.MathUtils.smoothstep(3.4 * size, 2.5 * size, camDist) * (1 - cut / CUT_HALF)
    if (critters.length) {
      camera.updateMatrixWorld()
      const camUp = critterTmp.up.setFromMatrixColumn(camera.matrixWorld, 1)
      const invPivot = critterTmp.inv.copy(pivot.quaternion).invert()
      for (const c of critters) {
        c.pop = near > 0.5 ? Math.min(1, c.pop + dt * 1.6) : Math.max(c.pop > 0 ? 0 : c.pop, c.pop - dt * 3)
        const k = popScale(Math.max(0, c.pop))
        const root = c.model.root
        root.visible = k > 0.01
        if (!root.visible) continue
        const local = spotLocal(c.spot, tmp)
        const world = critterTmp.world.copy(local).applyQuaternion(pivot.quaternion)
        // Mặt quay về máy quay, đầu hướng lên trên màn hình, ngả ra sau một chút để thấy cả lưng.
        const toCam = critterTmp.toCam.copy(camera.position).sub(world).normalize()
        const up = critterTmp.upv.copy(camUp).addScaledVector(toCam, -camUp.dot(toCam)).normalize()
        const right = critterTmp.right.crossVectors(up, toCam).normalize()
        critterTmp.m.makeBasis(right, up, toCam)
        critterTmp.q.setFromRotationMatrix(critterTmp.m)
        const wander = c.spot.swim ? Math.sin(time * 0.5 + c.phase) * 0.5 : Math.sin(time * 0.3 + c.phase) * 0.15
        critterTmp.q2.setFromEuler(critterTmp.e.set(-0.32, c.heading + wander, 0))
        critterTmp.q.multiply(critterTmp.q2)
        root.quaternion.copy(invPivot).multiply(critterTmp.q)
        const s = 0.19 * (c.spot.size ?? 1)
        const bob = c.spot.swim ? Math.sin(time * 2 + c.phase) * 0.006 : 0
        // Đặt cao hơn mặt đất nửa bề dày mô hình để không lún vào hành tinh.
        root.position.copy(local).multiplyScalar(1.002 + s * 0.4 + bob)
        root.scale.setScalar(s * k)
        c.model.update(time + c.phase)
      }
    }

    post.setBloom(0.62, 0.95)
    post.render(() => renderer.render(scene, camera), dt)
  }
  raf = requestAnimationFrame(tick)

  return {
    setStep,
    replay() {
      if (cosmosOn) cosmos?.replay()
      if (step) {
        if (step.action === 'drift') look.drift = step.driftFrom ?? look.drift
        if (step.action === 'asteroid') look.dust = 0
        if (step.action === 'moonForm' || step.action === 'theia') look.moon = 0
        startAction()
      }
    },
    setLabels,
    groundLoad: () => (groundOn && ground ? ground.loadState() : null),
    retryGround: () => ground?.retryModels(),
    groundReady: (chapterId) => getGround().modelsReady(chapterId),
    setInsets(top, bottom, left = 0) {
      insetTop = top
      insetBottom = bottom
      insetLeft = left
      applyOffset()
      ground?.setInsets(top, bottom, left)
      cosmos?.setInsets(top, bottom, left)
    },
    destroy() {
      cancelAnimationFrame(raf)
      clearTimeout(fadeTimer)
      ground?.dispose()
      cosmos?.dispose()
      veil.remove()
      ro.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      renderer.domElement.removeEventListener('pointercancel', onPointerUp)
      renderer.domElement.removeEventListener('wheel', onWheel)
      clearCritters()
      disposeCritterModels()
      for (const s of Object.values(labelSprites)) s.material.map?.dispose()
      for (const d of disposables) d.dispose()
      post.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
