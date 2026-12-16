// Nhân vật và đồ vật của truyện "Ông già Noel đi thu ước mơ", vẽ bằng code kiểu đồ chơi.
// Quy ước: mặt nhân vật hướng +z, gốc toạ độ ở chân (mặt đất), đơn vị ~ mét.

import * as THREE from 'three'
import { cone, cyl, glass, glow, group, halo, mat, metal, part, rbox, sphere, star5, torus, tube, type V3 } from './kit'

const WHITE = '#ffffff'
const INK = '#1d1d26'

/** Mắt to có chấm sáng; `closed` = mắt nhắm cười (ngủ). */
function eyes(head: THREE.Group, x: number, y: number, z: number, size: number, closed = false) {
  for (const sx of [-1, 1]) {
    if (closed) {
      head.add(part(torus(0.25, Math.PI), mat(INK, 0.4), [sx * x, y - size * 0.3, z + size * 0.4], [size * 0.7, size * 0.6, size * 0.6], [0, 0, 0]))
      continue
    }
    head.add(part(sphere(), mat(WHITE, 0.25), [sx * x, y, z], [size, size * 1.12, size * 0.55]))
    head.add(part(sphere(), mat(INK, 0.25), [sx * (x - size * 0.05), y - size * 0.08, z + size * 0.38], [size * 0.66, size * 0.78, size * 0.32]))
    head.add(part(sphere(), mat(WHITE, 0.1), [sx * x - size * 0.22, y + size * 0.28, z + size * 0.62], size * 0.22, undefined, false))
  }
}

function cheeks(head: THREE.Group, x: number, y: number, z: number, s: number, color = '#ff8fab') {
  for (const sx of [-1, 1]) head.add(part(sphere(), mat(color, 0.8), [sx * x, y, z], [s, s * 0.65, s * 0.4], [0, sx * 0.55, 0], false))
}

// ---------------------------------------------------------------- Ông già Noel

export type Santa = { root: THREE.Group; head: THREE.Group; armL: THREE.Group; armR: THREE.Group; hat: THREE.Group }

/** Ông già Noel: đầu to, râu bông tròn, bụng tròn. Cao khoảng 1,75. */
export function buildSanta(): Santa {
  const root = new THREE.Group()
  const red = mat('#e53935', 0.55)
  const fur = mat('#fff8f0', 0.95)
  const skin = mat('#ffd3b8', 0.7)
  const boot = mat('#2b2230', 0.45)

  // Chân, ủng.
  for (const sx of [-1, 1]) {
    root.add(part(cyl(), mat('#c62828'), [sx * 0.17, 0.2, 0], [0.11, 0.3, 0.11]))
    root.add(part(sphere(), boot, [sx * 0.18, 0.08, 0.06], [0.15, 0.1, 0.2]))
    root.add(part(torus(0.4), fur, [sx * 0.17, 0.2, 0], [0.12, 0.12, 0.12], [Math.PI / 2, 0, 0]))
  }
  // Mình tròn, viền lông dưới vạt áo, thắt lưng, khoá vàng.
  root.add(part(sphere(), red, [0, 0.72, 0], [0.52, 0.5, 0.48]))
  root.add(part(torus(0.22), fur, [0, 0.36, 0], [0.4, 0.4, 0.4], [Math.PI / 2, 0, 0]))
  root.add(part(torus(0.1), mat(INK, 0.4), [0, 0.64, 0], [0.5, 0.48, 0.5], [Math.PI / 2, 0, 0]))
  root.add(part(rbox(0.2, 0.15, 0.06, 0.03), metal('#ffcf33'), [0, 0.66, 0.5]))
  root.add(part(rbox(0.1, 0.07, 0.07, 0.02), mat(INK), [0, 0.66, 0.52]))
  // Đường lông giữa áo.
  root.add(part(rbox(0.12, 0.32, 0.05, 0.05), fur, [0, 0.95, 0.4], 1, [-0.35, 0, 0]))

  // Tay: nhóm xoay ở vai để vẫy, cầm lọ.
  const arm = (sx: number) => {
    const a = new THREE.Group()
    a.position.set(sx * 0.42, 1.0, 0)
    a.add(part(sphere(), red, [sx * 0.12, -0.18, 0.02], [0.13, 0.26, 0.13], [0, 0, sx * 0.35]))
    a.add(part(torus(0.35), fur, [sx * 0.2, -0.38, 0.03], [0.1, 0.1, 0.1], [Math.PI / 2, 0, sx * 0.35]))
    a.add(part(sphere(), mat('#2e7d32', 0.8), [sx * 0.23, -0.47, 0.04], [0.1, 0.1, 0.1]))
    a.add(part(sphere(), mat('#2e7d32', 0.8), [sx * 0.16, -0.45, 0.1], [0.045, 0.06, 0.045]))
    root.add(a)
    return a
  }
  const armL = arm(-1)
  const armR = arm(1)

  // Đầu.
  const head = new THREE.Group()
  head.position.set(0, 1.4, 0.02)
  root.add(head)
  head.add(part(sphere(), skin, [0, 0, 0], [0.38, 0.36, 0.36]))
  // Râu: nhiều cục bông tròn ôm cằm.
  const beard: [number, number, number, number][] = [
    [0, -0.2, 0.2, 0.25], [-0.17, -0.12, 0.2, 0.17], [0.17, -0.12, 0.2, 0.17], [-0.1, -0.33, 0.14, 0.17], [0.1, -0.33, 0.14, 0.17],
    [0, -0.42, 0.12, 0.15], [-0.27, -0.02, 0.1, 0.13], [0.27, -0.02, 0.1, 0.13], [0, -0.3, 0.02, 0.27],
  ]
  for (const [x, y, z, r] of beard) head.add(part(sphere(), fur, [x, y, z], r))
  // Ria mép, mũi tròn hồng, lông mày trắng.
  for (const sx of [-1, 1]) head.add(part(sphere(), fur, [sx * 0.1, -0.08, 0.33], [0.13, 0.065, 0.07], [0, 0, sx * 0.3]))
  head.add(part(sphere(), mat('#ff9a8a', 0.6), [0, -0.0, 0.37], [0.075, 0.065, 0.06]))
  eyes(head, 0.13, 0.08, 0.31, 0.07)
  for (const sx of [-1, 1]) head.add(part(sphere(), fur, [sx * 0.14, 0.19, 0.3], [0.08, 0.03, 0.04], [0, 0, sx * -0.2]))
  cheeks(head, 0.22, -0.02, 0.28, 0.06)
  // Mũ: chóp đỏ cong ra sau, viền lông, quả bông.
  const hat = new THREE.Group()
  hat.position.set(0, 0.2, -0.02)
  head.add(hat)
  hat.add(part(torus(0.4), fur, [0, 0.02, 0], [0.33, 0.33, 0.33], [Math.PI / 2, 0, 0]))
  hat.add(part(cone(), red, [0, 0.04, -0.02], [0.33, 0.36, 0.33], [-0.25, 0, 0]))
  hat.add(part(cone(), red, [0, 0.36, -0.12], [0.16, 0.3, 0.16], [-1.0, 0, 0.3]))
  hat.add(part(sphere(), fur, [0.08, 0.5, -0.38], 0.1))
  return { root, head, armL, armR, hat }
}

// ---------------------------------------------------------------- Tuần lộc con

export type Reindeer = { root: THREE.Group; head: THREE.Group; legs: THREE.Object3D[] }

/** Tuần lộc con: đầu to mắt to, sừng nhỏ, vòng cổ có chuông. Mặt hướng +z. */
export function buildReindeer(fur: string, belly: string, collar = '#e53935'): Reindeer {
  const root = new THREE.Group()
  const F = mat(fur, 0.7)
  const B = mat(belly, 0.8)
  const hoof = mat('#3e2723', 0.5)
  root.add(part(sphere(), F, [0, 0.62, -0.05], [0.3, 0.28, 0.46]))
  root.add(part(sphere(), B, [0, 0.55, 0.05], [0.22, 0.2, 0.34]))
  root.add(part(sphere(), mat(WHITE, 0.9), [0, 0.72, -0.5], 0.08))
  const legs: THREE.Object3D[] = []
  for (const [x, z] of [[-0.15, 0.22], [0.15, 0.22], [-0.15, -0.3], [0.15, -0.3]]) {
    const leg = new THREE.Group()
    leg.position.set(x, 0.5, z)
    leg.add(part(cyl(), F, [0, -0.22, 0], [0.065, 0.42, 0.065]))
    leg.add(part(sphere(), hoof, [0, -0.45, 0.01], [0.075, 0.06, 0.085]))
    root.add(leg)
    legs.push(leg)
  }
  // Cổ, vòng cổ, chuông vàng.
  root.add(part(cyl(), F, [0, 0.88, 0.28], [0.13, 0.32, 0.13], [0.5, 0, 0]))
  root.add(part(torus(0.3), mat(collar, 0.6), [0, 0.82, 0.26], [0.16, 0.16, 0.16], [Math.PI / 2 + 0.5, 0, 0]))
  root.add(part(sphere(), metal('#ffcf33', 0.25), [0, 0.72, 0.36], 0.06))

  const head = new THREE.Group()
  head.position.set(0, 1.1, 0.38)
  root.add(head)
  head.add(part(sphere(), F, [0, 0, 0], [0.27, 0.25, 0.26]))
  head.add(part(sphere(), B, [0, -0.08, 0.2], [0.15, 0.12, 0.13]))
  head.add(part(sphere(), mat('#4e342e', 0.3), [0, -0.02, 0.32], [0.055, 0.045, 0.04]))
  head.add(part(torus(0.25, Math.PI), mat('#3b2a2a'), [0, -0.12, 0.31], [0.05, 0.05, 0.05], [Math.PI + 0.3, 0, 0]))
  eyes(head, 0.11, 0.06, 0.2, 0.065)
  cheeks(head, 0.18, -0.06, 0.18, 0.045)
  // Tai, sừng nhánh nhỏ.
  const antler = mat('#a1887f', 0.7)
  for (const sx of [-1, 1]) {
    head.add(part(sphere(), F, [sx * 0.27, 0.06, -0.02], [0.13, 0.05, 0.07], [0, 0, sx * 0.4]))
    head.add(part(sphere(), mat('#ffb3a7'), [sx * 0.28, 0.06, 0.01], [0.08, 0.03, 0.04], [0, 0, sx * 0.4]))
    head.add(tube([[sx * 0.1, 0.18, -0.04], [sx * 0.16, 0.32, -0.06], [sx * 0.2, 0.44, -0.1]], 0.022, antler))
    head.add(tube([[sx * 0.15, 0.3, -0.06], [sx * 0.24, 0.34, -0.02]], 0.017, antler))
    head.add(tube([[sx * 0.18, 0.4, -0.08], [sx * 0.11, 0.48, -0.06]], 0.015, antler))
  }
  return { root, head, legs }
}

// ---------------------------------------------------------------- Xe trượt, lọ ước mơ, túi quà

/** Xe trượt đỏ viền vàng, ván trượt cong. Mũi xe hướng +z, ghế khoảng y = 0,55. */
export function buildSleigh(): THREE.Group {
  const g = new THREE.Group()
  const red = mat('#d32f2f', 0.45)
  const gold = metal('#ffc531', 0.3)
  g.add(part(rbox(1.0, 0.36, 1.5, 0.14), red, [0, 0.52, 0]))
  g.add(part(rbox(1.04, 0.85, 0.3, 0.14), red, [0, 0.82, -0.66], 1, [-0.12, 0, 0]))
  g.add(part(rbox(1.0, 0.5, 0.36, 0.16), red, [0, 0.72, 0.68], 1, [0.35, 0, 0]))
  g.add(part(rbox(0.88, 0.12, 0.9, 0.05), mat('#7b1f2a', 0.8), [0, 0.72, -0.05]))
  // Viền vàng, ván trượt cong lên ở mũi.
  for (const sx of [-1, 1]) {
    g.add(tube([[sx * 0.52, 1.22, -0.78], [sx * 0.53, 0.72, -0.72], [sx * 0.53, 0.66, 0.2], [sx * 0.53, 0.9, 0.75], [sx * 0.52, 1.02, 0.6]], 0.03, gold))
    g.add(tube([[sx * 0.4, 0.06, -0.85], [sx * 0.4, 0.04, 0.4], [sx * 0.4, 0.15, 0.95], [sx * 0.4, 0.42, 1.05], [sx * 0.4, 0.5, 0.88]], 0.04, gold))
    for (const z of [-0.5, 0.35]) g.add(part(cyl(), gold, [sx * 0.4, 0.22, z], [0.03, 0.3, 0.03]))
  }
  // Ngôi sao vàng trước mũi.
  g.add(part(star5(), gold, [0, 0.72, 0.88], 0.11, [0.35, 0, 0]))
  return g
}

/** Lọ ước mơ: lọ thuỷ tinh nắp bạc; `stars` ngôi sao sáng bên trong. Gốc ở đáy, cao ~0,34. */
export function buildJar(stars = 0): THREE.Group {
  const g = new THREE.Group()
  const n = 3
  for (let i = 0; i < stars; i++) {
    const a = i * 2.4
    g.add(part(star5(), glow('#ffe27a'), [Math.cos(a) * 0.05, 0.07 + (i % n) * 0.06, Math.sin(a) * 0.05], 0.045, [0.3 * i, a, 0], false))
  }
  if (stars) g.add(halo('#ffd54f', 0.5 + stars * 0.08, 0.5).translateY(0.16))
  g.add(part(cyl(), glass('#d8eeff', 0.42), [0, 0.15, 0], [0.13, 0.3, 0.13], undefined, false))
  g.add(part(torus(0.12), glass('#ffffff', 0.6), [0, 0.005, 0], [0.125, 0.125, 0.125], [Math.PI / 2, 0, 0], false))
  g.add(part(cyl(), glass('#d8eeff', 0.45), [0, 0.32, 0], [0.09, 0.06, 0.09], undefined, false))
  g.add(part(cyl(), metal('#d9e1ea', 0.25), [0, 0.37, 0], [0.105, 0.06, 0.105]))
  g.add(part(torus(0.3), mat('#e53935'), [0, 0.32, 0], [0.095, 0.095, 0.095], [Math.PI / 2, 0, 0]))
  g.add(part(rbox(0.025, 0.2, 0.05, 0.01), glow('#ffffff', 0.7), [0.075, 0.16, 0.1], 1, [0, 0.8, 0], false))
  g.add(part(rbox(0.015, 0.12, 0.03, 0.007), glow('#ffffff', 0.6), [0.1, 0.12, 0.06], 1, [0, 0.8, 0], false))
  return g
}

/** Túi quà đỏ, buộc dây vàng; `full` = căng phồng. */
export function buildBag(full: boolean): THREE.Group {
  const g = new THREE.Group()
  const red = mat('#c62828', 0.85)
  if (full) {
    g.add(part(sphere(), red, [0, 0.42, 0], [0.45, 0.42, 0.42]))
    g.add(part(cone(), red, [0, 0.72, 0], [0.16, 0.22, 0.16]))
    g.add(part(torus(0.35), metal('#ffc531'), [0, 0.8, 0], [0.09, 0.09, 0.09], [Math.PI / 2, 0, 0]))
    g.add(part(cone(), red, [0, 0.84, 0], [0.2, 0.1, 0.2], [Math.PI, 0, 0]))
  } else {
    // Túi rỗng: xẹp, có nếp gấp, miệng túi buộc dây vẫn dựng lên.
    g.add(part(sphere(), red, [0, 0.12, 0], [0.36, 0.12, 0.32]))
    for (const [x, z, r] of [[-0.18, 0.12, 0.4], [0.15, -0.1, -0.5], [0.05, 0.18, 1.2]] as [number, number, number][])
      g.add(part(rbox(0.32, 0.05, 0.06, 0.025), mat('#a91f1f', 0.85), [x, 0.2, z], 1, [0, r, 0.1]))
    g.add(part(cone(), red, [0, 0.16, 0], [0.12, 0.3, 0.12]))
    g.add(part(cone(), red, [0, 0.5, 0], [0.12, 0.1, 0.12], [Math.PI, 0, 0]))
    g.add(part(torus(0.35), metal('#ffc531'), [0, 0.42, 0], [0.06, 0.06, 0.06], [Math.PI / 2, 0, 0]))
  }
  return g
}

// ---------------------------------------------------------------- Bạn nhỏ

export type KidLook = {
  skin: string
  hair: string
  style: 'short' | 'pigtails' | 'bowl' | 'bob'
  pj: string
  dots: string
}

export const KIDS: Record<'city' | 'sea' | 'mountain' | 'snow', KidLook> = {
  city: { skin: '#f6c9a6', hair: '#2b1d16', style: 'short', pj: '#4a8fe7', dots: '#ffe082' },
  sea: { skin: '#e9b48d', hair: '#1f1510', style: 'pigtails', pj: '#ffcf4a', dots: '#ff8a65' },
  mountain: { skin: '#d9a17a', hair: '#1a1210', style: 'bowl', pj: '#5cc98a', dots: '#ffffff' },
  snow: { skin: '#ffe0cc', hair: '#d9772f', style: 'bob', pj: '#ff8fbf', dots: '#ffffff' },
}

export type Kid = { root: THREE.Group; head: THREE.Group }

/** Bạn nhỏ mặc đồ ngủ chấm bi. Cao khoảng 1,0. `sleeping` = mắt nhắm. */
export function buildKid(L: KidLook, sleeping = false): Kid {
  const root = new THREE.Group()
  const pj = mat(L.pj, 0.75)
  const skin = mat(L.skin, 0.7)
  const hair = mat(L.hair, 0.7)
  for (const sx of [-1, 1]) {
    root.add(part(cyl(), pj, [sx * 0.09, 0.14, 0], [0.07, 0.26, 0.07]))
    root.add(part(sphere(), skin, [sx * 0.09, 0.03, 0.04], [0.07, 0.04, 0.09]))
  }
  root.add(part(sphere(), pj, [0, 0.4, 0], [0.22, 0.22, 0.19]))
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3
    const y = 0.3 + (i % 3) * 0.08
    root.add(part(sphere(), mat(L.dots, 0.7), [Math.sin(a) * 0.205, y, Math.cos(a) * 0.175], 0.025, undefined, false))
  }
  for (const sx of [-1, 1]) {
    root.add(part(sphere(), pj, [sx * 0.22, 0.42, 0.02], [0.07, 0.14, 0.07], [0, 0, sx * 0.3]))
    root.add(part(sphere(), skin, [sx * 0.26, 0.29, 0.04], 0.055))
  }
  const head = new THREE.Group()
  head.position.y = 0.78
  root.add(head)
  head.add(part(sphere(), skin, [0, 0, 0], [0.27, 0.26, 0.25]))
  for (const sx of [-1, 1]) head.add(part(sphere(), skin, [sx * 0.26, -0.01, 0], [0.05, 0.07, 0.04]))
  eyes(head, 0.1, 0.0, 0.21, 0.058, sleeping)
  cheeks(head, 0.16, -0.08, 0.2, 0.045)
  head.add(part(torus(0.25, Math.PI), mat('#8a3b3b'), [0, -0.11, 0.23], [0.045, 0.045, 0.045], [Math.PI + 0.25, 0, 0]))
  // Tóc.
  head.add(part(sphere(), hair, [0, 0.07, -0.02], [0.285, 0.25, 0.27], [-0.15, 0, 0]))
  if (L.style === 'short') {
    for (const [x, z] of [[-0.12, 0.17], [0, 0.2], [0.12, 0.17]]) head.add(part(sphere(), hair, [x, 0.18, z], [0.1, 0.06, 0.08]))
    head.add(part(cone(), hair, [0.03, 0.27, 0.05], [0.04, 0.1, 0.04], [0.3, 0, -0.3]))
  } else if (L.style === 'pigtails') {
    head.add(part(sphere(), hair, [0, 0.16, 0.16], [0.24, 0.08, 0.1]))
    for (const sx of [-1, 1]) {
      head.add(part(sphere(), hair, [sx * 0.3, 0.02, -0.06], [0.08, 0.13, 0.08], [0, 0, sx * 0.5]))
      head.add(part(sphere(), mat('#ff5d8f'), [sx * 0.26, 0.1, -0.05], 0.035))
    }
  } else if (L.style === 'bowl') {
    head.add(part(cyl(), hair, [0, 0.1, 0.01], [0.29, 0.08, 0.27]))
  } else {
    head.add(part(sphere(), hair, [0, -0.04, -0.1], [0.3, 0.24, 0.24]))
    head.add(part(sphere(), hair, [0, 0.15, 0.15], [0.23, 0.07, 0.11]))
    head.add(part(sphere(), mat('#7fd1ff'), [0.16, 0.2, 0.08], [0.05, 0.03, 0.04]))
  }
  return { root, head }
}

// ---------------------------------------------------------------- Ước mơ và quà

export type WishKind = 'bike' | 'kite' | 'crayons' | 'teddy'

/** Đồ vật của ước mơ (cỡ khoảng 0,5), dùng trong bong bóng và trong hộp quà. */
export function buildWishItem(kind: WishKind): THREE.Group {
  const g = new THREE.Group()
  if (kind === 'bike') {
    const frame = mat('#ff5252', 0.4)
    const tire = mat('#263238', 0.6)
    for (const x of [-0.2, 0.2]) {
      g.add(part(torus(0.12), tire, [x, 0.13, 0], [0.12, 0.12, 0.12]))
      g.add(part(cyl(), metal('#cfd8dc'), [x, 0.13, 0], [0.02, 0.04, 0.02], [Math.PI / 2, 0, 0]))
    }
    g.add(tube([[-0.2, 0.13, 0], [-0.02, 0.13, 0], [0.12, 0.3, 0], [-0.1, 0.3, 0], [-0.02, 0.13, 0]], 0.018, frame))
    g.add(tube([[0.2, 0.13, 0], [0.12, 0.3, 0], [0.1, 0.38, 0]], 0.018, frame))
    g.add(part(rbox(0.06, 0.02, 0.18, 0.01), mat(INK), [0.1, 0.39, 0]))
    g.add(part(rbox(0.1, 0.03, 0.06, 0.015), mat(INK), [-0.1, 0.33, 0]))
    g.add(part(sphere(), mat('#ffd54f'), [0.18, 0.33, 0], 0.03))
  } else if (kind === 'kite') {
    // Diều hình con cá: thân cam, vây, đuôi, mắt to.
    g.add(part(sphere(), mat('#ff8a3d', 0.5), [0, 0.25, 0], [0.2, 0.13, 0.04]))
    g.add(part(sphere(), mat('#ffd54f', 0.5), [0.04, 0.22, 0.02], [0.12, 0.07, 0.03]))
    g.add(part(cone(3), mat('#ff5d8f'), [-0.2, 0.25, 0], [0.12, 0.16, 0.03], [0, 0, Math.PI / 2]))
    g.add(part(cone(3), mat('#ff5d8f'), [0, 0.36, 0], [0.06, 0.08, 0.02]))
    g.add(part(sphere(), mat(WHITE, 0.3), [0.12, 0.28, 0.035], [0.035, 0.035, 0.015]))
    g.add(part(sphere(), mat(INK, 0.3), [0.125, 0.28, 0.045], [0.02, 0.02, 0.01]))
    g.add(tube([[-0.05, 0.15, 0], [-0.12, 0.05, 0.02], [-0.06, -0.05, 0], [-0.14, -0.15, 0.02]], 0.006, mat('#fff3e0')))
    for (const [x, y, c] of [[-0.1, 0.03, '#4fc3f7'], [-0.09, -0.08, '#ffd54f']] as [number, number, string][])
      g.add(part(rbox(0.05, 0.03, 0.01, 0.005), mat(c), [x, y, 0.01], 1, [0, 0, 0.5]))
  } else if (kind === 'crayons') {
    g.add(part(rbox(0.36, 0.2, 0.1, 0.02), mat('#ffd54f', 0.6), [0, 0.12, 0]))
    g.add(part(rbox(0.36, 0.06, 0.106, 0.01), mat('#26a69a', 0.6), [0, 0.06, 0]))
    ;['#e53935', '#ff9800', '#fdd835', '#43a047', '#1e88e5', '#8e24aa'].forEach((c, i) => {
      const x = -0.15 + i * 0.06
      g.add(part(cyl(12), mat(c, 0.5), [x, 0.28, 0], [0.024, 0.16, 0.024]))
      g.add(part(cone(12), mat(c, 0.5), [x, 0.36, 0], [0.024, 0.05, 0.024]))
    })
  } else {
    const fur = mat('#c08552', 0.95)
    const light = mat('#f1d3b3', 0.95)
    g.add(part(sphere(), fur, [0, 0.14, 0], [0.13, 0.14, 0.11]))
    g.add(part(sphere(), light, [0, 0.13, 0.07], [0.08, 0.09, 0.05]))
    g.add(part(sphere(), fur, [0, 0.33, 0], 0.12))
    g.add(part(sphere(), light, [0, 0.3, 0.1], [0.05, 0.04, 0.04]))
    g.add(part(sphere(), mat(INK), [0, 0.32, 0.135], 0.016))
    for (const sx of [-1, 1]) {
      g.add(part(sphere(), fur, [sx * 0.1, 0.43, 0], 0.045))
      g.add(part(sphere(), mat(INK, 0.2), [sx * 0.045, 0.35, 0.105], 0.017))
      g.add(part(sphere(), fur, [sx * 0.13, 0.17, 0.03], [0.045, 0.07, 0.045], [0, 0, sx * 0.6]))
      g.add(part(sphere(), fur, [sx * 0.07, 0.03, 0.05], [0.05, 0.04, 0.06]))
    }
    g.add(part(torus(0.3), mat('#e53935'), [0, 0.23, 0], [0.07, 0.07, 0.07], [Math.PI / 2, 0, 0]))
  }
  return g
}

/** Bong bóng ước mơ: quả cầu trong suốt có quầng sáng, đồ vật ở giữa. */
export function buildWishBubble(kind: WishKind, r = 0.42): THREE.Group {
  const g = new THREE.Group()
  const item = buildWishItem(kind)
  item.position.y = -0.22
  item.scale.setScalar(1.15)
  g.add(item)
  g.add(part(sphere(), glass('#bfe6ff', 0.22), [0, 0, 0], r, undefined, false))
  g.add(part(sphere(), glow('#ffffff', 0.55), [-r * 0.45, r * 0.5, r * 0.6], [r * 0.16, r * 0.1, r * 0.05], [0, 0, 0.6], false))
  g.add(halo('#9fd8ff', r * 4.2, 0.55))
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3
    g.add(part(star5(), glow('#fff3b0'), [Math.cos(a) * r * 1.35, Math.sin(a * 1.7) * r * 0.9, Math.sin(a) * r * 0.5], 0.03 + (i % 2) * 0.015, [0, 0, a], false))
  }
  return g
}

/** Hộp quà gói nơ. */
export function buildGift(box: string, ribbon: string, size = 0.4): THREE.Group {
  const g = new THREE.Group()
  const s = size
  g.add(part(rbox(s, s * 0.8, s, s * 0.08), mat(box, 0.5), [0, s * 0.4, 0]))
  g.add(part(rbox(s * 1.06, s * 0.16, s * 1.06, s * 0.05), mat(box, 0.5), [0, s * 0.82, 0]))
  const R = mat(ribbon, 0.35)
  g.add(part(rbox(s * 0.16, s * 0.92, s * 1.08, 0.01), R, [0, s * 0.45, 0]))
  g.add(part(rbox(s * 1.08, s * 0.92, s * 0.16, 0.01), R, [0, s * 0.45, 0]))
  for (const sx of [-1, 1]) g.add(part(torus(0.35), R, [sx * s * 0.14, s * 1.0, 0], [s * 0.15, s * 0.12, s * 0.15], [0, 0, sx * 0.5]))
  g.add(part(sphere(), R, [0, s * 0.94, 0], s * 0.07))
  return g
}

/** Ngôi sao ước mơ (đã vào lọ / bay vào máy). */
export function buildWishStar(size = 0.12): THREE.Group {
  return group(part(star5(), glow('#ffe27a'), [0, 0, 0], size, undefined, false), halo('#ffd54f', size * 8, 0.7))
}

/** Đặt nhanh một vật. */
export function at<T extends THREE.Object3D>(o: T, pos: V3, rotY = 0, scale = 1): T {
  o.position.set(...pos)
  o.rotation.y = rotY
  o.scale.setScalar(scale)
  return o
}
