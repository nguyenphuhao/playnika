// Trò "Khối số vui": dữ liệu màn chơi, luật vượt chướng ngại và thông số chạy nhảy (không phụ thuộc three.js).
//
// Thế giới là một dải ô nhìn ngang. Đơn vị là một ô = một viên khối. Mỗi cột x (ô [x, x + 1]) có mặt đất cao
// `ground[x]` ô, hoặc là hố (null). Bạn khối là một cột n viên (rộng 1 ô, cao n ô), tự chạy sang phải.
//
// Luật (theo kịch bản đã chốt):
// - Bậc cao h ô ở phía trước: bạn khối dừng lại; bé chạm bạn khối thì bám lên được nếu n ≥ h, chưa đủ cao thì lắc đầu.
// - Hố rộng w ô ở phía trước: bạn khối dừng ở mép; bé chạm bạn khối thì ngả người làm cầu nếu n ≥ w (thân dài n ô nằm
//   vắt qua hố), rồi từng viên nhảy sang bờ bên kia xếp lại thành cột. Chưa đủ dài thì lắc đầu.
// - Chạm chỗ khác trên màn hình: nhảy (để nhặt sao trên cao, nhảy qua bậc thấp).
// - Rơi xuống hố (nhảy hụt) thì hiện lại ở chỗ an toàn gần nhất, không mất mạng.
// - Cuối màn có một viên Một bị nhốt trong bong bóng: chạy tới là cứu, viên Một ghép vào, bạn khối thành n + 1.
//
// Bé bắt đầu màn k (từ 1) với n = k viên; cứu xong thành k + 1. Bản đầu có màn 1 đến 3; các màn sau (hầm thấp,
// cổng hình bóng, biến hình) làm sau.

export const RUN_SPEED = 2.6 // ô mỗi giây
export const GRAVITY = 26 // ô mỗi giây bình phương
export const JUMP_SPEED = 8.4 // nhảy cao khoảng 1,35 ô

export type Level = {
  /** Số thứ tự màn, từ 1. Bé bắt đầu với chừng ấy viên. */
  id: number
  /** Độ cao mặt đất từng cột; null là hố. */
  ground: (number | null)[]
  /** Ngôi sao: tâm ở (x, y) tính bằng ô. */
  stars: [number, number][]
  /** Cột có bong bóng nhốt viên Một (cuối màn). */
  rescueX: number
}

/** Vẽ màn bằng chuỗi cho dễ đọc: mỗi ký tự một cột, chữ số là độ cao mặt đất, '_' là hố. */
function strip(s: string): (number | null)[] {
  return [...s].map((c) => (c === '_' ? null : Number(c)))
}

/** Ngôi sao: phía trên mặt đất của cột x, cao thêm `up` ô (tâm sao). */
function starsOver(ground: (number | null)[], cols: [number, number][]): [number, number][] {
  return cols.map(([x, up]) => [x + 0.5, (ground[x] ?? ground[x - 1] ?? 1) + up])
}

function level(id: number, map: string, stars: [number, number][]): Level {
  const ground = strip(map)
  return { id, ground, stars: starsOver(ground, stars), rescueX: ground.length - 4 }
}

// Màn 1 (Một): chạy, nhảy nhặt sao, bám lên bậc 1 ô, bước xuống. Chưa có hố.
// Màn 2 (Hai): hố 1 và 2 ô (làm cầu), bậc 1 và 2 ô.
// Màn 3 (Ba): bậc tới 3 ô, hố tới 3 ô.
export const LEVELS: Level[] = [
  level(1, '1111111111222222111111222223333332222211111111111111', [
    [5, 0.6],
    [8, 1.6],
    [13, 0.6],
    [17, 1.6],
    [24, 0.6],
    [29, 1.6],
    [34, 0.6],
    [40, 1.6],
    [45, 0.6],
  ]),
  level(2, '1111111111_111111222222__2222221111113333331__111111111111', [
    [6, 1.6],
    [10, 1.2],
    [14, 0.6],
    [19, 1.6],
    [23, 1.2],
    [28, 0.6],
    [33, 1.6],
    [38, 2.6],
    [44, 1.2],
    [49, 0.6],
  ]),
  level(3, '1111111144444441111___1111114444444___44444411__1111111111111', [
    [5, 1.6],
    [10, 0.6],
    [13, 3.6],
    [20, 1.2],
    [25, 0.6],
    [30, 1.6],
    [35, 1.2],
    [40, 0.6],
    [46, 1.2],
    [52, 1.6],
    [57, 0.6],
  ]),
]

/** Số màn trong kịch bản (cứu đủ thì thành Mười). Màn chưa làm thì khoá trên bản đồ. */
export const TOTAL_LEVELS = 9

/** Mặt đất cao nhất dưới khoảng [x0, x1) (hố tính là -∞). */
export function supportUnder(ground: (number | null)[], x0: number, x1: number): number {
  let top = -Infinity
  for (let c = Math.floor(x0 + 1e-6); c < Math.ceil(x1 - 1e-6); c++) {
    const g = c < 0 ? ground[0] : c >= ground.length ? ground[ground.length - 1] : ground[c]
    if (g != null && g > top) top = g
  }
  return top
}

export type Obstacle =
  | { kind: 'step'; col: number; height: number }
  | { kind: 'gap'; col: number; width: number; far: number }

/**
 * Chướng ngại ngay trước mặt bạn khối đang đứng trên mặt đất cao `y`, mép trước ở cột `front`
 * (cột đầu tiên phía trước). Không có gì chắn thì null.
 */
export function obstacleAt(ground: (number | null)[], front: number, y: number): Obstacle | null {
  if (front >= ground.length) return null
  const g = ground[front]
  if (g == null) {
    let w = 0
    while (front + w < ground.length && ground[front + w] == null) w++
    const far = ground[front + w] ?? y
    return { kind: 'gap', col: front, width: w, far }
  }
  if (g > y + 1e-3) return { kind: 'step', col: front, height: Math.round(g - y) }
  return null
}

/** Bạn khối n viên có vượt được chướng ngại không (bé học: đủ cao, đủ dài). */
export function canPass(n: number, o: Obstacle): boolean {
  return o.kind === 'step' ? n >= o.height : n >= o.width
}
