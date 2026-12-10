// Cảnh "Trái Đất trong Hệ Mặt Trời" của trò "Trái Đất ra đời" (dùng chung bộ vẽ với EarthScene).
//
// Bốn bước, mỗi bước một ý:
//   spin    — Trái Đất tự quay (ngày và đêm), Mặt Trăng quay quanh Trái Đất
//   year    — Trái Đất (cùng Mặt Trăng) đi một vòng quanh Mặt Trời: một năm
//   planets — 8 hành tinh quay quanh Mặt Trời; hành tinh càng xa đi một vòng càng lâu
//   sizes   — xếp các hành tinh cạnh Mặt Trời theo đúng tỉ lệ cỡ thật
//
// Số liệu (theo hiểu biết phổ biến, làm tròn): bán kính so với Trái Đất và thời gian đi một vòng quanh Mặt Trời
// (năm Trái Đất) ở bảng PLANETS. Ở bước spin / year / planets, khoảng cách và cỡ hành tinh được thu gọn, phóng to
// cho vừa màn hình (khoảng cách thật quá xa); tỉ lệ thời gian một vòng giữa các hành tinh giữ đúng. Chỉ bước
// sizes là đúng tỉ lệ cỡ thật.

import * as THREE from 'three'
import world from '../globe/world.json'
import { moonTexture } from './groundProps'

export type CosmosStage = 'spin' | 'year' | 'planets' | 'sizes'

export type CosmosNames = {
  sun: string
  moon: string
  mercury: string
  venus: string
  earth: string
  mars: string
  jupiter: string
  saturn: string
  uranus: string
  neptune: string
}

export type CosmosHandle = {
  setStage: (stage: CosmosStage) => void
  setNames: (names: CosmosNames) => void
  /** Chạy lại hoạt cảnh mở đầu của bước. */
  replay: () => void
  render: (dt: number) => void
  resize: (width: number, height: number) => void
  setInsets: (top: number, bottom: number, left?: number) => void
  look: (dx: number, dy: number) => void
  zoom: (factor: number) => void
  dispose: () => void
}

type PlanetId = Exclude<keyof CosmosNames, 'sun' | 'moon'>

/** Bán kính (Trái Đất = 1), thời gian một vòng quanh Mặt Trời (năm), khoảng cách tới Mặt Trời (đơn vị thiên văn). */
const PLANETS: { id: PlanetId; radius: number; year: number; au: number }[] = [
  { id: 'mercury', radius: 0.38, year: 0.24, au: 0.39 },
  { id: 'venus', radius: 0.95, year: 0.62, au: 0.72 },
  { id: 'earth', radius: 1, year: 1, au: 1 },
  { id: 'mars', radius: 0.53, year: 1.88, au: 1.52 },
  { id: 'jupiter', radius: 11.2, year: 11.9, au: 5.2 },
  { id: 'saturn', radius: 9.45, year: 29.5, au: 9.58 },
  { id: 'uranus', radius: 4.0, year: 84, au: 19.2 },
  { id: 'neptune', radius: 3.88, year: 165, au: 30.1 },
]
/** Mặt Trời rộng khoảng 109 lần Trái Đất; Mặt Trăng khoảng 0,27 lần. */
const SUN_R = 109
const MOON_R = 0.27

/** Giây cho một năm Trái Đất ở bước planets (bước year chậm hơn chút cho dễ theo dõi). */
const YEAR_S = 20
const DEG = Math.PI / 180

// ---------- Ảnh bề mặt vẽ bằng canvas ----------
type Ring = number[]
type Shape = [string, Ring[][]]

function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function rnd(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function earthTex() {
  return canvasTex(1024, 512, (ctx) => {
    const W = 1024
    const H = 512
    const sea = ctx.createLinearGradient(0, 0, 0, H)
    sea.addColorStop(0, '#1d4f8a')
    sea.addColorStop(0.5, '#1f6ab0')
    sea.addColorStop(1, '#1d4f8a')
    ctx.fillStyle = sea
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#4f8a3a'
    ctx.beginPath()
    for (const [, polys] of (world as { shapes: Shape[] }).shapes) {
      for (const rings of polys)
        for (const ring of rings) {
          for (let i = 0; i < ring.length; i += 2) {
            const x = ((ring[i] + 180) / 360) * W
            const y = ((90 - ring[i + 1]) / 180) * H
            if (i === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.closePath()
        }
    }
    ctx.fill('evenodd')
    // Sa mạc lớn (gần đúng) và băng hai cực.
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = 'rgba(214,184,120,0.75)'
    for (const [lon, lat, rx, ry] of [
      [15, 23, 30, 8],
      [45, 23, 10, 6],
      [133, -25, 12, 6],
      [100, 42, 14, 4],
    ]) {
      ctx.beginPath()
      ctx.ellipse(((lon + 180) / 360) * W, ((90 - lat) / 180) * H, (rx / 360) * W, (ry / 180) * H, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#eef4f8'
    ctx.fillRect(0, 0, W, H * 0.045)
    ctx.fillRect(0, H * 0.93, W, H * 0.07)
    // Mây.
    const r = rnd(7)
    for (let i = 0; i < 260; i++) {
      const x = r() * W
      const y = H * (0.1 + r() * 0.8)
      ctx.fillStyle = `rgba(255,255,255,${0.12 + r() * 0.25})`
      ctx.beginPath()
      ctx.ellipse(x, y, 8 + r() * 30, 3 + r() * 7, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

function bandTex(colors: string[], seed: number, spot?: string) {
  return canvasTex(512, 256, (ctx) => {
    const r = rnd(seed)
    let y = 0
    while (y < 256) {
      const h = 6 + r() * 22
      ctx.fillStyle = colors[Math.floor(r() * colors.length)]
      ctx.fillRect(0, y, 512, h + 1)
      y += h
    }
    // Gợn sóng nhẹ giữa các dải.
    ctx.globalAlpha = 0.18
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = colors[Math.floor(r() * colors.length)]
      ctx.beginPath()
      ctx.ellipse(r() * 512, r() * 256, 10 + r() * 30, 1.5 + r() * 3, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    if (spot) {
      ctx.fillStyle = spot
      ctx.beginPath()
      ctx.ellipse(330, 165, 26, 13, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

function rockyTex(base: string, dark: string, seed: number, poles?: string) {
  return canvasTex(512, 256, (ctx) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, 512, 256)
    const r = rnd(seed)
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = dark
      ctx.globalAlpha = 0.08 + r() * 0.25
      ctx.beginPath()
      ctx.ellipse(r() * 512, 20 + r() * 216, 3 + r() * 26, 2 + r() * 14, r() * 3, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    if (poles) {
      ctx.fillStyle = poles
      ctx.fillRect(0, 0, 512, 12)
      ctx.fillRect(0, 246, 512, 10)
    }
  })
}

// Mặt Trời: mặt khí nóng sôi lăn tăn (nhiễu chuyển động), rìa tối và đỏ hơn giữa; sáng hơn 1 để được loá sáng.
const SUN_VERT = `
varying vec3 vLocal;
varying vec3 vN;
varying vec3 vView;
void main() {
  vLocal = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
const SUN_FRAG = `
uniform float uTime;
uniform sampler2D uMap;
varying vec3 vLocal;
varying vec3 vN;
varying vec3 vView;
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  vec3 p = normalize(vLocal);
  float t = uTime * 0.15;
  float g = n3(p * 9.0 + vec3(t, -t * 0.7, t * 0.4)) * 0.55 + n3(p * 22.0 - vec3(t * 1.3)) * 0.3 + n3(p * 50.0 + vec3(0.0, t * 2.0, 0.0)) * 0.15;
  float mu = max(dot(normalize(vN), normalize(vView)), 0.0);
  vec3 hot = vec3(1.0, 0.86, 0.5);
  vec3 warm = vec3(1.0, 0.45, 0.08);
  vec3 col = mix(warm, hot, smoothstep(0.25, 0.75, g));
  col = mix(col, vec3(1.0, 0.95, 0.75), smoothstep(0.72, 0.9, g) * 0.6);
  // Rìa tối và đỏ hơn (tối dần về mép).
  float limb = 0.35 + 0.65 * pow(mu, 0.45);
  col *= mix(vec3(1.0, 0.55, 0.3), vec3(1.0), pow(mu, 0.6)) * limb;
  gl_FragColor = vec4(col * 1.35, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

// Quầng khí quyển: mặt sau của quả cầu lớn hơn hành tinh một chút, sáng ở mép, tắt dần ra ngoài.
const ATMO_COLORS: Partial<Record<PlanetId, number>> = { venus: 0xffd9a0, earth: 0x6fb2ff, mars: 0xff9a70, uranus: 0x9ae8f0, neptune: 0x6f9aff }
const RIM_VERT = `
varying vec3 vN;
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
const RIM_FRAG = `
uniform vec3 uColor;
uniform vec3 uSunPos;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  // Mép quả cầu khí quyển: 0; sát mép hành tinh (|N·V| khoảng 0,33 với cỡ 1,06): sáng nhất.
  float a = pow(smoothstep(0.0, 0.34, abs(dot(normalize(vN), V))), 2.0);
  float lit = smoothstep(-0.3, 0.6, dot(normalize(vN), normalize(uSunPos - vW)));
  gl_FragColor = vec4(uColor * a * (0.15 + 0.85 * lit) * 1.1, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

function glowTex(inner: string, outer: string) {
  return canvasTex(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, inner)
    g.addColorStop(0.3, inner)
    g.addColorStop(1, outer)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  })
}

function ringTex() {
  return canvasTex(256, 8, (ctx) => {
    const r = rnd(11)
    for (let x = 0; x < 256; x++) {
      const a = x < 20 ? 0.15 : x > 168 && x < 180 ? 0.05 : 0.35 + r() * 0.5
      ctx.fillStyle = `rgba(${200 + r() * 30},${178 + r() * 30},${130 + r() * 30},${a})`
      ctx.fillRect(x, 0, 1, 8)
    }
  })
}

function labelTex(text: string): { tex: THREE.Texture; aspect: number } {
  const font = '700 52px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
  const probe = document.createElement('canvas').getContext('2d')!
  probe.font = font
  const w = Math.ceil(probe.measureText(text).width) + 56
  const h = 88
  const tex = canvasTex(w, h, (ctx) => {
    ctx.font = font
    ctx.fillStyle = 'rgba(20,30,75,0.6)'
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.roundRect(2, 2, w - 4, h - 4, 40)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, w / 2, h / 2 + 3)
  })
  return { tex, aspect: w / h }
}

const ease = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

export function createCosmos(renderer: THREE.WebGLRenderer): CosmosHandle {
  const disposables: { dispose: () => void }[] = []
  const track = <T extends { dispose: () => void }>(o: T) => {
    disposables.push(o)
    return o
  }

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x01020a)
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 6000)

  // Sao nền.
  {
    const N = 2500
    const pos = new Float32Array(N * 3)
    const col = new Float32Array(N * 3)
    const v = new THREE.Vector3()
    for (let i = 0; i < N; i++) {
      v.randomDirection().multiplyScalar(3000)
      pos.set([v.x, v.y, v.z], i * 3)
      const b = 0.35 + Math.random() * 0.65
      col.set([b, b, b * (0.9 + Math.random() * 0.2)], i * 3)
    }
    const g = track(new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const stars = new THREE.Points(g, track(new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false })))
    stars.frustumCulled = false
    scene.add(stars)
  }

  // Ánh sáng: đèn điểm ở Mặt Trời (year, planets), đèn hướng (spin, sizes).
  const ambient = new THREE.AmbientLight(0xffffff, 0.06)
  const sunPoint = new THREE.PointLight(0xfff4e0, 3.2, 0, 0)
  const sunDir = new THREE.DirectionalLight(0xfff4e0, 2.6)
  scene.add(ambient, sunPoint, sunDir, sunDir.target)

  const sphere = track(new THREE.SphereGeometry(1, 64, 32))

  // Mặt Trời.
  const sun = new THREE.Group()
  const sunUniforms = { uTime: { value: 0 } }
  const sunBall = new THREE.Mesh(sphere, track(new THREE.ShaderMaterial({ vertexShader: SUN_VERT, fragmentShader: SUN_FRAG, uniforms: sunUniforms })))
  const sunGlow = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: track(glowTex('rgba(255,210,120,0.9)', 'rgba(255,140,40,0)')), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })))
  sunGlow.scale.setScalar(3.4)
  sun.add(sunBall, sunGlow)
  scene.add(sun)

  // Hành tinh.
  const sunPosUniform = { value: new THREE.Vector3() }
  const texOf: Record<PlanetId, () => THREE.Texture> = {
    mercury: () => rockyTex('#9a948c', '#4a4640', 21),
    venus: () => bandTex(['#e8d3a0', '#e2c690', '#efdcae', '#d9bb82'], 5),
    earth: earthTex,
    mars: () => rockyTex('#c1603a', '#6e2e1a', 33, '#f2ece6'),
    jupiter: () => bandTex(['#d8b98e', '#b98a5e', '#efe0c4', '#a4714a', '#e3c9a0'], 9, '#b5543a'),
    saturn: () => bandTex(['#e6d2a0', '#d8bd84', '#efe2bc', '#c8a870'], 13),
    uranus: () => bandTex(['#a6dde4', '#9ed6de', '#b2e4ea'], 17),
    neptune: () => bandTex(['#3d66d8', '#3558c4', '#4a74e2', '#2f4fb0'], 19),
  }
  type Body = { id: PlanetId; mesh: THREE.Mesh; holder: THREE.Group; label: THREE.Sprite; angle: number; ring?: THREE.Mesh; atmo?: THREE.Mesh }
  const bodies: Body[] = PLANETS.map((p, i) => {
    const holder = new THREE.Group()
    const mesh = new THREE.Mesh(sphere, track(new THREE.MeshStandardMaterial({ map: track(texOf[p.id]()), roughness: 1, metalness: 0 })))
    holder.add(mesh)
    let ring: THREE.Mesh | undefined
    if (p.id === 'saturn') {
      const rg = track(new THREE.RingGeometry(1.25, 2.3, 96, 1))
      // Toạ độ uv theo bán kính để ảnh vòng chạy từ trong ra ngoài.
      const pos = rg.attributes.position
      const uv = rg.attributes.uv
      for (let k = 0; k < pos.count; k++) {
        const d = Math.hypot(pos.getX(k), pos.getY(k))
        uv.setXY(k, (d - 1.25) / 1.05, 0.5)
      }
      ring = new THREE.Mesh(rg, track(new THREE.MeshStandardMaterial({ map: track(ringTex()), transparent: true, side: THREE.DoubleSide, roughness: 1, depthWrite: false })))
      ring.rotation.x = -Math.PI / 2
      mesh.add(ring)
      mesh.rotation.order = 'ZYX'
      mesh.rotation.z = 27 * DEG
    }
    if (p.id === 'earth') mesh.rotation.z = 23.4 * DEG
    if (p.id === 'uranus') {
      mesh.rotation.order = 'ZYX'
      mesh.rotation.z = 98 * DEG
    }
    // Quầng khí quyển mỏng ở mép hành tinh có không khí dày (sáng ở phía có nắng).
    let atmo: THREE.Mesh | undefined
    const atmoColor = ATMO_COLORS[p.id]
    if (atmoColor) {
      atmo = new THREE.Mesh(sphere, track(new THREE.ShaderMaterial({
        vertexShader: RIM_VERT,
        fragmentShader: RIM_FRAG,
        uniforms: { uColor: { value: new THREE.Color(atmoColor) }, uSunPos: sunPosUniform },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
      })))
      atmo.scale.setScalar(1.06)
      mesh.add(atmo)
    }
    const label = new THREE.Sprite(track(new THREE.SpriteMaterial({ depthTest: false, transparent: true, sizeAttenuation: false })))
    label.renderOrder = 10
    label.visible = false
    scene.add(holder, label)
    return { id: p.id, mesh, holder, label, angle: (i % 2 ? Math.PI : 0) + (i - 3.5) * 0.12, ring, atmo }
  })
  const earth = bodies[2]
  // Trục quay của Trái Đất: quay mesh quanh trục nghiêng (mesh.rotation.z là nghiêng, quay quanh trục y riêng).
  const earthSpin = new THREE.Group()
  earth.holder.remove(earth.mesh)
  earth.holder.add(earthSpin)
  earthSpin.rotation.z = 23.4 * DEG
  earth.mesh.rotation.z = 0
  earthSpin.add(earth.mesh)

  // Mặt Trăng (quay quanh Trái Đất).
  const moonPivot = new THREE.Group()
  const moon = new THREE.Mesh(sphere, track(new THREE.MeshStandardMaterial({ map: track(moonTexture()), roughness: 1 })))
  moonPivot.add(moon)
  earth.holder.add(moonPivot)
  const moonLabel = new THREE.Sprite(track(new THREE.SpriteMaterial({ depthTest: false, transparent: true, sizeAttenuation: false })))
  moonLabel.renderOrder = 10
  scene.add(moonLabel)
  const sunLabel = new THREE.Sprite(track(new THREE.SpriteMaterial({ depthTest: false, transparent: true, sizeAttenuation: false })))
  sunLabel.renderOrder = 10
  scene.add(sunLabel)
  let moonAngle = 0.8

  // Đường quỹ đạo.
  const orbitGeo = track(
    new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 257 }, (_, i) => {
        const a = (i / 256) * Math.PI * 2
        return new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
      }),
    ),
  )
  const orbitMat = track(new THREE.LineBasicMaterial({ color: 0x9fb4ff, transparent: true, opacity: 0.35 }))
  const orbits = PLANETS.map(() => {
    const l = new THREE.Line(orbitGeo, orbitMat)
    scene.add(l)
    return l
  })
  const moonOrbit = new THREE.Line(orbitGeo, track(new THREE.LineBasicMaterial({ color: 0xcfd6e6, transparent: true, opacity: 0.3 })))
  earth.holder.add(moonOrbit)

  // ---------- Bố cục từng bước ----------
  let stage: CosmosStage = 'spin'
  let stageTime = 0
  /** Khoảng cách tới Mặt Trời và bán kính hiển thị của từng hành tinh ở bước hiện tại. */
  const dist: number[] = PLANETS.map(() => 0)
  const size: number[] = PLANETS.map(() => 1)
  let sunSize = 1
  let moonDist = 3
  let moonSize = 0.27
  let yearS = YEAR_S
  let rowEnd = 120

  // Máy quay quay quanh `camTarget`.
  const camTarget = new THREE.Vector3()
  let camAz = 0
  let camEl = 20 * DEG
  let camDist = 10
  let zoomK = 1
  let baseDist = 10
  let width = 1
  let height = 1
  let insetTop = 0
  let insetBottom = 0
  let insetLeft = 0

  const fit = (radius: number) => {
    const free = Math.max(0.3, (height - insetTop - insetBottom) / height)
    const halfV = Math.atan(Math.tan((camera.fov * DEG) / 2) * free)
    const freeW = Math.max(0.3, (width - insetLeft) / width)
    const halfH = Math.atan(Math.tan((camera.fov * DEG) / 2) * camera.aspect * freeW)
    return radius / Math.sin(Math.min(halfV, halfH))
  }

  /** Khoảng cách để một đoạn ngang dài 2·half vừa bề ngang màn hình. */
  const fitW = (half: number) =>
    half / (Math.tan((camera.fov * DEG) / 2) * camera.aspect * Math.max(0.3, (width - insetLeft) / width))
  /** Khoảng cách để một khung nửa rộng hx, nửa cao hy (ngay trước máy quay) vừa phần màn hình còn trống. */
  const fitBox = (hx: number, hy: number) => {
    const free = Math.max(0.3, (height - insetTop - insetBottom) / height)
    const tanV = Math.tan((camera.fov * DEG) / 2) * free
    const tanH = Math.tan((camera.fov * DEG) / 2) * camera.aspect * Math.max(0.3, (width - insetLeft) / width)
    return Math.max(hy / tanV, hx / tanH)
  }
  /** Khoảng cách tới Mặt Trời (thu gọn) ở bước planets. */
  /** (Hành tinh thứ i: cách đều nhau, cộng thêm một chút theo khoảng cách thật để vẫn thấy xa dần.) */
  const planetDist = (i: number) => 5 + 3.3 * i + 0.8 * Math.sqrt(PLANETS[i].au)

  const layout = () => {
    const showSystem = stage === 'year' || stage === 'planets'
    sunPoint.visible = showSystem
    sunDir.visible = !showSystem
    sunGlow.visible = stage !== 'sizes'
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]
      const p = PLANETS[i]
      const on = stage === 'planets' || stage === 'sizes' || p.id === 'earth'
      b.holder.visible = on
      orbits[i].visible = stage === 'planets' || (stage === 'year' && p.id === 'earth')
      b.label.visible = on && stage !== 'spin'
      if (stage === 'planets') {
        // Khoảng cách thu gọn (theo căn bậc hai), cỡ phóng to cho dễ nhìn.
        dist[i] = planetDist(i)
        size[i] = 0.62 * Math.sqrt(p.radius) + 0.12
      } else if (stage === 'year') {
        dist[i] = 8.5
        size[i] = 1.1
      } else if (stage === 'spin') {
        dist[i] = 0
        size[i] = 1
      } else {
        size[i] = p.radius
      }
      orbits[i].scale.setScalar(dist[i])
    }
    if (stage === 'sizes') {
      rowEnd = 0
      // Mặt Trời to ở bên trái, các hành tinh xếp hàng bên phải theo đúng tỉ lệ cỡ.
      let x = 8
      for (let i = 0; i < bodies.length; i++) {
        const r = PLANETS[i].radius
        const ringPad = PLANETS[i].id === 'saturn' ? r * 1.3 : 0
        x += r + ringPad
        bodies[i].holder.position.set(x, 0, 0)
        x += r + ringPad + (i < 3 ? 9 : 6)
      }
      rowEnd = x - 6
    }
    sunSize = stage === 'sizes' ? SUN_R : stage === 'planets' ? 2.6 : 3
    sun.position.set(stage === 'sizes' ? -SUN_R : 0, 0, 0)
    sun.visible = stage !== 'spin'
    sunBall.scale.setScalar(sunSize)
    sunGlow.scale.setScalar(sunSize * 3.2)
    moonPivot.visible = stage === 'spin' || stage === 'year'
    moonOrbit.visible = moonPivot.visible
    moonLabel.visible = stage === 'spin'
    sunLabel.visible = stage !== 'spin'
    moonDist = stage === 'spin' ? 2.6 : 2.2
    moonSize = stage === 'spin' ? MOON_R : 0.3
    moonOrbit.scale.setScalar(moonDist)
    yearS = stage === 'year' ? 30 : YEAR_S
    for (let i = 0; i < bodies.length; i++) bodies[i].mesh.scale.setScalar(size[i])

    zoomK = 1
    stageTime = 0
    if (stage === 'spin') {
      camTarget.set(0, 0, 0)
      camAz = -20 * DEG
      camEl = 14 * DEG
      baseDist = fit(2.5)
      // Mặt Trời ở xa bên trái: đèn hướng chiếu từ đó.
      sunDir.position.set(-1, 0.05, 0.35)
      sunDir.target.position.set(0, 0, 0)
    } else if (stage === 'year') {
      camTarget.set(0, 0, 0)
      camAz = 0
      camEl = 40 * DEG
      baseDist = fitBox(8.5 + 3, 8.5 * Math.sin(40 * DEG) + 3)
    } else if (stage === 'planets') {
      camTarget.set(0, 0, 0)
      camAz = 0
      camEl = 32 * DEG
      baseDist = fitBox(planetDist(7) + 2, planetDist(7) * Math.sin(32 * DEG) + 2)
    } else {
      sunDir.position.set(-0.4, 0.5, 1)
      sunDir.target.position.set(0, 0, 0)
      camAz = 0
      camEl = 4 * DEG
      baseDist = fitW(rowEnd / 2 + 16)
    }
    camDist = stage === 'sizes' ? fit(4) : baseDist
  }

  const setStage = (s: CosmosStage) => {
    stage = s
    layout()
  }

  const setNames = (n: CosmosNames) => {
    const put = (sprite: THREE.Sprite, text: string) => {
      const { tex, aspect } = labelTex(text)
      sprite.material.map?.dispose()
      sprite.material.map = tex
      sprite.material.needsUpdate = true
      sprite.userData.aspect = aspect
    }
    bodies.forEach((b) => put(b.label, n[b.id]))
    put(moonLabel, n.moon)
    put(sunLabel, n.sun)
  }

  // ---------- Vẽ ----------
  const tmp = new THREE.Vector3()
  const upV = new THREE.Vector3()
  const placeLabel = (sprite: THREE.Sprite, at: THREE.Vector3, r: number, below = false) => {
    // Nhãn đặt ngay trên (hoặc dưới) vật, cỡ cố định trên màn hình.
    upV.set(0, 1, 0).applyQuaternion(camera.quaternion)
    sprite.position.copy(at).addScaledVector(upV, (below ? -1 : 1) * r * 1.15)
    const h = stage === 'spin' ? 0.05 : 0.036
    const aspect = (sprite.userData.aspect as number) ?? 3
    sprite.scale.set(h * aspect, h, 1)
    sprite.center.set(0.5, below ? 1 : 0)
  }

  const render = (dt: number) => {
    stageTime += dt
    // Trái Đất tự quay: bước spin 8 giây một vòng (ngày đêm), các bước khác chậm hơn cho dễ nhìn.
    const daySec = stage === 'spin' ? 8 : 3
    earth.mesh.rotation.y += (dt / daySec) * Math.PI * 2
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]
      if (b.id !== 'earth') b.mesh.rotation.y += dt * (b.id === 'venus' ? -0.05 : 0.4)
      if (stage === 'sizes') continue
      if (stage === 'spin') {
        b.holder.position.set(0, 0, 0)
        continue
      }
      b.angle += (dt / (yearS * PLANETS[i].year)) * Math.PI * 2
      b.holder.position.set(Math.cos(b.angle) * dist[i], 0, -Math.sin(b.angle) * dist[i])
    }
    // Mặt Trăng: một vòng khoảng một tháng; ở đây tua nhanh (16 giây một vòng) cho bé kịp thấy.
    moonAngle += (dt / 16) * Math.PI * 2
    moonPivot.rotation.y = moonAngle
    moon.position.set(moonDist, 0, 0)
    moon.scale.setScalar(moonSize)
    sunBall.rotation.y += dt * 0.02
    sunUniforms.uTime.value += dt
    if (stage === 'year' || stage === 'planets') sunPosUniform.value.copy(sun.position)
    else sunPosUniform.value.copy(sunDir.position).sub(sunDir.target.position).normalize().multiplyScalar(1e5)

    // Bước year: máy quay đi theo Trái Đất một chút để thấy rõ cả Mặt Trời và Trái Đất.
    if (stage === 'sizes') {
      // Mở đầu: nhìn sát Trái Đất rồi lùi dần ra thấy cả Mặt Trời.
      const k = ease((stageTime - 1.2) / 5)
      const e = earth.holder.position
      const mid = new THREE.Vector3(rowEnd / 2 - 4, 0, 0)
      camTarget.copy(e).lerp(mid, k)
      camDist = Math.exp(Math.log(fit(4)) + (Math.log(baseDist) - Math.log(fit(4))) * k)
    } else camDist += (baseDist - camDist) * (1 - Math.exp(-dt * 3))

    const d = camDist * zoomK
    camera.position.set(Math.sin(camAz) * Math.cos(camEl), Math.sin(camEl), Math.cos(camAz) * Math.cos(camEl)).multiplyScalar(d).add(camTarget)
    camera.lookAt(camTarget)
    camera.updateMatrixWorld()

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]
      if (b.label.visible) {
        b.mesh.getWorldPosition(tmp)
        // Bước sizes: các hành tinh nhỏ đứng gần nhau nên nhãn so le trên / dưới.
        const below = stage === 'sizes' && i % 2 === 1
        placeLabel(b.label, tmp.clone(), size[i] * (b.id === 'saturn' && stage !== 'sizes' ? 1.5 : 1) + (stage === 'sizes' ? 0.8 : 0), below)
      }
    }
    if (moonLabel.visible) placeLabel(moonLabel, moon.getWorldPosition(new THREE.Vector3()), moonSize)
    if (sunLabel.visible) {
      const at = stage === 'sizes' ? new THREE.Vector3(-8, 14, 0) : sun.position.clone()
      placeLabel(sunLabel, at, stage === 'sizes' ? 0 : sunSize, stage === 'planets')
    }
    renderer.render(scene, camera)
  }

  setStage('spin')

  return {
    setStage,
    setNames,
    replay: layout,
    render,
    resize(w, h) {
      width = w
      height = h
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      const shift = (insetTop - insetBottom) / 2
      camera.setViewOffset(w, h, -insetLeft / 2, -shift, w, h)
      layout()
    },
    setInsets(top, bottom, left = 0) {
      insetTop = top
      insetBottom = bottom
      insetLeft = left
      const shift = (top - bottom) / 2
      camera.setViewOffset(width, height, -left / 2, -shift, width, height)
      layout()
    },
    look(dx, dy) {
      const k = Math.PI / Math.max(320, Math.min(width, height))
      camAz -= dx * k
      camEl = THREE.MathUtils.clamp(camEl + dy * k, -10 * DEG, 85 * DEG)
    },
    zoom(f) {
      zoomK = THREE.MathUtils.clamp(zoomK * f, 0.3, 2.5)
    },
    dispose() {
      for (const s of [...bodies.map((b) => b.label), moonLabel, sunLabel]) s.material.map?.dispose()
      for (const d of disposables) d.dispose()
    },
  }
}
