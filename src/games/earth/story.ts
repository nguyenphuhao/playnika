// Kịch bản của trò "Trái Đất ra đời": 12 thời kỳ và chương Trái Đất trong Hệ Mặt Trời, mỗi thời kỳ vài bước. Mỗi bước có một câu kể (chữ trong
// i18n/strings.ts, khoá earth.lines.<id>), một góc nhìn và trạng thái hành tinh.
//
// Góc nhìn:
//   nebula  — nhìn từ xa xuống đám mây bụi khí quanh Mặt Trời (trước khi có Trái Đất)
//   forming — gần chỗ Trái Đất đang gom bụi đá
//   inside  — cắt một góc Trái Đất để xem bên trong (lõi, lớp phủ, vỏ)
//   surface — sát bề mặt để thấy sinh vật
//   space   — lùi xa ra vũ trụ thấy cả quả cầu
//   ground  — đứng trên mặt đất của thời kỳ đó, như đang sống ở đấy (GroundScene.ts, cấu hình ở groundEras.ts)
//   cosmos  — Trái Đất trong Hệ Mặt Trời (CosmosScene.ts): `cosmos` chọn bước spin / year / planets / sizes
//
// `look` chỉ ghi những gì thay đổi so với bước trước (cộng dồn từ LOOK_START).
// Mốc thời gian là số tròn, gần đúng theo hiểu biết phổ biến về lịch sử Trái Đất.

import type { CosmosStage } from './CosmosScene'
import type { CritterKind } from './critterModels'
import { PLATE } from './planetData'

export type View = 'nebula' | 'forming' | 'space' | 'inside' | 'surface' | 'ground' | 'cosmos'

export type Look = {
  /** Đám mây bụi khí (0…1). */
  nebula: number
  /** Độ sáng Mặt Trời (0 = chưa có, 1 = sáng hẳn). */
  sun: number
  /** Kích cỡ Trái Đất (0…1, lúc đang gom bụi). */
  size: number
  /** Bề mặt là biển đá nóng chảy. */
  molten: number
  /** Vết nứt và núi lửa phát sáng trên lớp vỏ đá. */
  glow: number
  /** Mực nước biển (0 = chưa có biển, 1 = như bây giờ). */
  sea: number
  /** Lục địa thật (0 = chỉ có đảo núi lửa nhỏ). */
  cont: number
  /** Trôi lục địa: 0 = rời rạc xưa, 1 = Pangaea, 2 = ngày nay. */
  drift: number
  /** Cây cỏ phủ đất liền. */
  veg: number
  /** Băng phủ từ vĩ độ này trở lên (90 = không có băng). */
  iceLat: number
  /** Băng phủ Nam Cực và Greenland. */
  glacier: number
  /** Khô hạn thêm ở vùng sâu trong đất liền. */
  arid: number
  /** Đèn thành phố ban đêm. */
  city: number
  /** Lượng mây; độ xám của mây. */
  cloud: number
  cloudGray: number
  /** Khí ô-xi: biển và bầu trời xanh. */
  oxygen: number
  /** Bụi mù sau va chạm. */
  dust: number
  /** Có Mặt Trăng. */
  moon: number
  /** Bên trong: 0 = đá nóng chảy trộn lẫn, 1 = đã chia lớp. */
  layers: number
  /** Bên trong: vỏ ngoài. */
  crust: number
}

export const LOOK_START: Look = {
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

export type Action =
  | 'sunIgnite'
  | 'accrete'
  | 'meteors'
  | 'theia'
  | 'moonForm'
  | 'sink'
  | 'convection'
  | 'storm'
  | 'fillSea'
  | 'drift'
  | 'asteroid'

/** Điểm trên hành tinh: toạ độ ngày nay, đi theo mảng lục địa `plate` (-1 = không theo mảng nào). */
export type Spot = { lon: number; lat: number; plate: number }

export type Critter = Spot & { kind: CritterKind; size?: number; swim?: boolean }

export type StepDef = {
  id: string
  view: View
  look?: Partial<Look>
  action?: Action
  /** Trôi lục địa từ…tới (cho action 'drift'). */
  driftFrom?: number
  /** Quay hành tinh cho điểm này ra giữa. */
  focus?: Spot
  critters?: Critter[]
  /** Hiện tên các lớp bên trong. */
  labels?: boolean
  /** Lệch góc nhìn sang ngang (độ), để thấy phần đêm. */
  camAz?: number
  /** Bước của cảnh Hệ Mặt Trời (view 'cosmos'). */
  cosmos?: CosmosStage
}

export type ChapterDef = { id: string; icon: string; steps: StepDef[] }

const { NA, SA, AF, EU } = PLATE

export const CHAPTERS: ChapterDef[] = [
  {
    id: 'nebula',
    icon: '🌌',
    steps: [
      { id: 'cloud', view: 'nebula' },
      { id: 'sun', view: 'nebula', action: 'sunIgnite', look: { sun: 1 } },
      { id: 'nebulaGround', view: 'ground' },
    ],
  },
  {
    id: 'fire',
    icon: '🔥',
    steps: [
      { id: 'accrete', view: 'forming', action: 'accrete', look: { nebula: 0.25, size: 1 } },
      { id: 'molten', view: 'inside', look: { nebula: 0 } },
      { id: 'meteors', view: 'space', action: 'meteors' },
      { id: 'fireGround', view: 'ground' },
    ],
  },
  {
    id: 'moon',
    icon: '🌙',
    steps: [
      { id: 'impact', view: 'space', action: 'theia' },
      { id: 'moonBorn', view: 'space', action: 'moonForm', look: { moon: 1 } },
      { id: 'moonGround', view: 'ground' },
    ],
  },
  {
    id: 'layers',
    icon: '🌋',
    steps: [
      { id: 'sink', view: 'inside', action: 'sink', look: { layers: 1 } },
      { id: 'layers', view: 'inside', labels: true, look: { crust: 1 } },
      { id: 'crust', view: 'space', look: { molten: 0, glow: 1, cloud: 0.15, cloudGray: 0.5 } },
      { id: 'crustGround', view: 'ground' },
    ],
  },
  {
    id: 'ocean',
    icon: '🌊',
    steps: [
      { id: 'rain', view: 'space', action: 'storm', look: { cloud: 0.95, cloudGray: 0.65, glow: 0.6 } },
      { id: 'sea', view: 'space', action: 'fillSea', look: { sea: 1, cloud: 0.45, cloudGray: 0.2, glow: 0.15 } },
      { id: 'seaGround', view: 'ground' },
    ],
  },
  {
    id: 'life',
    icon: '🦠',
    steps: [
      {
        id: 'microbes',
        view: 'surface',
        focus: { lon: 0, lat: 8, plate: -1 },
        critters: [
          { kind: 'microbe', lon: -4, lat: 12, plate: -1, swim: true },
          { kind: 'microbe', lon: 5, lat: 6, plate: -1, swim: true, size: 0.8 },
          { kind: 'microbe', lon: -2, lat: 2, plate: -1, swim: true, size: 1.1 },
          { kind: 'microbe', lon: 9, lat: 13, plate: -1, swim: true, size: 0.7 },
          { kind: 'microbe', lon: -10, lat: 6, plate: -1, swim: true, size: 0.9 },
        ],
      },
      { id: 'oxygen', view: 'space', look: { oxygen: 1, glow: 0 } },
      { id: 'lifeGround', view: 'ground' },
    ],
  },
  {
    id: 'snowball',
    icon: '❄️',
    steps: [
      { id: 'snowball', view: 'space', look: { cont: 1, drift: 0, iceLat: 12, cloud: 0.3 } },
      { id: 'snowGround', view: 'ground' },
      { id: 'thaw', view: 'space', look: { iceLat: 72, cloud: 0.45 } },
    ],
  },
  {
    id: 'sealife',
    icon: '🐟',
    steps: [
      {
        id: 'cambrian',
        view: 'surface',
        focus: { lon: -18, lat: 2, plate: AF },
        critters: [
          { kind: 'jellyfish', lon: -22, lat: 6, plate: AF, swim: true },
          { kind: 'fish', lon: -14, lat: -2, plate: AF, swim: true },
          { kind: 'shrimp', lon: -26, lat: -3, plate: AF, swim: true, size: 0.8 },
          { kind: 'snail', lon: -20, lat: 11, plate: AF, swim: true, size: 0.8 },
          { kind: 'clownfish', lon: -10, lat: 6, plate: AF, swim: true, size: 0.9 },
        ],
      },
      { id: 'sealifeGround', view: 'ground' },
      {
        id: 'land',
        view: 'surface',
        focus: { lon: 18, lat: 4, plate: AF },
        look: { veg: 0.7 },
        critters: [
          { kind: 'fern', lon: 14, lat: 8, plate: AF },
          { kind: 'tree', lon: 22, lat: 2, plate: AF, size: 1.2 },
          { kind: 'lizard', lon: 18, lat: -2, plate: AF },
          { kind: 'beetle', lon: 25, lat: 9, plate: AF, size: 0.7 },
          { kind: 'fern', lon: 10, lat: 0, plate: AF, size: 0.8 },
        ],
      },
    ],
  },
  {
    id: 'pangaea',
    icon: '🗺️',
    steps: [
      { id: 'convection', view: 'inside', action: 'convection' },
      { id: 'pangaea', view: 'space', action: 'drift', driftFrom: 0, look: { drift: 1, arid: 0.6, veg: 0.85 }, focus: { lon: 10, lat: 5, plate: AF } },
      { id: 'pangaeaGround', view: 'ground' },
    ],
  },
  {
    id: 'dinos',
    icon: '🦖',
    steps: [
      {
        id: 'dinos',
        view: 'surface',
        focus: { lon: -2, lat: 12, plate: AF },
        look: { drift: 1.2, veg: 1, arid: 0.3 },
        critters: [
          { kind: 'sauropod', lon: -6, lat: 18, plate: AF, size: 1.3 },
          { kind: 'trex', lon: 6, lat: 8, plate: AF, size: 1.2 },
          { kind: 'palm', lon: -12, lat: 10, plate: AF },
          { kind: 'sauropod', lon: -76, lat: 37, plate: NA, size: 1 },
          { kind: 'palm', lon: 12, lat: 16, plate: AF, size: 0.9 },
          { kind: 'trex', lon: -42, lat: -6, plate: SA, size: 0.9 },
          { kind: 'egg', lon: 2, lat: 18, plate: AF, size: 0.6 },
        ],
      },
      { id: 'dinosGround', view: 'ground' },
      { id: 'breakup', view: 'space', action: 'drift', driftFrom: 1.2, look: { drift: 1.72 }, focus: { lon: -10, lat: 5, plate: AF } },
      { id: 'asteroid', view: 'space', action: 'asteroid', focus: { lon: -89.5, lat: 21.3, plate: NA } },
    ],
  },
  {
    id: 'iceage',
    icon: '🦣',
    steps: [
      {
        id: 'iceage',
        view: 'surface',
        focus: { lon: 75, lat: 52, plate: EU },
        look: { drift: 1.99, iceLat: 56, glacier: 1, arid: 0, cloud: 0.5 },
        critters: [
          { kind: 'mammoth', lon: 70, lat: 50, plate: EU, size: 1.3 },
          { kind: 'mammoth', lon: 82, lat: 54, plate: EU, size: 1 },
          { kind: 'deer', lon: 76, lat: 46, plate: EU, size: 0.9 },
          { kind: 'pine', lon: 64, lat: 54, plate: EU },
          { kind: 'pine', lon: 88, lat: 48, plate: EU, size: 0.8 },
        ],
      },
      { id: 'iceageGround', view: 'ground' },
    ],
  },
  {
    id: 'today',
    icon: '🌍',
    steps: [
      {
        id: 'people',
        view: 'surface',
        focus: { lon: 106, lat: 18, plate: EU },
        look: { drift: 2, iceLat: 72 },
        critters: [
          { kind: 'family', lon: 105.8, lat: 21, plate: EU, size: 1.1 },
          { kind: 'house', lon: 100, lat: 15, plate: EU },
          { kind: 'rice', lon: 106, lat: 10.5, plate: EU, size: 0.9 },
          { kind: 'city', lon: 114, lat: 23, plate: EU, size: 1.2 },
          { kind: 'ship', lon: 112, lat: 13, plate: EU, size: 0.9, swim: true },
          { kind: 'temple', lon: 96, lat: 20, plate: EU, size: 0.9 },
        ],
      },
      { id: 'todayGround', view: 'ground' },
      { id: 'today', view: 'space', look: { city: 1 }, camAz: 32, focus: { lon: 70, lat: 28, plate: EU } },
      { id: 'end', view: 'space' },
    ],
  },
  {
    id: 'cosmos',
    icon: '🪐',
    steps: [
      { id: 'spin', view: 'cosmos', cosmos: 'spin' },
      { id: 'year', view: 'cosmos', cosmos: 'year' },
      { id: 'planets', view: 'cosmos', cosmos: 'planets' },
      { id: 'sizes', view: 'cosmos', cosmos: 'sizes' },
    ],
  },
]

export type FlatStep = StepDef & { chapter: number; index: number; look: Look }

/** Danh sách phẳng các bước, `look` đã cộng dồn đầy đủ. */
export const STEPS: FlatStep[] = (() => {
  const out: FlatStep[] = []
  let look = { ...LOOK_START }
  CHAPTERS.forEach((ch, c) =>
    ch.steps.forEach((s) => {
      look = { ...look, ...s.look }
      out.push({ ...s, chapter: c, index: out.length, look })
    }),
  )
  return out
})()

export const firstStepOf = (chapter: number) => STEPS.findIndex((s) => s.chapter === chapter)

