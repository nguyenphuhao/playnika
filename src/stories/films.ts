// Truyện hoạt hình 3D (không có chữ, không có lời đọc: hình chuyển động và tiếng hiệu ứng kể chuyện).
// Không có lời nên hiện ở cả hai ngôn ngữ. Ảnh bìa: public/assets/<id>/cover.jpg (chụp từ cảnh 3D).
// File này không được import component hay CSS, vì src/seo/pages.ts (và vite.config.ts) cũng đọc nó.

import type { Lang } from '../i18n/strings'

export type FilmData = {
  id: string
  title: Record<Lang, string>
  color: string
  description: Record<Lang, string>
  cover: string
}

export const RESCUE: FilmData = {
  id: 'rescue-plane',
  title: { vi: 'Máy Bay Container giải cứu thành phố', en: 'Container Plane Saves the City' },
  color: '#bde3ff',
  description: {
    vi: 'Phim hoạt hình 3D không lời cho bé: tên trộm lấy đồ của người dân, Máy Bay Container, Xe Cảnh Sát và Xe Tải Vận Chuyển cùng đi tìm, lấy lại đồ và trả cho mọi người. Miễn phí cho bé 2–5 tuổi.',
    en: 'A wordless 3D cartoon for kids: a sneaky thief takes everyone’s things, and Container Plane, Police Car and Delivery Truck team up to find them and bring them back. Free for kids aged 2–5.',
  },
  cover: '/assets/rescue/cover.jpg',
}

export const FILMS: FilmData[] = [RESCUE]
