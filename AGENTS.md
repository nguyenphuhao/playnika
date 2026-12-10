# AGENTS.md

Quy định cho agent (Claude Code, Codex…) khi làm việc trong repo này.

## Giao diện màn chơi: toàn màn hình, nút kiểu kính mờ (liquid glass)

Mọi trò đã làm theo kiểu này. Các trò dùng `.g-game` / `.flag-drive` bật `immersive: true` trong `src/games/registry.tsx` và dùng phần chung; các trò 3D (Quả địa cầu, Lắp gạch 3D… dùng three.js; Thời tiết vui dùng Babylon.js) tự làm theo kiểu riêng. Khi làm trò mới hoặc sửa giao diện một trò, theo quy định dưới đây.

- Vùng chơi phủ cả màn hình (không có khung bo góc, không chừa lề quanh vùng chơi).
- Mọi nút và thẻ nằm trong khung toàn màn hình đó, nổi lên trên vùng chơi: nút ←, chia sẻ, nhạc của `PlayScreen`; câu hỏi, mức chơi (`GameTop`); thanh sao; các thẻ phụ của trò (ví dụ thẻ 3 lá cờ, thẻ xem cờ của trò Quả địa cầu).
- Nút và thẻ dùng kiểu kính mờ: nền trong suốt nhẹ có lớp tối bên dưới để chữ trắng đọc được trên mọi nền, `backdrop-filter: blur() saturate()`, viền sáng mảnh, vệt sáng phía trên (inset shadow), chữ trắng có bóng nhẹ.
- Chỗ trống giữa các nút không chặn ngón tay: khung chứa nút để `pointer-events: none`, chỉ nút và thẻ bấm được mới `pointer-events: auto`.
- Chừa vùng an toàn của máy (`env(safe-area-inset-*)`) cho các nút sát mép.
- Phần dùng chung nằm ở `src/games/shared/glass.css` (biến kính mờ, lớp `.glass`, khung toàn màn hình, câu hỏi, mức chơi, sao, nút trả lời của `.g-game`). Trò mới dùng lại các lớp này thay vì chép lại.

## Design system Playnika (ngoài màn chơi)

Landing page (`/`, `src/landing/`), danh sách trò (`/play`, `HomeScreen`) và các phần giao diện ngoài màn chơi dùng design system "Trời xanh". Xem trước: `/#design-system`.

- Biến màu, chữ, khoảng cách, bo góc, bóng nằm ở `src/styles/tokens.css` (tiền tố `--pn-`). Dùng biến, không ghi thẳng mã màu.
- Lớp dùng chung: `.pn-btn` (+ `.pn-btn-primary` / `-secondary` / `-sun`, `.pn-btn-lg`), `.pn-chip`, `.pn-card`, `.pn-wordmark`. Logo: `src/components/Logo.tsx` (cùng hình với `public/logo.svg`).
- Màu Nắng (`--pn-sun`) và Lá (`--pn-leaf`) chỉ đi với chữ Đêm (`--pn-night`); chữ trắng chỉ đặt trên Trời (`--pn-sky`, `--pn-sky-dark`). Màu mới phải đạt tương phản 4,5:1.
- Font: Grandstander (tiêu đề), Be Vietnam Pro (thân chữ), tự lưu trong `public/fonts/` (chỉ bộ latin và vietnamese), không tải từ Google Fonts lúc chạy.
- Màn chơi vẫn theo mục kính mờ ở trên; màu ô từng trò lấy từ `color` trong `src/games/registry.tsx`.

## SEO và ảnh chia sẻ

- Lúc build, `vite.config.ts` tạo HTML riêng cho từng trang (tiêu đề, mô tả, Open Graph, Twitter, dữ liệu schema.org), `sitemap.xml` (kèm ảnh) và `robots.txt`. Nội dung lấy từ `src/seo/pages.ts`.
- Mỗi trò, mỗi truyện có ảnh chia sẻ 1200×630 riêng ở `public/og/games/<id>.png`, `public/og/stories/<id>.png`, vẽ bằng `src/seo/OgCard.tsx` (xem ở bản dev: `/#og=games/race`). Trang chủ và các trang khác dùng `public/og-image.png`.
- Thêm trò, truyện hoặc đổi tên, mô tả, biểu tượng thì chạy `npm run og-images` (hoặc `node scripts/og-images.mjs games/<id>`) rồi commit ảnh. Thiếu ảnh thì trang tự dùng ảnh chung.

## Làm trò hay cho bé: hình hoạt hình, ít chữ, điểm và kỷ lục, chuyển động sống động

Rút ra từ các trò được làm lại và chơi hay hơn (Đua thú vui, Bắn trứng, Xếp gạch rơi 3D, Cá lớn cá bé, Ném bóng rổ).

### Hình: kiểu hoạt hình dễ thương

- Nhân vật vẽ bằng code theo kiểu đồ chơi: đầu to, mắt to có chấm sáng, má hồng, miệng cười, khối tròn bo mềm, màu kẹo tươi. Mẫu: `src/games/race/racerModels.ts` (bạn thú, three.js), `src/games/eggs/EggScene.ts` (trứng có mặt cười, bạn chim, gà con; Babylon.js).
- Vẽ bằng code thì dùng chung hình và vật liệu (cache theo màu, như `mat()` / `geo()` trong `racerModels.ts`) và huỷ hết khi rời trò.
- Nhân vật hoạt hình thì cảnh cũng hoạt hình: trời chuyển màu, mây tròn, đồi màu phẳng. Không đặt nhân vật đồ chơi lên nền ảnh chụp thật, trông lệch nhau. Mô hình CC0 kiểu hoạt hình (Kenney, Quaternius) đi chung được, ví dụ xe Kenney Car Kit chở bạn thú vẽ bằng code.

### Cách chơi: ít chữ, cảnh rộng

- Bỏ thẻ chữ hướng dẫn: bé 5 tuổi chưa đọc được. Cần nhắc thì đọc bằng giọng, hoặc để bé tự hiểu qua cách chơi.
- Không cần thì không chia mức Dễ/Vừa/Khó và không dùng thanh sao. Thay vào đó, trò khó dần theo ván (ví dụ Bắn trứng: bắn hết lưới thì sang lưới khó hơn).
- Bỏ nút điều khiển khi bé có thể chạm thẳng vào vật: Xếp gạch rơi 3D cho chạm kéo viên gạch theo ngón tay, chạm nhanh để xoay, vuốt nhanh xuống để thả.
- Chừa chỗ cho vùng chơi: khung bảng, lưới gần đầy màn hình; thẻ kính mờ chỉ nằm ở mép.

### Điểm, kỷ lục, hết ván, phần thưởng

- Trò chơi mãi thì tính điểm. Hết ván thì hiện thẻ kết quả kính mờ: điểm, "Kỷ lục mới!" nếu phá kỷ lục (không thì hiện kỷ lục cũ), và nút Chơi lại. Mẫu: `src/games/blocks/BlocksGame.tsx` (`.bl-result`).
- Kỷ lục lưu trên máy bằng `loadValue` / `saveValue` (`src/lib/storage.ts`), khoá `record-<trò>` (`record-blocks`, `record-eggs`, `record-basketball`).
- Phần thưởng tích luỹ giữ bé quay lại chơi: Đua thú vui cho nhặt táo, dùng táo mua đồ trang trí (màu lông, mũ, kính, đồ gắn xe), mỗi bạn thú nhớ bộ đồ riêng (`src/games/race/shop.ts`).

### Chuyển động: vật nào cũng phản ứng

- Nhân vật luôn chuyển động nhẹ: bánh xe quay, bạn thú gật gù; cá lắc thân, nhấp nhô, vẫy đuôi nhanh hay chậm theo tốc độ bơi.
- Mỗi việc bé làm có phản hồi rõ: qua cổng đúng thì bạn thú nhảy cẫng, đâm khúc gỗ thì xe xoay một vòng, trứng vỡ đôi thì gà con bay ra. Cá ăn mồi thì há miệng, cá bị ăn bay theo đường cong vào miệng rồi nhỏ dần (`src/games/fish/FishScene.ts`).
- Mô hình cần cử động mà không có sẵn (ví dụ hàm cá) thì sửa mô hình CC0 cho có xương cử động được, như `public/assets/sea/clownfish-jaw.glb`, và ghi vào `LICENSE.txt`.

## Màn hình tải: thanh tiến độ, tên bước, không đứng mãi

Trò phải tải nặng (cảnh 3D, file wasm, ảnh lớn) có màn hình tải, không để bé nhìn màn hình trống. Mẫu: trò bowling (`src/games/bowling/BowlingGame.tsx`, lớp `.bw-loading` trong `bowling.css`, đếm byte tải trong `havokWasm.ts`).

- Thẻ kính mờ (lớp `.glass`) ở giữa màn hình: biểu tượng của trò chuyển động nhẹ, tiêu đề, thanh tiến độ, dòng ghi bước đang làm kèm phần trăm (bước tải file thì kèm số MB, ví dụ "Đang tải trò · 1,3/2,1 MB · 50%").
- Chia bước theo việc thật, ví dụ: tải code và file, khởi động engine hoặc vật lý, dựng cảnh (ảnh, shader). Tiến độ lấy từ số byte thật khi đếm được (đọc `fetch` theo luồng); bước không đo được thì nhích dần theo thời gian.
- Lúc đang tải, ẩn câu nhắc, bảng điểm, thanh sao; chỉ hiện khi trò sẵn sàng.
- Không đứng mãi: tiến độ đứng yên quá khoảng 20 giây thì huỷ lượt tải đang treo, tự thử lại một lần, vẫn kẹt thì báo lỗi kèm nút "Thử lại" và tên bước bị kẹt. Lỗi khi dựng cảnh cũng báo như vậy, kèm chi tiết lỗi bằng chữ nhỏ để người lớn báo lại.
- Lời kể, câu hỏi đọc to và đồng hồ tự sang bước phải chờ cảnh tải xong, để lời khớp với hình. Mẫu: bước mặt đất của Trái Đất ra đời (`groundReady` trong `src/games/earth/EarthGame.tsx`).
- Sau mỗi lần đẩy bản mới, tệp code cũ (tên có mã băm) bị xoá. Trang đang mở từ trước sẽ lỗi "Failed to fetch dynamically imported module". `src/main.tsx` đã bắt sự kiện `vite:preloadError` và tải lại trang một lần (lần trước cách chưa tới 30 giây thì thôi). Trò tự `import()` cảnh thì làm như Bắn trứng (`isChunkError` trong `src/games/eggs/EggGame.tsx`): gặp lỗi này thì tải lại trang, không thử import lại, vì trình duyệt đã nhớ lượt tải hỏng.

## Cảnh 3D: engine, mô hình và ảnh chất liệu

Đừng ghép nhân vật, xe, nhà từ hình khối (hộp, trụ, cầu) đơn giản: kết quả trông như hình ghép. Có hai cách làm đẹp: vẽ bằng code theo đúng kiểu hoạt hình dễ thương (xem mục "Làm trò hay cho bé" ở trên), hoặc dùng mô hình 3D và ảnh chất liệu miễn phí (CC0) dưới đây.

### Vì sao cảnh trông chân thực

Độ chân thực phụ thuộc chủ yếu vào nguồn ảnh và mô hình, không phải engine. Babylon, PlayCanvas, three.js/R3F đều làm được nếu có cùng tài nguyên. Ví dụ: demo PlayCanvas dùng lại ảnh trời và ảnh cỏ của demo Babylon nên hai phần đó trông giống nhau.

- **Ánh sáng từ ảnh trời HDR (IBL)**: ảnh 360° bầu trời thật (`.hdr`, giữ độ sáng thật của mặt trời, mây) làm nguồn sáng và phản chiếu cho cả cảnh. Đây là phần đóng góp nhiều nhất.
- **Nền trời**: cùng bầu trời đó, bản ảnh thường (`.jpg`), hoặc dựng nền từ chính ảnh `.hdr`.
- **Chất liệu PBR từ ảnh chụp thật**: mỗi bề mặt có ảnh màu, ảnh pháp tuyến (độ gồ ghề) và ảnh `arm` (che sáng, độ nhám, kim loại).
- **Mô hình 3D thật**, không ghép từ hình khối. Phong cách của mô hình quyết định cảnh trông thật hay hoạt hình: Poly Haven cho cảnh thật, Kenney cho cảnh hoạt hình.
- **Phần do engine làm, không cần ảnh**: bóng đổ mềm, chỉnh màu kiểu phim (ACES), sương xa, chút loá sáng (bloom).
- Ảnh và mô hình của các demo được tải về rồi đặt sẵn trong `public/assets/demo-*/`, không tải từ mạng lúc chơi. Người dùng không phải tự tải; agent tải theo mục "Nguồn tài nguyên" bên dưới.

### Ba màn demo so sánh engine

Không có trong danh sách trò, chỉ tải khi mở link (cả trên bản build):

- `/#demo-r3f`: React Three Fiber, hành tinh nhỏ và nhân vật ghép hình khối (`src/demos/r3f/`). Nhẹ nhất (khoảng 59 kB gzip, chưa tính three.js).
- `/#demo-babylon`: Babylon.js và vật lý Havok, khu vườn ném bóng đổ tháp gỗ (`src/demos/babylon/`). Khoảng 343 kB gzip code, 669 kB gzip wasm Havok, cộng 2,6 MB ảnh.
- `/#demo-playcanvas`: PlayCanvas (chỉ engine), thị trấn Kenney lái xe đụng thùng (`src/demos/playcanvas/`). Khoảng 538 kB gzip code, cộng khoảng 2,1 MB mô hình và dùng chung ảnh trời, cỏ của demo Babylon.

### Nguồn tài nguyên

- **Poly Haven** (https://polyhaven.com, CC0): ảnh trời HDR, ảnh chất liệu (cỏ, gỗ, đường…), một số mô hình đồ vật (thùng, rào, đèn đường; không có xe chạy được, không có nhà).
  - Danh sách và link tải qua API: `https://api.polyhaven.com/assets?t=textures|hdris|models&c=<nhóm>` và `https://api.polyhaven.com/files/<id>`.
  - Ảnh chất liệu lấy bản 1k, gồm `Diffuse`, `nor_gl` (pháp tuyến), `arm` (che sáng, độ nhám, kim loại). Nên thu nhỏ và nén lại bằng Python PIL trước khi đưa vào `public/`.
  - Mô hình bản 1k vẫn nặng (vài MB đến hàng chục MB), cân nhắc trước khi dùng.
- **Kenney** (https://kenney.nl, CC0): mô hình phong cách hoạt hình bóng bẩy, nhẹ: Car Kit, City Kit (Roads, Suburban), Nature Kit…
  - Tải từ phiên cloud: gửi kèm User-Agent trình duyệt. `GET https://kenney.nl/download-link/<hex của "assets/<tên-bộ>">` trả JSON có `url` tới file zip (đây là luồng "Continue without donating" của trang).
  - File `.glb` đọc ảnh `Textures/colormap.png` theo đường dẫn tương đối, nên phải chép cả thư mục `Textures/`.
  - City Kit: 1 ô = 1 đơn vị, phóng lên khoảng 5 lần cho vừa xe. Car Kit đúng tỉ lệ thật (xe dài khoảng 2,5 m), đầu xe hướng +z, bánh xe là các nút `wheel-front-left`…
- **Poly Pizza**: bị Cloudflare chặn từ phiên cloud. Không tìm cách vượt chặn; nếu cần mô hình ở đây thì nhờ người dùng tự tải về rồi gửi lên.
- Mỗi thư mục tài nguyên có `LICENSE.txt` ghi nguồn từng file. Làm tương tự khi thêm tài nguyên mới.

### Lưu ý khi viết code

- Babylon.js: import từng file (`@babylonjs/core/...`) cho nhẹ, nhưng phải import thêm các file có side effect, nếu không sẽ lỗi lúc chạy: `Physics/joinedPhysicsEngineComponent`, `Culling/ray`, `Materials/standardMaterial`, `Lights/Shadows/shadowGeneratorSceneComponent`. File wasm Havok lấy bằng `import url from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url'`.
- PlayCanvas: ammo.js (vật lý của PlayCanvas) không có bản dùng được trên npm, nên demo tự viết vật lý đơn giản. Ánh sáng trời: `EnvLighting.generateSkyboxCubemap` và `EnvLighting.generateAtlas` từ ảnh `.hdr`.
- Môi trường cloud đặt `NODE_ENV=production`, nên `npm install` bỏ qua devDependencies (mất `vite`, `@types/node`…). Dùng `npm install --include=dev`.
- iPad, iPhone (Babylon.js), rút ra khi sửa trò bowling:
  - Không dùng `DefaultRenderingPipeline` chế độ HDR (tham số thứ hai `true`): nó tạo nhiều ảnh toàn màn hình rất tốn bộ nhớ đồ hoạ. Máy mất WebGL thì bộ làm mờ (bloom) của nó đọc thông số WebGL rỗng và lỗi `e.toFixed`. Màu kiểu phim (ACES) đặt ở `scene.imageProcessingConfiguration` vẫn chạy trong shader vật liệu, không cần pipeline; khử răng cưa dùng sẵn của canvas (`new Engine(canvas, true, …)`).
  - Ánh sáng trời dùng file `.env` lọc sẵn (`CubeTexture.CreateFromPrefilteredData`), không dùng `HDRCubeTexture` có lọc lúc tải: máy phải lọc ảnh số thực, lọc không xong thì mọi vật liệu PBR không bao giờ sẵn sàng và cảnh chỉ còn màu nền. Tạo `.env` một lần trên máy tính: mở trang Babylon trong Playwright, nạp `.hdr` bằng `HDRCubeTexture`, gọi `CreateEnvTextureAsync` (`Misc/environmentTextureTools`) rồi ghi file; cube 128, ảnh PNG khoảng 230 kB (bản WebP nhẹ hơn nhưng iOS cũ không đọc được).
  - Không coi việc mất WebGL (`engine.onContextLostObservable`) là lỗi hỏng: Babylon tự dựng lại khi trình duyệt trả WebGL, và iPad hay tạm lấy lại khi thiếu bộ nhớ.
- Kiểm tra cảnh 3D bằng Playwright với Chromium chạy WebGL phần mềm: `chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })`. Cách này chậm, không đo được độ mượt thật.
