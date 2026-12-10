// Cảnh "đứng trên mặt đất" của trò Trái Đất ra đời: như đang sống trong từng thời kỳ. Có ngày và đêm
// (Mặt Trời mọc bên trái, lặn bên phải), mây trôi, sao, Mặt Trăng, mưa / tuyết / sấm chớp, núi lửa,
// thiên thạch, biển, dung nham, cây cối lay theo gió, con vật đi lại, ăn, gầm.
//
// Dùng chung bộ vẽ (renderer) với cảnh vũ trụ (EarthScene.ts): EarthScene gọi `render` thay cho cảnh của nó
// khi đang ở bước 'ground'. Cấu hình từng thời kỳ ở groundEras.ts, đồ vẽ bằng code ở groundProps.ts.
// Mô hình có chuyển động (khủng long, thú, cá) tải từ /assets/quaternius/<tên>.glb khi cần, nhớ lại để dùng tiếp.
//
// Đơn vị: mét. Chỗ đứng xem ở gốc toạ độ, lúc đầu nhìn về phía -z.

import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ERAS, type Era, type Fauna, type ModelId } from './groundEras'
import {
  addSway,
  fbm,
  makeFlyer,
  makeHouse,
  makeJellyfish,
  makeMammoth,
  makePlant,
  makeTrilobite,
  moonTexture,
  rng,
  softDot,
  type Creature,
  type Shared,
} from './groundProps'

export type GroundHandle = {
  /** Đổi sang thời kỳ (id trong story.ts). */
  setEra: (id: string) => void
  /** Tải trước mô hình của thời kỳ. */
  preload: (id: string) => void
  /** Cập nhật và vẽ một khung hình. */
  render: (dt: number) => void
  resize: (width: number, height: number) => void
  setInsets: (top: number, bottom: number, left?: number) => void
  /** Kéo để nhìn quanh. */
  look: (dx: number, dy: number) => void
  /** Phóng to / thu nhỏ (nhân góc nhìn). */
  zoom: (factor: number) => void
  /** Tình trạng tải mô hình của thời kỳ đang xem (cho màn hình tải). */
  loadState: () => ModelLoadState
  /** Huỷ các mô hình đang tải dở (mạng treo) rồi tải lại; mô hình tải lỗi cũng tải lại. */
  retryModels: () => void
  /** Mọi mô hình của thời kỳ (id trong story.ts) đã tải xong. */
  modelsReady: (id: string) => boolean
  dispose: () => void
}

/** Byte đã tải / tổng byte (total = 0 khi chưa biết cỡ, ví dụ máy chủ gửi file nén) của các mô hình còn thiếu. */
export type ModelLoadState = { pending: boolean; failed: boolean; loaded: number; total: number }

const MODEL_URL = (id: ModelId) => `/assets/quaternius/${id}.glb`
const SKY_R = 1500
const LAND_R = 900
/** smoothstep, cho phép hai mốc theo chiều ngược (a > b). */
const smooth = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const clamp = THREE.MathUtils.clamp

// ---------- Tải mô hình (nhớ lại để dùng tiếp) ----------

// Tải bằng fetch đọc theo luồng để đếm byte (thanh tiến độ của màn hình tải), rồi GLTFLoader đọc từ bộ nhớ.
const loader = new GLTFLoader()
type ModelEntry = { promise: Promise<GLTF>; loaded: number; total: number; done: boolean; failed: boolean; ctrl: AbortController }
const modelCache = new Map<ModelId, ModelEntry>()

async function fetchModel(id: ModelId, entry: ModelEntry): Promise<GLTF> {
  const r = await fetch(MODEL_URL(id), { signal: entry.ctrl.signal })
  if (!r.ok) throw new Error(`${id}.glb: HTTP ${r.status}`)
  // Không nén thì Content-Length là cỡ thật; có nén thì không biết cỡ thật.
  const len = Number(r.headers.get('content-length'))
  if (len && !r.headers.get('content-encoding')) entry.total = len
  let buf: ArrayBuffer
  if (!r.body) {
    buf = await r.arrayBuffer()
    entry.loaded = buf.byteLength
  } else {
    const reader = r.body.getReader()
    const chunks: Uint8Array[] = []
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      entry.loaded += value.length
    }
    const out = new Uint8Array(entry.loaded)
    let at = 0
    for (const c of chunks) {
      out.set(c, at)
      at += c.length
    }
    buf = out.buffer
  }
  entry.total = entry.loaded
  return loader.parseAsync(buf, '/assets/quaternius/')
}

function loadModel(id: ModelId): Promise<GLTF> {
  let entry = modelCache.get(id)
  if (!entry) {
    const e: ModelEntry = { promise: Promise.resolve(null as unknown as GLTF), loaded: 0, total: 0, done: false, failed: false, ctrl: new AbortController() }
    e.promise = fetchModel(id, e).then(
      (g) => {
        e.done = true
        return g
      },
      (err) => {
        e.failed = true
        throw err
      },
    )
    entry = e
    modelCache.set(id, e)
  }
  return entry.promise
}

/** Bỏ mô hình đang tải dở hoặc tải lỗi, để lần gọi loadModel sau tải lại từ đầu. */
function resetModel(id: ModelId) {
  const e = modelCache.get(id)
  if (!e || e.done) return
  e.ctrl.abort()
  modelCache.delete(id)
}

function modelsOf(era: Era): ModelId[] {
  const ids = new Set<ModelId>()
  for (const f of era.fauna) ids.add(f.model)
  for (const f of era.flora) if (!isCodePlant(f.kind)) ids.add(f.kind as ModelId)
  return [...ids]
}

const CODE_PLANTS = new Set(['fern', 'cycad', 'pine', 'snowPine', 'stromatolite', 'seaweed', 'sponge', 'horsetail', 'flower', 'grass'])
const isCodePlant = (k: string) => CODE_PLANTS.has(k)

// ---------- Shader dùng chung ----------

const NOISE_GLSL = `
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), u.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float gFbm(vec2 p) {
  float s = 0.0; float a = 0.5;
  for (int i = 0; i < 5; i++) { s += gNoise(p) * a; p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
`

const FOG_GLSL = `
uniform vec3 uFogColor;
uniform float uFogDensity;
vec3 applyFog(vec3 col, float dist) {
  float f = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  return mix(col, uFogColor, clamp(f, 0.0, 1.0));
}
`

const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`

const SKY_FRAG = `
uniform vec3 uTop;
uniform vec3 uHor;
uniform vec3 uDusk;
uniform vec3 uSun;
uniform vec3 uSunColor;
uniform float uSunSize;
uniform float uSunVis;
uniform float uDusky;
uniform float uCloud;
uniform vec3 uCloudColor;
uniform float uCloudLight;
uniform float uTime;
uniform float uSpace;
uniform float uFlash;
varying vec3 vDir;
${NOISE_GLSL}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHor, uTop, pow(clamp(h, 0.0, 1.0), 0.45));
  if (h < 0.0) col = uHor * mix(1.0, 0.7, clamp(-h * 4.0, 0.0, 1.0));

  // Ráng chiều / bình minh phía Mặt Trời.
  vec2 dh = normalize(d.xz + 1e-5);
  vec2 sh = normalize(uSun.xz + 1e-5);
  float toward = pow(dot(dh, sh) * 0.5 + 0.5, 3.0);
  col = mix(col, uDusk, uDusky * toward * exp(-max(h, 0.0) * 4.5) * 0.95);

  // Vũ trụ: tinh vân và dải bụi quanh Mặt Trời.
  if (uSpace > 0.5) {
    vec2 sp = vec2(atan(d.z, d.x) * 1.6, d.y * 3.0);
    float n = gFbm(sp * 1.3 + vec2(uTime * 0.004, 0.0));
    float n2 = gFbm(sp * 2.7 - 9.0);
    float band = exp(-abs(d.y - 0.05 * sin(atan(d.z, d.x) * 2.0)) * 5.0);
    vec3 neb = mix(vec3(0.35, 0.1, 0.45), vec3(0.95, 0.45, 0.2), n2) * pow(n, 2.2) * 1.4;
    col = neb * (0.25 + band) + vec3(0.9, 0.55, 0.3) * band * 0.22 * (0.5 + toward);
  }

  // Mây.
  float cover = 0.0;
  if (uCloud > 0.0 && h > 0.0) {
    vec2 uv = d.xz / (h + 0.12) * 1.1 + vec2(uTime * 0.008, uTime * 0.003);
    float n = gFbm(uv * 1.2);
    cover = smoothstep(1.0 - uCloud * 0.75, 1.15 - uCloud * 0.75, n + 0.25) * smoothstep(0.0, 0.18, h);
    float lit = 0.75 + 0.35 * gFbm(uv * 2.4 + 3.0);
    vec3 cc = uCloudColor * uCloudLight * lit + uDusk * uDusky * toward * 0.45;
    col = mix(col, cc, cover * 0.92);
  }

  // Mặt Trời.
  float sd = dot(d, uSun);
  float r = 0.028 * uSunSize;
  float disc = smoothstep(cos(r), cos(r * 0.8), sd);
  float halo = pow(max(sd, 0.0), 260.0 / uSunSize) * 1.4 + pow(max(sd, 0.0), 10.0) * 0.18;
  col += uSunColor * (disc * 7.0 + halo) * uSunVis * (1.0 - cover * 0.85);

  col += vec3(0.75, 0.8, 1.0) * uFlash;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

const WATER_VERT = `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

const WATER_FRAG = `
uniform vec3 uColor;
uniform vec3 uDeep;
uniform vec3 uSkyTop;
uniform vec3 uSkyHor;
uniform vec3 uSun;
uniform vec3 uSunColor;
uniform float uTime;
uniform float uWaves;
uniform float uDay;
uniform float uRain;
varying vec3 vW;
float uNear;
float uFw;
${FOG_GLSL}
// Bỏ dần sóng nhỏ hơn cỡ một điểm ảnh (ở xa), tránh vằn sọc (răng cưa) trên mặt biển.
float aa(float f) { return 1.0 - smoothstep(0.6, 2.4, f * uFw); }
float wave(vec2 p) {
  return sin(p.x * 0.35 + uTime * 1.1) * 0.5 * aa(0.35) + sin(p.y * 0.47 - uTime * 0.9 + p.x * 0.2) * 0.35 * aa(0.52)
    + sin((p.x + p.y) * 1.3 + uTime * 2.0) * 0.15 * aa(1.84) + sin((p.x - p.y) * 2.7 - uTime * 2.6) * 0.08 * aa(3.8)
    + sin(p.x * 6.1 + p.y * 3.3 + uTime * 4.0) * 0.03 * (1.0 + uRain) * uNear * aa(6.9);
}
void main() {
  vec2 p = vW.xz;
  uFw = length(fwidth(vW.xz));
  float dist0 = length(cameraPosition - vW);
  uNear = 1.0 / (1.0 + dist0 * 0.08);
  float e = 0.15;
  float a = 0.12 * uWaves / (1.0 + dist0 * 0.02);
  vec3 N = normalize(vec3(-(wave(p + vec2(e, 0.0)) - wave(p - vec2(e, 0.0))) * a / e, 1.0, -(wave(p + vec2(0.0, e)) - wave(p - vec2(0.0, e))) * a / e));
  vec3 V = normalize(cameraPosition - vW);
  float dist = length(cameraPosition - vW);
  float fres = 0.06 + 0.94 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 R = reflect(-V, N);
  vec3 sky = mix(uSkyHor, uSkyTop, pow(clamp(R.y, 0.0, 1.0), 0.5));
  vec3 body = mix(uColor, uDeep, smoothstep(5.0, 80.0, dist)) * (0.25 + 0.75 * uDay);
  vec3 col = mix(body, sky, fres);
  col += uSunColor * pow(max(dot(R, uSun), 0.0), 180.0) * 4.0 * uDay;
  col = applyFog(col, dist);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

const LAVA_FRAG = `
uniform float uTime;
uniform float uCrust;
uniform float uDay;
varying vec3 vW;
${NOISE_GLSL}
${FOG_GLSL}
void main() {
  vec2 p = vW.xz * 0.09;
  vec2 flow = vec2(uTime * 0.035, uTime * 0.018);
  float n = gFbm(p + flow);
  float m = gFbm(p * 2.3 - flow * 1.7 + 4.0);
  // uCrust: phần mặt dung nham đã nguội thành vỏ đá đen (0 = toàn dung nham đỏ, 1 = gần như toàn đá).
  float v = n * 0.75 + m * 0.75 - 0.25;
  float crust = 1.0 - smoothstep(uCrust - 0.08, uCrust + 0.04, v);
  float crack = 1.0 - smoothstep(0.0, 0.05, abs(m - 0.5));
  vec3 hot = mix(vec3(0.85, 0.1, 0.01), vec3(1.5, 0.42, 0.04), smoothstep(0.35, 0.75, m));
  hot *= 0.85 + 0.15 * sin(uTime * 2.0 + n * 12.0);
  vec3 rock = vec3(0.06, 0.045, 0.04) * (0.4 + 0.6 * uDay);
  vec3 col = mix(hot, rock, crust) + hot * crack * crust * 0.5;
  float dist = length(cameraPosition - vW);
  col = applyFog(col, dist * 0.8);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

const PUFF_VERT = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uScale;
uniform float uFogDensity;
varying float vA;
varying vec3 vC;
varying float vFog;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale / max(0.1, -mv.z);
  vA = aAlpha;
  vC = aColor;
  float d = -mv.z;
  vFog = clamp(1.0 - exp(-uFogDensity * uFogDensity * d * d), 0.0, 1.0);
}
`

const PUFF_FRAG = `
uniform sampler2D uTex;
uniform vec3 uFogColor;
uniform float uFogMix;
varying float vA;
varying vec3 vC;
varying float vFog;
void main() {
  float a = texture2D(uTex, gl_PointCoord).a * vA;
  if (a < 0.003) discard;
  gl_FragColor = vec4(mix(vC, uFogColor, vFog * uFogMix), a * (1.0 - vFog * (1.0 - uFogMix)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

// ---------- Hạt bay (khói, hơi nước, bụi, tuyết, bọt, tia lửa) ----------

class Puffs {
  readonly points: THREE.Points
  private readonly pos: Float32Array
  private readonly vel: Float32Array
  private readonly size: Float32Array
  private readonly alpha: Float32Array
  private readonly color: Float32Array
  private readonly life: Float32Array
  private readonly maxLife: Float32Array
  private readonly grow: Float32Array
  private readonly peak: Float32Array
  private next = 0
  gravity = 0
  drag = 0
  readonly material: THREE.ShaderMaterial

  readonly n: number

  constructor(
    n: number,
    tex: THREE.Texture,
    uniforms: { uScale: { value: number }; uFogColor: { value: THREE.Color }; uFogDensity: { value: number } },
    additive = false,
  ) {
    this.n = n
    this.pos = new Float32Array(n * 3)
    this.vel = new Float32Array(n * 3)
    this.size = new Float32Array(n)
    this.alpha = new Float32Array(n)
    this.color = new Float32Array(n * 3)
    this.life = new Float32Array(n)
    this.maxLife = new Float32Array(n)
    this.grow = new Float32Array(n)
    this.peak = new Float32Array(n)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1))
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1))
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.color, 3))
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: tex }, uScale: uniforms.uScale, uFogColor: uniforms.uFogColor, uFogDensity: uniforms.uFogDensity, uFogMix: { value: additive ? 0 : 1 } },
      vertexShader: PUFF_VERT,
      fragmentShader: PUFF_FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    })
    this.points = new THREE.Points(geo, this.material)
    this.points.frustumCulled = false
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, color: THREE.Color, peak = 1, grow = 0) {
    const i = this.next
    this.next = (this.next + 1) % this.n
    this.pos.set([x, y, z], i * 3)
    this.vel.set([vx, vy, vz], i * 3)
    this.size[i] = size
    this.life[i] = 0
    this.maxLife[i] = life
    this.grow[i] = grow
    this.peak[i] = peak
    this.color.set([color.r, color.g, color.b], i * 3)
  }

  update(dt: number) {
    const damp = Math.exp(-this.drag * dt)
    for (let i = 0; i < this.n; i++) {
      if (this.maxLife[i] <= 0) continue
      this.life[i] += dt
      const t = this.life[i] / this.maxLife[i]
      if (t >= 1) {
        this.maxLife[i] = 0
        this.alpha[i] = 0
        continue
      }
      const k = i * 3
      this.vel[k] *= damp
      this.vel[k + 1] = this.vel[k + 1] * damp - this.gravity * dt
      this.vel[k + 2] *= damp
      this.pos[k] += this.vel[k] * dt
      this.pos[k + 1] += this.vel[k + 1] * dt
      this.pos[k + 2] += this.vel[k + 2] * dt
      this.size[i] += this.grow[i] * dt
      this.alpha[i] = this.peak[i] * Math.min(1, t * 6) * (1 - t)
    }
    const g = this.points.geometry
    g.attributes.position.needsUpdate = true
    g.attributes.aSize.needsUpdate = true
    g.attributes.aAlpha.needsUpdate = true
    g.attributes.aColor.needsUpdate = true
  }

  dispose() {
    this.points.geometry.dispose()
    this.material.dispose()
  }
}

// ---------- Con vật đi lại ----------

type Walker = {
  obj: THREE.Object3D
  mixer?: THREE.AnimationMixer
  actions: Record<string, THREE.AnimationAction>
  current?: THREE.AnimationAction
  creature?: Creature
  spec: Fauna
  x: number
  z: number
  y: number
  heading: number
  tx: number
  tz: number
  state: 'walk' | 'rest'
  timer: number
  leader?: Walker
  offset: THREE.Vector2
  moving: number
  /** Cá: tâm vòng bơi, bán kính, góc, độ cao. */
  swim?: { cx: number; cz: number; r: number; a: number; y: number; dir: number }
}

export function createGround(renderer: THREE.WebGLRenderer): GroundHandle {
  renderer.shadowMap.enabled = true

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, SKY_R * 1.2)
  camera.rotation.order = 'YXZ'
  let width = 1
  let height = 1
  let insetTop = 0
  let insetBottom = 0
  let insetLeft = 0
  let fovZoom = 1

  const shared: Shared = { uTime: { value: 0 } }
  const dotTex = softDot()
  const moonTex = moonTexture()
  const fogUniforms = { uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0.003 } }
  const puffUniforms = { uScale: { value: 400 }, ...fogUniforms }

  // ---------- Bầu trời ----------
  const skyUniforms = {
    uTop: { value: new THREE.Color() },
    uHor: { value: new THREE.Color() },
    uDusk: { value: new THREE.Color() },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color() },
    uSunSize: { value: 1 },
    uSunVis: { value: 1 },
    uDusky: { value: 0 },
    uCloud: { value: 0 },
    uCloudColor: { value: new THREE.Color() },
    uCloudLight: { value: 1 },
    uTime: shared.uTime,
    uSpace: { value: 0 },
    uFlash: { value: 0 },
  }
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(SKY_R, 48, 24),
    new THREE.ShaderMaterial({ uniforms: skyUniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false }),
  )
  sky.renderOrder = -10
  sky.frustumCulled = false
  scene.add(sky)

  // Sao.
  const starMat = new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false })
  {
    const N = 2400
    const pos = new Float32Array(N * 3)
    const col = new Float32Array(N * 3)
    const v = new THREE.Vector3()
    for (let i = 0; i < N; i++) {
      v.randomDirection()
      if (v.y < -0.1) v.y = -v.y
      v.multiplyScalar(SKY_R * 0.9)
      pos.set([v.x, v.y, v.z], i * 3)
      const b = 0.4 + Math.random() * 0.6
      const t = Math.random()
      const c = t < 0.15 ? [1, 0.85, 0.7] : t < 0.3 ? [0.75, 0.85, 1] : [1, 1, 1]
      col.set([c[0] * b, c[1] * b, c[2] * b], i * 3)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const stars = new THREE.Points(geo, starMat)
    stars.renderOrder = -9
    stars.frustumCulled = false
    sky.add(stars)
  }

  // Mặt Trăng.
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, fog: false, depthWrite: false, transparent: true }))
  moon.renderOrder = -8
  sky.add(moon)

  // ---------- Ánh sáng ----------
  const sunLight = new THREE.DirectionalLight(0xffffff, 2)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.camera.left = -45
  sunLight.shadow.camera.right = 45
  sunLight.shadow.camera.top = 45
  sunLight.shadow.camera.bottom = -45
  sunLight.shadow.camera.near = 1
  sunLight.shadow.camera.far = 400
  sunLight.shadow.bias = -0.0004
  sunLight.shadow.normalBias = 0.04
  scene.add(sunLight, sunLight.target)
  const moonLight = new THREE.DirectionalLight(0x8aa4ff, 0.3)
  scene.add(moonLight)
  // Ánh sáng phụ từ phía sau lưng người xem, để con vật, cây cối không bị tối đen khi ngược nắng.
  const fillLight = new THREE.DirectionalLight(0xffffff, 0.5)
  scene.add(fillLight, fillLight.target)
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1)
  scene.add(hemi)

  scene.fog = new THREE.FogExp2(0xffffff, 0.003)
  const fog = scene.fog as THREE.FogExp2

  // ---------- Thế giới của thời kỳ đang xem ----------
  let eraId = ''
  let era: Era | null = null
  let world: THREE.Group | null = null
  let disposables: { dispose: () => void }[] = []
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o)
    return o
  }
  let token = 0
  let heightAt: (x: number, z: number) => number = () => 0
  let walkers: Walker[] = []
  let creatures: { c: Creature; move: (dt: number, time: number) => void }[] = []
  let puffs: Puffs[] = []
  let volcanoTops: THREE.Vector3[] = []
  let smoke: Puffs | null = null
  let sparks: Puffs | null = null
  let weather: Puffs | null = null
  let rain: THREE.LineSegments | null = null
  let bubbles: Puffs | null = null
  let bubbleSources: THREE.Vector3[] = []
  let dust: Puffs | null = null
  let windowMat: THREE.MeshStandardMaterial | null = null
  let aurora: THREE.ShaderMaterial | null = null
  let floating: THREE.InstancedMesh | null = null
  let floatingData: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; s: number; w: THREE.Vector3 }[] = []
  const waterMats: THREE.ShaderMaterial[] = []
  const lavaMats: THREE.ShaderMaterial[] = []
  let terrainShader: { uniforms: Record<string, THREE.IUniform> } | null = null
  let underSurface: THREE.ShaderMaterial | null = null
  let shafts: THREE.Mesh[] = []
  type Meteor = { line: THREE.Line; pos: THREE.Vector3; vel: THREE.Vector3; life: number }
  let meteors: Meteor[] = []
  let meteorWait = 2
  let bolt: THREE.Line | null = null
  let boltLife = 0
  let nextBolt = 4
  let flash = 0
  let dayT = 0.3
  let yaw = 0
  let pitch = 0.02
  let userUntil = 0
  let lookAuto = 0

  const clearWorld = () => {
    if (world) scene.remove(world)
    for (const w of walkers) w.mixer?.stopAllAction()
    for (const d of disposables) d.dispose()
    disposables = []
    walkers = []
    creatures = []
    puffs = []
    volcanoTops = []
    smoke = sparks = weather = bubbles = dust = null
    rain = null
    bubbleSources = []
    windowMat = null
    aurora = null
    floating = null
    floatingData = []
    waterMats.length = 0
    lavaMats.length = 0
    terrainShader = null
    underSurface = null
    shafts = []
    meteors = []
    bolt = null
    world = null
  }

  // ---------- Mô hình của thời kỳ đang xem ----------
  /** Mô hình đã đặt vào cảnh của thời kỳ đang xem. */
  const added = new Set<ModelId>()
  /** Đặt một mô hình đã tải vào cảnh (build gán lại cho mỗi thời kỳ). */
  let placeModel: (id: ModelId, gltf: GLTF) => void = () => {}
  const loadEraModels = (e: Era, my: number) => {
    for (const id2 of modelsOf(e)) {
      if (added.has(id2)) continue
      loadModel(id2).then(
        (gltf) => {
          if (my !== token || added.has(id2)) return
          added.add(id2)
          placeModel(id2, gltf)
        },
        () => {},
      )
    }
  }

  // ---------- Dựng một thời kỳ ----------
  const build = (id: string) => {
    clearWorld()
    const e = ERAS[id]
    era = e
    eraId = id
    if (!e) return
    const my = ++token
    const W = new THREE.Group()
    world = W
    scene.add(W)
    const r = rng(id.length * 977 + id.charCodeAt(0) * 31)
    const g = e.ground
    const waterLevel = e.water?.level ?? e.lava?.level ?? -999

    // Độ cao mặt đất.
    const rice = e.extras.includes('rice') ? { x: 16, z: -34, w: 30, d: 18, h: -0.25 } : null
    heightAt = (x, z) => {
      const d = Math.hypot(x, z)
      let h = fbm(x * 0.018 + 3.1, z * 0.018 - 1.7, 4) * g.rough * 1.6 + fbm(x * 0.09, z * 0.09, 2) * g.rough * 0.25
      h *= 0.25 + 0.75 * smooth(d, 2, 14)
      let far = smooth(d, 110, 320)
      if (e.basin) {
        const ang = Math.abs(Math.atan2(x, -z))
        const half = (e.basin.width ?? 1.6) / 2
        const inCone = smooth(ang, half, half - 0.35)
        const k = smooth(d, e.basin.from, e.basin.from + 18) * inCone
        h -= k * e.basin.depth
        far *= 1 - inCone
      }
      const ridge = 1 - Math.abs(fbm(x * 0.005 + 7, z * 0.005 - 3, 4))
      h += far * g.mountains * (0.35 + 0.65 * ridge * ridge)
      if (rice) {
        const k = smooth(Math.abs(x - rice.x), rice.w / 2 + 6, rice.w / 2) * smooth(Math.abs(z - rice.z), rice.d / 2 + 6, rice.d / 2)
        h = h * (1 - k) + rice.h * k
      }
      if (e.underwater) h = fbm(x * 0.03, z * 0.03, 3) * g.rough + smooth(d, 40, 120) * 14 * (0.5 + 0.5 * fbm(x * 0.01, z * 0.01, 2))
      // Gò đất chỗ đứng xem. Mép gò lồi lõm theo góc (không tròn đều), để không thành một đường cong trơn ở đáy màn hình.
      if (e.perch > 0) {
        const a = Math.atan2(x, -z)
        const rim = 10 + fbm(Math.cos(a) * 1.6 + 5.3, Math.sin(a) * 1.6 - 2.1, 3) * 7
        h += e.perch * (1 - smooth(d, 2.5, rim)) + (1 - smooth(d, 1, rim + 2)) * fbm(x * 0.35 + 9, z * 0.35, 2) * 0.35
      }
      return h
    }

    // Mặt đất: lưới tròn, dày ở gần, thưa ở xa.
    {
      const RINGS = 110
      const SEG = 180
      const pos: number[] = []
      const col: number[] = []
      const idx: number[] = []
      const cLow = new THREE.Color(g.low)
      const cHigh = new THREE.Color(g.high)
      const cRock = new THREE.Color(g.rock)
      const cSnow = new THREE.Color(0xf2f6fa)
      const cShore = new THREE.Color(g.kind === 'grass' || g.kind === 'red' ? 0xb8a478 : 0x2a2420)
      const c = new THREE.Color()
      pos.push(0, heightAt(0, 0), 0)
      col.push(cLow.r, cLow.g, cLow.b)
      for (let i = 1; i <= RINGS; i++) {
        const rr = LAND_R * Math.pow(i / RINGS, 2.2)
        for (let j = 0; j < SEG; j++) {
          const a = (j / SEG) * Math.PI * 2 + (i % 2) * (Math.PI / SEG)
          const x = Math.cos(a) * rr
          const z = Math.sin(a) * rr
          const y = heightAt(x, z)
          pos.push(x, y, z)
          const e1 = 0.6
          const slope = Math.min(1, Math.hypot(heightAt(x + e1, z) - y, heightAt(x, z + e1) - y) / e1)
          const n = fbm(x * 0.06 + 11, z * 0.06, 3) * 0.5 + 0.5
          c.copy(cLow).lerp(cHigh, n)
          if (g.kind === 'snow') c.copy(n > 0.48 ? cSnow : cLow).lerp(cHigh, 0.15)
          if (g.kind === 'ice') c.lerp(new THREE.Color(0xa8c8e0), smooth(Math.abs(fbm(x * 0.2, z * 0.2, 2)), 0.08, 0.0) * 0.6)
          c.lerp(cRock, smooth(slope, 0.35, 0.75))
          if (g.snowLine !== undefined) c.lerp(cSnow, smooth(y, g.snowLine, g.snowLine + 8))
          if (e.water && !e.underwater) c.lerp(cShore, smooth(y, waterLevel + 1.2, waterLevel + 0.2))
          c.multiplyScalar(0.92 + fbm(x * 0.5, z * 0.5, 2) * 0.1)
          col.push(c.r, c.g, c.b)
        }
      }
      for (let j = 0; j < SEG; j++) idx.push(0, 1 + ((j + 1) % SEG), 1 + j)
      for (let i = 1; i < RINGS; i++) {
        const a0 = 1 + (i - 1) * SEG
        const b0 = 1 + i * SEG
        for (let j = 0; j < SEG; j++) {
          const j1 = (j + 1) % SEG
          if (i % 2 === 1) {
            idx.push(a0 + j, a0 + j1, b0 + j)
            idx.push(a0 + j1, b0 + j1, b0 + j)
          } else {
            idx.push(a0 + j, a0 + j1, b0 + j1)
            idx.push(a0 + j, b0 + j1, b0 + j)
          }
        }
      }
      const geo = track(new THREE.BufferGeometry())
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
      geo.setIndex(idx)
      geo.computeVertexNormals()
      const mat = track(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: g.kind === 'ice' ? 0.35 : 0.95, metalness: 0 }))
      if (e.underwater) {
        // Vân sáng của nắng xuyên qua mặt nước nhảy múa dưới đáy biển.
        mat.onBeforeCompile = (sh) => {
          sh.uniforms.uTime = shared.uTime
          sh.uniforms.uCaustic = { value: 0 }
          terrainShader = sh
          sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
          sh.fragmentShader =
            'uniform float uTime;\nuniform float uCaustic;\nvarying vec3 vWPos;\n' +
            sh.fragmentShader.replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
              vec2 cp = vWPos.xz * 0.55;
              float c1 = sin(cp.x * 2.1 + uTime * 1.1 + sin(cp.y * 1.7 + uTime * 0.8) * 1.6);
              float c2 = sin(cp.y * 2.3 - uTime * 0.9 + sin(cp.x * 1.9 - uTime * 0.7) * 1.6);
              float ca = pow(1.0 - abs(c1 * c2), 6.0);
              totalEmissiveRadiance += vec3(0.55, 0.85, 1.0) * ca * uCaustic * diffuseColor.rgb;`,
            )
        }
        mat.customProgramCacheKey = () => 'groundCaustic'
      }
      const land = new THREE.Mesh(geo, mat)
      land.receiveShadow = true
      W.add(land)
    }

    // Biển / hồ.
    if (e.water && !e.underwater) {
      const mat = track(
        new THREE.ShaderMaterial({
          uniforms: {
            uColor: { value: new THREE.Color(e.water.color) },
            uDeep: { value: new THREE.Color(e.water.deep) },
            uSkyTop: skyUniforms.uTop,
            uSkyHor: skyUniforms.uHor,
            uSun: skyUniforms.uSun,
            uSunColor: skyUniforms.uSunColor,
            uTime: shared.uTime,
            uWaves: { value: e.water.waves },
            uDay: { value: 1 },
            uRain: { value: e.rain ?? 0 },
            ...fogUniforms,
          },
          vertexShader: WATER_VERT,
          fragmentShader: WATER_FRAG,
        }),
      )
      waterMats.push(mat)
      const water = new THREE.Mesh(track(new THREE.CircleGeometry(LAND_R, 64).rotateX(-Math.PI / 2)), mat)
      water.position.y = e.water.level
      W.add(water)
    }
    if (rice && e.water) {
      // Ruộng lúa: nước ruộng và các khóm lúa xanh.
      const paddyMat = waterMats[0]
      const paddy = new THREE.Mesh(track(new THREE.PlaneGeometry(rice.w, rice.d).rotateX(-Math.PI / 2)), paddyMat)
      paddy.position.set(rice.x, rice.h + 0.08, rice.z)
      W.add(paddy)
      const blade = track(new THREE.ConeGeometry(0.06, 0.55, 3).translate(0, 0.27, 0))
      const riceMat = track(new THREE.MeshStandardMaterial({ color: 0x7ab83a, flatShading: true, roughness: 0.8 }))
      addSway(riceMat, shared, 0.3)
      const N = 1400
      const im = new THREE.InstancedMesh(blade, riceMat, N)
      const m4 = new THREE.Matrix4()
      const q = new THREE.Quaternion()
      const s = new THREE.Vector3()
      let k = 0
      for (let i = 0; i < 40 && k < N; i++)
        for (let j = 0; j < 35 && k < N; j++) {
          const x = rice.x - rice.w / 2 + 1 + (i / 39) * (rice.w - 2) + (r() - 0.5) * 0.2
          const z = rice.z - rice.d / 2 + 1 + (j / 34) * (rice.d - 2) + (r() - 0.5) * 0.2
          q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.3))
          s.setScalar(0.8 + r() * 0.5)
          m4.compose(new THREE.Vector3(x, rice.h + 0.05, z), q, s)
          im.setMatrixAt(k++, m4)
        }
      im.count = k
      im.castShadow = true
      W.add(im)
    }

    // Dung nham.
    if (e.lava) {
      const mat = track(
        new THREE.ShaderMaterial({
          uniforms: { uTime: shared.uTime, uCrust: { value: e.lava.crust }, uDay: { value: 1 }, ...fogUniforms },
          vertexShader: WATER_VERT,
          fragmentShader: LAVA_FRAG,
        }),
      )
      lavaMats.push(mat)
      const lava = new THREE.Mesh(track(new THREE.CircleGeometry(LAND_R, 64).rotateX(-Math.PI / 2)), mat)
      lava.position.y = e.lava.level
      W.add(lava)
      // Hơi nóng bốc lên từ dung nham.
      smoke = new Puffs(900, dotTex, puffUniforms)
      smoke.drag = 0.3
      track(smoke)
      W.add(smoke.points)
      puffs.push(smoke)
      sparks = new Puffs(400, dotTex, puffUniforms, true)
      sparks.gravity = 9
      track(sparks)
      W.add(sparks.points)
      puffs.push(sparks)
    }

    // Dưới biển: mặt nước nhìn từ dưới lên, các vệt nắng.
    if (e.underwater) {
      const u = e.underwater
      underSurface = track(
        new THREE.ShaderMaterial({
          uniforms: { uTime: shared.uTime, uColor: { value: new THREE.Color(u.color) }, uDay: { value: 1 }, ...fogUniforms },
          vertexShader: WATER_VERT,
          fragmentShader: `
            uniform float uTime; uniform vec3 uColor; uniform float uDay; varying vec3 vW;
            ${NOISE_GLSL}
            ${FOG_GLSL}
            void main() {
              vec2 p = vW.xz * 0.12;
              float n = gFbm(p + vec2(uTime * 0.05, uTime * 0.03)) ;
              float m = gFbm(p * 2.5 - vec2(uTime * 0.08, 0.0));
              vec3 col = mix(uColor * 1.6, vec3(0.75, 0.95, 1.0), smoothstep(0.45, 0.8, n * 0.6 + m * 0.5)) * (0.2 + 0.8 * uDay);
              float d = length(cameraPosition - vW);
              col = mix(col, uFogColor, clamp(1.0 - exp(-uFogDensity * uFogDensity * d * d * 0.35), 0.0, 1.0));
              gl_FragColor = vec4(col, 1.0);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`,
          side: THREE.DoubleSide,
        }),
      )
      const surf = new THREE.Mesh(track(new THREE.PlaneGeometry(600, 600).rotateX(Math.PI / 2)), underSurface)
      surf.position.y = u.surface
      W.add(surf)
      const shaftMat = track(
        new THREE.ShaderMaterial({
          uniforms: { uTime: shared.uTime, uDay: { value: 1 } },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
          fragmentShader: `uniform float uTime; uniform float uDay; varying vec2 vUv;
            void main(){ float a = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x) * smoothstep(0.0, 0.8, vUv.y) * 0.16 * uDay;
              a *= 0.6 + 0.4 * sin(uTime * 0.7 + vUv.y * 3.0);
              gl_FragColor = vec4(vec3(0.7, 0.95, 1.0) * a, 1.0); }`,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      )
      const shaftGeo = track(new THREE.PlaneGeometry(2.5, 26).translate(0, -13, 0))
      for (let i = 0; i < 14; i++) {
        const s = new THREE.Mesh(shaftGeo, shaftMat)
        const a = -Math.PI / 2 + (r() - 0.5) * 2.4
        const d = 6 + r() * 30
        s.position.set(Math.cos(a) * d, u.surface, Math.sin(a) * d)
        s.rotation.set(0.25, r() * Math.PI, 0.2)
        s.scale.x = 0.6 + r() * 1.5
        W.add(s)
        shafts.push(s)
      }
    }

    // Chỗ đặt vật: trong cung phía trước (nhìn thấy được), tránh nước / dung nham.
    const place = (near: number, far: number, wet = false, spread = 1.35): THREE.Vector3 | null => {
      for (let tries = 0; tries < 30; tries++) {
        const a = -Math.PI / 2 + (r() * 2 - 1) * spread * (tries > 20 ? 2.3 : 1)
        const d = near + Math.sqrt(r()) * (far - near)
        const x = Math.cos(a) * d
        const z = Math.sin(a) * d
        const y = heightAt(x, z)
        if (e.underwater) return new THREE.Vector3(x, y, z)
        const under = y < waterLevel + 0.15
        if (wet ? y < waterLevel + 0.3 && y > waterLevel - 1.1 : !under) return new THREE.Vector3(x, y, z)
      }
      return null
    }

    // Sỏi đá lổn nhổn quanh chỗ đứng (cận cảnh có chi tiết, che bớt mép gò).
    if (!e.underwater) {
      const pebbleGeo = track(new THREE.IcosahedronGeometry(1, 0))
      const pebbleMat = track(new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.95 }))
      const N = 90
      const im = new THREE.InstancedMesh(pebbleGeo, pebbleMat, N)
      const m4 = new THREE.Matrix4()
      const q = new THREE.Quaternion()
      const eul = new THREE.Euler()
      const v = new THREE.Vector3()
      const sc = new THREE.Vector3()
      const cA = new THREE.Color(g.rock)
      const cB = new THREE.Color(g.high)
      const c = new THREE.Color()
      let n = 0
      for (let i = 0; i < N * 3 && n < N; i++) {
        const a = r() * Math.PI * 2
        const d = 2.2 + Math.pow(r(), 0.7) * 11
        const x = Math.sin(a) * d
        const z = -Math.cos(a) * d
        const y = heightAt(x, z)
        if (y < waterLevel + 0.05) continue
        const s0 = (0.05 + Math.pow(r(), 3) * 0.32) * (0.7 + d * 0.04)
        v.set(x, y + s0 * 0.05, z)
        sc.set(s0 * (1 + r() * 0.6), s0 * (0.45 + r() * 0.35), s0 * (1 + r() * 0.6))
        q.setFromEuler(eul.set(r() * 0.5, r() * Math.PI * 2, r() * 0.5))
        im.setMatrixAt(n, m4.compose(v, q, sc))
        im.setColorAt(n, c.copy(cA).lerp(cB, r() * 0.7).multiplyScalar(0.85 + r() * 0.35))
        n++
      }
      im.count = n
      im.castShadow = true
      im.receiveShadow = true
      W.add(im)
    }

    // Cây cỏ vẽ bằng code.
    const tintFor = (kind: string, i: number) => {
      if (kind === 'seaweed') return [0x3e8a3a, 0x6a8a2a, 0x8a3a4a, 0x2e6a4a][i % 4]
      if (kind === 'sponge') return [0xe08a3a, 0x9a5ac0, 0xe0c84a, 0xd05a5a][i % 4]
      if (kind === 'flower') return [0xffffff, 0xffd84a, 0xff7aa8, 0xb07aff, 0xff6a4a][i % 5]
      if (kind === 'grass') return eraId === 'iceage' ? [0xc8b878, 0xb0a060, 0xd8cc98][i % 3] : [0x9ad05a, 0x7ab84a, 0xa8d870][i % 3]
      return 0xffffff
    }
    for (const f of e.flora) {
      if (!isCodePlant(f.kind)) continue
      const meshes = makePlant(f.kind, shared)
      const mats: THREE.Matrix4[] = []
      const m4 = new THREE.Matrix4()
      for (let i = 0; i < f.count; i++) {
        const wet = f.kind === 'stromatolite'
        const p = place(f.near, f.far, wet, f.kind === 'pine' || f.kind === 'snowPine' ? 1.7 : 1.35)
        if (!p) continue
        const s = f.scale[0] + r() * (f.scale[1] - f.scale[0])
        m4.compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.12, r() * Math.PI * 2, (r() - 0.5) * 0.12)), new THREE.Vector3(s, s * (0.85 + r() * 0.3), s))
        mats.push(m4.clone())
        if (f.kind === 'stromatolite') bubbleSources.push(p.clone().setY(waterLevel - 0.1))
        if (e.underwater) bubbleSources.push(p.clone())
      }
      for (const pm of meshes) {
        track(pm.geometry)
        for (const m of [pm.material].flat()) track(m)
        const im = new THREE.InstancedMesh(pm.geometry, pm.material, Math.max(1, mats.length))
        const tinted = f.kind === 'seaweed' || f.kind === 'sponge' || f.kind === 'grass' || (f.kind === 'flower' && pm === meshes[1])
        mats.forEach((m, i) => {
          im.setMatrixAt(i, m)
          if (tinted) im.setColorAt(i, new THREE.Color(tintFor(f.kind, i)))
        })
        im.count = mats.length
        im.castShadow = f.kind !== 'flower' && f.kind !== 'grass'
        im.receiveShadow = true
        W.add(im)
      }
    }

    // Nhà và làng.
    if (e.extras.includes('houses')) {
      windowMat = track(new THREE.MeshStandardMaterial({ color: 0x3a4250, emissive: 0xffc870, emissiveIntensity: 0 }))
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 - 0.25 - r() * 0.6
        const d = 55 + r() * 35
        const x = Math.cos(a) * d
        const z = Math.sin(a) * d
        const house = makeHouse(windowMat, r)
        house.position.set(x, heightAt(x, z) - 0.2, z)
        house.rotation.y = Math.atan2(-x, -z) + (r() - 0.5) * 0.6
        W.add(house)
        house.traverse((o) => {
          const m = o as THREE.Mesh
          if (m.isMesh) {
            track(m.geometry)
            if (m.material !== windowMat) track(m.material as THREE.Material)
          }
        })
      }
    }

    // Núi lửa.
    if (e.volcanoes) {
      for (let i = 0; i < e.volcanoes.count; i++) {
        const near = e.volcanoes.near && i === 0
        const a = -Math.PI / 2 + (i - (e.volcanoes.count - 1) / 2) * 0.55 + (r() - 0.5) * 0.25
        const d = near ? 95 : 200 + r() * 130
        const x = Math.cos(a) * d
        const z = Math.sin(a) * d
        const base = heightAt(x, z)
        const hgt = near ? 42 : 55 + r() * 40
        const rad = hgt * 1.25
        const geo = new THREE.CylinderGeometry(rad * 0.12, rad, hgt, 18, 8, true)
        const p = geo.attributes.position
        const colors: number[] = []
        const cBase = new THREE.Color(0x2a221c)
        const cTop = new THREE.Color(0x3a2a22)
        for (let v = 0; v < p.count; v++) {
          const vx = p.getX(v)
          const vy = p.getY(v)
          const vz = p.getZ(v)
          const k = 1 + fbm(vx * 0.08 + i * 7, vz * 0.08 + vy * 0.05, 3) * 0.18
          p.setXYZ(v, vx * k, vy, vz * k)
          const t = (vy + hgt / 2) / hgt
          const c = cBase.clone().lerp(cTop, t)
          colors.push(c.r, c.g, c.b)
        }
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
        geo.computeVertexNormals()
        track(geo)
        const cone = new THREE.Mesh(geo, track(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: THREE.DoubleSide })))
        cone.position.set(x, base + hgt / 2 - 2, z)
        W.add(cone)
        const top = new THREE.Vector3(x, base + hgt - 2, z)
        const glow = new THREE.Mesh(track(new THREE.CircleGeometry(rad * 0.12, 16).rotateX(-Math.PI / 2)), track(new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1, 0.2), fog: false })))
        glow.position.copy(top).y -= 0.5
        W.add(glow)
        // Dòng dung nham chảy xuống sườn núi.
        const flowMat = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.3, 0.04), fog: false }))
        for (let s = 0; s < 2; s++) {
          const fa = r() * Math.PI * 2
          const pts: THREE.Vector3[] = []
          for (let k = 0; k <= 8; k++) {
            const t = k / 8
            const rr = rad * (0.12 + t * 0.7)
            const wob = Math.sin(t * 6 + s) * 0.15
            pts.push(new THREE.Vector3(x + Math.cos(fa + wob) * rr, base + hgt - 2 - t * hgt * 0.72 + 0.6, z + Math.sin(fa + wob) * rr))
          }
          W.add(new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.6 + r() * 0.6, 4)), flowMat))
        }
        volcanoTops.push(top)
      }
      if (!smoke) {
        smoke = new Puffs(900, dotTex, puffUniforms)
        smoke.drag = 0.3
        track(smoke)
        W.add(smoke.points)
        puffs.push(smoke)
      }
      if (!sparks) {
        sparks = new Puffs(400, dotTex, puffUniforms, true)
        sparks.gravity = 9
        track(sparks)
        W.add(sparks.points)
        puffs.push(sparks)
      }
    }

    // Mưa.
    if (e.rain) {
      const N = Math.round(2200 * e.rain)
      const pos = new Float32Array(N * 6)
      for (let i = 0; i < N; i++) {
        const x = (Math.random() - 0.5) * 70
        const y = Math.random() * 40
        const z = (Math.random() - 0.5) * 70
        pos.set([x, y, z, x + 0.15, y + 0.9, z], i * 6)
      }
      const geo = track(new THREE.BufferGeometry())
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      rain = new THREE.LineSegments(geo, track(new THREE.LineBasicMaterial({ color: 0xb0bcc8, transparent: true, opacity: 0.45 })))
      rain.frustumCulled = false
      W.add(rain)
    }
    // Tuyết.
    if (e.snow) {
      weather = new Puffs(Math.round(1800 * e.snow), dotTex, puffUniforms)
      track(weather)
      W.add(weather.points)
      puffs.push(weather)
    }
    // Bọt khí.
    if (e.extras.includes('bubbles')) {
      bubbles = new Puffs(500, dotTex, puffUniforms)
      track(bubbles)
      W.add(bubbles.points)
      puffs.push(bubbles)
    }
    // Bụi quanh Mặt Trời mới.
    if (e.extras.includes('dust')) {
      dust = new Puffs(900, dotTex, puffUniforms, true)
      track(dust)
      W.add(dust.points)
      puffs.push(dust)
    }

    // Đá bay lơ lửng (thời bụi vũ trụ).
    if (e.extras.includes('floatingRocks')) {
      const N = 160
      const geo = track(new THREE.IcosahedronGeometry(1, 0))
      floating = new THREE.InstancedMesh(geo, track(new THREE.MeshStandardMaterial({ color: 0x8a8076, flatShading: true, roughness: 1 })), N)
      floating.castShadow = true
      for (let i = 0; i < N; i++) {
        const a = r() * Math.PI * 2
        const d = 45 + Math.pow(r(), 0.7) * 360
        floatingData.push({
          p: new THREE.Vector3(Math.cos(a) * d, 4 + Math.pow(r(), 1.5) * 110 * (d / 400 + 0.2), Math.sin(a) * d),
          v: new THREE.Vector3(1.5 + r() * 3, (r() - 0.5) * 0.3, (r() - 0.5) * 0.8),
          r: new THREE.Euler(r() * 6, r() * 6, r() * 6),
          w: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.6),
          s: 0.3 + Math.pow(r(), 3) * (d > 150 ? 12 : 2.5),
        })
      }
      W.add(floating)
    }

    // Cực quang (đêm trên Trái Đất băng giá).
    if (e.extras.includes('aurora')) {
      aurora = track(
        new THREE.ShaderMaterial({
          uniforms: { uTime: shared.uTime, uNight: { value: 0 } },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.z += sin(p.x * 0.01 + 1.0) * 60.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }`,
          fragmentShader: `uniform float uTime; uniform float uNight; varying vec2 vUv;
            ${NOISE_GLSL}
            void main(){
              float n = gNoise(vec2(vUv.x * 18.0 + uTime * 0.15, uTime * 0.05));
              float rays = 0.5 + 0.5 * sin(vUv.x * 160.0 + n * 9.0);
              float a = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.35, vUv.y) * (0.35 + 0.65 * n) * rays * uNight;
              vec3 c = mix(vec3(0.1, 1.0, 0.5), vec3(0.6, 0.3, 1.0), vUv.y);
              gl_FragColor = vec4(c * a * 0.9, 1.0);
            }`,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          fog: false,
        }),
      )
      const curtain = new THREE.Mesh(track(new THREE.PlaneGeometry(900, 160, 60, 1)), aurora)
      curtain.position.set(0, 190, -420)
      curtain.rotation.x = 0.25
      W.add(curtain)
    }

    // Con vật vẽ bằng code.
    const addCreature = (c: Creature, move: (dt: number, time: number) => void) => {
      W.add(c.root)
      c.root.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) {
          track(m.geometry)
          for (const mm of [m.material].flat()) track(mm as THREE.Material)
        }
      })
      creatures.push({ c, move })
    }
    if (e.extras.includes('mammoths')) {
      for (let i = 0; i < 3; i++) {
        const m = makeMammoth()
        const scale = 3.2 + r() * 0.8
        m.root.scale.setScalar(scale)
        const w: Walker = newWalker(m.root, { model: 'cow', count: 1, length: 4, speed: 1.1, near: 22, far: 48, herd: true }, r)
        w.creature = m
        walkers.push(w)
        W.add(m.root)
        m.root.traverse((o) => {
          const mm = o as THREE.Mesh
          if (mm.isMesh) {
            track(mm.geometry)
            track(mm.material as THREE.Material)
          }
        })
      }
      linkHerd(walkers.filter((w) => w.creature))
    }
    if (e.extras.includes('jellyfish')) {
      const cols = [0xff9ad0, 0x9ad0ff, 0xd0a0ff, 0xffd08a]
      for (let i = 0; i < 10; i++) {
        const j = makeJellyfish(cols[i % 4])
        const a = -Math.PI / 2 + (r() - 0.5) * 2.6
        const d = 4 + r() * 18
        const base = new THREE.Vector3(Math.cos(a) * d, 2 + r() * 5, Math.sin(a) * d)
        const ph = r() * 10
        j.root.scale.setScalar(0.7 + r() * 0.8)
        addCreature(j, (_dt, time) => {
          j.root.position.set(base.x + Math.sin(time * 0.1 + ph) * 2, base.y + Math.sin(time * 0.45 + ph) * 0.8, base.z + Math.cos(time * 0.08 + ph) * 2)
        })
      }
    }
    if (e.extras.includes('trilobites')) {
      for (let i = 0; i < 12; i++) {
        const t = makeTrilobite()
        const a = -Math.PI / 2 + (r() - 0.5) * 2.2
        const d = 2.5 + r() * 9
        let x = Math.cos(a) * d
        let z = Math.sin(a) * d
        let h = r() * 6
        const sp = 0.12 + r() * 0.1
        t.root.scale.setScalar(0.8 + r() * 0.8)
        addCreature(t, (dt, time) => {
          h += Math.sin(time * 0.3 + i) * dt * 0.5
          x += Math.sin(h) * sp * dt
          z += Math.cos(h) * sp * dt
          if (Math.hypot(x, z) > 14 || Math.hypot(x, z) < 2) h += Math.PI * dt
          t.root.position.set(x, heightAt(x, z) + 0.02, z)
          t.root.rotation.y = h
        })
      }
    }
    const flock = (kind: 'bird' | 'pterosaur' | 'dragonfly', n: number) => {
      for (let i = 0; i < n; i++) {
        const f = makeFlyer(kind)
        const ph = r() * Math.PI * 2
        const rad = kind === 'dragonfly' ? 2 + r() * 5 : 40 + r() * 50
        const alt = kind === 'dragonfly' ? 0.6 + r() * 1.2 : 22 + r() * 30
        const sp = kind === 'dragonfly' ? 0.25 + r() * 0.3 : kind === 'pterosaur' ? 0.05 + r() * 0.03 : 0.09 + r() * 0.05
        const cx = kind === 'dragonfly' ? (r() - 0.5) * 6 : (r() - 0.5) * 40
        const cz = kind === 'dragonfly' ? -4 - r() * 6 : -60 - r() * 40
        f.root.scale.setScalar(kind === 'pterosaur' ? 3.5 : kind === 'bird' ? 1 : 0.12)
        let hover = 0
        addCreature(f, (dt, time) => {
          let a = ph + time * sp
          if (kind === 'dragonfly') {
            // Bay vụt rồi dừng lơ lửng.
            hover = (Math.sin(time * 0.9 + ph * 3) + 1) / 2
            a = ph + time * sp + Math.sin(time * 0.4 + ph) * 1.5
          }
          const x = cx + Math.cos(a) * rad
          const z = cz + Math.sin(a) * rad
          const y = Math.max(heightAt(x, z) + 0.4, (kind === 'dragonfly' ? heightAt(x, z) : 0) + alt + Math.sin(time * 0.7 + ph) * (kind === 'dragonfly' ? 0.4 : 3))
          f.root.position.set(x, y, z)
          f.root.rotation.set(0, -a + (sp > 0 ? Math.PI : 0), Math.sin(time * 0.5 + ph) * 0.2 * (kind === 'dragonfly' ? 0 : 1))
          f.update(dt, time, kind === 'dragonfly' ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(time * 0.3 + ph)) * (1 - hover))
        })
      }
    }
    if (e.extras.includes('birds')) flock('bird', 9)
    if (e.extras.includes('pterosaurs')) flock('pterosaur', 4)
    if (e.extras.includes('dragonflies')) flock('dragonfly', 6)

    // Mô hình tải về: cây cỏ, đá (đặt nhiều cái bằng InstancedMesh), con vật có chuyển động.
    added.clear()
    placeModel = (id2, gltf) => {
      const flora = e.flora.find((f) => f.kind === id2)
      if (flora) addModelFlora(gltf, flora.kind as ModelId, flora.count, flora.near, flora.far, flora.scale)
      for (const fa of e.fauna.filter((f) => f.model === id2)) addFauna(gltf, fa)
    }
    loadEraModels(e, my)

    function addModelFlora(gltf: GLTF, kind: ModelId, count: number, near: number, far: number, scale: [number, number]) {
      // Một mô hình có thể gồm nhiều khối (thân, tán lá): gộp hết, mỗi vật liệu một nhóm.
      gltf.scene.updateMatrixWorld(true)
      const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>()
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh || Array.isArray(m.material)) return
        const g = m.geometry.clone().applyMatrix4(m.matrixWorld)
        for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
        const ng = g.index ? g.toNonIndexed() : g
        const list = byMat.get(m.material) ?? []
        list.push(ng)
        byMat.set(m.material, list)
      })
      if (!byMat.size) return
      const srcMats = [...byMat.keys()]
      const geo = mergeGeometries(
        srcMats.map((m) => mergeGeometries(byMat.get(m)!)!),
        true,
      )!
      geo.computeBoundingBox()
      const bb = geo.boundingBox!
      const size = bb.getSize(new THREE.Vector3())
      const isRock = kind.startsWith('rock')
      const unit = 1 / (isRock ? Math.max(size.x, size.y, size.z) : size.y)
      geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2)
      geo.scale(unit, unit, unit)
      track(geo)
      const mats = srcMats.map((m) => {
        const c = (m as THREE.MeshStandardMaterial).clone()
        c.flatShading = true
        if (era?.ground.kind === 'basalt' && isRock) c.color.set(0x2a2420)
        if (era?.ground.kind === 'red' && isRock) c.color.set(0x8a5a3a)
        if (era?.ground.kind === 'seabed' && isRock) c.color.set(0x6a6a5a)
        if (era?.ground.kind === 'ice' && isRock) {
          c.color.set(0x9cc4e0)
          c.roughness = 0.25
        }
        if (kind.startsWith('tree') || kind.startsWith('bush')) addSway(c, shared, 0.04)
        return track(c)
      })
      const im = new THREE.InstancedMesh(geo, mats, count)
      const m4 = new THREE.Matrix4()
      let k = 0
      const rr = rng(kind.length * 131 + count)
      for (let i = 0; i < count; i++) {
        let p: THREE.Vector3 | null = null
        for (let t = 0; t < 20 && !p; t++) {
          const a = -Math.PI / 2 + (rr() * 2 - 1) * (kind.startsWith('tree') ? 1.9 : 1.4)
          const d = near + Math.sqrt(rr()) * (far - near)
          const x = Math.cos(a) * d
          const z = Math.sin(a) * d
          const y = heightAt(x, z)
          if (e.underwater || y > waterLevel + 0.2) p = new THREE.Vector3(x, y - (isRock ? 0.15 : 0.02), z)
          if (rice && Math.abs(x - rice.x) < rice.w / 2 + 3 && Math.abs(z - rice.z) < rice.d / 2 + 3) p = null
        }
        if (!p) continue
        const s = scale[0] + rr() * (scale[1] - scale[0])
        m4.compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(isRock ? rr() * 0.5 : 0, rr() * Math.PI * 2, 0)), new THREE.Vector3(s, s * (isRock ? 0.6 + rr() * 0.5 : 1), s))
        im.setMatrixAt(k++, m4)
      }
      im.count = k
      im.castShadow = true
      im.receiveShadow = true
      im.computeBoundingSphere()
      W.add(im)
    }

    function addFauna(gltf: GLTF, spec: Fauna) {
      const group: Walker[] = []
      for (let i = 0; i < spec.count; i++) {
        const obj = cloneSkinned(gltf.scene)
        obj.traverse((o) => {
          const m = o as THREE.Mesh
          if (m.isMesh) {
            m.castShadow = true
            m.receiveShadow = true
            m.frustumCulled = false
          }
        })
        // Cỡ: chiều dài thân bằng spec.length (m), chân chạm đất.
        obj.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(obj)
        const size = box.getSize(new THREE.Vector3())
        const s = (spec.length * (0.9 + r() * 0.2)) / Math.max(size.x, size.z)
        const holder = new THREE.Group()
        obj.scale.multiplyScalar(s)
        obj.position.set(-((box.min.x + box.max.x) / 2) * s, -box.min.y * s, -((box.min.z + box.max.z) / 2) * s)
        holder.add(obj)
        const w = newWalker(holder, spec, r)
        w.mixer = new THREE.AnimationMixer(obj)
        for (const clip of gltf.animations) w.actions[clip.name] = w.mixer.clipAction(clip)
        play(w, spec.swim ? 'Swim' : 'Idle', 0)
        w.mixer.update(r() * 3)
        W.add(holder)
        walkers.push(w)
        group.push(w)
      }
      if (spec.herd) linkHerd(group)
    }

    // Tuyết, mưa… rơi sẵn khi mới vào.
    for (let i = 0; i < 200; i++) tickParticles(0.05, i * 0.05)
  }

  // ---------- Con vật: đi lại, đứng, ăn ----------
  const tmpV = new THREE.Vector3()
  function newWalker(obj: THREE.Object3D, spec: Fauna, r: () => number): Walker {
    const a = -Math.PI / 2 + (r() - 0.5) * 2.2
    const d = spec.near + r() * (spec.far - spec.near)
    const x = Math.cos(a) * d
    const z = Math.sin(a) * d
    const w: Walker = {
      obj,
      actions: {},
      spec,
      x,
      z,
      y: heightAt(x, z),
      heading: r() * Math.PI * 2,
      tx: x,
      tz: z,
      state: 'rest',
      timer: r() * 4,
      offset: new THREE.Vector2((r() - 0.5) * spec.length * 4, (r() - 0.5) * spec.length * 4),
      moving: 0,
    }
    if (spec.swim) {
      w.swim = { cx: x, cz: z, r: 2 + r() * 3, a: r() * Math.PI * 2, y: heightAt(0, 0) + 0.6 + r() * 1.8, dir: r() < 0.5 ? -1 : 1 }
    }
    obj.position.set(x, w.y, z)
    return w
  }

  function linkHerd(group: Walker[]) {
    const lead = group[0]
    for (const w of group.slice(1)) {
      w.leader = lead
      if (w.swim && lead.swim) {
        w.swim.cx = lead.swim.cx
        w.swim.cz = lead.swim.cz
        w.swim.dir = lead.swim.dir
        w.swim.r = lead.swim.r + (Math.random() - 0.5) * 2
        w.swim.a = lead.swim.a + (Math.random() - 0.5) * 0.8
        w.swim.y = lead.swim.y + (Math.random() - 0.5) * 1.5
      }
    }
  }

  function play(w: Walker, name: string, fade = 0.4) {
    const next = w.actions[name] ?? w.actions.Idle ?? Object.values(w.actions)[0]
    if (!next || next === w.current) return
    next.reset().setEffectiveWeight(1).play()
    if (w.current) w.current.crossFadeTo(next, fade, false)
    w.current = next
  }

  const pickTarget = (w: Walker) => {
    const sp = w.spec
    if (w.leader) {
      w.tx = w.leader.tx + w.offset.x
      w.tz = w.leader.tz + w.offset.y
    } else {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4
      const d = sp.near + Math.random() * (sp.far - sp.near)
      w.tx = Math.cos(a) * d
      w.tz = Math.sin(a) * d
    }
    const wl = era?.water?.level ?? era?.lava?.level
    if (wl !== undefined && heightAt(w.tx, w.tz) < wl + 0.1) {
      w.tx *= 0.6
      w.tz *= 0.6
    }
  }

  const updateWalker = (w: Walker, dt: number, time: number) => {
    const sp = w.spec
    if (w.swim) {
      const s = w.swim
      const lead = w.leader?.swim
      if (!w.leader) {
        // Cả đàn trôi chầm chậm đổi chỗ.
        s.cx += Math.sin(time * 0.05 + s.r) * dt * 0.6
        s.cz += Math.cos(time * 0.04 + s.r) * dt * 0.6
        const d = Math.hypot(s.cx, s.cz)
        if (d > sp.far || d < sp.near) {
          s.cx -= (s.cx / d) * (d > sp.far ? 1 : -1) * dt * 2
          s.cz -= (s.cz / d) * (d > sp.far ? 1 : -1) * dt * 2
        }
      } else if (lead) {
        s.cx = lead.cx
        s.cz = lead.cz
      }
      s.a += (sp.speed / s.r) * dt * s.dir
      const x = s.cx + Math.cos(s.a) * s.r
      const z = s.cz + Math.sin(s.a) * s.r
      const y = Math.max(heightAt(x, z) + 0.6, s.y + Math.sin(time * 0.6 + s.r) * 0.5)
      const dx = x - w.obj.position.x
      const dz = z - w.obj.position.z
      if (dx * dx + dz * dz > 1e-6) w.heading = Math.atan2(dx, dz)
      w.obj.position.set(x, y, z)
      w.obj.rotation.y = w.heading
      w.mixer?.update(dt)
      return
    }

    w.timer -= dt
    if (w.state === 'rest' && w.timer <= 0) {
      pickTarget(w)
      w.state = 'walk'
      w.timer = 25
      if (!w.creature) play(w, 'Walk')
    }
    let moving = 0
    if (w.state === 'walk') {
      const dx = w.tx - w.x
      const dz = w.tz - w.z
      const dist = Math.hypot(dx, dz)
      if (dist < Math.max(1, sp.length * 0.3) || w.timer <= 0) {
        w.state = 'rest'
        w.timer = 3 + Math.random() * 7
        if (!w.creature) {
          const options = ['Idle']
          if (w.actions.Eating) options.push('Eating', 'Eating')
          if (w.actions.Attack && Math.random() < 0.35) options.push('Attack')
          play(w, options[Math.floor(Math.random() * options.length)])
        }
      } else {
        const want = Math.atan2(dx, dz)
        let diff = want - w.heading
        diff = Math.atan2(Math.sin(diff), Math.cos(diff))
        w.heading += clamp(diff, -dt * 1.1, dt * 1.1)
        const go = sp.speed * dt * smooth(Math.abs(diff), 1.4, 0.3)
        w.x += Math.sin(w.heading) * go
        w.z += Math.cos(w.heading) * go
        moving = 1
      }
    }
    w.moving += (moving - w.moving) * Math.min(1, dt * 3)
    // Không đi vào chỗ đứng xem.
    const dc = Math.hypot(w.x, w.z)
    const minD = Math.max(3, sp.length * 0.8)
    if (dc < minD) {
      w.x *= minD / dc
      w.z *= minD / dc
    }
    const yTarget = heightAt(w.x, w.z)
    w.y += (yTarget - w.y) * Math.min(1, dt * 8)
    w.obj.position.set(w.x, w.y, w.z)
    w.obj.rotation.y = w.heading
    w.mixer?.update(dt)
    w.creature?.update(dt, time, w.moving)
  }

  // ---------- Hạt bay mỗi khung hình ----------
  const cSmoke = new THREE.Color()
  const cSpark = new THREE.Color(3, 1.1, 0.25)
  const cSnow = new THREE.Color(1, 1, 1)
  const cBubble = new THREE.Color(0.85, 0.95, 1)
  const cDust = new THREE.Color(0.9, 0.55, 0.3)
  let smokeAcc = 0
  function tickParticles(dt: number, time: number) {
    const e = era
    if (!e) return
    smokeAcc += dt
    const day = dayAmount()
    if (smoke && smokeAcc > 0.05) {
      smokeAcc = 0
      for (const top of volcanoTops) {
        cSmoke.setRGB(0.16, 0.15, 0.15).multiplyScalar(0.35 + 0.65 * day)
        smoke.emit(top.x + (Math.random() - 0.5) * 4, top.y + 2, top.z + (Math.random() - 0.5) * 4, 1.5 + Math.random() * 1.5, 7 + Math.random() * 4, (Math.random() - 0.5) * 1.5, 6, 12, cSmoke, 0.45, 3)
        if (Math.random() < 0.5)
          sparks!.emit(top.x, top.y, top.z, (Math.random() - 0.5) * 22, 18 + Math.random() * 22, (Math.random() - 0.5) * 22, 4 + Math.random() * 4, 2.6, cSpark, 1)
      }
      if (e.lava) {
        // Hơi nước, khói và tia lửa bốc lên từ dung nham trước mặt.
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2
        const d = 15 + Math.random() * 60
        const x = Math.cos(a) * d
        const z = Math.sin(a) * d
        if (heightAt(x, z) < e.lava.level) {
          cSmoke.setRGB(0.5, 0.42, 0.38).multiplyScalar(0.3 + 0.7 * day)
          smoke.emit(x, e.lava.level + 0.5, z, 0.3, 1.5 + Math.random(), 0.2, 3, 6, cSmoke, 0.35, 2.5)
          if (Math.random() < 0.6) sparks!.emit(x, e.lava.level + 0.2, z, (Math.random() - 0.5) * 3, 3 + Math.random() * 5, (Math.random() - 0.5) * 3, 0.5, 1.2, cSpark, 1)
        }
      }
    }
    if (weather) {
      const n = Math.ceil(dt * 260)
      for (let i = 0; i < n; i++)
        weather.emit(camera.position.x + (Math.random() - 0.5) * 60, camera.position.y + 18, camera.position.z + (Math.random() - 0.5) * 60 - 10, 1.5 + Math.random(), -1.4 - Math.random(), (Math.random() - 0.5) * 0.6, 0.12 + Math.random() * 0.06, 14, cSnow, 0.95)
    }
    if (bubbles && bubbleSources.length) {
      const n = Math.random() < dt * 25 ? 1 : 0
      for (let i = 0; i < n; i++) {
        const s = bubbleSources[Math.floor(Math.random() * bubbleSources.length)]
        bubbles.emit(s.x + (Math.random() - 0.5) * 0.6, s.y + 0.4, s.z + (Math.random() - 0.5) * 0.6, 0, 0.6 + Math.random() * 0.5, 0, 0.07 + Math.random() * 0.06, e.underwater ? 8 : 1.4, cBubble, 0.8)
      }
    }
    if (dust) {
      const n = Math.random() < dt * 60 ? 2 : 0
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2
        const d = 5 + Math.random() * 140
        dust.emit(Math.cos(a) * d - 40, 1 + Math.random() * 50, Math.sin(a) * d, 3 + Math.random() * 3, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 1, 0.6 + Math.random() * 2.5, 20, cDust, 0.25)
      }
    }
    for (const p of puffs) p.update(dt)
    void time
  }

  // ---------- Thiên thạch, sấm chớp ----------
  function spawnMeteor() {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2
    const start = new THREE.Vector3(Math.cos(a) * 500 + (Math.random() - 0.5) * 300, 380 + Math.random() * 200, Math.sin(a) * 500)
    const vel = new THREE.Vector3((Math.random() - 0.5) * 200, -240 - Math.random() * 100, (Math.random() - 0.5) * 100)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3))
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([4, 3, 2, 0, 0, 0]), 3))
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
    line.frustumCulled = false
    world?.add(line)
    meteors.push({ line, pos: start, vel, life: 0 })
  }

  function spawnBolt() {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2
    const d = 120 + Math.random() * 200
    const x = Math.cos(a) * d
    const z = Math.sin(a) * d
    const pts: number[] = []
    let px = x
    let py = 160
    let pz = z
    const ground = heightAt(x, z)
    while (py > ground) {
      pts.push(px, py, pz)
      px += (Math.random() - 0.5) * 14
      pz += (Math.random() - 0.5) * 14
      py -= 8 + Math.random() * 14
      pts.push(px, py, pz)
    }
    if (bolt) {
      world?.remove(bolt)
      bolt.geometry.dispose()
      ;(bolt.material as THREE.Material).dispose()
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    bolt = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(3, 3, 4), fog: false }))
    bolt.frustumCulled = false
    world?.add(bolt)
    boltLife = 0.18
    flash = 1
  }

  // ---------- Ngày và đêm ----------
  const sunDir = new THREE.Vector3()
  const sunPath = (t: number, out: THREE.Vector3) => {
    const a = (t - 0.25) * Math.PI * 2
    return out.set(-Math.cos(a), Math.sin(a) * 0.95, 0.3).normalize()
  }
  const dayAmount = () => smooth(sunDir.y, -0.12, 0.18)

  const cTop = new THREE.Color()
  const cHor = new THREE.Color()
  const tmpC = new THREE.Color()
  const cWarm = new THREE.Color(0xffa060)

  // ---------- Vòng vẽ ----------
  let time = 0
  const render = (dt: number) => {
    const e = era
    if (!e) return
    time += dt
    shared.uTime.value = time
    dayT = (dayT + dt / e.dayLength) % 1
    sunPath(dayT, sunDir)
    const day = dayAmount()
    const night = 1 - day
    const dusky = Math.exp(-Math.abs(sunDir.y) * 7) * smooth(sunDir.y, -0.3, -0.05)
    const s = e.sky

    // Bầu trời.
    cTop.set(s.nightTop).lerp(tmpC.set(s.dayTop), day)
    cHor.set(s.nightHor).lerp(tmpC.set(s.dayHor), day)
    cHor.lerp(tmpC.set(s.dusk), dusky * 0.55)
    skyUniforms.uTop.value.copy(cTop)
    skyUniforms.uHor.value.copy(cHor)
    skyUniforms.uDusk.value.set(s.dusk)
    skyUniforms.uDusky.value = dusky
    skyUniforms.uSun.value.copy(sunDir)
    skyUniforms.uSunColor.value.set(s.sun).lerp(cWarm, dusky * 0.6)
    skyUniforms.uSunSize.value = s.sunSize
    skyUniforms.uSunVis.value = smooth(sunDir.y, -0.08, 0.02)
    skyUniforms.uCloud.value = s.clouds
    skyUniforms.uCloudColor.value.set(s.cloudColor)
    skyUniforms.uCloudLight.value = 0.12 + 0.88 * day
    skyUniforms.uSpace.value = s.space ? 1 : 0
    flash = Math.max(0, flash - dt * 4)
    skyUniforms.uFlash.value = flash * (0.5 + Math.random() * 0.5) * 0.6
    starMat.opacity = s.space ? 1 : smooth(night, 0.4, 0.95) * (1 - s.clouds * 0.6)

    // Mặt Trăng: đi ngược Mặt Trời; Mặt Trăng mới ra đời ở rất gần nên to và luôn ở trên trời.
    if (e.moon > 0) {
      moon.visible = true
      if (e.moon > 3) tmpV.set(0.3 + Math.sin(time * 0.01) * 0.06, 0.3, -1).normalize()
      else sunPath((dayT + 0.5) % 1, tmpV)
      moon.position.copy(tmpV).multiplyScalar(SKY_R * 0.85)
      moon.scale.setScalar(SKY_R * 0.85 * 0.06 * e.moon)
      moon.material.opacity = e.moon > 3 ? 1 : smooth(tmpV.y, -0.05, 0.1) * (0.35 + 0.65 * night)
      moon.material.color.setScalar(0.6 + 0.4 * night)
    } else moon.visible = false

    // Ánh sáng.
    const cloudDim = 1 - s.clouds * 0.45
    sunLight.position.copy(sunDir).multiplyScalar(150).add(camera.position)
    sunLight.target.position.copy(camera.position).add(tmpV.set(0, 0, -25))
    sunLight.intensity = 3 * day * cloudDim * (e.underwater ? 0.6 : 1)
    sunLight.color.set(s.sun).lerp(cWarm, dusky * 0.8)
    sunLight.castShadow = day > 0.05
    moonLight.position.copy(sunDir).multiplyScalar(-150).add(camera.position)
    moonLight.intensity = 0.55 * night
    fillLight.position.copy(camera.position).add(tmpV.set(Math.sin(yaw) * 60, 40, Math.cos(yaw) * 60))
    fillLight.target.position.copy(camera.position)
    fillLight.intensity = (0.15 + 0.6 * day) * (e.underwater ? 0.7 : 1)
    fillLight.color.copy(cTop).lerp(tmpC.set(0xffffff), 0.6)
    hemi.color.copy(cTop).lerp(tmpC.set(0xffffff), 0.35)
    hemi.groundColor.set(e.ground.low).multiplyScalar(0.5)
    hemi.intensity = 0.4 + 1.0 * day
    if (e.lava || e.volcanoes?.near) {
      // Dung nham hắt sáng đỏ từ dưới lên.
      hemi.groundColor.set(0xff5010)
      hemi.intensity += 0.5 * (0.5 + 0.5 * night)
    }
    if (s.space) {
      hemi.color.set(0x8a7a9a)
      hemi.groundColor.set(0x3a2a2a)
      hemi.intensity = 0.9
    }
    hemi.intensity += flash * 2

    // Sương mù.
    if (e.underwater) {
      const u = e.underwater
      fog.color.set(u.color).multiplyScalar(0.12 + 0.88 * day)
      fog.density = e.fog
      scene.background = fog.color
      sky.visible = false
      if (terrainShader) terrainShader.uniforms.uCaustic.value = 1.4 * day
      if (underSurface) underSurface.uniforms.uDay.value = day
      for (const sh of shafts) {
        ;(sh.material as THREE.ShaderMaterial).uniforms.uDay.value = day
        sh.rotation.z = 0.2 + Math.sin(time * 0.2 + sh.position.x) * 0.05
      }
    } else {
      fog.color.copy(cHor)
      if (s.space) fog.color.set(0x000000)
      fog.density = e.fog * (1 + (e.rain ?? 0) * 0.6 + (e.snow ?? 0) * 0.5)
      scene.background = null
      sky.visible = true
    }
    fogUniforms.uFogColor.value.copy(fog.color)
    fogUniforms.uFogDensity.value = fog.density
    for (const m of waterMats) m.uniforms.uDay.value = day
    for (const m of lavaMats) m.uniforms.uDay.value = day
    if (windowMat) windowMat.emissiveIntensity = smooth(night, 0.3, 0.8) * 2.2
    if (aurora) aurora.uniforms.uNight.value = smooth(night, 0.5, 0.95)

    // Mưa rơi.
    if (rain) {
      rain.position.set(camera.position.x, camera.position.y - 10, camera.position.z - 12)
      const p = rain.geometry.attributes.position as THREE.BufferAttribute
      const arr = p.array as Float32Array
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= 26 * dt
        arr[i + 4] -= 26 * dt
        arr[i] -= 4 * dt
        arr[i + 3] -= 4 * dt
        if (arr[i + 1] < -2) {
          arr[i + 1] += 42
          arr[i + 4] += 42
          arr[i] += 4 * (42 / 26)
          arr[i + 3] += 4 * (42 / 26)
        }
      }
      p.needsUpdate = true
      ;(rain.material as THREE.LineBasicMaterial).color.setScalar(0.35 + 0.4 * day)
    }

    // Thiên thạch.
    if (e.meteors) {
      meteorWait -= dt
      if (meteorWait <= 0) {
        spawnMeteor()
        meteorWait = (0.4 + Math.random() * 1.6) / e.meteors
      }
    }
    meteors = meteors.filter((m) => {
      m.life += dt
      m.pos.addScaledVector(m.vel, dt)
      const arr = m.line.geometry.attributes.position.array as Float32Array
      arr.set([m.pos.x, m.pos.y, m.pos.z, m.pos.x - m.vel.x * 0.35, m.pos.y - m.vel.y * 0.35, m.pos.z - m.vel.z * 0.35])
      m.line.geometry.attributes.position.needsUpdate = true
      const ground = heightAt(m.pos.x, m.pos.z)
      if (m.pos.y < ground || m.life > 4) {
        if (m.pos.y < ground + 5) {
          // Chạm đất: loé sáng, bụi khói bốc lên.
          flash = Math.max(flash, 0.35)
          if (sparks && smoke) {
            for (let i = 0; i < 20; i++) sparks.emit(m.pos.x, ground + 1, m.pos.z, (Math.random() - 0.5) * 40, 15 + Math.random() * 30, (Math.random() - 0.5) * 40, 5, 2, cSpark, 1)
            cSmoke.setRGB(0.3, 0.25, 0.22)
            for (let i = 0; i < 6; i++) smoke.emit(m.pos.x, ground + 2, m.pos.z, (Math.random() - 0.5) * 6, 6 + Math.random() * 6, (Math.random() - 0.5) * 6, 25, 6, cSmoke, 0.7, 10)
          }
        }
        world?.remove(m.line)
        m.line.geometry.dispose()
        ;(m.line.material as THREE.Material).dispose()
        return false
      }
      return true
    })

    // Sấm chớp.
    if (e.lightning) {
      nextBolt -= dt
      if (nextBolt <= 0) {
        spawnBolt()
        nextBolt = 3 + Math.random() * 6
      }
    }
    if (bolt) {
      boltLife -= dt
      bolt.visible = boltLife > 0 && Math.random() > 0.2
    }

    // Đá bay.
    if (floating) {
      const m4 = new THREE.Matrix4()
      const q = new THREE.Quaternion()
      floatingData.forEach((f, i) => {
        f.p.addScaledVector(f.v, dt)
        if (f.p.x > 420) f.p.x -= 840
        f.r.x += f.w.x * dt
        f.r.y += f.w.y * dt
        f.r.z += f.w.z * dt
        m4.compose(f.p, q.setFromEuler(f.r), tmpV.setScalar(f.s))
        floating!.setMatrixAt(i, m4)
      })
      floating.instanceMatrix.needsUpdate = true
    }

    tickParticles(dt, time)
    for (const w of walkers) updateWalker(w, dt, time)
    for (const c of creatures) {
      c.move(dt, time)
      c.c.update(dt, time, 1)
    }

    // Camera: đứng yên, tự nhìn quanh chầm chậm khi bé không kéo.
    const now = performance.now()
    if (now > userUntil) {
      lookAuto += dt
      const targetYaw = Math.sin(lookAuto * 0.06) * 0.55
      yaw += (targetYaw - yaw) * Math.min(1, dt * 0.25)
      pitch += (basePitch() - pitch) * Math.min(1, dt * 0.25)
    }
    const eye = e.eye + Math.max(0, heightAt(0, 0))
    camera.position.set(0, e.underwater ? heightAt(0, 0) + e.eye : eye, 0)
    camera.rotation.set(pitch, yaw, 0)
    const fov = clamp(60 * fovZoom, 25, 80)
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    puffUniforms.uScale.value = (height * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
    sky.position.copy(camera.position)

    renderer.render(scene, camera)
  }

  function basePitch() {
    return era ? 0.03 - Math.min(0.17, era.perch * 0.024) : 0.03
  }

  const applyOffset = () => {
    const shift = (insetTop - insetBottom) / 2
    camera.setViewOffset(width, height, -insetLeft * 0.3, -shift * 0.6, width, height)
  }

  return {
    setEra(id) {
      if (id === eraId) return
      const e = ERAS[id]
      dayT = e?.startTime ?? 0.3
      yaw = 0
      lookAuto = 0
      fovZoom = 1
      meteorWait = 1
      nextBolt = 2
      build(id)
      pitch = basePitch()
    },
    preload(id) {
      const e = ERAS[id]
      if (e) for (const m of modelsOf(e)) void loadModel(m).catch(() => {})
    },
    loadState() {
      const st: ModelLoadState = { pending: false, failed: false, loaded: 0, total: 0 }
      if (!era) return st
      let known = true
      for (const id of modelsOf(era)) {
        if (added.has(id)) continue
        const m = modelCache.get(id)
        st.pending = true
        if (!m) continue
        if (m.failed) st.failed = true
        st.loaded += m.loaded
        if (m.total) st.total += m.total
        else known = false
      }
      if (!known) st.total = 0
      return st
    },
    modelsReady(id) {
      const e = ERAS[id]
      return !e || modelsOf(e).every((m) => modelCache.get(m)?.done)
    },
    retryModels() {
      if (!era) return
      for (const id of modelsOf(era)) if (!added.has(id)) resetModel(id)
      loadEraModels(era, token)
    },
    render,
    resize(w, h) {
      width = w
      height = h
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      applyOffset()
    },
    setInsets(top, bottom, left = 0) {
      insetTop = top
      insetBottom = bottom
      insetLeft = left
      applyOffset()
    },
    look(dx, dy) {
      const k = (camera.fov / 60) * (Math.PI / Math.max(320, Math.min(width, height))) * 0.9
      yaw += dx * k
      pitch = clamp(pitch + dy * k, -0.6, 0.9)
      userUntil = performance.now() + 6000
    },
    zoom(f) {
      fovZoom = clamp(fovZoom * f, 0.45, 1.3)
    },
    dispose() {
      clearWorld()
      sky.geometry.dispose()
      ;(sky.material as THREE.Material).dispose()
      starMat.dispose()
      moon.material.dispose()
      moonTex.dispose()
      dotTex.dispose()
      sunLight.dispose()
      moonLight.dispose()
      hemi.dispose()
    },
  }
}
