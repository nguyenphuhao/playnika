import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, runnerImport, type Plugin } from 'vite'

type Meta = { title: string; description: string }
type Page = { kind: string; id?: string } | null
type SeoModule = {
  SITE_URL: string
  SITE_NAME: string
  BRAND: string
  OG_IMAGE: string
  allPages: () => Page[]
  pagePath: (page: unknown) => string
  pageUrl: (page: unknown) => string
  pageMeta: (page: unknown, lang: 'vi') => Meta
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * Lúc build: tạo sẵn file HTML cho từng trò chơi / truyện (dist/games/<id>/index.html…)
 * với tiêu đề, mô tả, thẻ Open Graph riêng, vì Facebook, Zalo không chạy JavaScript
 * khi đọc link. Thêm sitemap.xml và robots.txt. Nội dung lấy từ src/seo/pages.ts.
 */
function seoPages(): Plugin {
  let outDir = 'dist'
  let publicDir = 'public'
  return {
    name: 'seo-pages',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
      publicDir = config.publicDir
    },
    async writeBundle() {
      const { module: seo } = await runnerImport<SeoModule>('/src/seo/pages.ts', { configFile: false, logLevel: 'error' })
      const template = await readFile(join(outDir, 'index.html'), 'utf8')
      const block = /<!-- seo:start -->[\s\S]*?<!-- seo:end -->/
      if (!block.test(template)) throw new Error('index.html thiếu khối <!-- seo:start --> … <!-- seo:end -->')

      const pages = seo.allPages()
      const games = pages.filter((p) => p?.kind === 'game')
      /** Ảnh chia sẻ riêng của trang (public/og/…, tạo bằng npm run og-images); chưa có thì dùng ảnh chung. */
      const ogImage = (page: Page) => {
        const own = `/og${seo.pagePath(page)}.png`
        return page && existsSync(join(publicDir, own)) ? own : seo.OG_IMAGE
      }
      /** Tên trang không kèm tên app ("Đua thú vui · Playnika · Bé học vui" → "Đua thú vui"). */
      const shortName = (page: Page) => seo.pageMeta(page, 'vi').title.split(' · ')[0]

      for (const page of pages) {
        const { title, description } = seo.pageMeta(page, 'vi')
        const url = seo.pageUrl(page)
        const image = seo.SITE_URL + ogImage(page)
        const imageAlt = page ? `${shortName(page)} · ${seo.BRAND}` : `${seo.SITE_NAME}: học mà chơi, chơi mà học`
        const tags = [
          `<title>${escape(title)}</title>`,
          `<meta name="description" content="${escape(description)}" />`,
          `<meta name="robots" content="index, follow, max-image-preview:large" />`,
          `<link rel="canonical" href="${url}" />`,
          `<meta property="og:type" content="website" />`,
          `<meta property="og:site_name" content="${escape(seo.SITE_NAME)}" />`,
          `<meta property="og:title" content="${escape(title)}" />`,
          `<meta property="og:description" content="${escape(description)}" />`,
          `<meta property="og:url" content="${url}" />`,
          `<meta property="og:image" content="${image}" />`,
          `<meta property="og:image:type" content="image/png" />`,
          `<meta property="og:image:width" content="1200" />`,
          `<meta property="og:image:height" content="630" />`,
          `<meta property="og:image:alt" content="${escape(imageAlt)}" />`,
          `<meta property="og:locale" content="vi_VN" />`,
          `<meta property="og:locale:alternate" content="en_US" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
          `<meta name="twitter:title" content="${escape(title)}" />`,
          `<meta name="twitter:description" content="${escape(description)}" />`,
          `<meta name="twitter:image" content="${image}" />`,
          `<meta name="twitter:image:alt" content="${escape(imageAlt)}" />`,
        ]
        tags.push(`<script type="application/ld+json">${JSON.stringify(structuredData(seo, page, { url, description, image, games, shortName }))}</script>`)
        const html = template.replace(block, tags.join('\n    '))
        const file = join(outDir, seo.pagePath(page), 'index.html')
        await mkdir(dirname(file), { recursive: true })
        await writeFile(file, html)
      }

      // Kèm ảnh chia sẻ của từng trang để Google Hình ảnh tìm thấy.
      const urls = pages
        .map((p) => `  <url>\n    <loc>${seo.pageUrl(p)}</loc>\n    <image:image><image:loc>${seo.SITE_URL}${ogImage(p)}</image:loc></image:image>\n  </url>`)
        .join('\n')
      await writeFile(
        join(outDir, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>\n`,
      )
      await writeFile(join(outDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${seo.SITE_URL}/sitemap.xml\n`)
    },
  }
}

/** Dữ liệu có cấu trúc (schema.org) cho Google: tổ chức, website, danh sách trò; trò chơi, truyện kèm breadcrumb. */
function structuredData(
  seo: SeoModule,
  page: Page,
  ctx: { url: string; description: string; image: string; games: Page[]; shortName: (p: Page) => string },
) {
  const org = { '@type': 'Organization', '@id': `${seo.SITE_URL}/#org`, name: seo.BRAND, url: seo.SITE_URL, logo: `${seo.SITE_URL}/icon-512.png` }
  const audience = { '@type': 'PeopleAudience', suggestedMinAge: 2, suggestedMaxAge: 5 }
  if (!page) {
    return {
      '@context': 'https://schema.org',
      '@graph': [
        org,
        {
          '@type': 'WebSite',
          '@id': `${seo.SITE_URL}/#website`,
          name: seo.SITE_NAME,
          alternateName: seo.BRAND,
          url: seo.SITE_URL,
          description: ctx.description,
          inLanguage: ['vi', 'en'],
          publisher: { '@id': `${seo.SITE_URL}/#org` },
        },
        {
          '@type': 'ItemList',
          name: 'Trò chơi học tập cho bé 2–5 tuổi',
          itemListElement: ctx.games.map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: seo.pageUrl(g), name: ctx.shortName(g) })),
        },
      ],
    }
  }
  const name = ctx.shortName(page)
  const crumbs = [{ name: seo.BRAND, url: seo.SITE_URL + '/' }]
  if (page.kind === 'game') crumbs.push({ name: ctx.shortName({ kind: 'play' }), url: seo.pageUrl({ kind: 'play' }) })
  crumbs.push({ name, url: ctx.url })
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.url })),
  }
  const base = { name, url: ctx.url, description: ctx.description, image: ctx.image, publisher: { '@id': `${seo.SITE_URL}/#org` } }
  let main: Record<string, unknown> | null = null
  if (page.kind === 'game') {
    main = {
      '@type': 'VideoGame',
      ...base,
      inLanguage: ['vi', 'en'],
      genre: 'Educational',
      gamePlatform: 'Web browser',
      applicationCategory: 'GameApplication',
      operatingSystem: 'Any',
      isAccessibleForFree: true,
      audience,
      offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND' },
    }
  } else if (page.kind === 'story') {
    main = { '@type': 'CreativeWork', ...base, genre: 'Children\'s story', isAccessibleForFree: true, audience }
  }
  return { '@context': 'https://schema.org', '@graph': [org, ...(main ? [main] : []), breadcrumb] }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), seoPages()],
})
