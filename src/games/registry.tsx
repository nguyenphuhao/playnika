// Danh sách trò chơi. Thêm trò mới: tạo component rồi khai báo ở đây.

import type { ComponentType, ReactNode } from 'react'
import { AddingGame } from './adding/AddingGame'
import { BasketballGame } from './basketball/BasketballGame'
import { BlocksGame } from './blocks/BlocksGame'
import { BowlingGame } from './bowling/BowlingGame'
import { BuddiesGame } from './buddies/BuddiesGame'
import { ColorsGame } from './colors/ColorsGame'
import { BrickGame } from './bricks/BrickGame'
import { CompareGame } from './compare/CompareGame'
import { CountingGame } from './counting/CountingGame'
import { DominoGame } from './domino/DominoGame'
import { EarthGame } from './earth/EarthGame'
import { EggGame } from './eggs/EggGame'
import { FingersGame } from './fingers/FingersGame'
import { FishGame } from './fish/FishGame'
import { FlagBuilderGame } from './flag-builder/FlagBuilderGame'
import { MemoryGame } from './memory/MemoryGame'
import { RaceGame } from './race/RaceGame'
import { FlagDriveGame } from './flag-drive/FlagDriveGame'
import { ForestGame } from './forest/ForestGame'
import { GlobeGame } from './globe/GlobeGame'
import { JigsawGame } from './jigsaw/JigsawGame'
import type { GameProps } from './shared/session'
import { ShapesGame } from './shapes/ShapesGame'
import { SpaceGame } from './space/SpaceGame'
import { TracingGame } from './tracing/TracingGame'
import { WeatherGame } from './weather/WeatherGame'
import { LettersGame, NumbersGame } from './writing/WritingGame'

export type GameId = 'counting' | 'colors' | 'shapes' | 'compare' | 'flags' | 'builder' | 'tracing' | 'letters' | 'numbers' | 'forest' | 'memory' | 'adding' | 'fingers' | 'globe' | 'weather' | 'earth' | 'bricks' | 'bowling' | 'jigsaw' | 'space' | 'basketball' | 'blocks' | 'fish' | 'eggs' | 'race' | 'buddies' | 'domino'

export type GameDef = {
  id: GameId
  color: string
  icon: ReactNode
  component: ComponentType<GameProps>
  /** Phần chơi phủ kín màn hình, các nút nổi trên cảnh (xem PlayScreen). */
  immersive?: boolean
}

// Biểu tượng vẽ bằng SVG.
const countingIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="30" cy="55" r="16" fill="#e53935" />
    <circle cx="70" cy="55" r="16" fill="#e53935" />
    <circle cx="50" cy="30" r="16" fill="#e53935" />
  </svg>
)

const colorsIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="30" cy="35" r="15" fill="#e53935" />
    <circle cx="70" cy="35" r="15" fill="#1e88e5" />
    <circle cx="50" cy="70" r="15" fill="#fdd835" />
  </svg>
)

const shapesIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="12" y="55" width="30" height="30" rx="4" fill="#1e88e5" />
    <circle cx="72" cy="70" r="16" fill="#43a047" />
    <polygon points="50,12 68,44 32,44" fill="#fb8c00" />
  </svg>
)

const compareIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="8" y="60" width="38" height="28" rx="6" fill="#8d6e63" />
    <rect x="54" y="60" width="38" height="28" rx="6" fill="#8d6e63" />
    <circle cx="20" cy="52" r="7" fill="#fdd835" />
    <circle cx="34" cy="52" r="7" fill="#fdd835" />
    <circle cx="27" cy="40" r="7" fill="#fdd835" />
    <circle cx="73" cy="52" r="7" fill="#fdd835" />
  </svg>
)

// Biểu tượng dùng hình Kenney (xe và cờ).
const flagsIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <image href="/assets/kenney/flag-pack/VN.svg" x="52" y="10" width="40" height="40" />
    <rect x="50" y="10" width="3" height="60" fill="#5d4037" />
    <image href="/assets/kenney/racing-pack/car_red_1.png" x="18" y="30" width="34" height="63" />
  </svg>
)

// Biểu tượng trò ghép cờ: khung cờ đỏ có ngôi sao đang được ghép vào.
const builderIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="10" y="22" width="66" height="44" fill="#e53935" />
    <rect x="10" y="22" width="66" height="44" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="6 5" />
    <path d="M74 52 L78 64 L91 64 L81 72 L85 85 L74 77 L63 85 L67 72 L57 64 L70 64 Z" fill="#fdd835" stroke="#fff" strokeWidth="2" />
    <rect x="16" y="74" width="10" height="20" fill="#1e40af" />
    <rect x="30" y="74" width="10" height="20" fill="#fff" stroke="#b0bec5" />
  </svg>
)

// Biểu tượng trò tập viết: chữ viết tay trên dòng kẻ, bút chì đang viết.
const lettersIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="8" y="14" width="84" height="72" rx="8" fill="#fff" />
    <line x1="8" x2="92" y1="66" y2="66" stroke="#7fa7d9" strokeWidth="2" />
    <line x1="8" x2="92" y1="42" y2="42" stroke="#7fa7d9" strokeWidth="2" />
    <path d="M38,45 C30,40 20,46 20,55 C20,63 26,67 31,67 C36,67 40,61 40,54 M40,42 L40,62 C40,67 45,67 49,60" fill="none" stroke="#1e63c6" strokeWidth="5" strokeLinecap="round" />
    <path d="M58,60 L82,28 L88,33 L64,65 L56,68 Z" fill="#fdd835" stroke="#5d4037" strokeWidth="2" strokeLinejoin="round" />
  </svg>
)

const numbersIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="8" y="14" width="84" height="72" rx="8" fill="#fff" />
    <line x1="8" x2="92" y1="72" y2="72" stroke="#7fa7d9" strokeWidth="2" />
    <path d="M18,40 L30,26 L30,72 M40,36 C40,28 46,25 51,25 C57,25 61,29 61,35 C61,43 52,52 40,72 L62,72" fill="none" stroke="#1e63c6" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M64,62 L84,34 L90,39 L70,67 L62,70 Z" fill="#fdd835" stroke="#5d4037" strokeWidth="2" strokeLinejoin="round" />
  </svg>
)

// Biểu tượng trò tô nét: đường chấm, nét đã tô và chú ong.
const tracingIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M14 70 Q32 20 50 50 T86 34" fill="none" stroke="#a1887f" strokeWidth="5" strokeLinecap="round" strokeDasharray="0.1 9" />
    <path d="M14 70 Q24 42 36 38" fill="none" stroke="#ff7043" strokeWidth="7" strokeLinecap="round" />
    <ellipse cx="40" cy="30" rx="9" ry="7" fill="#e3f2fd" />
    <ellipse cx="38" cy="40" rx="11" ry="8" fill="#fdd835" stroke="#5d4037" strokeWidth="2" />
    <path d="M35 33 Q33 40 35 47 M41 32 Q39 40 41 48" stroke="#5d4037" strokeWidth="3" fill="none" />
    <circle cx="86" cy="34" r="8" fill="#ec407a" />
    <circle cx="86" cy="34" r="4" fill="#ffeb3b" />
  </svg>
)

// Biểu tượng trò vào rừng tìm chữ: cây, bạn thỏ cầm bóng có chữ a.
// Biểu tượng trò quả địa cầu: quả cầu xanh có lục địa, cắm một lá cờ.
const globeIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="46" cy="56" r="34" fill="#5ec5f2" />
    <path d="M22 44 C28 34 40 32 44 40 C48 48 38 52 40 60 C42 68 32 72 26 64 C20 58 18 50 22 44 Z" fill="#a5d6a7" />
    <path d="M54 30 C62 28 72 34 74 44 C76 52 68 54 62 50 C56 46 50 40 54 30 Z" fill="#ffd27f" />
    <path d="M56 66 C62 62 72 64 72 72 C70 80 60 84 56 78 C54 74 52 70 56 66 Z" fill="#f8bbd0" />
    <rect x="64" y="10" width="3" height="34" fill="#6d4c41" />
    <rect x="67" y="10" width="26" height="18" fill="#da251d" />
    <path d="M80 13 l1.6 4.8 5 0 -4 3 1.5 4.8 -4.1 -3 -4.1 3 1.5 -4.8 -4 -3 5 0 Z" fill="#ffcd00" />
  </svg>
)

const forestIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="22" y="50" width="6" height="34" fill="#8d6e63" />
    <circle cx="25" cy="42" r="18" fill="#3fae5a" />
    <ellipse cx="56" cy="40" rx="5" ry="13" fill="#a9c1f0" />
    <ellipse cx="68" cy="40" rx="5" ry="13" fill="#a9c1f0" />
    <circle cx="62" cy="58" r="14" fill="#a9c1f0" />
    <ellipse cx="62" cy="80" rx="12" ry="10" fill="#a9c1f0" />
    <circle cx="57" cy="57" r="2.5" fill="#2b2d42" />
    <circle cx="67" cy="57" r="2.5" fill="#2b2d42" />
    <path d="M80 50 Q78 66 82 86" stroke="#90a4ae" strokeWidth="1.5" fill="none" />
    <ellipse cx="80" cy="34" rx="13" ry="16" fill="#ff8a80" />
    <path d="M85,30 C79,26 73,30 73,35 C73,40 77,42 80,42 C83,42 85,38 85,34 M85,28 L85,40 C85,43 87,43 89,40" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
  </svg>
)

// Biểu tượng trò cá lớn cá bé: cá cam to mang số 5 đuổi theo cá xanh nhỏ mang số 2.
const fishIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="46" fill="#4fc3f7" />
    <circle cx="22" cy="28" r="3" fill="#e1f5fe" />
    <circle cx="30" cy="18" r="2" fill="#e1f5fe" />
    <path d="M12 60 Q26 38 52 44 Q66 48 70 60 Q66 72 52 76 Q26 82 12 60 Z" fill="#ff8a3d" stroke="#fff" strokeWidth="3" />
    <path d="M16 60 L4 48 L6 60 L4 72 Z" fill="#ff8a3d" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
    <circle cx="60" cy="56" r="3.5" fill="#222" />
    <circle cx="36" cy="60" r="11" fill="#ffd54f" stroke="#ff6f00" strokeWidth="2.5" />
    <text x="36" y="66" textAnchor="middle" fontSize="15" fontWeight="900" fill="#4e2600">5</text>
    <path d="M74 34 Q82 24 92 30 Q94 34 92 38 Q82 44 74 34 Z" fill="#66bb6a" stroke="#fff" strokeWidth="2" />
    <text x="84" y="38" textAnchor="middle" fontSize="10" fontWeight="900" fill="#fff">2</text>
  </svg>
)

// Biểu tượng trò lật thẻ: một thẻ úp và hai thẻ ngửa cùng con heo (hình Kenney).
const memoryIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="6" y="30" width="28" height="40" rx="6" fill="#ff8a3d" stroke="#fff" strokeWidth="3" />
    <text x="20" y="57" textAnchor="middle" fontSize="20" fontWeight="800" fill="#fff">?</text>
    <rect x="36" y="22" width="28" height="40" rx="6" fill="#fff" stroke="#66bb6a" strokeWidth="3" />
    <image href="/assets/kenney/animal-pack/pig.png" x="39" y="30" width="22" height="22" />
    <rect x="66" y="38" width="28" height="40" rx="6" fill="#fff" stroke="#66bb6a" strokeWidth="3" />
    <image href="/assets/kenney/animal-pack/pig.png" x="69" y="46" width="22" height="22" />
  </svg>
)

// Biểu tượng trò phép cộng: hai quả táo và dấu cộng.
const addingIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="22" cy="50" r="15" fill="#e53935" />
    <circle cx="78" cy="50" r="15" fill="#e53935" />
    <circle cx="50" cy="50" r="11" fill="#ffb300" />
    <path d="M44 50 H56 M50 44 V56" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    <text x="50" y="90" textAnchor="middle" fontSize="20" fontWeight="800" fill="#5d4037">1+1</text>
  </svg>
)

// Biểu tượng trò cộng ngón tay: hai bàn tay giơ ngón và dấu cộng.
const fingersIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="9" y="22" width="7" height="22" rx="3.5" fill="#ffcc99" stroke="#e8a878" strokeWidth="1.5" />
    <rect x="17" y="18" width="7" height="26" rx="3.5" fill="#ffcc99" stroke="#e8a878" strokeWidth="1.5" />
    <rect x="7" y="38" width="28" height="26" rx="11" fill="#ffcc99" stroke="#e8a878" strokeWidth="1.5" />
    <rect x="9" y="60" width="24" height="12" rx="5" fill="#42a5f5" />
    <rect x="76" y="18" width="7" height="26" rx="3.5" fill="#ffcc99" stroke="#e8a878" strokeWidth="1.5" />
    <rect x="65" y="38" width="28" height="26" rx="11" fill="#ffcc99" stroke="#e8a878" strokeWidth="1.5" />
    <rect x="67" y="60" width="24" height="12" rx="5" fill="#ec407a" />
    <circle cx="50" cy="46" r="10" fill="#ffb300" />
    <path d="M45 46 H55 M50 41 V51" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
    <text x="50" y="94" textAnchor="middle" fontSize="20" fontWeight="800" fill="#5d4037">2+1</text>
  </svg>
)

// Biểu tượng trò thời tiết: mặt trời, đám mây và giọt mưa.
const weatherIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="68" cy="30" r="16" fill="#ffd23f" />
    <g stroke="#ffc107" strokeWidth="4" strokeLinecap="round">
      <path d="M68 6 V10 M68 50 V54 M44 30 H48 M88 30 H92 M51 13 L54 16 M82 44 L85 47 M85 13 L82 16" />
    </g>
    <g fill="#fff">
      <circle cx="30" cy="52" r="14" />
      <circle cx="48" cy="46" r="17" />
      <circle cx="64" cy="54" r="12" />
      <rect x="22" y="52" width="48" height="14" rx="7" />
    </g>
    <g fill="#1e88e5">
      <path d="M30 74 q-4 7 0 9 q4 -2 0 -9 Z" />
      <path d="M46 78 q-4 7 0 9 q4 -2 0 -9 Z" />
      <path d="M62 74 q-4 7 0 9 q4 -2 0 -9 Z" />
    </g>
  </svg>
)

// Biểu tượng trò lắp gạch 3D: hai viên gạch có núm chồng lên nhau.
const bricksIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <polygon points="14,62 50,80 86,62 86,78 50,96 14,78" fill="#0040a0" />
    <polygon points="14,62 50,44 86,62 50,80" fill="#1e88e5" />
    <polygon points="50,80 86,62 86,78 50,96" fill="#1565c0" />
    <g fill="#64b5f6" stroke="#0d47a1" strokeWidth="1.5">
      <ellipse cx="32" cy="62" rx="7" ry="4" /><ellipse cx="50" cy="71" rx="7" ry="4" /><ellipse cx="68" cy="62" rx="7" ry="4" />
    </g>
    <polygon points="30,30 56,17 74,26 48,39" fill="#ef5350" />
    <polygon points="30,30 48,39 48,56 30,47" fill="#c62828" />
    <polygon points="48,39 74,26 74,43 48,56" fill="#e53935" />
    <g fill="#ff8a80" stroke="#b71c1c" strokeWidth="1.5">
      <ellipse cx="44" cy="27" rx="6" ry="3.5" /><ellipse cx="60" cy="28" rx="6" ry="3.5" />
    </g>
  </svg>
)

// Biểu tượng trò Trái Đất ra đời: Trái Đất xanh có lục địa, quỹ đạo và Mặt Trăng, bên cạnh khủng long nhỏ.
const earthIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="46" fill="#0b1440" />
    <circle cx="18" cy="20" r="1.6" fill="#fff" />
    <circle cx="84" cy="16" r="1.2" fill="#fff" />
    <circle cx="88" cy="70" r="1.4" fill="#fff" />
    <circle cx="14" cy="76" r="1.2" fill="#fff" />
    <ellipse cx="50" cy="52" rx="40" ry="11" fill="none" stroke="#ffffff55" strokeWidth="1.5" transform="rotate(-18 50 52)" />
    <circle cx="48" cy="52" r="26" fill="#1e6fd9" />
    <path d="M30 40 C36 32 46 32 50 38 C54 44 46 48 48 54 C50 60 42 66 36 60 C30 56 26 48 30 40 Z" fill="#4caf50" />
    <path d="M56 30 C62 30 70 36 72 44 C72 50 66 50 62 46 C58 42 54 36 56 30 Z" fill="#8bc34a" />
    <path d="M56 60 C62 58 68 62 66 70 C62 76 56 76 54 70 C52 66 52 62 56 60 Z" fill="#d7b46a" />
    <path d="M30 32 C36 26 44 24 50 26" fill="none" stroke="#ffffffcc" strokeWidth="3" strokeLinecap="round" />
    <circle cx="84" cy="38" r="7" fill="#cfd8dc" />
    <circle cx="82" cy="36" r="1.6" fill="#90a4ae" />
  </svg>
)

// Biểu tượng trò phi thuyền bắn thiên thạch: nền vũ trụ, thiên thạch đỏ, tia laser, phi thuyền.
const spaceIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="46" fill="#14104a" />
    <circle cx="20" cy="22" r="1.6" fill="#fff" />
    <circle cx="82" cy="60" r="1.4" fill="#fff" />
    <circle cx="14" cy="64" r="1.2" fill="#fff" />
    <circle cx="60" cy="12" r="1.2" fill="#fff" />
    <path d="M58 14 Q70 10 80 18 Q88 28 80 38 Q70 44 60 38 Q50 30 58 14 Z" fill="#e53935" stroke="#fff" strokeWidth="2" />
    <circle cx="66" cy="24" r="3.5" fill="#00000033" />
    <circle cx="76" cy="31" r="2.5" fill="#00000033" />
    <path d="M44 56 L62 36" stroke="#6ff" strokeWidth="4" strokeLinecap="round" />
    <path d="M30 88 Q32 80 36 78 L44 78 Q48 80 50 88 Z" fill="#ffb300" />
    <path d="M40 46 C48 54 48 68 46 80 L34 80 C32 68 32 54 40 46 Z" fill="#eceff1" stroke="#455a64" strokeWidth="2" />
    <path d="M34 66 L22 80 L34 78 Z M46 66 L58 80 L46 78 Z" fill="#1e88e5" stroke="#0d47a1" strokeWidth="2" strokeLinejoin="round" />
    <circle cx="40" cy="62" r="4.5" fill="#4fc3f7" stroke="#455a64" strokeWidth="2" />
  </svg>
)

// Biểu tượng trò ghép tranh: tranh đồi cỏ có mặt trời, một mảnh ghép có tai đang được ghép vào.
const jigsawIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="10" y="14" width="80" height="64" rx="6" fill="#8fd3fb" />
    <circle cx="28" cy="32" r="9" fill="#ffd23f" />
    <path d="M10 62 Q30 48 50 58 T90 54 V72 a6 6 0 0 1 -6 6 H16 a6 6 0 0 1 -6 -6 Z" fill="#7cc84a" />
    <path d="M50 46 H58 a6 6 0 1 1 10 0 H76 V78 H50 V68 a6 6 0 1 0 0 -10 Z" fill="#fff" stroke="#90a4ae" strokeWidth="2" strokeDasharray="4 3" />
    <g transform="translate(8 14)">
      <path d="M50 46 H58 a6 6 0 1 1 10 0 H76 V78 H50 V68 a6 6 0 1 0 0 -10 Z" fill="#ff8a3d" stroke="#fff" strokeWidth="3" />
    </g>
  </svg>
)

// Biểu tượng trò bowling: ba ki trắng sọc đỏ và quả bóng.
const bowlingIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <g fill="#fff" stroke="#b0bec5" strokeWidth="1.5">
      <path d="M50 10 C56 10 57 18 55 24 C53 30 53 32 57 40 C62 50 62 62 58 72 L42 72 C38 62 38 50 43 40 C47 32 47 30 45 24 C43 18 44 10 50 10 Z" />
      <path d="M26 22 C31 22 32 29 30 34 C28 39 28 41 32 48 C36 56 36 66 33 74 L19 74 C16 66 16 56 20 48 C24 41 24 39 22 34 C20 29 21 22 26 22 Z" />
      <path d="M74 22 C79 22 80 29 78 34 C76 39 76 41 80 48 C84 56 84 66 81 74 L67 74 C64 66 64 56 68 48 C72 41 72 39 70 34 C68 29 69 22 74 22 Z" />
    </g>
    <g fill="#e53935">
      <rect x="45" y="26" width="10" height="3" />
      <rect x="45" y="31" width="10" height="3" />
      <rect x="22" y="35" width="8" height="2.5" />
      <rect x="70" y="35" width="8" height="2.5" />
    </g>
    <circle cx="66" cy="76" r="18" fill="#3949ab" />
    <circle cx="61" cy="70" r="2.6" fill="#1a237e" />
    <circle cx="69" cy="69" r="2.6" fill="#1a237e" />
    <circle cx="66" cy="77" r="3" fill="#1a237e" />
    <ellipse cx="58" cy="66" rx="5" ry="3" fill="#fff" opacity="0.35" />
  </svg>
)

// Biểu tượng trò ném bóng rổ: bảng rổ, vành cam có lưới và quả bóng đang bay vào.
const basketballIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="22" y="8" width="56" height="38" rx="4" fill="#e3f2fd" stroke="#fff" strokeWidth="3" />
    <rect x="40" y="22" width="20" height="16" fill="none" stroke="#e53935" strokeWidth="3" />
    <path d="M34 46 L40 70 L60 70 L66 46" fill="none" stroke="#fff" strokeWidth="2.5" />
    <path d="M38 52 L62 62 M62 52 L38 62 M36 46 L58 70 M64 46 L42 70" stroke="#fff" strokeWidth="1.8" />
    <ellipse cx="50" cy="46" rx="18" ry="4" fill="none" stroke="#f4511e" strokeWidth="4" />
    <circle cx="74" cy="76" r="16" fill="#ef6c00" />
    <path d="M58 76 H90 M74 60 V92 M63 64 C69 70 69 82 63 88 M85 64 C79 70 79 82 85 88" stroke="#3e2723" strokeWidth="2" fill="none" />
  </svg>
)

// Biểu tượng trò đua thú: đường đua uốn lượn, cờ đích ca rô, bạn khủng long xanh đang chạy và quả táo.
const raceIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M6 92 C30 70 18 50 46 44 C70 38 70 22 94 14" fill="none" stroke="#c99a63" strokeWidth="18" strokeLinecap="round" />
    <path d="M6 92 C30 70 18 50 46 44 C70 38 70 22 94 14" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="6 7" />
    <rect x="80" y="4" width="2.5" height="26" fill="#5d4037" />
    <g>
      <rect x="82.5" y="4" width="14" height="10" fill="#fff" />
      <rect x="82.5" y="4" width="3.5" height="3.3" fill="#222" /><rect x="89.5" y="4" width="3.5" height="3.3" fill="#222" />
      <rect x="86" y="7.3" width="3.5" height="3.3" fill="#222" /><rect x="93" y="7.3" width="3.5" height="3.3" fill="#222" />
      <rect x="82.5" y="10.6" width="3.5" height="3.4" fill="#222" /><rect x="89.5" y="10.6" width="3.5" height="3.4" fill="#222" />
    </g>
    <path d="M22 70 C26 58 36 54 46 56 L56 50 C62 46 70 48 70 54 C70 58 66 60 62 60 L56 62 C54 70 48 74 40 74 L26 76 Z" fill="#43a047" />
    <path d="M30 74 L26 86 M44 72 L48 84" stroke="#2e7d32" strokeWidth="5" strokeLinecap="round" />
    <circle cx="64" cy="53" r="2.2" fill="#fff" /><circle cx="64.5" cy="53" r="1.1" fill="#222" />
    <path d="M50 60 L56 66" stroke="#2e7d32" strokeWidth="3" strokeLinecap="round" />
    <path d="M12 60 H20 M8 66 H18" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
    <circle cx="80" cy="76" r="9" fill="#e53935" />
    <path d="M80 67 C80 64 82 62 84 62" stroke="#5d4037" strokeWidth="2" fill="none" />
    <ellipse cx="85" cy="65" rx="3.5" ry="1.8" fill="#43a047" />
  </svg>
)

// Biểu tượng trò bắn trứng: ba quả trứng màu, một quả vỡ có gà con nhô ra.
const eggsIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M28 10 C38 10 44 24 44 34 C44 44 37 50 28 50 C19 50 12 44 12 34 C12 24 18 10 28 10 Z" fill="#ef4444" />
    <circle cx="23" cy="26" r="3" fill="#fff3e0" /><circle cx="33" cy="36" r="3.5" fill="#fff3e0" />
    <path d="M72 10 C82 10 88 24 88 34 C88 44 81 50 72 50 C63 50 56 44 56 34 C56 24 62 10 72 10 Z" fill="#3b82f6" />
    <path d="M58 40 L80 16 M62 46 L86 22" stroke="#fff" strokeWidth="3" />
    <circle cx="50" cy="60" r="15" fill="#ffd23f" />
    <circle cx="45" cy="57" r="2.2" fill="#2b2d42" /><circle cx="55" cy="57" r="2.2" fill="#2b2d42" />
    <path d="M47 62 L53 62 L50 66 Z" fill="#ff8a00" />
    <path d="M30 66 L36 60 L42 66 L50 59 L58 66 L64 60 L70 66 C70 82 62 92 50 92 C38 92 30 82 30 66 Z" fill="#22c55e" />
    <path d="M42 80 l2 4 4 0.5 -3 3 1 4 -4 -2 -4 2 1 -4 -3 -3 4 -0.5 Z" fill="#fff59d" />
  </svg>
)

// Biểu tượng trò xếp gạch rơi: bảng có vài ô gạch đã xếp, một viên chữ L đang rơi xuống.
const buddiesIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="14" y="58" width="22" height="22" rx="6" fill="#5fd3b0" />
    <rect x="40" y="36" width="22" height="22" rx="6" fill="#a98be0" />
    <rect x="40" y="58" width="22" height="22" rx="6" fill="#a98be0" />
    <rect x="66" y="14" width="22" height="22" rx="6" fill="#f27ba6" />
    <rect x="66" y="36" width="22" height="22" rx="6" fill="#f27ba6" />
    <rect x="66" y="58" width="22" height="22" rx="6" fill="#f27ba6" />
    <circle cx="22" cy="66" r="2.6" fill="#1d2433" />
    <circle cx="29" cy="66" r="2.6" fill="#1d2433" />
    <circle cx="48" cy="44" r="2.6" fill="#1d2433" />
    <circle cx="55" cy="44" r="2.6" fill="#1d2433" />
    <circle cx="74" cy="22" r="2.6" fill="#1d2433" />
    <circle cx="81" cy="22" r="2.6" fill="#1d2433" />
    <rect x="8" y="80" width="86" height="6" rx="3" fill="#7fcf5f" />
  </svg>
)

const blocksIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="18" y="8" width="64" height="84" rx="8" fill="#ede7ff" stroke="#7c6cf0" strokeWidth="4" />
    <g stroke="#fff" strokeWidth="2">
      <rect x="24" y="74" width="13" height="13" rx="3" fill="#7ed957" />
      <rect x="37" y="74" width="13" height="13" rx="3" fill="#7ed957" />
      <rect x="63" y="74" width="13" height="13" rx="3" fill="#4cc9f0" />
      <rect x="63" y="61" width="13" height="13" rx="3" fill="#4cc9f0" />
      <rect x="24" y="61" width="13" height="13" rx="3" fill="#ff6b8b" />
      <rect x="43" y="22" width="13" height="13" rx="3" fill="#ffb347" />
      <rect x="43" y="35" width="13" height="13" rx="3" fill="#ffb347" />
      <rect x="56" y="35" width="13" height="13" rx="3" fill="#ffb347" />
    </g>
    <rect x="50" y="74" width="13" height="13" rx="3" fill="none" stroke="#ffb347" strokeWidth="2" strokeDasharray="3 2" />
  </svg>
)

// Biểu tượng trò đổ domino: dãy quân màu kẹo đang đổ dần, quân đầu có mặt cười.
const dominoIcon = (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="6" y="80" width="88" height="6" rx="3" fill="#7fcf5f" />
    <rect x="10" y="32" width="16" height="48" rx="5" fill="#ff5d73" />
    <circle cx="15.5" cy="46" r="2.6" fill="#1d2433" />
    <circle cx="22" cy="46" r="2.6" fill="#1d2433" />
    <path d="M14.5 54 Q19 59 23.5 54" stroke="#1d2433" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    <rect x="32" y="32" width="16" height="48" rx="5" fill="#ffd23f" transform="rotate(14 48 80)" />
    <rect x="53" y="32" width="16" height="48" rx="5" fill="#4aa8ff" transform="rotate(34 69 80)" />
  </svg>
)

export const GAMES: GameDef[] = [
  { id: 'domino', color: '#ffe5ec', icon: dominoIcon, component: DominoGame, immersive: true },
  { id: 'buddies', color: '#d6f0ff', icon: buddiesIcon, component: BuddiesGame, immersive: true },
  { id: 'race', color: '#dcedc8', icon: raceIcon, component: RaceGame, immersive: true },
  { id: 'eggs', color: '#fff3c4', icon: eggsIcon, component: EggGame, immersive: true },
  { id: 'blocks', color: '#e1d8ff', icon: blocksIcon, component: BlocksGame, immersive: true },
  { id: 'basketball', color: '#ffe0b2', icon: basketballIcon, component: BasketballGame, immersive: true },
  { id: 'space', color: '#d1c4e9', icon: spaceIcon, component: SpaceGame, immersive: true },
  { id: 'fish', color: '#b2ebf2', icon: fishIcon, component: FishGame, immersive: true },
  { id: 'earth', color: '#c5cae9', icon: earthIcon, component: EarthGame, immersive: true },
  { id: 'bowling', color: '#e1bee7', icon: bowlingIcon, component: BowlingGame, immersive: true },
  { id: 'weather', color: '#b3e5fc', icon: weatherIcon, component: WeatherGame, immersive: true },
  { id: 'bricks', color: '#bbdefb', icon: bricksIcon, component: BrickGame, immersive: true },
  { id: 'forest', color: '#c5e8c0', icon: forestIcon, component: ForestGame, immersive: true },
  { id: 'memory', color: '#ffccbc', icon: memoryIcon, component: MemoryGame, immersive: true },
  { id: 'jigsaw', color: '#c8e6f9', icon: jigsawIcon, component: JigsawGame, immersive: true },
  { id: 'flags', color: '#d1c4e9', icon: flagsIcon, component: FlagDriveGame, immersive: true },
  { id: 'globe', color: '#b3e5fc', icon: globeIcon, component: GlobeGame },
  { id: 'builder', color: '#ffe0b2', icon: builderIcon, component: FlagBuilderGame, immersive: true },
  { id: 'counting', color: '#ffcdd2', icon: countingIcon, component: CountingGame, immersive: true },
  { id: 'colors', color: '#fff9c4', icon: colorsIcon, component: ColorsGame, immersive: true },
  { id: 'shapes', color: '#c8e6c9', icon: shapesIcon, component: ShapesGame, immersive: true },
  { id: 'compare', color: '#bbdefb', icon: compareIcon, component: CompareGame, immersive: true },
  { id: 'adding', color: '#dcedc8', icon: addingIcon, component: AddingGame, immersive: true },
  { id: 'fingers', color: '#ffe0b2', icon: fingersIcon, component: FingersGame, immersive: true },
  { id: 'tracing', color: '#ffecb3', icon: tracingIcon, component: TracingGame, immersive: true },
  { id: 'letters', color: '#f8bbd0', icon: lettersIcon, component: LettersGame, immersive: true },
  { id: 'numbers', color: '#b2ebf2', icon: numbersIcon, component: NumbersGame, immersive: true },
]

/** Các trạm trên bản đồ "Khoa học" của trang /play, theo thứ tự đường đi. Các trò này không hiện trong lưới. */
export const SCIENCE_PATH: GameId[] = ['earth', 'weather', 'globe']
