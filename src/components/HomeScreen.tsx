import { useLanguage } from '../i18n/useLanguage'
import { GAMES, SCIENCE_PATH, type GameId } from '../games/registry'
import { trophyCount } from '../games/shared/session'
import { BOOKS } from '../stories/books'
import { FILMS } from '../stories/films'
import { STORY_DATA } from '../stories/data'
import { endingsBadge } from '../stories/endings'
import { HenryCarCover } from '../stories/henry-car/Cover'
import { StoryCover } from '../stories/StoryCover'
import { LanguageToggle } from './LanguageToggle'
import { PullToRefresh } from './PullToRefresh'
import { ScienceMap } from './ScienceMap'

export type HomeTab = 'stories' | 'games'

/** Tạm ẩn mục Truyện (bé chưa thích). Đổi thành true để hiện lại. Link /stories/<id> vẫn mở được. */
const SHOW_STORIES = false

export function HomeScreen({
  tab,
  onTab,
  onOpenGame,
  onOpenStory,
}: {
  tab: HomeTab
  onTab: (tab: HomeTab) => void
  onOpenGame: (id: GameId) => void
  onOpenStory: (id: string) => void
}) {
  const { lang, t } = useLanguage()
  if (!SHOW_STORIES) tab = 'games'
  return (
    <main className="home">
      <PullToRefresh />
      <header className="home-header">
        <h1 className="home-title">
          <img src="/logo.svg" alt="" width="48" height="48" />
          {t.appTitle}
        </h1>
        <LanguageToggle />
      </header>

      {SHOW_STORIES && (
        <nav className="home-tabs" role="tablist">
          {(['stories', 'games'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`home-tab${tab === id ? ' active' : ''}`}
              onClick={() => onTab(id)}
            >
              <span aria-hidden="true">{id === 'stories' ? '📖' : '🎮'}</span> {t.tabs[id]}
            </button>
          ))}
        </nav>
      )}

      {tab === 'stories' ? (
        <div className="story-grid" role="tabpanel">
          {STORY_DATA.map((s) => {
            const badge = endingsBadge(s)
            return (
              <button key={s.id} type="button" className="story-card" style={{ background: s.color }} onClick={() => onOpenStory(s.id)}>
                <span className="story-cover">
                  <StoryCover story={s} />
                </span>
                <span className="story-card-title">{s.title[lang]}</span>
                {badge && <span className="game-trophies">{badge}</span>}
              </button>
            )
          })}
          {/* Truyện kể thẳng chỉ có tiếng Việt: chỉ hiện khi chọn tiếng Việt. */}
          {lang === 'vi' &&
            BOOKS.map((b) => (
              <button key={b.id} type="button" className="story-card" style={{ background: b.color }} onClick={() => onOpenStory(b.id)}>
                <span className="story-cover">
                  <HenryCarCover />
                </span>
                <span className="story-card-title">{b.title}</span>
              </button>
            ))}
          {/* Phim hoạt hình 3D không lời: hiện ở cả hai ngôn ngữ. */}
          {FILMS.map((f) => (
            <button key={f.id} type="button" className="story-card" style={{ background: f.color }} onClick={() => onOpenStory(f.id)}>
              <span className="story-cover">
                <img src={f.cover} alt="" loading="lazy" />
              </span>
              <span className="story-card-title">{f.title[lang]}</span>
            </button>
          ))}
        </div>
      ) : (
        <div role="tabpanel">
        <ScienceMap onOpenGame={onOpenGame} />
        <div className="game-grid">
          {GAMES.filter((g) => !SCIENCE_PATH.includes(g.id)).map((g) => (
            <button key={g.id} type="button" className="game-tile" style={{ background: g.color }} onClick={() => onOpenGame(g.id)}>
              <span className="game-icon">{g.icon}</span>
              <span className="game-name">{t.games[g.id]}</span>
              {trophyCount(g.id) > 0 && (
                <span className="game-trophies" aria-label={`${t.common.trophies}: ${trophyCount(g.id)}`}>
                  🏆 × {trophyCount(g.id)}
                </span>
              )}
            </button>
          ))}
        </div>
        </div>
      )}
    </main>
  )
}
