// Các màn của trò "Đổ domino": mỗi màn là một đường domino có sẵn trên thảm cỏ (toạ độ cảnh, thảm bán kính 4,8,
// camera đứng phía z âm nhìn về z dương), vài chỗ trống bé phải lấp và cái chuông ở cuối đường. Bé lấp đủ chỗ trống,
// chạm quân đầu, chuỗi đổ tới quân cuối thì quân cuối đè nút đỏ, chuông rung: qua màn.
// File này không import Babylon.js (trò đọc số màn khi chưa tải cảnh 3D).

/**
 * Khoảng cách giữa hai quân liền nhau trong màn. Rộng hơn sân chơi tự do (0,6) để chỗ trống một quân đủ xa: quân đổ
 * trước chỗ trống không với tới (hay trượt tới) quân sau chỗ trống, bé phải lấp thì chuỗi mới đổ tiếp.
 */
export const LEVEL_SPACING = 0.7

export type DominoLevel = {
  /** Các điểm đường đi qua, theo thứ tự đổ; đường cong mềm đi qua đúng các điểm này. */
  path: [number, number][]
  /** Thứ tự (từ 0) các quân để trống, bé phải tự lấp. */
  gaps: number[]
}

export const LEVELS: DominoLevel[] = [
  // Màn 1: đường thẳng đủ quân, chỉ cần chạm quân đầu (học cách đẩy).
  { path: [[0, -3.4], [0, 2.6]], gaps: [] },
  // Màn 2: đường xiên, thiếu một quân ở giữa.
  { path: [[-1.8, -3.2], [1.6, 2.4]], gaps: [5] },
  // Màn 3: đường chữ S (hình sin, uốn nhẹ cho chuỗi đổ qua được), thiếu hai quân.
  { path: [[0, -3.6], [-0.47, -3.0], [-0.82, -2.4], [-0.95, -1.8], [-0.82, -1.2], [-0.48, -0.6], [0, 0], [0.48, 0.6], [0.82, 1.2], [0.95, 1.8], [0.82, 2.4], [0.47, 3.0], [0, 3.6]], gaps: [3, 9] },
  // Màn 4: đường vòng chữ U, thiếu ba quân.
  { path: [[-2.6, -3.2], [-2.6, 0.2], [-1.3, 2.4], [1.3, 2.4], [2.6, 0.2], [2.6, -2.2]], gaps: [3, 9, 15] },
]

export type Slot = { x: number; z: number; yaw: number }

/**
 * Chia đường của màn thành chỗ đứng của từng quân, cách đều LEVEL_SPACING. Đường cong Catmull-Rom đi qua các điểm;
 * mỗi quân quay theo hướng tiếp tuyến tại chỗ của nó.
 */
export function levelSlots(level: DominoLevel): Slot[] {
  const pts = level.path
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
  // Đi dọc đường, đặt một chỗ mỗi LEVEL_SPACING.
  const spots: [number, number][] = [dense[0]]
  let acc = 0
  for (let i = 1; i < dense.length; i++) {
    const [ax, az] = dense[i - 1]
    const [bx, bz] = dense[i]
    let seg = Math.hypot(bx - ax, bz - az)
    let from: [number, number] = [ax, az]
    while (acc + seg >= LEVEL_SPACING) {
      const need = LEVEL_SPACING - acc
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
    return { x, z, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }
  })
}
