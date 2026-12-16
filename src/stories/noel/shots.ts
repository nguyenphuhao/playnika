// Các khung hình duyệt thiết kế (dev, /#noel=<tên>): dàn nhân vật và cảnh chính của kịch bản.

import * as THREE from 'three'
import { at, buildBag, buildGift, buildJar, buildKid, buildReindeer, buildSanta, buildSleigh, buildWishBubble, buildWishItem, buildWishStar, KIDS, type Santa } from './characters'
import { glow, halo, haloTex, mat, part, rbox, rng, sphere, tube } from './kit'
import {
  addAurora, addMoon, addNightLights, addSky, basketBoat, cabin, cloud, conveyor, DAWN, fireplace, giftMachine, hill, mountain, NIGHT, palm, pine, room, seaHouse,
  smoke, snowGround, stiltHouse, terraces, tubeHouse, workshop,
} from './world'

type Shot = (scene: THREE.Scene, cam: THREE.PerspectiveCamera) => void

function look(cam: THREE.PerspectiveCamera, pos: [number, number, number], target: [number, number, number], fov = 40) {
  cam.position.set(...pos)
  cam.fov = fov
  cam.updateProjectionMatrix()
  cam.lookAt(...target)
}

/** Ông Noel ngồi trên xe trượt, hai tuần lộc kéo phía trước. Mũi xe hướng +z. */
function sleighTeam(jarStars = 0, full = false): { g: THREE.Group; santa: Santa } {
  const g = new THREE.Group()
  g.add(buildSleigh())
  const santa = buildSanta()
  at(santa.root, [0, 0.35, -0.15], 0, 0.82)
  santa.armR.rotation.z = 2.2
  santa.armR.rotation.x = -0.4
  const jar = buildJar(jarStars)
  jar.position.set(0.25, -0.62, 0.05)
  santa.armR.add(jar)
  g.add(santa.root)
  g.add(at(buildBag(full), [0, 0.6, -0.75], 0.3, 0.9))
  const d1 = buildReindeer('#b07a4f', '#f3dcc4')
  const d2 = buildReindeer('#7a4e33', '#e7c9a8', '#2e7d32')
  at(d1.root, [-0.45, 0.3, 2.3])
  at(d2.root, [0.45, 0.45, 2.5])
  for (const d of [d1, d2]) {
    d.legs[0].rotation.x = -0.7
    d.legs[1].rotation.x = -0.5
    d.legs[2].rotation.x = 0.7
    d.legs[3].rotation.x = 0.5
    d.head.rotation.x = -0.15
    g.add(d.root)
  }
  // Dây cương vàng.
  const rein = mat('#ffc531', 0.4)
  g.add(tube([[-0.4, 0.9, 0.9], [-0.42, 0.95, 1.6], [-0.45, 1.05, 2.35]], 0.015, rein))
  g.add(tube([[0.4, 0.9, 0.9], [0.43, 1.0, 1.7], [0.45, 1.2, 2.55]], 0.015, rein))
  return { g, santa }
}

function sparkleTrail(scene: THREE.Scene, from: THREE.Vector3, dir: THREE.Vector3, n = 40, seed = 3) {
  const r = rng(seed)
  for (let i = 0; i < n; i++) {
    const t = i / n
    const p = from.clone().addScaledVector(dir, t * 8)
    p.x += (r() - 0.5) * 0.8 * t
    p.y += (r() - 0.5) * 0.8 * t
    scene.add(part(sphere(), glow(r() > 0.5 ? '#fff6c9' : '#bfe6ff'), [p.x, p.y, p.z], 0.04 + r() * 0.05 * (1 - t), undefined, false))
  }
}

function snowflakes(scene: THREE.Scene, n: number, box: [number, number, number], center: [number, number, number] = [0, 0, 0]) {
  const r = rng(11)
  const pos: number[] = []
  for (let i = 0; i < n; i++) pos.push(center[0] + (r() - 0.5) * box[0], center[1] + r() * box[1], center[2] + (r() - 0.5) * box[2])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.1, map: haloTex(), transparent: true, depthWrite: false, opacity: 0.95 })))
}

export const SHOTS: Record<string, Shot> = {
  // ---------------- Dàn nhân vật chính
  cast(scene, cam) {
    addSky(scene, NIGHT, 300)
    addNightLights(scene, [0.4, 1, 0.9], 2.4, 8)
    snowGround(scene)
    scene.fog = new THREE.Fog('#4f6fae', 25, 90)
    scene.add(hill('#e3ecfb', [-9, 0, -14], 7), hill('#dbe6fa', [8, 0, -16], 8))
    scene.add(at(pine(4, false, 2), [-6, 0, -8]), at(pine(5, false, 4), [6.5, 0, -9]))
    const santa = buildSanta()
    santa.armL.rotation.z = -2.3
    santa.head.rotation.z = 0.08
    scene.add(at(santa.root, [0, 0, 0.6], 0.0, 1.0))
    const d1 = buildReindeer('#b07a4f', '#f3dcc4')
    const d2 = buildReindeer('#7a4e33', '#e7c9a8', '#2e7d32')
    scene.add(at(d1.root, [-1.6, 0, 0.3], 0.7))
    scene.add(at(d2.root, [1.7, 0, 0.2], -0.7))
    d1.head.rotation.z = 0.2
    d2.head.rotation.z = -0.15
    scene.add(at(buildSleigh(), [-0.6, 0, -2.8], 1.25, 1.1))
    const jar = buildJar(5)
    scene.add(at(jar, [0.65, 0, 1.5], 0, 1.3))
    scene.add(at(buildJar(0), [1.15, 0, 1.55], 0, 1.3))
    scene.add(at(buildBag(true), [-0.75, 0, 1.4], 0.3, 0.75))
    scene.add(at(buildBag(false), [-1.45, 0, 1.75], -0.3, 0.75))
    snowflakes(scene, 400, [16, 7, 10], [0, 0, 0])
    look(cam, [0, 1.45, 6.6], [0, 0.85, 0], 38)
  },

  // ---------------- 4 bạn nhỏ và ước mơ
  kids(scene, cam) {
    addSky(scene, NIGHT, 300)
    addNightLights(scene, [0.3, 1, 1], 2.4, 8)
    snowGround(scene, 400, '#dfe8f7')
    scene.fog = new THREE.Fog('#4f6fae', 20, 80)
    scene.add(hill('#e3ecfb', [-10, 0, -16], 9), hill('#dbe6fa', [9, 0, -18], 10), hill('#d3e0f7', [0, 0, -26], 12))
    scene.add(at(pine(4, false, 2), [-7, 0, -9]), at(pine(5, false, 4), [7, 0, -10]))
    const order = [
      ['city', 'bike', '#4a8fe7', '#ffd54f'],
      ['sea', 'kite', '#ffcf4a', '#e53935'],
      ['mountain', 'crayons', '#5cc98a', '#7e57c2'],
      ['snow', 'teddy', '#ff8fbf', '#ffffff'],
    ] as const
    order.forEach(([k, w, box, rib], i) => {
      const x = (i - 1.5) * 1.55
      const kid = buildKid(KIDS[k], false)
      kid.head.rotation.x = -0.12
      scene.add(at(kid.root, [x, 0, 0], (1.5 - i) * 0.08, 1.15))
      scene.add(at(buildWishBubble(w, 0.42), [x, 2.05, 0], 0.3))
      scene.add(at(buildGift(box, rib, 0.36), [x + 0.42, 0, 0.55], 0.4))
    })
    // Bé ngủ (mắt nhắm), để xem biểu cảm khi ngủ.
    const sleepy = buildKid(KIDS.city, true)
    scene.add(at(sleepy.root, [3.9, 0, -0.9], -0.6, 1.0))
    snowflakes(scene, 300, [14, 6, 8])
    look(cam, [0, 0.9, 7.2], [0, 1.25, 0], 40)
  },

  // ---------------- Cảnh 1: xưởng dưới cực quang
  north(scene, cam) {
    addSky(scene, NIGHT, 800)
    addAurora(scene, [-40, 90, -380], 520)
    addMoon(scene, [220, 200, -500], 16)
    addNightLights(scene, [-0.6, 1, 0.5], 1.8, 16)
    snowGround(scene)
    scene.fog = new THREE.Fog('#34548f', 30, 160)
    scene.add(at(workshop(), [0, 0, 0], -0.25))
    const hs: [number, number, number, number][] = [[-14, -20, 12, 0.45], [12, -24, 14, 0.5], [-30, -40, 18, 0.5], [26, -45, 20, 0.45], [0, -55, 22, 0.4]]
    hs.forEach(([x, z, r, s], i) => scene.add(hill(i % 2 ? '#dfe8fa' : '#e9f0ff', [x, 0, z], r, s)))
    const r = rng(9)
    for (let i = 0; i < 22; i++) {
      const a = r() * Math.PI * 2
      const d = 7 + r() * 22
      const x = Math.cos(a) * d
      const z = Math.sin(a) * d - 6
      if (z > -3 && Math.abs(x) < 10) continue
      scene.add(at(pine(2.5 + r() * 3, i === 3, i), [x, 0, z]))
    }
    scene.add(at(pine(4.2, true, 31), [5.2, 0, 0.6]))
    // Lối đi, cột đèn, xe trượt đậu cạnh xưởng.
    scene.add(part(rbox(1.6, 0.05, 8, 0.02), mat('#cdd9ee', 0.9), [0.5, 0.03, 5.5], 1, [0, -0.25, 0], false))
    scene.add(at(buildSleigh(), [-3.8, 0, 1.6], 0.9))
    snowflakes(scene, 900, [40, 14, 30], [0, 0, 0])
    look(cam, [4, 3.2, 17], [0, 2.6, 0], 42)
  },

  // ---------------- Cảnh 3: xe trượt bay qua mây
  flight(scene, cam) {
    addSky(scene, NIGHT, 900)
    addMoon(scene, [-120, 60, -400], 26)
    addNightLights(scene, [-0.5, 0.8, 0.4], 2.6, 6)
    const { g } = sleighTeam(0, false)
    g.rotation.set(0.1, -1.25, 0.05)
    g.position.set(0, 0, 0)
    scene.add(g)
    sparkleTrail(scene, new THREE.Vector3(0.9, 0.3, -0.3), new THREE.Vector3(1, -0.15, -0.35).normalize(), 70)
    const cl: [number, number, number, number][] = [[-8, -4, -10, 2.2], [6, -5, -14, 2.8], [-3, -6, 4, 1.6], [12, -3, -30, 4], [-16, -2, -40, 5], [3, -7, -22, 3.2], [-10, -9, 2, 2.4]]
    cl.forEach(([x, y, z, s], i) => scene.add(at(cloud(s, i % 2 ? '#d9e4ff' : '#c4d3f5', i + 1), [x, y, z], i)))
    look(cam, [0.5, 1.0, 7.0], [0, 0.7, 0], 42)
  },

  // ---------------- Cảnh 4: nhà ống phố, ước mơ chiếc xe đạp
  city(scene, cam) {
    addSky(scene, NIGHT, 500)
    addMoon(scene, [-90, 160, -300], 14)
    addNightLights(scene, [-0.4, 1, 0.8], 1.6, 14)
    scene.fog = new THREE.Fog('#2c4a85', 25, 90)
    scene.add(part(rbox(80, 0.1, 30, 0.02), mat('#5d6b85', 0.9), [0, -0.05, 8], 1, undefined, false))
    scene.add(part(rbox(80, 0.18, 1.8, 0.04), mat('#9aa5b8', 0.9), [0, 0.09, 1.3], 1, undefined, false))
    const cols = ['#f7d774', '#8fd3c8', '#f4a6a6', '#b9a6f4', '#9fc8f7', '#f7c08a', '#c8e68a']
    for (let i = -4; i <= 4; i++) {
      const floors = 3 + ((i * 7 + 20) % 3 === 0 ? 1 : 0)
      scene.add(at(tubeHouse(cols[(i + 7) % cols.length], floors, i + 10, i === 0), [i * 2.45, 0, 0]))
    }
    // Dây điện, cột điện.
    scene.add(part(rbox(0.16, 6, 0.16, 0.04), mat('#7a7f8a'), [-6.1, 3, 2.1]))
    scene.add(tube([[-20, 5.6, 2.1], [-6.1, 5.7, 2.1], [3, 5.2, 2.1], [14, 5.6, 2.1]], 0.015, mat('#222')))
    // Bé ngủ thấy qua cửa sổ tầng 2? Bong bóng xe đạp bay ra.
    scene.add(at(buildWishBubble('bike', 0.62), [1.2, 3.4, 2.0], 0.4))
    sparkleTrail(scene, new THREE.Vector3(0.3, 2.3, 0.4), new THREE.Vector3(0.6, 0.7, 0.9).normalize(), 24, 5)
    const { g } = sleighTeam(0, false)
    g.rotation.y = -Math.PI / 2 - 0.25
    g.position.set(5.8, 3.3, 2.4)
    scene.add(g)
    look(cam, [-0.6, 2.7, 10.5], [2.4, 3.3, 1.0], 44)
  },

  // ---------------- Cảnh 5: làng biển, ước mơ diều cá
  sea(scene, cam) {
    addSky(scene, NIGHT, 700)
    addMoon(scene, [40, 70, -260], 16)
    addNightLights(scene, [0.3, 0.9, -0.6], 2.0, 14)
    scene.add(new THREE.PointLight('#ffd98a', 6, 6).translateX(0.8).translateY(1.1).translateZ(2.2))
    // Biển, vệt trăng, cát.
    scene.add(part(rbox(400, 0.1, 300, 0.02), mat('#1d4f8f', 0.25), [0, -0.3, -150], 1, undefined, false))
    for (let i = 0; i < 40; i++) scene.add(part(rbox(1 + (i % 5) * 0.6, 0.02, 0.15, 0.01), glow('#fff1c4', 0.7), [5 + Math.sin(i * 2.3) * (1 + i * 0.3), -0.24, -8 - i * 6], 1, undefined, false))
    const sand = part(sphere(), mat('#f3dfb0', 0.95), [0, -18, 4], [60, 18.3, 18], undefined, false)
    sand.receiveShadow = true
    scene.add(sand)
    scene.add(at(seaHouse(), [-1, 0.25, 1.5], 0.25))
    scene.add(at(palm(4.5, 0.6, 3), [-4.2, 0.2, 2.2], 0.3))
    scene.add(at(palm(5.2, 0.5, 8), [2.8, 0.2, 0.6], 2.6))
    scene.add(at(basketBoat(), [3.4, 0.25, 4.2]))
    scene.add(at(basketBoat(), [5.0, 0.15, 3.0], 1, 0.9))
    scene.add(at(buildWishBubble('kite', 0.62), [1.0, 2.8, 3.4], -0.3))
    const { g } = sleighTeam(1, false)
    g.rotation.y = -Math.PI / 2 - 0.3
    g.position.set(5.6, 2.9, 4.0)
    scene.add(g)
    look(cam, [-2.4, 2.4, 12.5], [2.0, 2.6, 1], 42)
  },

  // ---------------- Cảnh 6: bản núi, nhà sàn, ước mơ hộp bút màu
  mountain(scene, cam) {
    addSky(scene, { top: '#0e1f47', mid: '#2a4b86', bottom: '#6e88bd' }, 600)
    addMoon(scene, [-60, 90, -260], 20)
    addNightLights(scene, [-0.5, 0.9, 0.6], 2.0, 14)
    scene.fog = new THREE.Fog('#6f86b8', 14, 70)
    scene.add(part(rbox(200, 0.1, 200, 0.02), mat('#3f6b4a', 0.95), [0, -0.05, 0], 1, undefined, false))
    scene.add(at(terraces('#6fae55', 6, 12), [9, -0.2, -13]))
    scene.add(at(terraces('#79b85c', 5, 9), [-11, -0.2, -11]))
    ;[[-30, -60, 30, 22, '#5b74a8'], [10, -70, 38, 26, '#4f68a0'], [40, -55, 26, 20, '#6680b5'], [-5, -45, 18, 16, '#7189bb']].forEach(([x, z, h, r, c]) =>
      scene.add(at(mountain(c as string, h as number, r as number), [x as number, 0, z as number])))
    scene.add(at(stiltHouse(), [0, 0, 0], 0.35))
    for (const [x, z, h] of [[-4, -2, 3.4], [7.5, -4, 4], [-6, 3, 2.6], [5.5, 2, 3]] as [number, number, number][]) {
      const t = new THREE.Group()
      t.add(part(sphere(), mat('#3f7f45', 0.9), [0, h, 0], [h * 0.35, h * 0.3, h * 0.35]))
      t.add(part(rbox(0.2, h, 0.2, 0.05), mat('#5d4037'), [0, h / 2, 0]))
      scene.add(at(t, [x, 0, z]))
    }
    // Sương bảng lảng: các mảng mây trắng mờ nằm sát đất.
    for (let i = 0; i < 4; i++) scene.add(at(cloud(1.6 + (i % 2) * 0.6, '#b9c8e6', i + 20), [-14 + i * 9, 1.5, -22 - (i % 2) * 5], i))
    scene.add(at(buildWishBubble('crayons', 0.62), [1.8, 3.6, 2.2], -0.2))
    const { g } = sleighTeam(2, false)
    g.rotation.y = -Math.PI / 2 - 0.3
    g.position.set(6.6, 3.6, 3.0)
    scene.add(g)
    look(cam, [-3.2, 3.2, 13], [2.2, 3.0, 0.5], 44)
  },

  // ---------------- Cảnh 7: xứ tuyết, gió cuốn ước mơ gấu bông
  snow(scene, cam) {
    addSky(scene, NIGHT, 700)
    addAurora(scene, [60, 80, -360], 420, '#7cffcb', '#b388ff')
    addNightLights(scene, [0.5, 1, 0.6], 1.8, 16)
    snowGround(scene)
    scene.fog = new THREE.Fog('#3a5a96', 25, 120)
    scene.add(at(cabin(), [-2.5, 0, -1], 0.35))
    scene.add(at(smoke(7), [-3.2, 4.4, -1.5]))
    scene.add(at(pine(7, true, 12), [3.2, 0, -2.5]))
    const r = rng(4)
    for (let i = 0; i < 16; i++) scene.add(at(pine(2 + r() * 3, false, i + 40), [-20 + r() * 40, 0, -10 - r() * 20]))
    scene.add(hill('#e6eefc', [-14, 0, -18], 10), hill('#dde7fa', [14, 0, -20], 12))
    // Bong bóng gấu bông bị gió cuốn, vệt gió xoáy.
    scene.add(at(buildWishBubble('teddy', 0.65), [5.4, 5.4, 1.2], 0.4))
    for (let k = 0; k < 3; k++) {
      const pts: [number, number, number][] = []
      for (let i = 0; i <= 12; i++) {
        const a = i * 0.45 + k
        pts.push([2 + i * 0.3 + Math.cos(a) * 0.4, 3.6 + i * 0.12 + Math.sin(a) * 0.4 + k * 0.4, 0.5 + Math.sin(a) * 0.3])
      }
      scene.add(tube(pts, 0.025, glow('#e3f2ff', 0.7)))
    }
    const { g, santa } = sleighTeam(3, false)
    santa.armR.rotation.z = 2.6
    santa.armR.rotation.x = -0.9
    g.rotation.set(0, -2.0, -0.25)
    g.position.set(1.6, 4.4, 2.6)
    scene.add(g)
    snowflakes(scene, 900, [30, 12, 20], [0, 0, 0])
    look(cam, [-3.5, 3.0, 11.5], [2.2, 3.6, 0.5], 44)
  },

  // ---------------- Cảnh 8: cỗ máy làm quà trong xưởng
  factory(scene, cam) {
    scene.background = new THREE.Color('#1c2a44')
    scene.add(new THREE.HemisphereLight('#ffe9c9', '#5a4030', 1.6))
    const key = new THREE.DirectionalLight('#fff3dd', 2.0)
    key.position.set(-6, 10, 8)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    const c = key.shadow.camera
    c.left = c.bottom = -10
    c.right = c.top = 10
    key.shadow.bias = -0.0005
    scene.add(key)
    scene.add(new THREE.PointLight('#ff9a3c', 20, 10).translateX(-4.5).translateY(1).translateZ(-2.5))
    scene.add(room(16, 12, 6))
    scene.add(at(giftMachine(), [-0.8, 0, -1.6]))
    scene.add(at(conveyor(4.5), [2.4, 0, -0.6], 0))
    scene.add(at(fireplace(), [-5.2, 0, -4.7]))
    const gifts: [string, string, 'bike' | 'kite' | 'crayons' | 'teddy'][] = [['#4a8fe7', '#ffd54f', 'bike'], ['#ffcf4a', '#e53935', 'kite'], ['#5cc98a', '#7e57c2', 'crayons'], ['#ff8fbf', '#ffffff', 'teddy']]
    gifts.forEach(([b, rb], i) => scene.add(at(buildGift(b, rb, 0.45), [1.0 + i * 1.0, 0.77, -0.6], i * 0.3)))
    // Món quà đầu băng chuyền hé nắp cho thấy chiếc xe đạp.
    scene.add(at(buildWishItem('bike'), [1.0, 1.25, -0.6], 0.3, 1.0))
    // Ông Noel thả ngôi sao vào phễu, tuần lộc đứng xem, túi quà căng phồng.
    const santa = buildSanta()
    santa.armR.rotation.z = 2.8
    santa.armL.rotation.z = -0.6
    scene.add(at(santa.root, [-2.6, 0, 0.6], 0.7))
    const jar = buildJar(4)
    jar.position.set(0.3, -0.55, 0.1)
    jar.rotation.z = 2.4
    santa.armR.add(jar)
    for (let i = 0; i < 4; i++) scene.add(at(buildWishStar(0.09), [-1.6 + i * 0.25, 2.6 + i * 0.35, -1.1 + i * 0.12]))
    const d1 = buildReindeer('#b07a4f', '#f3dcc4')
    d1.head.rotation.z = 0.25
    scene.add(at(d1.root, [5.4, 0, 1.2], -0.9))
    scene.add(at(buildBag(true), [4.6, 0, 0.4], 0, 0.9))
    // Tranh trên tường, dây cờ.
    for (let i = 0; i < 9; i++) scene.add(part(rbox(0.4, 0.5, 0.03, 0.01), mat(['#e53935', '#43a047', '#ffd54f'][i % 3]), [-4 + i * 1.0, 4.6 - Math.sin((i / 8) * Math.PI) * 0.4, -5.85], 1, [0, 0, 0.1 * ((i % 2) * 2 - 1)]))
    look(cam, [1.2, 3.0, 8.5], [0.2, 1.6, -1], 46)
  },

  // ---------------- Cảnh 11: bình minh, ước mơ thành thật
  dawn(scene, cam) {
    addSky(scene, DAWN, 0)
    scene.add(new THREE.HemisphereLight('#ffe3d0', '#8a7a9a', 2.0))
    const sun = new THREE.DirectionalLight('#ffd2a0', 2.8)
    sun.position.set(20, 8, -20)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const sc = sun.shadow.camera
    sc.left = sc.bottom = -12
    sc.right = sc.top = 12
    sun.shadow.bias = -0.0005
    scene.add(sun)
    scene.add(part(sphere(), glow('#fff0c0'), [140, 25, -300], 22, undefined, false))
    scene.add(halo('#ffc98a', 220, 0.7).translateX(140).translateY(25).translateZ(-300))
    scene.add(part(rbox(400, 0.1, 300, 0.02), mat('#5b8fd0', 0.25), [0, -0.3, -150], 1, undefined, false))
    const sand = part(sphere(), mat('#f5dfb0', 0.95), [0, -18, 4], [60, 18.3, 18], undefined, false)
    sand.receiveShadow = true
    scene.add(sand)
    scene.add(at(seaHouse(), [-5, 0.25, -1], 0.4))
    scene.add(at(palm(5, 0.5, 8), [-7.5, 0.2, 0.5], 0.4))
    // Bé gái thả diều cá, chạy trên cát, nhìn lên vẫy tay.
    const kid = buildKid(KIDS.sea, false)
    kid.head.rotation.x = -0.35
    scene.add(at(kid.root, [0.2, 0.25, 2.5], 0.5, 1.2))
    const kite = buildWishItem('kite')
    scene.add(at(kite, [3.4, 4.6, -1.5], -0.5, 3.0))
    scene.add(tube([[0.55, 0.85, 2.6], [1.6, 2.2, 1.2], [2.6, 3.6, -0.6], [3.3, 4.9, -1.5]], 0.01, mat('#ffffff')))
    scene.add(at(buildGift('#ffcf4a', '#e53935', 0.4), [-1.2, 0.25, 2.8], 0.3))
    for (let i = 0; i < 4; i++) scene.add(at(cloud(1.6 + i * 0.4, '#ffd6dc', i + 30), [-14 + i * 9, 8 + (i % 2) * 3, -30 - i * 6], i))
    // Xe trượt nhỏ xa xa bay về phía mặt trời.
    const { g } = sleighTeam(0, false)
    g.scale.setScalar(0.35)
    g.rotation.y = -2.4
    g.position.set(7, 7, -12)
    scene.add(g)
    look(cam, [-1.5, 1.8, 9.5], [1.0, 2.3, 0], 44)
  },
}

