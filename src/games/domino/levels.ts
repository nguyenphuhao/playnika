// Các màn của trò "Đổ domino". Toạ độ cảnh: thảm cỏ bán kính 4,8; camera đứng phía z âm nhìn về z dương.
// Mỗi màn gồm:
//   - chains: các dãy domino có sẵn. Dãy đi theo đường cong mềm qua các điểm `path`, quân cách đều nhau. Có thể có
//     chỗ trống (gaps: bé phải lấp), bục cao dưới từng quân (lift: thành cầu thang), quân to dần (scale).
//   - props: đồ vật có vật lý: bục (block), dốc (ramp), bóng (ball), bập bênh (seesaw).
//   - goals: các đích. Đích "domino" đặt ngay sau quân cuối của một dãy: quân cuối đổ đè nút đỏ. Đích "ball": bóng
//     lăn hay bay vào vùng nút đỏ. Đích có hình chuông (bell) hoặc hộp quà (gift). Mọi đích đều tới thì qua màn.
// Bé lấp đủ chỗ trống, chạm quân đầu của dãy đầu tiên, chuỗi đổ tới các đích: qua màn.
// File này không import Babylon.js (trò đọc số màn khi chưa tải cảnh 3D).

/**
 * Khoảng cách giữa hai quân liền nhau trong màn (quân cỡ thường). Rộng hơn sân chơi tự do (0,6) để chỗ trống một
 * quân đủ xa: quân đổ trước chỗ trống không với tới (hay trượt tới) quân sau chỗ trống, bé phải lấp thì chuỗi mới đổ
 * tiếp. Quân to thì khoảng cách to theo.
 */
export const LEVEL_SPACING = 0.7

export type LevelChain = {
  /** Các điểm đường đi qua, theo thứ tự đổ. */
  path: [number, number][]
  /** Thứ tự (từ 0) các quân để trống, bé phải tự lấp. */
  gaps?: number[]
  /** Độ cao bục dưới từng quân (theo thứ tự quân; thiếu thì 0). */
  lift?: number[]
  /** Cỡ từng quân so với quân thường (thiếu thì lấy cỡ của quân cuối có ghi, hoặc 1). */
  scale?: number[]
}

export type LevelProp =
  /** Bục gỗ tĩnh: tâm (x, z), quay yaw, rộng w, dài l (theo hướng yaw), cao h. */
  | { kind: 'block'; at: [number, number]; yaw: number; w: number; l: number; h: number }
  /** Dốc tĩnh: từ `from` (cao h) xuống `to` (mặt đất), rộng w. */
  | { kind: 'ramp'; from: [number, number]; to: [number, number]; h: number; w: number }
  /** Bóng: tâm (x, z), đặt trên độ cao y (mặt bục, dốc…), bán kính r. */
  | { kind: 'ball'; at: [number, number]; y?: number; r: number }
  /** Bập bênh: trục ở (x, z), tấm ván dài len theo hướng yaw; đầu phía trước (theo yaw) chúc xuống đất lúc đầu. */
  | { kind: 'seesaw'; at: [number, number]; yaw: number; len: number }

export type LevelGoal = { look?: 'bell' | 'gift' } & (
  /** Quân cuối của dãy `chain` đổ thì tới đích (đích đặt ngay sau quân đó). */
  | { kind: 'domino'; chain: number }
  /** Bóng thứ `ball` (theo thứ tự trong props) vào vùng nút đỏ ở `at` thì tới đích; cổng chuông quay theo yaw. */
  | { kind: 'ball'; ball: number; at: [number, number]; yaw: number }
)

export type DominoLevel = { chains: LevelChain[]; props?: LevelProp[]; goals: LevelGoal[] }

const one = (path: [number, number][], gaps: number[] = []): DominoLevel => ({
  chains: [{ path, gaps }],
  goals: [{ kind: 'domino', chain: 0 }],
})

/** Đường chữ S hình sin dọc trục z (uốn nhẹ để chuỗi đổ qua được). */
const sine = (amp: number, z0: number, z1: number, n: number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const z = z0 + ((z1 - z0) * i) / n
    return [Math.round(amp * Math.sin(((z - z0) / (z1 - z0)) * Math.PI * 2) * 100) / 100, Math.round(z * 100) / 100]
  })

export const LEVELS: DominoLevel[] = [
  // Màn 1: đường thẳng đủ quân, chỉ cần chạm quân đầu (học cách đẩy).
  one([[0, -3.4], [0, 2.6]]),
  // Màn 2: đường xiên, thiếu một quân ở giữa.
  one([[-1.8, -3.2], [1.6, 2.4]], [5]),
  // Màn 3: đường chữ S, thiếu hai quân.
  one(sine(0.95, -3.6, 3.6, 12), [3, 9]),
  // Màn 4: đường vòng chữ U, thiếu ba quân.
  one([[-2.6, -3.2], [-2.6, 0.2], [-1.3, 2.4], [1.3, 2.4], [2.6, 0.2], [2.6, -2.2]], [3, 9, 15]),
  // Màn 5: cầu thang: dãy đi lên các bậc gỗ rồi đi xuống.
  {
    chains: [{ path: [[0, -3.6], [0, 3.4]], gaps: [4], lift: [0, 0, 0.18, 0.36, 0.54, 0.72, 0.54, 0.36, 0.18, 0, 0] }],
    goals: [{ kind: 'domino', chain: 0 }],
  },
  // Màn 6: ngã ba: dãy tách làm hai nhánh, nhánh nào cũng phải tới chuông của mình.
  {
    chains: [
      { path: [[0, -3.8], [0, -1.0]] },
      { path: [[-0.31, -0.3], [-0.45, 0.6], [-1.3, 1.7], [-2.2, 2.6]], gaps: [2] },
      { path: [[0.31, -0.3], [0.45, 0.6], [1.3, 1.7], [2.2, 2.6]], gaps: [2] },
    ],
    goals: [
      { kind: 'domino', chain: 1 },
      { kind: 'domino', chain: 2 },
    ],
  },
  // Màn 7: bóng lăn: dãy leo lên bục, quân cuối đẩy quả bóng lăn xuống dốc vào nút đỏ.
  {
    chains: [{ path: [[-2.4, -3.4], [-2.4, -1.2], [-1.6, 0.2], [-0.4, 0.8]], gaps: [3], lift: [0, 0, 0, 0, 0, 0.15, 0.3, 0.45] }],
    props: [
      // Bục ngắn, bóng nằm sát mép bục: quân cuối chạm nhẹ là bóng lăn xuống dốc.
      { kind: 'block', at: [0.2, 1.07], yaw: 1.16, w: 1.2, l: 0.8, h: 0.45 },
      { kind: 'ball', at: [0.41, 1.16], y: 0.45, r: 0.26 },
      { kind: 'ramp', from: [0.57, 1.23], to: [1.94, 1.83], h: 0.45, w: 1.2 },
    ],
    goals: [{ kind: 'ball', ball: 1, at: [2.81, 2.21], yaw: 1.16 }],
  },
  // Màn 8: domino khổng lồ: quân nhỏ đổ dần sang quân to hơn.
  {
    chains: [
      {
        path: [[-2.4, -3.6], [-1.1, -1.2], [1.3, 2.3]],
        gaps: [2],
        scale: [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2],
      },
    ],
    goals: [{ kind: 'domino', chain: 0 }],
  },
  // Màn 9: bập bênh: dãy đi tới từ bên trái, quân cuối đổ đè đầu cao của tấm ván; đầu kia bật lên hất quả bóng
  // bay ngược qua trục, rơi vào nút đỏ phía sau.
  {
    chains: [{ path: [[-3.4, -1.05], [-1.0, -1.05]], gaps: [1], lift: [0, 0, 0.15, 0.3] }],
    props: [
      { kind: 'seesaw', at: [0, 0.1], yaw: 0, len: 2.4 },
      { kind: 'ball', at: [0.18, 1.0], y: 0.16, r: 0.22 },
    ],
    goals: [{ kind: 'ball', ball: 1, at: [0, -2.6], yaw: Math.PI }],
  },
  // Màn 10: tổng hợp: cầu thang, rồi ngã ba, hai nhánh tới hai hộp quà.
  {
    chains: [
      { path: [[0, -4.0], [0, -0.5]], gaps: [1], lift: [0, 0, 0.18, 0.36, 0.18, 0] },
      { path: [[-0.31, 0.2], [-0.5, 1.0], [-1.6, 2.1], [-2.6, 2.8]], gaps: [3] },
      { path: [[0.31, 0.2], [0.5, 1.0], [1.6, 2.1], [2.6, 2.8]], gaps: [1] },
    ],
    goals: [
      { kind: 'domino', chain: 1, look: 'gift' },
      { kind: 'domino', chain: 2, look: 'gift' },
    ],
  },
]

export type Slot = { x: number; z: number; yaw: number; lift: number; scale: number }

/**
 * Chia một dãy thành chỗ đứng của từng quân. Đường cong Catmull-Rom đi qua các điểm; quân thứ i cách quân trước
 * LEVEL_SPACING × cỡ của nó; mỗi quân quay theo hướng tiếp tuyến tại chỗ của nó.
 */
export function chainSlots(chain: LevelChain): Slot[] {
  const pts = chain.path
  const scaleAt = (i: number) => chain.scale?.[Math.min(i, chain.scale.length - 1)] ?? 1
  // Lấy mẫu dày trên đường cong.
  const dense: [number, number][] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    const n = Math.max(8, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * 40))
    for (let s = 0; s < n; s++) {
      const t = s / n
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  dense.push(pts[pts.length - 1])
  // Đi dọc đường, đặt quân tiếp theo khi đã đi đủ khoảng cách của nó.
  const spots: [number, number][] = [dense[0]]
  let acc = 0
  for (let i = 1; i < dense.length; i++) {
    const [ax, az] = dense[i - 1]
    const [bx, bz] = dense[i]
    let seg = Math.hypot(bx - ax, bz - az)
    let from: [number, number] = [ax, az]
    for (;;) {
      const gap = LEVEL_SPACING * scaleAt(spots.length)
      if (acc + seg < gap) break
      const need = gap - acc
      const u = need / seg
      const p: [number, number] = [from[0] + (bx - from[0]) * u, from[1] + (bz - from[1]) * u]
      spots.push(p)
      seg -= need
      from = p
      acc = 0
    }
    acc += seg
  }
  return spots.map(([x, z], i) => {
    const a = spots[Math.max(0, i - 1)]
    const b = spots[Math.min(spots.length - 1, i + 1)]
    return { x, z, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), lift: chain.lift?.[i] ?? 0, scale: scaleAt(i) }
  })
}
