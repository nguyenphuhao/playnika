// Đường link và nội dung SEO cho từng trang (trang chủ, mỗi trò chơi, mỗi truyện).
// Dùng ở cả app (đổi URL, tiêu đề, nút chia sẻ) lẫn lúc build (vite.config.ts tạo sẵn
// file HTML cho từng trang để Google, Facebook, Zalo đọc được tiêu đề và mô tả).
// File này không được import component hay CSS, vì vite.config.ts cũng đọc nó.

import type { GameId } from '../games/registry'
import { strings, type Lang } from '../i18n/strings'
import { BOOKS } from '../stories/books'
import { STORY_DATA } from '../stories/data'
import { FILMS } from '../stories/films'

/** Tên miền chính thức. */
export const SITE_URL = 'https://playnika.com'

/** Tên thương hiệu. */
export const BRAND = 'Playnika'

/** Tên đầy đủ: thương hiệu + phần mô tả theo ngôn ngữ (giữ từ khoá tìm kiếm). */
export const SITE_NAMES: Record<Lang, string> = {
  vi: 'Playnika · Bé học vui',
  en: 'Playnika · Little Learners',
}

export const SITE_NAME = SITE_NAMES.vi

export const SITE_DESCRIPTION = 'Game học tập và truyện tương tác miễn phí cho bé 2–5 tuổi, tiếng Việt và tiếng Anh.'

/** Ảnh hiện khi dán link lên mạng xã hội (1200×630). */
export const OG_IMAGE = '/og-image.png'

/** Mô tả ngắn từng trò (theo bảng trò chơi trong README). */
const GAME_DESCRIPTIONS: Record<GameId, Record<Lang, string>> = {
  flags: {
    vi: 'Bé lái xe theo đường tới đúng lá cờ, làm quen cờ của 100 nước.',
    en: 'Drive the car to the right flag and learn the flags of 100 countries.',
  },
  builder: {
    vi: 'Bé ghép các mảnh vào khung để hoàn thành quốc kỳ, như tranh xếp hình.',
    en: 'Put the pieces together to build a country flag, like a jigsaw puzzle.',
  },
  counting: {
    vi: 'Bé chạm từng quả táo để đếm, rồi chọn đúng số.',
    en: 'Tap each apple to count, then pick the right number.',
  },
  colors: {
    vi: 'Bé chạm vào quả bóng đúng màu để học tên các màu.',
    en: 'Tap the balloon with the right color and learn color names.',
  },
  shapes: {
    vi: 'Bé kéo hình tròn, vuông, tam giác, ngôi sao vào đúng chỗ.',
    en: 'Drag circles, squares, triangles and stars to their places.',
  },
  earth: {
    vi: 'Hoạt hình 3D kể chuyện Trái Đất ra đời: từ bụi vũ trụ, quả cầu lửa, Mặt Trăng, biển, sự sống đầu tiên, khủng long tới ngày nay. Bé xoay Trái Đất, xem bên trong và từng thời kỳ.',
    en: 'A 3D animated story of how Earth began: from space dust, a ball of fire, the Moon, oceans, first life and dinosaurs to today. Spin Earth, look inside and explore each era.',
  },
  weather: {
    vi: 'Bé bật nắng, đổi nóng lạnh, thổi gió để xem nước bốc hơi, mây hình thành, mưa, tuyết, cầu vồng và sấm chớp trong cảnh 3D.',
    en: 'Turn on the sun, make it cold or windy, and watch vapor rise, clouds form, rain, snow, rainbows and lightning in 3D.',
  },
  space: {
    vi: 'Bé lái phi thuyền ngoài vũ trụ qua 5 màn 3D: bắn vỡ thiên thạch, nhặt vật phẩm để đổi đạn (ba tia, cầu lửa, tia sét, đạn chùm) và bắn hạ trùm cuối mỗi màn.',
    en: 'Fly a spaceship through 5 stages in 3D: blast space rocks, grab power-ups that change your shots (triple, fireball, lightning, spread) and beat the boss of each stage.',
  },
  race: {
    vi: 'Bé chọn một bạn thú dễ thương, mỗi bạn một chiếc xe, rồi đua xe 3D với ba bạn khác: đổi làn, nhảy qua khúc gỗ, nhặt táo, chạy qua cổng có màu hoặc số đúng để tăng tốc. Năm màn: đường bằng, rừng, vượt suối, biển và bầu trời.',
    en: 'Pick a cute animal friend, each with its own car, and race three others in 3D: switch lanes, hop over logs, grab apples and drive through the gate with the right color or number for a speed boost. Five worlds: road, forest, streams, sea and sky.',
  },
  eggs: {
    vi: 'Bé ngắm và bắn trứng màu trong cảnh 3D: ba quả cùng màu trở lên thì vỡ, gà con bay ra. Ghi điểm và phá kỷ lục của mình.',
    en: 'Aim and shoot colored eggs in 3D: match three or more of the same color to crack them and free the chicks. Score points and beat your record.',
  },
  fish: {
    vi: 'Bé lái cá bơi dưới biển 3D, ăn cá mang số nhỏ hơn hoặc bằng số của mình để lớn dần, tránh cá số lớn hơn kẻo bị ăn: vừa chơi vừa tập so sánh số qua 5 màn.',
    en: 'Steer a fish through a 3D sea and eat fish with numbers smaller than or equal to yours to grow, and dodge bigger numbers or get eaten: practice comparing numbers over 5 stages.',
  },
  basketball: {
    vi: 'Bé kéo như ná thun để ném bóng vào rổ trên sân bóng rổ 3D ngoài vườn, ném được bao nhiêu quả trong 90 giây và phá kỷ lục của mình.',
    en: 'Pull back like a slingshot to shoot hoops on a 3D garden court: score as many baskets as you can in 90 seconds and beat your record.',
  },
  bowling: {
    vi: 'Bé vuốt để lăn bóng bowling trên đường lăn 3D ngoài vườn, đổ 10 ki trắng sọc đỏ và nghe đếm số ki đổ.',
    en: 'Swipe to roll a bowling ball down a 3D garden lane, knock over 10 pins and hear how many fell.',
  },
  buddies: {
    vi: 'Bé là bạn khối số nhỏ chạy qua đồi cỏ 3D, cứu các viên khối bị nhốt trong bong bóng và ghép lại để lớn dần từ Một tới Mười: chạm để nhảy, chạm bạn khối để bám lên bậc hay nằm làm cầu qua hố, học đếm và so sánh độ dài.',
    en: 'Play a little number block running across 3D hills: rescue the blocks trapped in bubbles and join them to grow from One to Ten. Tap to jump, tap your buddy to climb steps or lie down as a bridge, and learn counting and comparing lengths.',
  },
  domino: {
    vi: 'Bé xếp domino mặt cười trên thảm cỏ 3D: qua 10 màn với cầu thang, ngã ba, bóng lăn, domino khổng lồ, bập bênh, lấp chỗ trống rồi chạm cho cả dãy đổ tới chuông; hoặc tự vẽ đường domino bằng ngón tay.',
    en: 'Line up smiling dominoes on a 3D grass mat: 10 levels with stairs, forks, rolling balls, giant dominoes and a seesaw; fill the gaps and tap to topple the line to the bell, or draw your own domino path with your finger.',
  },

  blocks: {
    vi: 'Bé xếp bảy viên gạch hình chữ I, O, T, S, Z, J, L đang rơi trên bảng 3D: chạm vào viên gạch rồi kéo sang trái phải, chạm nhanh để xoay, vuốt xuống để thả, xếp đầy hàng ngang để hàng biến mất, phá kỷ lục của mình.',
    en: 'Stack the seven falling I, O, T, S, Z, J and L blocks on a 3D board: touch a block and drag it, tap to turn, swipe down to drop, fill rows to clear them and beat your record.',
  },
  bricks: {
    vi: 'Bé lắp gạch có núm trên bàn nền 3D như chơi gạch thật: chọn gạch, chọn màu, xếp chồng, xoay xem và lưu ảnh công trình.',
    en: 'Build with studded bricks on a 3D baseplate like real toy bricks: pick bricks and colors, stack them, look around and save a picture.',
  },
  adding: {
    vi: 'Bé đếm táo trên hai đĩa rồi chọn kết quả, làm quen phép cộng trong phạm vi 10.',
    en: 'Count the apples on two plates and pick the answer to learn adding up to 10.',
  },
  fingers: {
    vi: 'Bé đếm ngón tay đang giơ trên hai bàn tay rồi chọn kết quả, làm quen phép cộng bằng ngón tay trong phạm vi 10.',
    en: 'Count the raised fingers on two hands and pick the answer to learn adding on your fingers up to 10.',
  },
  compare: {
    vi: 'Bé chọn giỏ có nhiều hơn hoặc ít hơn.',
    en: 'Pick the basket with more, or with fewer.',
  },
  tracing: {
    vi: 'Bé đưa ngón tay theo đường chấm, tập các nét thẳng, cong trước khi viết.',
    en: 'Follow the dotted path with a finger to practise straight and curved lines.',
  },
  letters: {
    vi: 'Bé xem cách viết từng nét rồi tô theo chữ cái, theo mẫu chữ lớp 1.',
    en: 'Watch each stroke, then trace the letters with a finger.',
  },
  numbers: {
    vi: 'Bé xem cách viết từng nét rồi tô theo các số từ 0 đến 9.',
    en: 'Watch each stroke, then trace the numbers 0 to 9.',
  },
  globe: {
    vi: 'Bé xoay quả địa cầu 3D để tìm lá cờ đúng, hoặc chạm vào đúng nước, làm quen 195 nước trên thế giới.',
    en: 'Spin the 3D globe to find the right flag, or tap the right country, and meet 195 countries of the world.',
  },
  forest: {
    vi: 'Bé lái xe vào rừng, viết chữ để nhận chữ từ các bạn thú, rồi xếp chữ thành từ.',
    en: 'Drive into the forest, write letters for the animal friends, then build the word.',
  },
  jigsaw: {
    vi: 'Bé kéo các mảnh ghép có tai và hõm vào khung, ghép thành bức tranh đồi cỏ có bạn thú: 4, 6 hoặc 12 mảnh.',
    en: 'Drag jigsaw pieces into the frame to finish a picture of friendly animals in the meadow: 4, 6 or 12 pieces.',
  },
  memory: {
    vi: 'Bé lật thẻ tìm hai con vật giống nhau, nghe tên con vật bằng tiếng Việt và tiếng Anh.',
    en: 'Flip the cards to find matching animal pairs and hear each animal name.',
  },
}

/** Mọi trò chơi (Record<GameId> bắt buộc khai báo đủ mô tả cho trò mới). */
export const GAME_IDS = Object.keys(GAME_DESCRIPTIONS) as GameId[]

const PLAY_DESCRIPTION: Record<Lang, string> = {
  vi: 'Tất cả trò chơi của Playnika: đếm số, màu sắc, hình khối, tập viết, cờ các nước, khám phá Trái Đất và nhiều trò 3D.',
  en: 'All Playnika games: counting, colors, shapes, writing, world flags, exploring Earth and more 3D games.',
}

const SUFFIX: Record<Lang, string> = {
  vi: 'Miễn phí cho bé 2–5 tuổi, có giọng đọc tiếng Việt và tiếng Anh.',
  en: 'Free for kids aged 2–5, with Vietnamese and English voice.',
}

/** Mô tả ngắn một trò (dùng ở landing page). */
export function gameDescription(id: GameId, lang: Lang): string {
  return GAME_DESCRIPTIONS[id][lang]
}

/** null: landing page (/). { kind: 'play' }: danh sách trò (/play). { kind: 'ideas' }: góp ý tưởng (/ideas). { kind: 'donate' }: trang ủng hộ (/ung-ho). */
const IDEAS_DESCRIPTION: Record<Lang, string> = {
  vi: 'Phụ huynh gửi ý tưởng trò chơi học tập cho bé 2–5 tuổi để Playnika làm thành trò mới.',
  en: 'Parents share learning game ideas for kids aged 2–5 so Playnika can turn them into new games.',
}

export type Page = { kind: 'play' } | { kind: 'ideas' } | { kind: 'donate' } | { kind: 'game'; id: GameId } | { kind: 'story'; id: string } | null

export function pagePath(page: Page): string {
  if (!page) return '/'
  if (page.kind === 'play') return '/play'
  if (page.kind === 'ideas') return '/ideas'
  if (page.kind === 'donate') return '/ung-ho'
  return page.kind === 'game' ? `/games/${page.id}` : `/stories/${page.id}`
}

/** Đọc trang từ đường dẫn; đường dẫn lạ thì về landing page. */
export function pageFromPath(path: string): Page {
  if (/^\/play\/?$/.test(path)) return { kind: 'play' }
  if (/^\/ideas\/?$/.test(path)) return { kind: 'ideas' }
  if (/^\/ung-ho\/?$/.test(path)) return { kind: 'donate' }
  const m = /^\/(games|stories)\/([\w-]+)\/?$/.exec(path)
  if (!m) return null
  if (m[1] === 'games') {
    const id = GAME_IDS.find((g) => g === m[2])
    return id ? { kind: 'game', id } : null
  }
  const story = [...STORY_DATA, ...BOOKS, ...FILMS].find((s) => s.id === m[2])
  return story ? { kind: 'story', id: story.id } : null
}

export function pageUrl(page: Page): string {
  return SITE_URL + pagePath(page)
}

export function pageMeta(page: Page, lang: Lang): { title: string; description: string } {
  if (!page) return { title: SITE_NAMES[lang], description: SITE_DESCRIPTION }
  const app = strings[lang].appTitle
  if (page.kind === 'play') return { title: `${strings[lang].tabs.games} · ${app}`, description: `${PLAY_DESCRIPTION[lang]} ${SUFFIX[lang]}` }
  if (page.kind === 'ideas') return { title: `${strings[lang].ideas.title} · ${app}`, description: IDEAS_DESCRIPTION[lang] }
  if (page.kind === 'donate') return { title: `${strings[lang].donate.title} · ${app}`, description: strings[lang].donate.paragraphs[0] }
  if (page.kind === 'game') {
    return {
      title: `${strings[lang].games[page.id]} · ${app}`,
      description: `${GAME_DESCRIPTIONS[page.id][lang]} ${SUFFIX[lang]}`,
    }
  }
  // Truyện kể thẳng: chỉ có tiếng Việt, nên tên và mô tả giống nhau ở hai ngôn ngữ.
  const film = FILMS.find((f) => f.id === page.id)
  if (film) return { title: `${film.title[lang]} · ${app}`, description: film.description[lang] }
  const book = BOOKS.find((b) => b.id === page.id)
  if (book) return { title: `${book.title} · ${app}`, description: book.description }
  const story = STORY_DATA.find((s) => s.id === page.id)!
  const intro = lang === 'vi' ? 'Truyện tương tác, bé chọn hướng đi cho câu chuyện.' : 'An interactive story where kids choose what happens next.'
  return { title: `${story.title[lang]} · ${app}`, description: `${intro} ${SUFFIX[lang]}` }
}

/** Mọi trang có link riêng (dùng để tạo HTML và sitemap lúc build). */
export function allPages(): Page[] {
  return [null, { kind: 'play' }, { kind: 'ideas' }, { kind: 'donate' }, ...GAME_IDS.map((id) => ({ kind: 'game' as const, id })), ...[...STORY_DATA, ...BOOKS, ...FILMS].map((s) => ({ kind: 'story' as const, id: s.id }))]
}
