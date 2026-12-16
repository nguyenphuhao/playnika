// Bối cảnh hoạt hình cho truyện Ông già Noel: trời chuyển màu, sao, cực quang, mây tròn, đồi tuyết, nhà cửa.
// Quy ước như characters.ts: +z là phía trước, gốc ở mặt đất.

import * as THREE from 'three'
import { canvasTex, cone, cyl, geo, glow, group, halo, lowSphere, mat, metal, part, rbox, rng, sphere, star5, torus, tube, type V3 } from './kit'
import { at, buildWishStar } from './characters'

// ---------------------------------------------------------------- Trời, ánh sáng

export type Sky = { top: string; mid: string; bottom: string }
export const NIGHT: Sky = { top: '#0b1a3d', mid: '#1f3f7a', bottom: '#4f6fae' }
export const DAWN: Sky = { top: '#5d7fd1', mid: '#f7a6b9', bottom: '#ffd59a' }

export type SkyHandle = { uniforms: { top: { value: THREE.Color }; mid: { value: THREE.Color }; bottom: { value: THREE.Color } }; stars: THREE.Group }

export function addSky(scene: THREE.Scene, sky: Sky, stars = 600): SkyHandle {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { top: { value: new THREE.Color(sky.top) }, mid: { value: new THREE.Color(sky.mid) }, bottom: { value: new THREE.Color(sky.bottom) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader:
      'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.7, h)) : mix(bottom, mid, smoothstep(-0.1, 0.12, h)); gl_FragColor = vec4(c, 1.0); }',
  })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), m)
  dome.renderOrder = -10
  scene.add(dome)
  const starGroup = new THREE.Group()
  scene.add(starGroup)
  if (stars) {
    const r = rng(7)
    const pos: number[] = []
    const size: number[] = []
    for (let i = 0; i < stars; i++) {
      const y = 0.15 + r() * 0.85
      const a = r() * Math.PI * 2
      const k = Math.sqrt(1 - y * y)
      pos.push(Math.cos(a) * k * 800, y * 800, Math.sin(a) * k * 800)
      size.push(r())
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff8e1', size: 2.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9 }))
    starGroup.add(pts)
    // Vài ngôi sao to năm cánh lấp lánh.
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2
      const y = 0.25 + r() * 0.5
      const s = part(star5(), glow('#fff6c9'), [Math.cos(a) * 600, y * 600, Math.sin(a) * 600], 3 + r() * 3, undefined, false)
      s.lookAt(0, 0, 0)
      starGroup.add(s)
    }
  }
  return { uniforms: m.uniforms as SkyHandle['uniforms'], stars: starGroup }
}

/** Ánh trăng xanh dịu + ánh trời; đủ sáng để nhân vật hoạt hình vẫn tươi màu. */
export function addNightLights(scene: THREE.Scene, sunDir: V3 = [-0.5, 1, 0.6], intensity = 2.2, shadowSize = 14) {
  const hemi = new THREE.HemisphereLight('#a9c4ff', '#3a4a78', 1.6)
  scene.add(hemi)
  const moon = new THREE.DirectionalLight('#dfe8ff', intensity)
  moon.position.set(...sunDir).multiplyScalar(30)
  moon.castShadow = true
  moon.shadow.mapSize.set(2048, 2048)
  const c = moon.shadow.camera
  c.left = c.bottom = -shadowSize
  c.right = c.top = shadowSize
  c.near = 1
  c.far = 100
  moon.shadow.bias = -0.0005
  moon.shadow.radius = 4
  scene.add(moon)
  scene.add(moon.target)
  return { hemi, sun: moon }
}

export function addMoon(scene: THREE.Scene, pos: V3, size = 18): THREE.Group {
  const g = new THREE.Group()
  g.add(part(sphere(), glow('#fff4d0', 1, false, false), pos, size, undefined, false))
  const h = halo('#fff1c4', size * 7, 0.55)
  h.position.set(...pos)
  g.add(h)
  scene.add(g)
  return g
}

/** Dải cực quang: mảnh ruy băng uốn lượn, sáng cộng màu. */
export function addAurora(scene: THREE.Scene, center: V3, width = 260, color = '#52ffb8', color2 = '#5fd0ff') {
  const g = new THREE.PlaneGeometry(width, 70, 120, 1)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    p.setZ(i, Math.sin(x * 0.03) * 30 + Math.sin(x * 0.011 + 1) * 40)
    p.setY(i, p.getY(i) + Math.sin(x * 0.02) * 10)
  }
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { a: { value: new THREE.Color(color) }, b: { value: new THREE.Color(color2) } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader:
      'uniform vec3 a; uniform vec3 b; varying vec2 vU; void main(){ float bands = 0.6 + 0.4 * sin(vU.x * 60.0) * sin(vU.x * 17.0 + 1.3); float v = smoothstep(0.0, 0.25, vU.y) * (1.0 - smoothstep(0.35, 1.0, vU.y)); vec3 c = mix(a, b, vU.y + 0.3 * sin(vU.x * 8.0)); gl_FragColor = vec4(c * v * bands * 0.75, 1.0); }',
  })
  const mesh = new THREE.Mesh(g, m)
  mesh.position.set(...center)
  mesh.lookAt(0, center[1], 0)
  scene.add(mesh)
  const m2 = mesh.clone()
  m2.position.y += 25
  m2.position.x += 40
  m2.scale.set(0.8, 0.7, 1)
  scene.add(m2)
  return [mesh, m2]
}

/** Mây tròn bông (cụm cầu). */
export function cloud(scale = 1, color = '#e8efff', seed = 1): THREE.Group {
  const r = rng(seed)
  const g = new THREE.Group()
  const m = mat(color, 1)
  const n = 6
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.9 + (r() - 0.5) * 0.4
    const s = 0.9 + r() * 0.8 - Math.abs(x) * 0.18
    g.add(part(lowSphere(), m, [x, s * 0.35, (r() - 0.5) * 0.8], [s, s * 0.85, s], undefined, false))
  }
  g.scale.setScalar(scale)
  return g
}

// ---------------------------------------------------------------- Mặt đất, cây

export function snowGround(scene: THREE.Scene, size = 400, color = '#eef4ff') {
  const g = part(geo(`plane${size}`, () => new THREE.CircleGeometry(size, 48).rotateX(-Math.PI / 2)), mat(color, 0.9), [0, 0, 0], 1, undefined, false)
  g.receiveShadow = true
  scene.add(g)
}

/** Đồi tròn (cầu chìm nửa dưới mặt đất). */
export function hill(color: string, pos: V3, r: number, squash = 0.5): THREE.Mesh {
  const h = part(sphere(), mat(color, 0.95), pos, [r, r * squash, r], undefined, false)
  h.receiveShadow = true
  return h
}

/** Cây thông phủ tuyết; `lights` = có đèn màu nhỏ. */
export function pine(height = 3, lights = false, seed = 3, snow = true): THREE.Group {
  const r = rng(seed)
  const g = new THREE.Group()
  g.add(part(cyl(10), mat('#6d4c41', 0.9), [0, height * 0.08, 0], [height * 0.06, height * 0.16, height * 0.06]))
  const tiers = 3
  for (let i = 0; i < tiers; i++) {
    const w = height * (0.42 - i * 0.1)
    const y = height * (0.12 + i * 0.24)
    const h = height * 0.42
    g.add(part(cone(12), mat('#2e7d4f', 0.85), [0, y, 0], [w, h, w]))
    if (snow) g.add(part(cone(12), mat('#f4f8ff', 0.9), [0, y + h * 0.55, 0], [w * 0.62, h * 0.47, w * 0.62]))
  }
  if (lights) {
    const cols = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#ff80ab']
    for (let i = 0; i < 26; i++) {
      const t = r()
      const y = height * (0.15 + t * 0.72)
      const rad = height * 0.4 * (1 - t * 0.9) + 0.02
      const a = r() * Math.PI * 2
      g.add(part(sphere(), glow(cols[i % cols.length]), [Math.cos(a) * rad, y, Math.sin(a) * rad], height * 0.025, undefined, false))
    }
    g.add(part(star5(), glow('#ffe066'), [0, height * 1.12, 0], height * 0.07, undefined, false))
    g.add(halo('#ffe066', height * 0.5, 0.6).translateY(height * 1.12))
  }
  return g
}

/** Cửa sổ sáng đèn có khung và quầng sáng. */
export function windowLit(w: number, h: number, frame = '#5d4037', light = '#ffd56b', depth = 0.06): THREE.Group {
  const g = new THREE.Group()
  g.add(part(rbox(w + 0.1, h + 0.1, depth, 0.03), mat(frame, 0.7), [0, 0, 0]))
  g.add(part(rbox(w, h, depth + 0.02, 0.02), glow(light), [0, 0, 0.01], 1, undefined, false))
  g.add(part(rbox(0.04, h, depth + 0.04, 0.01), mat(frame, 0.7), [0, 0, 0.02]))
  g.add(part(rbox(w, 0.04, depth + 0.04, 0.01), mat(frame, 0.7), [0, 0, 0.02]))
  g.add(halo(light, Math.max(w, h) * 2.6, 0.35).translateZ(0.1))
  return g
}

/** Mái hai dốc (hộp bo góc nghiêng) có lớp tuyết. */
function gableRoof(w: number, d: number, pitch: number, color: string, snow: boolean): THREE.Group {
  const g = new THREE.Group()
  const half = w / 2 / Math.cos(pitch) + 0.15
  for (const sx of [-1, 1]) {
    const slab = part(rbox(half, 0.16, d + 0.3, 0.06), mat(color, 0.6), [sx * (half / 2) * Math.cos(pitch) - sx * 0.05, (half / 2) * Math.sin(pitch), 0], 1, [0, 0, -sx * pitch])
    g.add(slab)
    if (snow) g.add(part(rbox(half * 0.95, 0.12, d + 0.34, 0.06), mat('#f6f9ff', 0.9), [sx * (half / 2) * Math.cos(pitch) - sx * 0.03, (half / 2) * Math.sin(pitch) + 0.11, 0], 1, [0, 0, -sx * pitch]))
  }
  // Đầu hồi tam giác.
  const tri = new THREE.Shape()
  tri.moveTo(-w / 2, 0)
  tri.lineTo(w / 2, 0)
  tri.lineTo(0, (w / 2) * Math.tan(pitch))
  tri.closePath()
  const tg = new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: false })
  tg.translate(0, 0, -d / 2)
  g.add(new THREE.Mesh(tg, mat('#b9774a', 0.8)))
  return g
}

/** Khói ống khói: chuỗi cục tròn nhạt dần. */
export function smoke(n = 6, color = '#dfe6f5'): THREE.Group {
  const g = new THREE.Group()
  for (let i = 0; i < n; i++) g.add(part(lowSphere(), mat(color, 1), [Math.sin(i * 0.9) * 0.25 + i * 0.12, i * 0.45, 0], 0.18 + i * 0.07, undefined, false))
  return g
}

// ---------------------------------------------------------------- Nhà cửa

/** Xưởng của Ông già Noel: nhà gỗ, mái đỏ phủ tuyết, cửa sổ vàng, vòng nguyệt quế. Rộng ~5. */
export function workshop(): THREE.Group {
  const g = new THREE.Group()
  const wood = canvasTex('wood', 256, 256, (c) => {
    c.fillStyle = '#b06a3b'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#a35f33' : '#bb7444'
      c.fillRect(0, i * 32, 256, 30)
      c.fillStyle = '#8a4a26'
      c.fillRect(0, i * 32 + 30, 256, 2)
    }
  }, [2, 2])
  g.add(part(rbox(5, 2.6, 3.6, 0.15), wood, [0, 1.3, 0]))
  g.add(part(rbox(5.3, 0.3, 3.9, 0.12), mat('#7b4a2c'), [0, 0.15, 0]))
  const roof = gableRoof(5.3, 3.6, 0.6, '#d84343', true)
  roof.position.y = 2.6
  g.add(roof)
  // Ống khói gạch + khói.
  g.add(part(rbox(0.6, 1.6, 0.6, 0.06), mat('#b5564a', 0.8), [1.4, 3.6, -0.6]))
  g.add(part(rbox(0.75, 0.2, 0.75, 0.06), mat('#f6f9ff', 0.9), [1.4, 4.45, -0.6]))
  g.add(at(smoke(7), [1.45, 4.8, -0.6]))
  // Cửa, cửa sổ, vòng nguyệt quế, đèn bên cửa.
  g.add(part(rbox(1.0, 1.7, 0.12, 0.3), mat('#7a2e2e', 0.6), [0, 0.95, 1.81]))
  g.add(part(sphere(), metal('#ffc531'), [0.33, 0.95, 1.9], 0.06))
  g.add(at(windowLit(0.9, 0.8), [-1.6, 1.5, 1.82]))
  g.add(at(windowLit(0.9, 0.8), [1.6, 1.5, 1.82]))
  g.add(at(windowLit(0.6, 0.6, '#5d4037', '#ffd56b'), [0, 3.15, 1.82]))
  g.add(part(torus(0.35), mat('#2e7d32', 0.9), [0, 2.15, 1.9], 0.32))
  g.add(part(sphere(), mat('#e53935'), [0, 1.85, 1.95], 0.07))
  for (const sx of [-1, 1]) {
    g.add(part(cyl(8), mat('#3e2723'), [sx * 0.85, 1.9, 1.9], [0.03, 0.4, 0.03]))
    g.add(part(sphere(), glow('#ffe08a'), [sx * 0.85, 2.15, 1.95], 0.1, undefined, false))
    g.add(halo('#ffd56b', 1.4, 0.6).translateX(sx * 0.85).translateY(2.15).translateZ(1.95))
  }
  // Dây đèn màu dọc mái.
  const cols = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff']
  for (let i = 0; i < 18; i++) {
    const x = -2.6 + i * 0.3
    g.add(part(sphere(), glow(cols[i % 4]), [x, 2.56 - Math.abs(Math.sin(i * 0.9)) * 0.08, 1.95], 0.07, undefined, false))
  }
  return g
}

/** Nhà ống phố: hẹp, cao 3 tầng, mặt tiền màu, ban công có lan can. */
export function tubeHouse(color: string, floors = 3, seed = 1, lantern = false): THREE.Group {
  const r = rng(seed)
  const g = new THREE.Group()
  const w = 2.4
  const fh = 1.5
  const H = floors * fh
  g.add(part(rbox(w, H, 5, 0.06), mat(color, 0.8), [0, H / 2, -2.4]))
  // Mái tôn gợn (dải hộp), thùng nước trên mái.
  g.add(part(rbox(w + 0.1, 0.12, 5.2, 0.03), mat('#8a9bb0', 0.5), [0, H + 0.06, -2.4]))
  if (r() > 0.4) g.add(part(cyl(14), metal('#d0d8e0', 0.35), [0.5, H + 0.45, -1.5], [0.32, 0.7, 0.32], [0, 0, Math.PI / 2]))
  // Tầng trệt: cửa cuốn.
  g.add(part(rbox(w * 0.8, 1.2, 0.06, 0.02), mat('#9aa6b5', 0.5), [0, 0.65, 0.05]))
  for (let i = 0; i < 6; i++) g.add(part(rbox(w * 0.8, 0.02, 0.07, 0.01), mat('#7d8896'), [0, 0.15 + i * 0.2, 0.06]))
  for (let f = 1; f < floors; f++) {
    const y = f * fh
    // Ban công nhô ra, lan can, cửa sổ sáng.
    g.add(part(rbox(w, 0.12, 0.6, 0.03), mat('#f1f1f1', 0.7), [0, y, 0.3]))
    for (let i = 0; i < 9; i++) g.add(part(cyl(6), mat('#37474f', 0.4), [-w / 2 + 0.1 + i * ((w - 0.2) / 8), y + 0.3, 0.57], [0.02, 0.5, 0.02]))
    g.add(part(rbox(w, 0.04, 0.04, 0.01), mat('#37474f'), [0, y + 0.55, 0.58]))
    const lit = r() > 0.35
    g.add(at(windowLit(0.9, 0.9, '#ffffff', lit ? '#ffd98a' : '#33476e'), [0, y + 0.7, 0.04]))
    // Chậu cây.
    g.add(part(cyl(10), mat('#c0623e'), [w / 2 - 0.3, y + 0.15, 0.4], [0.12, 0.18, 0.12]))
    g.add(part(sphere(), mat('#43a047', 0.9), [w / 2 - 0.3, y + 0.35, 0.4], 0.17))
  }
  if (lantern) {
    // Đèn ông sao đỏ vàng treo ban công tầng 2.
    const y = fh + 1.05
    g.add(part(star5(0.42, 0.35), glow('#ff5a3c'), [-0.6, y, 0.55], 0.28, undefined, false))
    g.add(part(star5(0.42, 0.37), glow('#ffd54f'), [-0.6, y, 0.6], 0.14, undefined, false))
    g.add(halo('#ff8a50', 1.8, 0.7).translateX(-0.6).translateY(y).translateZ(0.6))
    g.add(part(cyl(6), mat('#37474f'), [-0.6, y + 0.4, 0.55], [0.01, 0.4, 0.01]))
  }
  return g
}

/** Nhà làng biển: tường trắng, mái ngói đỏ cam bốn mái. */
export function seaHouse(): THREE.Group {
  const g = new THREE.Group()
  g.add(part(rbox(3.4, 1.8, 2.6, 0.1), mat('#fdf6e8', 0.8), [0, 0.9, 0]))
  g.add(part(cone(4), mat('#e2683c', 0.7), [0, 1.8, 0], [2.85, 1.3, 2.3], [0, Math.PI / 4, 0]))
  g.add(part(rbox(0.8, 1.3, 0.1, 0.1), mat('#3f7fbf', 0.6), [-0.6, 0.7, 1.31]))
  g.add(at(windowLit(0.7, 0.6, '#3f7fbf'), [0.8, 1.05, 1.32]))
  // Hiên, cột.
  g.add(part(rbox(3.6, 0.12, 1.0, 0.04), mat('#c9a27a'), [0, 0.06, 1.7]))
  return g
}

/** Cây dừa: thân cong nhiều đốt, tàu lá. */
export function palm(h = 4, lean = 0.4, seed = 5): THREE.Group {
  const r = rng(seed)
  const g = new THREE.Group()
  const pts: V3[] = []
  for (let i = 0; i <= 6; i++) {
    const t = i / 6
    pts.push([Math.sin(t * 1.3) * lean * h * 0.5, t * h, 0])
  }
  g.add(tube(pts, 0.12, mat('#9c7a54', 0.9)))
  const top = pts[pts.length - 1]
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r()
    const leaf = new THREE.Group()
    leaf.position.set(...top)
    leaf.rotation.y = a
    leaf.rotation.z = -0.35 - r() * 0.3
    leaf.add(part(sphere(), mat('#3fae5a', 0.8), [0.8, -0.12, 0], [0.85, 0.05, 0.2], [0, 0, -0.25]))
    leaf.add(part(sphere(), mat('#2f9a4c', 0.8), [1.45, -0.42, 0], [0.4, 0.04, 0.12], [0, 0, -0.7]))
    g.add(leaf)
  }
  for (let i = 0; i < 3; i++) g.add(part(sphere(), mat('#6b8e23'), [top[0] + Math.cos(i * 2) * 0.15, top[1] - 0.15, Math.sin(i * 2) * 0.15], 0.12))
  return g
}

/** Thuyền thúng (nửa cầu tre đan). */
export function basketBoat(): THREE.Group {
  const weave = canvasTex('weave', 128, 128, (c) => {
    c.fillStyle = '#7a5530'
    c.fillRect(0, 0, 128, 128)
    c.strokeStyle = '#a0753f'
    c.lineWidth = 6
    for (let i = -128; i < 256; i += 16) {
      c.beginPath()
      c.moveTo(i, 0)
      c.lineTo(i + 128, 128)
      c.stroke()
    }
  }, [6, 3])
  const g = new THREE.Group()
  g.add(part(geo('bowl', () => new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), weave, [0, 0.45, 0], [0.9, 0.45, 0.9]))
  g.add(part(torus(0.08), mat('#5c3d1e'), [0, 0.45, 0], 0.9, [Math.PI / 2, 0, 0]))
  return g
}

/** Nhà sàn gỗ mái dốc cao, cầu thang. */
export function stiltHouse(): THREE.Group {
  const g = new THREE.Group()
  const wood = mat('#8a5a35', 0.85)
  for (const x of [-1.6, 0, 1.6]) for (const z of [-1, 1]) g.add(part(cyl(10), mat('#6b4426'), [x, 0.7, z], [0.1, 1.4, 0.1]))
  g.add(part(rbox(3.8, 0.18, 2.6, 0.04), wood, [0, 1.45, 0]))
  g.add(part(rbox(3.4, 1.4, 2.2, 0.06), mat('#b07a4a', 0.85), [0, 2.2, 0]))
  // Mái tranh dốc cao (bốn mái kéo dài).
  g.add(part(cone(4), mat('#c9a24f', 1), [0, 2.7, 0], [3.6, 2.6, 2.7], [0, Math.PI / 4, 0]))
  g.add(part(cone(4), mat('#b38c3e', 1), [0, 5.0, 0], [0.5, 0.5, 0.4], [0, Math.PI / 4, 0]))
  g.add(at(windowLit(0.7, 0.55, '#5d3a20'), [0.8, 2.3, 1.11]))
  g.add(part(rbox(0.7, 1.0, 0.08, 0.04), mat('#5d3a20'), [-0.8, 2.0, 1.11]))
  // Cầu thang gỗ.
  for (let i = 0; i < 6; i++) g.add(part(rbox(0.8, 0.06, 0.25, 0.02), wood, [-0.8, 0.2 + i * 0.22, 1.35 + (5 - i) * 0.22]))
  for (const sx of [-1, 1]) g.add(part(rbox(0.06, 0.06, 1.8, 0.02), wood, [-0.8 + sx * 0.42, 0.8, 1.9], 1, [0.78, 0, 0]))
  // Lan can hiên.
  g.add(part(rbox(3.8, 0.06, 0.06, 0.02), wood, [0, 1.85, 1.3]))
  return g
}

/** Ruộng bậc thang: các vành cong xếp tầng. */
export function terraces(color = '#8ccf5e', levels = 6, r0 = 16): THREE.Group {
  const g = new THREE.Group()
  for (let i = 0; i < levels; i++) {
    const r = r0 - i * 1.8
    g.add(part(cyl(40), mat(i % 2 ? color : '#a5dc6c', 0.9), [0, i * 0.7 + 0.35, 0], [r, 0.7, r * 0.75]))
    g.add(part(torus(0.25), mat('#d9f2a8', 0.6), [0, i * 0.7 + 0.72, 0], [r, r * 0.75, 0.25], [Math.PI / 2, 0, 0]))
  }
  return g
}

/** Núi xa (nón tròn đầu, có thể có tuyết). */
export function mountain(color: string, h: number, r: number): THREE.Group {
  const g = new THREE.Group()
  g.add(part(cone(20), mat(color, 1), [0, 0, 0], [r, h, r], undefined, false))
  g.add(part(sphere(), mat(color, 1), [0, h * 0.96, 0], [r * 0.12, r * 0.08, r * 0.12], undefined, false))
  return g
}

/** Nhà gỗ xứ tuyết: vách gỗ tròn, mái tuyết dày, ống khói. */
export function cabin(): THREE.Group {
  const g = new THREE.Group()
  const log = mat('#9a5b34', 0.85)
  for (let i = 0; i < 7; i++) {
    g.add(part(cyl(14), log, [0, 0.18 + i * 0.32, 1.3], [0.17, 3.6, 0.17], [0, 0, Math.PI / 2]))
    g.add(part(cyl(14), log, [0, 0.18 + i * 0.32, -1.3], [0.17, 3.6, 0.17], [0, 0, Math.PI / 2]))
    g.add(part(cyl(14), log, [1.65, 0.34 + i * 0.32, 0], [0.17, 2.9, 0.17], [Math.PI / 2, 0, 0]))
    g.add(part(cyl(14), log, [-1.65, 0.34 + i * 0.32, 0], [0.17, 2.9, 0.17], [Math.PI / 2, 0, 0]))
  }
  g.add(part(rbox(3.2, 2.2, 2.5, 0.05), mat('#7a4526'), [0, 1.1, 0]))
  const roof = gableRoof(3.8, 2.9, 0.65, '#6d3b2a', true)
  roof.position.y = 2.3
  g.add(roof)
  g.add(part(rbox(0.5, 1.2, 0.5, 0.05), mat('#8d8d99', 0.9), [-0.9, 3.4, -0.4]))
  g.add(part(rbox(0.62, 0.18, 0.62, 0.05), mat('#f6f9ff', 0.9), [-0.9, 4.05, -0.4]))
  g.add(at(windowLit(0.8, 0.7), [0.8, 1.3, 1.5]))
  g.add(part(rbox(0.8, 1.5, 0.1, 0.25), mat('#4e2a1a'), [-0.7, 0.8, 1.5]))
  g.add(part(torus(0.35), mat('#2e7d32', 0.9), [-0.7, 1.9, 1.56], 0.22))
  return g
}

/** Cỗ máy làm quà: thân trụ sọc kẹo, phễu, bánh răng, ống khói phun sao. */
export function giftMachine(): THREE.Group {
  const g = new THREE.Group()
  const candy = canvasTex('candy', 256, 64, (c) => {
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, 256, 64)
    c.fillStyle = '#e53935'
    for (let i = -64; i < 320; i += 48) {
      c.beginPath()
      c.moveTo(i, 0)
      c.lineTo(i + 24, 0)
      c.lineTo(i + 88, 64)
      c.lineTo(i + 64, 64)
      c.closePath()
      c.fill()
    }
  }, [3, 2])
  g.add(part(cyl(28), candy, [0, 1.3, 0], [1.1, 2.0, 1.1]))
  g.add(part(torus(0.12), metal('#ffc531'), [0, 0.32, 0], 1.12, [Math.PI / 2, 0, 0]))
  g.add(part(torus(0.12), metal('#ffc531'), [0, 2.28, 0], 1.12, [Math.PI / 2, 0, 0]))
  // Phễu trên đỉnh.
  g.add(part(geo('funnel', () => new THREE.CylinderGeometry(0.9, 0.25, 0.9, 24, 1, true)), mat('#4fc3f7', 0.4), [0, 2.75, 0]))
  g.add(part(torus(0.08), metal('#ffc531'), [0, 3.2, 0], 0.9, [Math.PI / 2, 0, 0]))
  // Bánh răng hai bên.
  for (const sx of [-1, 1]) {
    const gear = new THREE.Group()
    gear.position.set(sx * 1.15, 1.5, 0.3)
    gear.rotation.y = (sx * Math.PI) / 2
    gear.add(part(cyl(20), mat('#ffd54f', 0.4), [0, 0, 0], [0.45, 0.12, 0.45], [Math.PI / 2, 0, 0]))
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      gear.add(part(rbox(0.14, 0.14, 0.12, 0.03), mat('#ffd54f', 0.4), [Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0], 1, [0, 0, a]))
    }
    gear.add(part(cyl(12), mat('#e53935'), [0, 0, 0.05], [0.12, 0.16, 0.12], [Math.PI / 2, 0, 0]))
    g.add(gear)
  }
  // Cửa ra quà, đèn tròn, ống khói nhỏ phun sao.
  g.add(part(rbox(0.9, 0.7, 0.3, 0.1), mat('#5e35b1', 0.5), [0, 0.75, 1.05]))
  g.add(part(rbox(0.7, 0.5, 0.32, 0.08), glow('#fff1b8'), [0, 0.75, 1.07], 1, undefined, false))
  for (const [x, c] of [[-0.6, '#69f0ae'], [0, '#ff5252'], [0.6, '#40c4ff']] as [number, string][])
    g.add(part(sphere(), glow(c), [x, 1.75, 1.1], 0.09, undefined, false))
  g.add(part(cyl(14), metal('#c0c8d0'), [0.6, 3.2, -0.5], [0.16, 1.0, 0.16]))
  for (let i = 0; i < 6; i++) g.add(at(buildWishStar(0.06 + i * 0.01), [0.6 + Math.sin(i) * 0.3, 3.9 + i * 0.35, -0.5 + Math.cos(i) * 0.2]))
  return g
}

/** Băng chuyền thẳng (dài theo x). */
export function conveyor(len = 4): THREE.Group {
  const g = new THREE.Group()
  g.add(part(rbox(len, 0.14, 0.8, 0.05), mat('#37474f', 0.5), [0, 0.7, 0]))
  for (let i = 0; i < len / 0.5; i++) g.add(part(cyl(12), metal('#b0bec5'), [-len / 2 + 0.25 + i * 0.5, 0.62, 0], [0.07, 0.82, 0.07], [Math.PI / 2, 0, 0]))
  for (const x of [-len / 2 + 0.3, len / 2 - 0.3]) for (const z of [-0.3, 0.3]) g.add(part(cyl(8), mat('#546e7a'), [x, 0.32, z], [0.05, 0.64, 0.05]))
  return g
}

/** Lò sưởi gạch có lửa. */
export function fireplace(): THREE.Group {
  const g = new THREE.Group()
  g.add(part(rbox(2, 1.6, 0.6, 0.06), mat('#b5564a', 0.8), [0, 0.8, 0]))
  g.add(part(rbox(2.3, 0.15, 0.75, 0.05), mat('#6d4c41'), [0, 1.65, 0.05]))
  g.add(part(rbox(1.1, 0.8, 0.3, 0.2), mat('#2a1a14'), [0, 0.55, 0.2]))
  for (const [x, s, c] of [[0, 0.32, '#ff9800'], [-0.18, 0.22, '#ff5722'], [0.18, 0.24, '#ffc107'], [0, 0.16, '#fff3b0']] as [number, number, string][])
    g.add(part(cone(10), glow(c), [x, 0.3, 0.3], [s * 0.6, s * 1.6, s * 0.6], undefined, false))
  g.add(halo('#ff9a3c', 2.6, 0.7).translateY(0.55).translateZ(0.5))
  return g
}

/** Sàn gỗ trong nhà và tường. */
export function room(w = 14, d = 10, h = 5): THREE.Group {
  const floor = canvasTex('floor', 256, 256, (c) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#c58b5a' : '#d39a66'
      c.fillRect(0, i * 32, 256, 32)
      c.fillStyle = '#a8703f'
      c.fillRect(0, i * 32 + 31, 256, 1)
    }
  }, [4, 4])
  const g = new THREE.Group()
  const f = part(rbox(w, 0.2, d, 0.02), floor, [0, -0.1, 0], 1, undefined, false)
  f.receiveShadow = true
  g.add(f)
  const wall = canvasTex('wallpaper', 128, 128, (c) => {
    c.fillStyle = '#2f6f5a'
    c.fillRect(0, 0, 128, 128)
    c.fillStyle = '#3b8a70'
    for (let i = 0; i < 4; i++) c.fillRect(i * 32 + 12, 0, 8, 128)
  }, [6, 2])
  const back = part(rbox(w, h, 0.2, 0.02), wall, [0, h / 2, -d / 2], 1, undefined, false)
  back.receiveShadow = true
  g.add(back)
  for (const sx of [-1, 1]) {
    const s = part(rbox(0.2, h, d, 0.02), wall, [(sx * w) / 2, h / 2, 0], 1, undefined, false)
    s.receiveShadow = true
    g.add(s)
  }
  return g
}

export { group, metal }
