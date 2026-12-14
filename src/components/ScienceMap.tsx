import { useLanguage } from '../i18n/useLanguage'
import { GAMES, SCIENCE_PATH, type GameId } from '../games/registry'
import { trophyCount } from '../games/shared/session'

// Mỗi trạm chiếm một hàng cao ROW đơn vị (toạ độ của SVG); trạm lệch trái, phải xen kẽ để đường đi uốn hình chữ S.
const ROW = 100
const X = [28, 72]

/** Bản đồ đường đi "Khoa học": các trạm nối nhau bằng đường uốn lượn, bé chạm trạm nào cũng vào chơi được. */
export function ScienceMap({ onOpenGame }: { onOpenGame: (id: GameId) => void }) {
  const { t } = useLanguage()
  const stations = SCIENCE_PATH.map((id) => GAMES.find((g) => g.id === id)).filter((g) => g !== undefined)
  const height = stations.length * ROW
  const point = (i: number) => ({ x: X[i % 2], y: i * ROW + ROW / 2 })

  // Đường cong nối các trạm, kéo dài thêm một đoạn ngắn ở hai đầu cho giống con đường đi tiếp.
  const tail = ROW * 0.3
  let d = `M ${point(0).x} ${point(0).y - tail} L ${point(0).x} ${point(0).y}`
  for (let i = 1; i < stations.length; i++) {
    const a = point(i - 1)
    const b = point(i)
    d += ` C ${a.x} ${a.y + ROW * 0.55}, ${b.x} ${b.y - ROW * 0.55}, ${b.x} ${b.y}`
  }
  const last = point(stations.length - 1)
  d += ` L ${last.x} ${last.y + tail}`

  return (
    <section className="sci-map" aria-labelledby="sci-map-title">
      <h2 id="sci-map-title" className="sci-map-title">
        <span aria-hidden="true">🔭</span> {t.sections.science}
      </h2>
      <div className="sci-map-path" style={{ height: `calc(${stations.length} * var(--sci-row))` }}>
        <svg className="sci-map-road" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={d} className="sci-map-road-edge" />
          <path d={d} className="sci-map-road-fill" />
          <path d={d} className="sci-map-road-dash" />
        </svg>
        {stations.map((g, i) => {
          const p = point(i)
          const trophies = trophyCount(g.id)
          return (
            <button
              key={g.id}
              type="button"
              className="sci-station"
              style={{ left: `${p.x}%`, top: `${(p.y / height) * 100}%`, ['--sci-color' as string]: g.color }}
              onClick={() => onOpenGame(g.id)}
            >
              <span className="sci-station-disc">
                <span className="sci-station-icon">{g.icon}</span>
              </span>
              <span className="sci-station-name">{t.games[g.id]}</span>
              {trophies > 0 && (
                <span className="game-trophies" aria-label={`${t.common.trophies}: ${trophies}`}>
                  🏆 × {trophies}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}
