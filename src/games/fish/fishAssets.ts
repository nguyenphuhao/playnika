// Tải trước tài nguyên của trò Cá lớn cá bé (cá hề của bé, 2 dáng cá khác, 4 cá lạ siêu to, 3 hòn đá, ảnh cát, ánh sáng trời) song song với code
// Babylon.js, đếm số byte để màn hình tải hiện thanh tiến độ và số MB. Mỗi file giữ dưới dạng blob URL, cảnh 3D đọc
// thẳng từ đó (không tải lại). Huỷ được khi tải treo để lần thử lại tải từ đầu. File nhỏ, không import Babylon.js.

const BASE = import.meta.env.BASE_URL

/** Cỡ file (byte), dùng khi máy chủ gửi file nén nên không biết trước cỡ thật. */
const SIZES: Record<string, number> = {
  'assets/sea/fish-tall.glb': 185_524,
  'assets/sea/fish-plump.glb': 171_684,
  'assets/sea/clownfish.glb': 401_436,
  'assets/sea/shark.glb': 392_040,
  'assets/sea/hammer.glb': 361_784,
  'assets/sea/orca.glb': 383_628,
  'assets/sea/whale.glb': 373_992,
  'assets/quaternius/rock1.glb': 3_956,
  'assets/quaternius/rock2.glb': 3_956,
  'assets/quaternius/rock3.glb': 3_520,
  'assets/sea/sand-color.jpg': 58_576,
  'assets/sea/sand-normal.jpg': 62_140,
  'assets/sea/sand-arm.jpg': 23_405,
  'assets/weather/sky-light.env': 173_249,
}

export const FISH_FILES = Object.keys(SIZES)

export type FishPreload = {
  /** Đường dẫn (như trong FISH_FILES) → blob URL đã tải. */
  urls: Map<string, string>
}

let controller: AbortController | null = null
let loaded = 0
let total = 1

/** Số byte đã tải và tổng số byte của lượt tải đang chạy. */
export function fishProgress() {
  return { loaded: Math.min(loaded, total), total }
}

async function one(path: string, signal: AbortSignal): Promise<string> {
  const r = await fetch(`${BASE}${path}`, { signal })
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
  let blob: Blob
  if (!r.body) {
    blob = await r.blob()
    loaded += SIZES[path] ?? blob.size
  } else {
    const reader = r.body.getReader()
    const chunks: Uint8Array<ArrayBuffer>[] = []
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      loaded += value.length
    }
    blob = new Blob(chunks, { type: r.headers.get('content-type') ?? '' })
  }
  return URL.createObjectURL(blob)
}

/** Tải mọi file của trò. Lượt tải trước (nếu còn) bị huỷ. */
export async function preloadFish(): Promise<FishPreload> {
  abortFishPreload()
  const ctrl = new AbortController()
  controller = ctrl
  loaded = 0
  total = FISH_FILES.reduce((s, f) => s + SIZES[f], 0)
  const urls = new Map<string, string>()
  try {
    await Promise.all(
      FISH_FILES.map(async (f) => {
        urls.set(f, await one(f, ctrl.signal))
      }),
    )
  } catch (e) {
    for (const u of urls.values()) URL.revokeObjectURL(u)
    throw e
  } finally {
    if (controller === ctrl) controller = null
  }
  loaded = total
  return { urls }
}

/** Huỷ lượt tải đang chạy (mạng treo). */
export function abortFishPreload() {
  controller?.abort()
  controller = null
}

/** Trả lại bộ nhớ của các blob URL khi rời trò. */
export function releaseFishPreload(p: FishPreload | null) {
  if (!p) return
  for (const u of p.urls.values()) URL.revokeObjectURL(u)
  p.urls.clear()
}
