// Trò "Khối số vui" cho bé khoảng 5 tuổi: trò đi màn. Gió lốc thổi bạn Mười tan thành mười viên Một; bé là viên Một
// đầu tiên, mỗi màn cứu một viên Một bị nhốt trong bong bóng và ghép vào để lớn dần (1 → 10, chín màn).
// Nhân vật tự làm mới (tên là số tiếng Việt, màu và đồ đội đầu riêng), không dùng nhân vật của chương trình nào có sẵn.
//
// Điều khiển (không có nút): bạn khối tự chạy. Gặp bậc cao hay hố thì dừng; bé chạm vào bạn khối để bám lên bậc
// (đủ cao: n ≥ số ô của bậc) hoặc ngả người làm cầu (đủ dài: n ≥ số ô của hố). Chưa đủ thì bạn khối lắc đầu.
// Chạm chỗ khác thì nhảy (nhặt sao trên cao). Rơi xuống hố thì hiện lại chỗ cũ, không mất mạng.
// Bàn phím: Space / ↑ nhảy, → hoặc Enter vượt chướng ngại.
//
// Điểm: số sao nhặt được trong màn. Hết màn hiện thẻ kết quả kính mờ (sao, thời gian, kỷ lục sao của màn) và nút
// Chơi lại / Màn tiếp. Lưu trên máy: màn đã mở (`buddies-unlocked`) và kỷ lục sao từng màn (`record-buddies-<màn>`).
// Bản đầu có màn 1 đến 3 (levels.ts); màn 4 đến 9 khoá trên bản đồ.
//
// Lúc tải: thẻ kính giữa màn hình có thanh tiến độ và tên bước; bước nào quá STALL_MS hoặc dựng cảnh lỗi thì tự thử
// lại một lần, vẫn lỗi thì báo lỗi kèm nút Thử lại (AGENTS.md, mục màn hình tải).

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { playLine, playLines, unlockAudio } from '../../audio/audio'
import { sfxBoing, sfxChime, sfxPop } from '../../audio/sfx'
import { useLanguage } from '../../i18n/useLanguage'
import { loadValue, saveValue } from '../../lib/storage'
import type { GameProps } from '../shared/session'
import type { BuddiesHandle } from './BuddiesScene'
import { BUDDIES } from './buddyModels'
import { LEVELS, TOTAL_LEVELS } from './levels'
import './buddies.css'

const STALL_MS = 20000
const UNLOCK_KEY = 'buddies-unlocked'
const recordKey = (id: number) => `record-buddies-${id}`
const RELOAD_FLAG = 'buddies-chunk-reload'

type LoadStep = 'download' | 'scene'
type Result = { level: number; stars: number; total: number; seconds: number; isRecord: boolean; best: number }

function isChunkError(e: unknown) {
  const m = e instanceof Error ? e.message : String(e)
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(m)
}

/** Ô vuông màu của bạn khối n (dùng trên bản đồ, thẻ điểm, thẻ kết quả). */
function BuddyChip({ n, size = 34 }: { n: number; size?: number }) {
  const b = BUDDIES[n - 1]
  return (
    <span className="bd-chip-num" style={{ background: b.color, width: size, height: size, color: n === 7 || n === 10 ? '#fff' : '#0f2342' }}>
      {n}
    </span>
  )
}

export function BuddiesGame(_props: GameProps) {
  const { lang, t } = useLanguage()
  const tb = t.buddies
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [errorText, setErrorText] = useState('')
  const [load, setLoad] = useState<{ step: LoadStep; progress: number }>({ step: 'download', progress: 0 })
  const [attempt, setAttempt] = useState(0)
  const autoRetried = useRef(false)

  const [screen, setScreen] = useState<'map' | 'play'>('map')
  const [levelId, setLevelId] = useState(1)
  const [size, setSize] = useState(1)
  const [stars, setStars] = useState({ got: 0, total: 0 })
  const [unlocked, setUnlocked] = useState(() => loadValue<number>(UNLOCK_KEY, 1))
  const [result, setResult] = useState<Result | null>(null)

  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hudRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<BuddiesHandle | null>(null)
  const levelRef = useRef(1)
  const langRef = useRef(lang)
  const textRef = useRef(t)
  useLayoutEffect(() => {
    langRef.current = lang
    textRef.current = t
  })

  // ---------- Dựng cảnh 3D (tải three.js khi mở trò) ----------
  useEffect(() => {
    let cancelled = false
    let handle: BuddiesHandle | null = null
    let step: LoadStep = 'download'
    let stepStart = performance.now()
    const fail = (e: unknown) => {
      if (cancelled) return
      cancelled = true
      window.clearInterval(watch)
      console.error('Buddies: không dựng được cảnh', e)
      handle?.destroy()
      handle = null
      sceneRef.current = null
      if (isChunkError(e) && !sessionStorage.getItem(RELOAD_FLAG)) {
        sessionStorage.setItem(RELOAD_FLAG, '1')
        window.location.reload()
        return
      }
      if (!autoRetried.current) {
        autoRetried.current = true
        window.setTimeout(() => setAttempt((a) => a + 1), 800)
        return
      }
      setErrorText(e instanceof Error ? e.message : String(e))
      setFailed(true)
    }
    // Tiến độ: tải code 0–70%, dựng cảnh và biên dịch shader 70–98%. Không đếm được byte nên nhích dần theo thời gian.
    const watch = window.setInterval(() => {
      const el = performance.now() - stepStart
      const progress = step === 'download' ? 0.7 * (1 - Math.exp(-el / 2500)) : 0.7 + 0.28 * (1 - Math.exp(-el / 1500))
      setLoad({ step, progress })
      if (el > STALL_MS) {
        const tx = textRef.current.buddies
        fail(new Error(`${tx.stuck}: ${tx.steps[step]} (${Math.round(progress * 100)}%)`))
      }
    }, 200)
    import('./BuddiesScene')
      .then(({ createBuddiesScene }) => {
        if (cancelled || !hostRef.current || !canvasRef.current) return null
        step = 'scene'
        stepStart = performance.now()
        return createBuddiesScene(hostRef.current, canvasRef.current, {
          onStar: (got, total) => {
            setStars({ got, total })
            if (got) sfxPop()
          },
          onHalt: () => {},
          onNotEnough: () => sfxBoing(),
          onPassed: () => sfxPop(),
          onMerge: (from, to) => {
            setSize(to)
            sfxChime()
            playLines(langRef.current, [`number-${from}`, 'math-plus', 'number-1', 'math-equals', `number-${to}`])
          },
          onLevelDone: ({ stars: got, total, seconds }) => {
            const id = levelRef.current
            const best = loadValue<number>(recordKey(id), 0)
            const isRecord = got > best
            if (isRecord) saveValue(recordKey(id), got)
            const next = Math.min(TOTAL_LEVELS, id + 1)
            if (next > loadValue<number>(UNLOCK_KEY, 1)) {
              saveValue(UNLOCK_KEY, next)
              setUnlocked(next)
            }
            sceneRef.current?.setPaused(true)
            setResult({ level: id, stars: got, total, seconds, isRecord, best: Math.max(best, got) })
            window.setTimeout(() => playLine(langRef.current, 'common-great'), 300)
          },
        })
      })
      .then((h) => {
        if (!h) return
        if (cancelled) {
          h.destroy()
          return
        }
        window.clearInterval(watch)
        sessionStorage.removeItem(RELOAD_FLAG)
        handle = h
        sceneRef.current = h
        // Nền của bản đồ: đầu màn 1, bạn Một đứng chờ.
        h.startLevel(LEVELS[0], 1)
        h.setPaused(true)
        setLoading(false)
      })
      .catch(fail)
    return () => {
      cancelled = true
      window.clearInterval(watch)
      handle?.destroy()
      sceneRef.current = null
    }
  }, [attempt])

  // ---------- Chừa chỗ cho thanh trên và thẻ điểm ----------
  useEffect(() => {
    if (loading) return
    const host = hostRef.current
    if (!host) return
    const update = () => {
      const box = host.getBoundingClientRect()
      const top = hudRef.current ? hudRef.current.getBoundingClientRect().bottom - box.top : 90
      sceneRef.current?.setInsets(Math.max(0, top) + 4, 0)
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(host)
    if (hudRef.current) ro.observe(hudRef.current)
    return () => ro.disconnect()
  }, [loading, screen])

  const startLevel = useCallback(
    (id: number) => {
      const lv = LEVELS.find((l) => l.id === id)
      if (!lv || !sceneRef.current) return
      levelRef.current = id
      setLevelId(id)
      setSize(id)
      setResult(null)
      setScreen('play')
      sceneRef.current.startLevel(lv, id)
      playLine(lang, `number-${id}`)
    },
    [lang],
  )

  const toMap = () => {
    sceneRef.current?.setPaused(true)
    setResult(null)
    setScreen('map')
  }

  // ---------- Bàn phím ----------
  useEffect(() => {
    if (screen !== 'play') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault()
        sceneRef.current?.jump()
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault()
        sceneRef.current?.act()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screen])

  const retry = () => {
    if (isChunkError(errorText)) {
      window.location.reload()
      return
    }
    setLoading(true)
    setFailed(false)
    setErrorText('')
    setLoad({ step: 'download', progress: 0 })
    setAttempt((a) => a + 1)
  }

  const pct = Math.round(load.progress * 100)
  const playable = new Set(LEVELS.map((l) => l.id))
  const nextLevel = result && playable.has(result.level + 1) ? result.level + 1 : null

  return (
    <div ref={hostRef} className="bd-game">
      <canvas
        key={attempt}
        ref={canvasRef}
        className="bd-canvas"
        onPointerDown={(e) => {
          unlockAudio()
          if (screen === 'play' && !result) sceneRef.current?.tap(e.clientX, e.clientY)
        }}
        aria-label={tb.scene}
      />

      {loading && !failed && (
        <div className="glass bd-loading" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={tb.loading}>
          <span className="bd-loading-icon" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <i key={n} style={{ background: BUDDIES[n - 1].color }} />
            ))}
          </span>
          <span className="bd-loading-title">{tb.loading}</span>
          <span className="bd-bar">
            <span style={{ width: `${pct}%` }} />
          </span>
          <span className="bd-loading-step">
            {tb.steps[load.step]} · {pct}%
          </span>
        </div>
      )}

      {failed && (
        <div className="glass bd-loading" role="alert">
          <span className="bd-loading-title">{tb.failed}</span>
          {errorText && <small className="bd-error">{errorText}</small>}
          <button type="button" className="bd-btn" onClick={retry}>
            ↻ {tb.retry}
          </button>
        </div>
      )}

      {!loading && !failed && screen === 'map' && (
        <div className="bd-map" role="list" aria-label={tb.map}>
          {Array.from({ length: TOTAL_LEVELS }, (_, i) => i + 1).map((id) => {
            const open = playable.has(id) && id <= unlocked
            const best = loadValue<number>(recordKey(id), 0)
            const done = id < unlocked && playable.has(id)
            return (
              <div key={id} role="listitem" className="bd-map-item" style={{ ['--i' as string]: i(id) }}>
                <button
                  type="button"
                  className={`glass bd-node${open ? '' : ' locked'}${done ? ' done' : ''}`}
                  disabled={!open}
                  onClick={() => startLevel(id)}
                  aria-label={open ? tb.level.replace('{n}', String(id)) : tb.locked.replace('{n}', String(id))}
                >
                  {open ? <BuddyChip n={id} size={40} /> : <span aria-hidden="true">🔒</span>}
                  {done && best > 0 && <small aria-hidden="true">⭐ {best}</small>}
                </button>
              </div>
            )
          })}
        </div>
      )}

      {!loading && !failed && screen === 'play' && (
        <div ref={hudRef} className="bd-hud">
          <button type="button" className="glass bd-pill bd-map-btn" onClick={toMap} aria-label={tb.map}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />
            </svg>
          </button>
          <div className="glass bd-pill" aria-label={tb.level.replace('{n}', String(levelId))}>
            <BuddyChip n={size} size={30} />
          </div>
          <div className="glass bd-pill" aria-label={tb.stars} aria-live="polite">
            <span aria-hidden="true">⭐</span>
            <b key={stars.got} className={stars.got ? 'pop' : ''}>
              {stars.got}
            </b>
            <span className="bd-dim">/{stars.total}</span>
          </div>
        </div>
      )}

      {result && (
        <div className="glass bd-result" role="dialog" aria-label={tb.done}>
          <span className="bd-result-title">
            <BuddyChip n={Math.min(10, result.level + 1)} size={40} />
            {tb.became.replace('{name}', lang === 'vi' ? BUDDIES[result.level].name : BUDDIES[result.level].nameEn)}
          </span>
          <span className="bd-result-score">
            ⭐ {result.stars}/{result.total} · {tb.seconds.replace('{n}', String(Math.round(result.seconds)))}
          </span>
          <span className="bd-result-best">{result.isRecord ? `🏆 ${tb.newRecord}` : `${tb.record}: ⭐ ${result.best}`}</span>
          <div className="bd-result-actions">
            <button type="button" className="bd-btn bd-btn-ghost" onClick={() => startLevel(result.level)}>
              ↻ {tb.playAgain}
            </button>
            {nextLevel ? (
              <button type="button" className="bd-btn" onClick={() => startLevel(nextLevel)}>
                {tb.next} →
              </button>
            ) : (
              <button type="button" className="bd-btn" onClick={toMap}>
                {tb.map}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** Vị trí trên con đường bản đồ (zigzag): chỉ số dùng cho CSS. */
function i(id: number) {
  return id - 1
}
