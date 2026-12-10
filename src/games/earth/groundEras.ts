// Cảnh "đứng trên mặt đất" của từng thời kỳ (GroundScene.ts): bầu trời, mặt đất, nước, dung nham, cây cối,
// sinh vật. Mỗi thời kỳ (id như trong story.ts) có một cấu hình. Đơn vị: mét. Màu: số hex.
//
// Mô hình 3D có chuyển động (khủng long, thú, cá) ở public/assets/quaternius (CC0). Cây dương xỉ, tuế, thông,
// voi ma mút, sứa, bọ ba thùy, khủng long bay, chim… vẽ bằng code (groundProps.ts).

export type ModelId =
  | 'trex'
  | 'triceratops'
  | 'stegosaurus'
  | 'apatosaurus'
  | 'velociraptor'
  | 'parasaurolophus'
  | 'cow'
  | 'deer'
  | 'fox'
  | 'horse'
  | 'stag'
  | 'wolf'
  | 'fish1'
  | 'fish2'
  | 'fish3'
  | 'tree1'
  | 'tree2'
  | 'tree3'
  | 'tree4'
  | 'bush1'
  | 'bush2'
  | 'rock1'
  | 'rock2'
  | 'rock3'

/** Con vật đi lại (mô hình có chuyển động Idle / Walk, có con có thêm Attack hoặc Eating). */
export type Fauna = {
  model: ModelId
  count: number
  /** Chiều dài thân (m). */
  length: number
  /** Tốc độ đi (m/s). */
  speed: number
  /** Khoảng cách tới chỗ đứng xem (m). */
  near: number
  far: number
  /** Đi theo đàn (gần nhau). */
  herd?: boolean
  /** Bơi (cá): lượn vòng trong nước, không đi trên đất. */
  swim?: boolean
}

export type PlantKind =
  | 'fern'
  | 'cycad'
  | 'pine'
  | 'snowPine'
  | 'stromatolite'
  | 'seaweed'
  | 'sponge'
  | 'horsetail'
  | 'flower'
  | 'grass'
  | ModelId

/** `scale`: với cây vẽ bằng code là hệ số nhân; với mô hình (cây, bụi, cỏ, đá Quaternius) là chiều cao / cỡ (m). */
export type Flora = { kind: PlantKind; count: number; near: number; far: number; scale: [number, number] }

export type Extra =
  | 'floatingRocks'
  | 'dust'
  | 'jellyfish'
  | 'trilobites'
  | 'bubbles'
  | 'pterosaurs'
  | 'birds'
  | 'dragonflies'
  | 'houses'
  | 'rice'
  | 'mammoths'
  | 'steam'
  | 'aurora'

export type GroundKind = 'rock' | 'basalt' | 'sand' | 'grass' | 'ice' | 'snow' | 'seabed' | 'red'

export type Era = {
  sky: {
    dayTop: number
    dayHor: number
    nightTop: number
    nightHor: number
    /** Màu chân trời lúc hoàng hôn. */
    dusk: number
    sun: number
    /** Cỡ Mặt Trời (1 = bình thường). */
    sunSize: number
    /** Mây (0…1) và màu mây. */
    clouds: number
    cloudColor: number
    /** Bầu trời vũ trụ (chưa có khí quyển): nền đen, sao, tinh vân. */
    space?: boolean
  }
  /** Mật độ sương mù (càng lớn càng mù). */
  fog: number
  ground: {
    kind: GroundKind
    low: number
    high: number
    rock: number
    /** Độ gồ ghề gần chỗ đứng (m) và độ cao núi xa (m). */
    rough: number
    mountains: number
    /** Tuyết phủ đỉnh núi từ độ cao này (m); không có thì không tuyết. */
    snowLine?: number
  }
  /** Mặt đất trũng xuống dưới nước / dung nham theo hướng nhìn ban đầu, bắt đầu từ khoảng cách `from` (m). */
  basin?: { from: number; depth: number; width?: number }
  water?: { level: number; color: number; deep: number; waves: number }
  lava?: { level: number; crust: number }
  /** Đứng dưới nước. */
  underwater?: { surface: number; color: number }
  /** Cỡ Mặt Trăng trên trời (0 = không có). */
  moon: number
  volcanoes?: { count: number; near?: boolean }
  meteors?: number
  rain?: number
  snow?: number
  lightning?: boolean
  flora: Flora[]
  fauna: Fauna[]
  extras: Extra[]
  /** Một ngày đêm dài bao nhiêu giây. */
  dayLength: number
  /** Giờ lúc bắt đầu (0 = nửa đêm, 0.25 = sáng sớm, 0.5 = trưa). */
  startTime: number
  /** Độ cao mắt nhìn (m). */
  eye: number
  /** Chỗ đứng là gò đất cao hơn xung quanh (m), để nhìn được xa (biển, dung nham, thú ở xa). */
  perch: number
}

const BLUE_SKY = { dayTop: 0x2f7fe0, dayHor: 0xbfdcf5, nightTop: 0x050a1c, nightHor: 0x1a2648, dusk: 0xff9a5c, sun: 0xfff2d8, sunSize: 1 }

export const ERAS: Record<string, Era> = {
  // Đứng trên một tảng đá trong đám bụi quanh Mặt Trời mới sáng: chưa có trời, chỉ có bụi, đá bay và sao.
  nebula: {
    sky: { dayTop: 0x000000, dayHor: 0x1a0c22, nightTop: 0x000000, nightHor: 0x0c0614, dusk: 0x5a2a40, sun: 0xfff0c0, sunSize: 2.2, clouds: 0, cloudColor: 0, space: true },
    fog: 0.0015,
    ground: { kind: 'rock', low: 0x4a4440, high: 0x6c6258, rock: 0x3a3532, rough: 1.6, mountains: 0 },
    moon: 0,
    flora: [
      { kind: 'rock1', count: 14, near: 6, far: 60, scale: [0.6, 2.2] },
      { kind: 'rock2', count: 14, near: 6, far: 60, scale: [0.6, 2.2] },
      { kind: 'rock3', count: 10, near: 8, far: 60, scale: [0.8, 2.5] },
    ],
    fauna: [],
    extras: ['floatingRocks', 'dust'],
    meteors: 0.6,
    dayLength: 40,
    startTime: 0.3,
    eye: 1.6,
    perch: 2,
  },
  // Biển dung nham, trời đỏ khói, thiên thạch rơi.
  fire: {
    sky: { dayTop: 0x3a1408, dayHor: 0x9a3a14, nightTop: 0x120402, nightHor: 0x4a1406, dusk: 0xd2541c, sun: 0xffc080, sunSize: 1.3, clouds: 0.55, cloudColor: 0x3a2018 },
    fog: 0.006,
    ground: { kind: 'basalt', low: 0x2a201a, high: 0x44362c, rock: 0x140f0c, rough: 1.2, mountains: 30 },
    basin: { from: 10, depth: 8, width: 2.4 },
    lava: { level: -0.6, crust: 0.5 },
    moon: 0,
    volcanoes: { count: 3 },
    meteors: 1.4,
    flora: [
      { kind: 'rock3', count: 10, near: 4, far: 30, scale: [0.6, 1.6] },
      { kind: 'rock1', count: 24, near: 2.5, far: 14, scale: [0.15, 0.45] },
    ],
    fauna: [],
    extras: ['steam'],
    dayLength: 40,
    startTime: 0.32,
    eye: 1.6,
    perch: 4.5,
  },
  // Vỏ đá đang nguội, Mặt Trăng mới ra đời ở rất gần nên trông rất to.
  moon: {
    sky: { dayTop: 0x2a1a14, dayHor: 0x7a4a30, nightTop: 0x06030a, nightHor: 0x2a1410, dusk: 0xc06030, sun: 0xffd8a0, sunSize: 1.2, clouds: 0.35, cloudColor: 0x4a3028 },
    fog: 0.004,
    ground: { kind: 'basalt', low: 0x30251e, high: 0x4e3e32, rock: 0x18120e, rough: 1.4, mountains: 40 },
    basin: { from: 18, depth: 6, width: 2.6 },
    lava: { level: -0.8, crust: 0.6 },
    moon: 4,
    meteors: 0.5,
    flora: [
      { kind: 'rock1', count: 10, near: 5, far: 40, scale: [0.6, 1.8] },
      { kind: 'rock3', count: 8, near: 5, far: 40, scale: [0.6, 1.8] },
    ],
    fauna: [],
    extras: ['steam'],
    dayLength: 40,
    startTime: 0.6,
    eye: 1.6,
    perch: 4,
  },
  // Đồng đá đen, núi lửa phun, sông dung nham.
  layers: {
    sky: { dayTop: 0x4a3a34, dayHor: 0x9a7a60, nightTop: 0x08060a, nightHor: 0x2a1c18, dusk: 0xc07040, sun: 0xffe0b0, sunSize: 1, clouds: 0.6, cloudColor: 0x4a403c },
    fog: 0.004,
    ground: { kind: 'basalt', low: 0x342b25, high: 0x54473c, rock: 0x1a1612, rough: 2, mountains: 45 },
    basin: { from: 22, depth: 5, width: 1.2 },
    lava: { level: -1.2, crust: 0.7 },
    moon: 3,
    volcanoes: { count: 4, near: true },
    lightning: true,
    flora: [
      { kind: 'rock1', count: 12, near: 5, far: 50, scale: [0.6, 2] },
      { kind: 'rock2', count: 12, near: 5, far: 50, scale: [0.6, 2] },
    ],
    fauna: [],
    extras: ['steam'],
    dayLength: 40,
    startTime: 0.3,
    eye: 1.6,
    perch: 3.5,
  },
  // Bờ biển đầu tiên: mưa, sấm chớp, đảo núi lửa xa xa.
  ocean: {
    sky: { dayTop: 0x4c5560, dayHor: 0x9aa098, nightTop: 0x06080c, nightHor: 0x1a2024, dusk: 0xb07a58, sun: 0xfff0d0, sunSize: 1, clouds: 0.85, cloudColor: 0x585e62 },
    fog: 0.005,
    ground: { kind: 'basalt', low: 0x3a352f, high: 0x56504a, rock: 0x22201c, rough: 1.2, mountains: 25 },
    basin: { from: 12, depth: 10, width: 2.6 },
    water: { level: -0.4, color: 0x4a6a5a, deep: 0x1e3a34, waves: 1.2 },
    moon: 2.2,
    volcanoes: { count: 3 },
    rain: 1,
    lightning: true,
    flora: [
      { kind: 'rock2', count: 12, near: 4, far: 40, scale: [0.6, 2] },
      { kind: 'rock1', count: 24, near: 2.5, far: 14, scale: [0.15, 0.45] },
    ],
    fauna: [],
    extras: [],
    dayLength: 40,
    startTime: 0.35,
    eye: 1.6,
    perch: 4,
  },
  // Đầm nước nông có những gò đá do sinh vật nhỏ xíu xây nên, sủi bọt khí ô-xi.
  life: {
    sky: { dayTop: 0x4f8cc0, dayHor: 0xd8d0b4, nightTop: 0x060a14, nightHor: 0x1c2230, dusk: 0xf0985c, sun: 0xfff0d0, sunSize: 1, clouds: 0.3, cloudColor: 0xf0e8dc },
    fog: 0.0022,
    ground: { kind: 'sand', low: 0x9a8662, high: 0x7a6650, rock: 0x5a4c3e, rough: 0.6, mountains: 30 },
    basin: { from: 4, depth: 0.9, width: 3 },
    water: { level: -0.25, color: 0x5a9aa0, deep: 0x2a5a66, waves: 0.4 },
    moon: 1.6,
    flora: [
      { kind: 'stromatolite', count: 46, near: 5, far: 45, scale: [0.6, 1.6] },
      { kind: 'rock2', count: 6, near: 6, far: 40, scale: [0.5, 1.2] },
    ],
    fauna: [],
    extras: ['bubbles'],
    dayLength: 40,
    startTime: 0.36,
    eye: 1.6,
    perch: 3,
  },
  // Băng tuyết trắng xoá, gió tuyết.
  snowball: {
    sky: { dayTop: 0x4a7ab8, dayHor: 0x9cbad6, nightTop: 0x040814, nightHor: 0x18243a, dusk: 0xf0b090, sun: 0xffffff, sunSize: 0.9, clouds: 0.25, cloudColor: 0xe8eef4 },
    fog: 0.0018,
    ground: { kind: 'ice', low: 0x7aa2c4, high: 0xe2eef7, rock: 0x7a9ab4, rough: 2.2, mountains: 45 },
    moon: 1.4,
    snow: 0.3,
    flora: [
      { kind: 'rock1', count: 26, near: 5, far: 60, scale: [0.8, 3] },
      { kind: 'rock3', count: 20, near: 4, far: 40, scale: [0.4, 1.6] },
    ],
    fauna: [],
    extras: ['aurora'],
    dayLength: 40,
    startTime: 0.3,
    eye: 1.6,
    perch: 4,
  },
  // Dưới biển: cá, sứa, bọ ba thùy, rong.
  sealife: {
    sky: { ...BLUE_SKY, clouds: 0.2, cloudColor: 0xffffff },
    fog: 0.035,
    ground: { kind: 'seabed', low: 0xc8b48a, high: 0xa89870, rock: 0x6a6458, rough: 1.2, mountains: 12 },
    underwater: { surface: 9, color: 0x1a6a8a },
    moon: 1,
    flora: [
      { kind: 'seaweed', count: 70, near: 3, far: 40, scale: [0.8, 2.2] },
      { kind: 'sponge', count: 26, near: 3, far: 30, scale: [0.6, 1.4] },
      { kind: 'rock2', count: 14, near: 4, far: 40, scale: [0.6, 1.8] },
      { kind: 'rock3', count: 8, near: 4, far: 40, scale: [0.6, 1.8] },
    ],
    fauna: [
      { model: 'fish1', count: 7, length: 1.1, speed: 1.6, near: 10, far: 17, herd: true, swim: true },
      { model: 'fish2', count: 5, length: 0.8, speed: 1.2, near: 9, far: 15, herd: true, swim: true },
      { model: 'fish3', count: 6, length: 0.6, speed: 1.1, near: 8, far: 13, herd: true, swim: true },
    ],
    extras: ['jellyfish', 'trilobites', 'bubbles'],
    dayLength: 40,
    startTime: 0.32,
    eye: 1.6,
    perch: 0,
  },
  // Pangaea: đất đỏ khô, thông, tuế, dương xỉ quanh vũng nước, chuồn chuồn.
  pangaea: {
    sky: { ...BLUE_SKY, dayTop: 0x3a86d8, dayHor: 0xe0d4b8, clouds: 0.15, cloudColor: 0xffffff },
    fog: 0.0025,
    ground: { kind: 'red', low: 0xa86e46, high: 0xc49a6a, rock: 0x8a4a2a, rough: 1.8, mountains: 40 },
    basin: { from: 14, depth: 3, width: 1.4 },
    water: { level: -0.6, color: 0x4a8a8a, deep: 0x2a5a5a, waves: 0.3 },
    moon: 1,
    flora: [
      { kind: 'cycad', count: 10, near: 6, far: 45, scale: [0.8, 1.4] },
      { kind: 'pine', count: 12, near: 14, far: 80, scale: [0.8, 1.5] },
      { kind: 'fern', count: 24, near: 3, far: 30, scale: [0.6, 1.2] },
      { kind: 'horsetail', count: 30, near: 6, far: 30, scale: [0.7, 1.3] },
      { kind: 'rock1', count: 14, near: 4, far: 50, scale: [0.6, 2.4] },
      { kind: 'rock2', count: 20, near: 2.5, far: 14, scale: [0.15, 0.45] },
    ],
    fauna: [],
    extras: ['dragonflies'],
    dayLength: 40,
    startTime: 0.3,
    eye: 1.6,
    perch: 3,
  },
  // Rừng khủng long.
  dinos: {
    sky: { ...BLUE_SKY, clouds: 0.35, cloudColor: 0xffffff },
    fog: 0.004,
    ground: { kind: 'grass', low: 0x5a7a32, high: 0x6e8a3a, rock: 0x5a5448, rough: 1.4, mountains: 60 },
    basin: { from: 40, depth: 4, width: 1.2 },
    water: { level: -0.8, color: 0x3e8a7a, deep: 0x1e5a50, waves: 0.4 },
    moon: 1,
    volcanoes: { count: 1 },
    flora: [
      { kind: 'fern', count: 70, near: 3, far: 50, scale: [0.7, 1.5] },
      { kind: 'cycad', count: 26, near: 8, far: 70, scale: [0.8, 1.6] },
      { kind: 'pine', count: 30, near: 25, far: 110, scale: [1.2, 2.2] },
      { kind: 'horsetail', count: 30, near: 5, far: 40, scale: [0.8, 1.4] },
      { kind: 'rock2', count: 6, near: 6, far: 60, scale: [0.8, 2] },
    ],
    fauna: [
      { model: 'apatosaurus', count: 2, length: 22, speed: 1.4, near: 34, far: 60, herd: true },
      { model: 'triceratops', count: 2, length: 8, speed: 1.3, near: 15, far: 30, herd: true },
      { model: 'stegosaurus', count: 1, length: 8, speed: 1.1, near: 14, far: 30 },
      { model: 'parasaurolophus', count: 3, length: 9, speed: 1.6, near: 20, far: 40, herd: true },
      { model: 'trex', count: 1, length: 12, speed: 2.2, near: 22, far: 40 },
      { model: 'velociraptor', count: 3, length: 2.2, speed: 2.4, near: 8, far: 16, herd: true },
    ],
    extras: ['pterosaurs'],
    dayLength: 50,
    startTime: 0.32,
    eye: 1.6,
    perch: 3.5,
  },
  // Kỷ băng hà: đồng cỏ tuyết, thông phủ tuyết, voi ma mút, hươu, sói.
  iceage: {
    sky: { ...BLUE_SKY, dayTop: 0x5a8ac0, dayHor: 0xdce6ee, clouds: 0.45, cloudColor: 0xf0f2f4 },
    fog: 0.0045,
    ground: { kind: 'snow', low: 0x8a8a6a, high: 0xe8eef2, rock: 0x7a7a74, rough: 1.2, mountains: 70, snowLine: 25 },
    moon: 1,
    snow: 0.35,
    flora: [
      { kind: 'snowPine', count: 40, near: 14, far: 110, scale: [0.9, 1.8] },
      { kind: 'grass', count: 70, near: 3, far: 30, scale: [0.7, 1.1] },
      { kind: 'rock1', count: 8, near: 6, far: 50, scale: [0.6, 2] },
    ],
    fauna: [
      { model: 'stag', count: 2, length: 2.2, speed: 1.4, near: 12, far: 30, herd: true },
      { model: 'deer', count: 2, length: 1.7, speed: 1.3, near: 12, far: 30, herd: true },
      { model: 'wolf', count: 3, length: 1.5, speed: 1.8, near: 14, far: 36, herd: true },
    ],
    extras: ['mammoths'],
    dayLength: 50,
    startTime: 0.32,
    eye: 1.6,
    perch: 3.5,
  },
  // Ngày nay: đồng quê, ruộng lúa, làng, thú nuôi, chim.
  today: {
    sky: { ...BLUE_SKY, clouds: 0.3, cloudColor: 0xffffff },
    fog: 0.003,
    ground: { kind: 'grass', low: 0x5e9a3a, high: 0x76a844, rock: 0x6a665c, rough: 1.2, mountains: 60 },
    basin: { from: 36, depth: 3, width: 1 },
    water: { level: -0.6, color: 0x4a9ab0, deep: 0x22606e, waves: 0.4 },
    moon: 1,
    flora: [
      { kind: 'tree1', count: 8, near: 14, far: 70, scale: [6, 9] },
      { kind: 'tree2', count: 6, near: 14, far: 70, scale: [6, 8.5] },
      { kind: 'tree3', count: 6, near: 14, far: 70, scale: [6, 9] },
      { kind: 'tree4', count: 5, near: 18, far: 70, scale: [8, 11] },
      { kind: 'bush1', count: 10, near: 6, far: 40, scale: [1.2, 2] },
      { kind: 'bush2', count: 10, near: 6, far: 40, scale: [1, 1.6] },
      { kind: 'grass', count: 160, near: 2, far: 30, scale: [0.8, 1.3] },
      { kind: 'flower', count: 110, near: 2, far: 22, scale: [1, 1.5] },
    ],
    fauna: [
      { model: 'horse', count: 2, length: 2.4, speed: 1.4, near: 12, far: 28, herd: true },
      { model: 'cow', count: 3, length: 2.4, speed: 1.0, near: 10, far: 26, herd: true },
      { model: 'deer', count: 1, length: 1.7, speed: 1.3, near: 16, far: 34 },
      { model: 'fox', count: 1, length: 1, speed: 1.4, near: 7, far: 18 },
    ],
    extras: ['birds', 'houses', 'rice'],
    dayLength: 50,
    startTime: 0.3,
    eye: 1.6,
    perch: 3.5,
  },
}
