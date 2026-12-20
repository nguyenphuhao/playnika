// Cửa hàng của trò "Đổ domino": bé đổi kẹo (kiếm được khi qua màn) lấy bộ domino và âm thanh mới.
// Bộ domino: bảng màu của quân và hoa văn vẽ trên hai mặt rộng (DominoScene.ts vẽ hoa văn). Âm thanh: tiếng khi
// quân đổ (sfxClack trong src/audio/sfx.ts). Món đầu tiên của mỗi loại có sẵn, không mất kẹo.
// Món đã mua và món đang dùng lưu trên máy, khoá SHOP_KEY. File này không import Babylon.js.

import { loadValue, saveValue } from '../../lib/storage'

export type SkinId = 'candy' | 'fruit' | 'dino' | 'planet'
export type SoundId = 'piano' | 'drum' | 'animal'

export type Skin = { id: SkinId; price: number; palette: string[]; icon: string }
export type Sound = { id: SoundId; price: number; icon: string }

export const SKINS: Skin[] = [
  // Kẹo: màu kẹo tươi, sọc chéo nhạt.
  { id: 'candy', price: 0, icon: '🍬', palette: ['#ff5d73', '#ff9f43', '#ffd23f', '#5fd36b', '#4aa8ff', '#b67cff'] },
  // Trái cây: dâu, cam, chanh, kiwi, việt quất, nho; có hạt.
  { id: 'fruit', price: 30, icon: '🍓', palette: ['#ff4d6d', '#ff9f1c', '#ffe14d', '#8bd346', '#6f8cff', '#b06ae0'] },
  // Khủng long: xanh lá, xanh ngọc, cam đất; có đốm và gai trên đỉnh.
  { id: 'dino', price: 60, icon: '🦖', palette: ['#6cc24a', '#2fb8a6', '#f4a259', '#9bd65b', '#e8836a', '#57b88a'] },
  // Hành tinh: xanh, tím, hồng, cam; có sao nhỏ và vành đai.
  { id: 'planet', price: 90, icon: '🪐', palette: ['#5b7cfa', '#9a6cf0', '#f26fae', '#f5a84a', '#38b6d8', '#7f86f0'] },
]

export const SOUNDS: Sound[] = [
  { id: 'piano', price: 0, icon: '🎹' },
  { id: 'drum', price: 25, icon: '🥁' },
  { id: 'animal', price: 50, icon: '🐤' },
]

export type ShopState = { owned: string[]; skin: SkinId; sound: SoundId }

const SHOP_KEY = 'domino-shop'

export function loadShop(): ShopState {
  const s = loadValue<Partial<ShopState>>(SHOP_KEY, {})
  const owned = Array.isArray(s.owned) ? s.owned : []
  const has = (id: string) => id === 'candy' || id === 'piano' || owned.includes(id)
  return {
    owned,
    skin: s.skin && SKINS.some((k) => k.id === s.skin) && has(s.skin) ? s.skin : 'candy',
    sound: s.sound && SOUNDS.some((k) => k.id === s.sound) && has(s.sound) ? s.sound : 'piano',
  }
}

export function saveShop(s: ShopState) {
  saveValue(SHOP_KEY, s)
}

export function isOwned(s: ShopState, id: string) {
  return id === 'candy' || id === 'piano' || s.owned.includes(id)
}
