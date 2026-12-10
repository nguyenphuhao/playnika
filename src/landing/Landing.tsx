// Landing page ở playnika.com/ (phụ huynh vào lần đầu). Danh sách trò ở /play.
// Dùng biến và lớp của design system (src/styles/tokens.css).

import type { MouseEvent } from 'react'
import { Wordmark } from '../components/Logo'
import { LanguageToggle } from '../components/LanguageToggle'
import { GAMES, type GameId } from '../games/registry'
import { useLanguage } from '../i18n/useLanguage'
import { gameDescription } from '../seo/pages'
import './landing.css'

const YEAR = new Date().getFullYear()

/** Link thật (để Google đọc được) nhưng mở trong app, không tải lại trang. */
function inApp(go: () => void) {
  return (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    go()
  }
}

export function Landing({
  onPlay,
  onOpenGame,
  onIdeas,
  onDonate,
}: {
  onPlay: () => void
  onOpenGame: (id: GameId) => void
  onIdeas: () => void
  onDonate: () => void
}) {
  const { lang, t } = useLanguage()
  const l = t.landing
  return (
    <div className="ld">
      <header className="ld-nav">
        <a href="/" className="ld-brand" aria-label="Playnika">
          <Wordmark />
        </a>
        <nav className="ld-links" aria-label={l.navLabel}>
          <a href="#games">{l.navGames}</a>
          <a href="#parents">{l.navParents}</a>
          <a href="/ideas" onClick={inApp(onIdeas)}>
            {t.ideas.nav}
          </a>
          <a href="/ung-ho" onClick={inApp(onDonate)}>
            {l.navDonate}
          </a>
        </nav>
        <div className="ld-nav-actions">
          <LanguageToggle />
          <a href="/play" className="pn-btn pn-btn-primary ld-nav-play" onClick={inApp(onPlay)}>
            {l.play}
          </a>
        </div>
      </header>

      <main>
        <section className="ld-hero">
          <div className="ld-hero-copy">
            <div className="ld-chips">
              {l.chips.map((c) => (
                <span key={c} className="pn-chip">
                  {c}
                </span>
              ))}
            </div>
            <h1>{l.heroTitle}</h1>
            <p>{l.heroText}</p>
            <div className="ld-actions">
              <a href="/play" className="pn-btn pn-btn-primary pn-btn-lg" onClick={inApp(onPlay)}>
                {l.heroPlay}
              </a>
              <a href="#parents" className="pn-btn pn-btn-secondary pn-btn-lg">
                {l.heroParents}
              </a>
            </div>
          </div>
          <HeroArt />
        </section>

        <section id="games" className="ld-section">
          <div className="ld-section-head">
            <h2>{l.gamesTitle}</h2>
            <p>{l.gamesText}</p>
          </div>
          <ul className="ld-games">
            {GAMES.map((g) => (
              <li key={g.id}>
                <a href={`/games/${g.id}`} className="ld-game" onClick={inApp(() => onOpenGame(g.id))}>
                  <span className="ld-game-icon" style={{ background: g.color }}>
                    {g.icon}
                  </span>
                  <span className="ld-game-text">
                    <span className="ld-game-name">{t.games[g.id]}</span>
                    <span className="ld-game-desc">{gameDescription(g.id, lang)}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section id="parents" className="ld-section">
          <div className="ld-section-head">
            <h2>{l.parentsTitle}</h2>
          </div>
          <ul className="ld-facts">
            {l.facts.map((f, i) => (
              <li key={f.title} className="pn-card ld-fact">
                <span className="ld-fact-dot" data-tone={i % 3} aria-hidden="true" />
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </li>
            ))}
          </ul>
          <div className="pn-card ld-ideas">
            <div>
              <h2>{t.ideas.ctaTitle}</h2>
              <p>{t.ideas.ctaText}</p>
            </div>
            <a href="/ideas" className="pn-btn pn-btn-secondary" onClick={inApp(onIdeas)}>
              {t.ideas.nav}
            </a>
          </div>
          <div className="pn-card ld-donate">
            <div>
              <h2>{l.donateTitle}</h2>
              <p>{l.donateText}</p>
            </div>
            <a href="/ung-ho" className="pn-btn pn-btn-sun pn-btn-lg ld-donate-btn" onClick={inApp(onDonate)}>
              {l.donateButton}
            </a>
          </div>
        </section>

        <section className="ld-cta">
          <h2>{l.ctaTitle}</h2>
          <a href="/play" className="pn-btn pn-btn-sun pn-btn-lg" onClick={inApp(onPlay)}>
            {l.heroPlay}
          </a>
        </section>
      </main>

      <footer className="ld-footer">
        <Wordmark />
        <a href="/ung-ho" onClick={inApp(onDonate)}>
          {l.navDonate}
        </a>
        <span>© {YEAR} Playnika · playnika.com</span>
      </footer>
    </div>
  )
}

/** Hình minh hoạ đầu trang: các khối đồ chơi theo màu của design system. */
function HeroArt() {
  return (
    <svg className="ld-hero-art" viewBox="0 0 480 400" aria-hidden="true">
      <circle cx="270" cy="210" r="170" fill="var(--pn-sky-soft)" />
      <circle cx="150" cy="130" r="62" fill="var(--pn-sun)" />
      <rect x="250" y="70" width="140" height="140" rx="38" fill="var(--pn-sky)" transform="rotate(10 320 140)" />
      <path d="M302 112c0-5 5-8 10-5l34 21c4 2.5 4 7.5 0 10l-34 21c-5 3-10 0-10-5z" fill="var(--pn-white)" />
      <path d="M100 350 L214 350 L157 252 Z" fill="var(--pn-leaf)" stroke="var(--pn-night)" strokeWidth="6" strokeLinejoin="round" />
      <path
        d="M362 236 l14 28 31 4-23 21 6 31-28-15-28 15 6-31-23-21 31-4z"
        fill="var(--pn-white)"
        stroke="var(--pn-night)"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <circle cx="250" cy="330" r="22" fill="var(--pn-white)" stroke="var(--pn-night)" strokeWidth="6" />
    </svg>
  )
}
