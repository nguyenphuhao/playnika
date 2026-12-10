// Tạo ảnh chia sẻ (Open Graph, 1200×630) cho từng trò và truyện: public/og/games/<id>.png, public/og/stories/<id>.png.
// Chạy lại khi thêm trò, truyện hoặc đổi tên, mô tả, biểu tượng: npm run og-images
// Cần Playwright và Chromium (có sẵn trong phiên cloud). Mở server dev của Vite, chụp trang /#og=<đường dẫn>
// (src/seo/OgCard.tsx), rồi nén PNG bằng bảng màu 256 màu nếu có Python PIL.
// Chỉ chụp một vài trang: node scripts/og-images.mjs games/race stories/henry-car

import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer, runnerImport } from 'vite'

// Trang /#og= chỉ có ở bản dev; môi trường cloud đặt NODE_ENV=production làm import.meta.env.DEV thành false.
process.env.NODE_ENV = 'development'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const { module: seo } = await runnerImport('/src/seo/pages.ts', { root, configFile: false, logLevel: 'error' })
const all = seo
  .allPages()
  .filter((p) => p && (p.kind === 'game' || p.kind === 'story'))
  .map((p) => seo.pagePath(p).slice(1))
const paths = process.argv.length > 2 ? process.argv.slice(2) : all

const server = await createServer({ root, logLevel: 'error', server: { port: 5199, strictPort: false } })
await server.listen()
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })

try {
  for (const path of paths) {
    // Thêm query: chỉ đổi phần # thì trình duyệt không tải lại trang.
    await page.goto(`${base}?og=${encodeURIComponent(path)}#og=${path}`)
    await page.waitForSelector('.og[data-ready="true"]', { timeout: 30_000 })
    await page.evaluate(() => document.fonts.ready)
    const file = join(root, 'public', 'og', `${path}.png`)
    await mkdir(dirname(file), { recursive: true })
    await page.screenshot({ path: file, clip: { x: 0, y: 0, width: 1200, height: 630 } })
    try {
      execFileSync('python3', ['-I', '-c', 'import sys; from PIL import Image; im = Image.open(sys.argv[1]).convert("RGB"); im.quantize(256, method=2, dither=0).save(sys.argv[1], optimize=True)', file])
    } catch {
      // Không có PIL: giữ ảnh PNG gốc.
    }
    console.log('✓', `public/og/${path}.png`)
  }
} finally {
  await browser.close()
  await server.close()
}
