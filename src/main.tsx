import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Design system Playnika (màu, chữ, nút…), trước mọi CSS khác.
import './styles/tokens.css'
import './index.css'
// Kính mờ dùng chung và khung màn chơi toàn màn hình (xem AGENTS.md).
import './games/shared/glass.css'
import App from './App.tsx'
// Sau App để bố cục máy tính đè lên CSS của từng trò.
import './desktop.css'

// Vừa đẩy bản mới thì tệp code cũ (tên có mã băm) bị xoá: trang đang mở từ trước vẫn đòi tệp cũ nên mở trò bị lỗi
// "Failed to fetch dynamically imported module". Khi đó tải lại trang một lần để lấy bản mới nhất. Lần tải lại
// trước mới cách đây chưa tới 30 giây thì thôi (mạng hỏng thật), để trò tự báo lỗi kèm nút "Thử lại".
const RELOAD_KEY = 'klg:chunk-reload-at'
window.addEventListener('vite:preloadError', (e) => {
  const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0)
  if (Date.now() - last < 30_000) return
  sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  e.preventDefault()
  location.reload()
})

const root = createRoot(document.getElementById('root')!)
const preview = import.meta.env.DEV ? /^#art=(\w+)/.exec(location.hash) : null

if (location.hash === '#demo-r3f') {
  // /#demo-r3f: màn demo React Three Fiber (có cả trên bản build để thử trên máy thật; không có trong danh sách trò).
  import('./demos/r3f/R3fDemo').then(({ R3fDemo }) => root.render(<R3fDemo />))
} else if (location.hash === '#demo-babylon') {
  // /#demo-babylon: màn demo Babylon.js (khu vườn, vật lý Havok); cũng có trên bản build, không có trong danh sách trò.
  import('./demos/babylon/BabylonDemo').then(({ BabylonDemo }) => root.render(<BabylonDemo />))
} else if (location.hash === '#demo-playcanvas') {
  // /#demo-playcanvas: màn demo PlayCanvas (thị trấn đồ chơi, lái xe); cũng có trên bản build, không có trong danh sách trò.
  import('./demos/playcanvas/PlayCanvasDemo').then(({ PlayCanvasDemo }) => root.render(<PlayCanvasDemo />))
} else if (location.hash === '#design-system') {
  // /#design-system: xem trước design system (màu, chữ, nút, thẻ); cũng có trên bản build, không có link từ app.
  import('./styles/DesignSystemPreview').then(({ DesignSystemPreview }) => root.render(<DesignSystemPreview />))
} else if (import.meta.env.DEV && location.hash === '#glyphs') {
  // Bản dev: /#glyphs xem trước nét viết của mọi chữ và số.
  import('./games/writing/GlyphPreview').then(({ GlyphPreview }) => root.render(<GlyphPreview />))
} else if (import.meta.env.DEV && location.hash.startsWith('#og=')) {
  // Bản dev: /#og=games/<id> hoặc /#og=stories/<id> hiện ảnh chia sẻ 1200×630 (scripts/og-images.mjs chụp lại).
  const path = location.hash.slice(4)
  import('./seo/OgCard').then(({ OgCard }) => root.render(<OgCard path={path} />))
} else if (import.meta.env.DEV && location.hash.startsWith('#noel=')) {
  // Bản dev: /#noel=<cảnh> xem khung hình tĩnh nhân vật, bối cảnh truyện Ông già Noel.
  const shot = location.hash.slice(6)
  import('./stories/noel/NoelPreview').then(({ NoelPreview }) => root.render(<NoelPreview shot={shot} />))
} else if (import.meta.env.DEV && preview) {
  // Bản dev: /#art=<storyId> mở trang xem trước hình vẽ của truyện.
  import('./stories/ArtPreview').then(({ ArtPreview }) => root.render(<ArtPreview id={preview[1]} />))
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
