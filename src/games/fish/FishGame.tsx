// Trò "Cá lớn cá bé": bé kéo ngón tay cho cá bơi dưới biển (3D), ăn được cá mang số NHỎ HƠN HOẶC BẰNG số của mình;
// đụng cá số lớn hơn thì bị ăn mất: trừ PENALTY con đã ăn (số của cá bé cũng giảm PENALTY) rồi chơi tiếp màn đó.
// Ăn một con thì số tăng 1, cá to dần; ăn đủ 10, 20, 30, 40, 50 con (màn 1…5) thì qua màn. Mỗi màn có 2 loại cá lạ siêu to
// (cá mập, cá voi…) bơi ngang qua, phải né. Qua màn 5 thì được cúp.
// Màn đang chơi và số con đã ăn trong màn lưu trên máy: mở lại trò thì chơi tiếp đúng chỗ đó.
// Cảnh 3D (Babylon.js) chỉ tải khi mở trò (FishScene.ts); mô hình, ảnh tải song song với code (fishAssets.ts).
// Màn hình tải làm theo AGENTS.md: thẻ kính, thanh tiến độ, tên bước kèm MB và phần trăm; đứng yên quá STALL_MS hoặc
// dựng cảnh lỗi thì tự thử lại một lần, vẫn lỗi thì báo kèm tên bước kẹt, chi tiết lỗi và nút "Thử lại".

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useLanguage } from '../../i18n/useLanguage'
import { loadValue, saveValue } from '../../lib/storage'
import { FinishScreen } from '../shared/Rewards'
import { useSession, type GameProps } from '../shared/session'
import type { FishEvent, FishHandle } from './FishScene'
import { abortFishPreload, fishProgress, preloadFish, releaseFishPreload, type FishPreload } from './fishAssets'
import './fish.css'

// Trùng với FishScene (không import giá trị để Babylon chỉ tải khi mở trò).
const STAGE_COUNT = 5
const STAGE_COLORS = ['#4dd0e1', '#42a5f5', '#66bb6a', '#9575cd', '#ffb74d']

/** Bị ăn thì mất chừng này con đã ăn (không xuống dưới 0). */
const PENALTY = 10

/** Tiến độ tải không nhích chút nào trong chừng này thì coi là kẹt. */
const STALL_MS = 20000

type LoadStep = 'download' | 'start' | 'scene'

/** Hình con cá nhỏ (thẻ tải, thanh tiến độ). */
function FishIcon({ color = '#ff8a3d' }: { color?: string }) {
  return (
    <svg viewBox="0 0 48 32" aria-hidden="true">
      <path d="M4 16 Q14 2 30 6 Q40 9 44 16 Q40 23 30 26 Q14 30 4 16 Z" fill={color} stroke="#fff" strokeWidth="2.5" />
      <path d="M8 16 L1 7 L2 16 L1 25 Z" fill={color} stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      <path d="M20 8 Q23 16 20 24" fill="none" stroke="#fff" strokeWidth="3" />
      <circle cx="36" cy="13" r="2.6" fill="#fff" />
      <circle cx="36.6" cy="13" r="1.3" fill="#222" />
    </svg>
  )
}

const stageKey = (id: string) => `fish-stage-${id}`
/** Số con đã ăn trong màn đang chơi. */
const eatenKey = (id: string) => `fish-eaten-${id}`

/** Cần điều khiển vòng tròn góc phải dưới: kéo núm theo ngón tay, báo hướng (x sang phải, y lên trên, độ dài 0…1).
 *  Thả tay thì núm về giữa và báo (0, 0). Cách điều khiển cũ (chạm, kéo trên biển, phím mũi tên) vẫn dùng được. */
function Joystick({ onMove, label }: { onMove: (x: number, y: number) => void; label: string }) {
  const baseRef = useRef<HTMLDivElement>(null)
  const pointer = useRef<number | null>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const [active, setActive] = useState(false)

  const update = (e: ReactPointerEvent) => {
    const base = baseRef.current
    if (!base) return
    const r = base.getBoundingClientRect()
    const max = r.width * 0.32
    let dx = e.clientX - (r.left + r.width / 2)
    let dy = e.clientY - (r.top + r.height / 2)
    const d = Math.hypot(dx, dy)
    if (d > max) {
      dx *= max / d
      dy *= max / d
    }
    setKnob({ x: dx, y: dy })
    const k = Math.min(1, d / max)
    // Vùng chết nhỏ ở giữa để chạm nhẹ không làm cá trôi.
    if (k < 0.15) onMove(0, 0)
    else onMove(dx / max, -dy / max)
  }
  const end = (e: ReactPointerEvent) => {
    if (pointer.current !== e.pointerId) return
    pointer.current = null
    setActive(false)
    setKnob({ x: 0, y: 0 })
    onMove(0, 0)
  }

  return (
    <div
      ref={baseRef}
      className="glass fi-stick"
      role="application"
      aria-label={label}
      onPointerDown={(e) => {
        if (pointer.current !== null) return
        pointer.current = e.pointerId
        setActive(true)
        e.currentTarget.setPointerCapture(e.pointerId)
        update(e)
      }}
      onPointerMove={(e) => {
        if (pointer.current === e.pointerId) update(e)
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <span className="fi-stick-arrow up" aria-hidden="true" />
      <span className="fi-stick-arrow down" aria-hidden="true" />
      <span className="fi-stick-arrow left" aria-hidden="true" />
      <span className="fi-stick-arrow right" aria-hidden="true" />
      <span className={`fi-stick-knob${active ? ' on' : ''}`} style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  )
}

export function FishGame({ id, onExit }: GameProps) {
  const session = useSession(id)
  const { lang, t } = useLanguage()
  const [stage, setStage] = useState(() => Math.min(loadValue<number>(stageKey(id), 0), STAGE_COUNT - 1))
  const [progress, setProgress] = useState(0)
  const [num, setNum] = useState(0)
  const [hint, setHint] = useState<{ n: number; key: number } | null>(null)
  const [cleared, setCleared] = useState(false)
  /** Bị cá lớn hơn ăn: số của hai con để hiện trên thẻ thua. */
  const [lost, setLost] = useState<{ mine: number; big: number; minus: number; keep: number } | null>(null)
  /** Số con đã ăn trong màn (theo cảnh báo về). */
  const eatenRef = useRef(loadValue<number>(eatenKey(id), 0))
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [errorText, setErrorText] = useState('')
  const [load, setLoad] = useState<{ step: LoadStep; progress: number; mb: string }>({ step: 'download', progress: 0, mb: '' })
  const [attempt, setAttempt] = useState(0)
  const autoRetried = useRef(false)
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<FishHandle | null>(null)
  const timer = useRef(0)
  const hintTimer = useRef(0)

  const goStage = (s: number, eaten = 0) => {
    setStage(s)
    setCleared(false)
    setLost(null)
    setProgress(0)
    eatenRef.current = eaten
    saveValue(eatenKey(id), eaten)
    sceneRef.current?.startStage(s, eaten)
  }

  const onEvent = useRef<(e: FishEvent) => void>(() => {})
  const handleEvent = (e: FishEvent) => {
    switch (e.type) {
      case 'progress':
        setProgress(e.eaten / e.need)
        if (e.eaten !== eatenRef.current) {
          eatenRef.current = e.eaten
          saveValue(eatenKey(id), e.eaten)
        }
        break
      case 'number':
        setNum(e.n)
        // Câu nhắc chỉ hiện đầu màn (số tăng sau mỗi con ăn được, nhắc mãi thì rối).
        if (e.hint) {
          setHint((h) => ({ n: e.n, key: (h?.key ?? 0) + 1 }))
          window.clearTimeout(hintTimer.current)
          hintTimer.current = window.setTimeout(() => setHint(null), 3500)
        }
        break
      case 'lost': {
        // Trừ PENALTY con đã ăn và lưu ngay (bé đóng trò lúc này thì lần sau cũng chơi tiếp từ đó).
        const keep = Math.max(0, eatenRef.current - PENALTY)
        setLost({ mine: e.mine, big: e.big, minus: eatenRef.current - keep, keep })
        eatenRef.current = keep
        saveValue(eatenKey(id), keep)
        setHint(null)
        break
      }
      case 'stageClear': {
        setCleared(true)
        setHint(null)
        const next = e.stage + 1
        window.clearTimeout(timer.current)
        eatenRef.current = 0
        saveValue(eatenKey(id), 0)
        if (next >= STAGE_COUNT) {
          saveValue(stageKey(id), 0)
          timer.current = window.setTimeout(() => session.finish(), 2600)
        } else {
          saveValue(stageKey(id), next)
          timer.current = window.setTimeout(() => goStage(next), 3000)
        }
        break
      }
    }
  }
  const textRef = useRef(t)
  useLayoutEffect(() => {
    onEvent.current = handleEvent
    textRef.current = t
  })

  const stageRef = useRef(stage)
  useLayoutEffect(() => {
    stageRef.current = stage
  })
  useEffect(() => {
    let cancelled = false
    let handle: FishHandle | null = null
    let pre: FishPreload | null = null
    let codeDone = false
    let filesDone = false
    let step: LoadStep = 'download'
    let stepStart = performance.now()
    let watch = 0
    const fail = (e: unknown) => {
      if (cancelled) return
      cancelled = true
      window.clearInterval(watch)
      abortFishPreload()
      console.error('Fish: không dựng được cảnh', e)
      handle?.destroy()
      handle = null
      sceneRef.current = null
      releaseFishPreload(pre)
      pre = null
      if (!autoRetried.current) {
        autoRetried.current = true
        window.setTimeout(() => setAttempt((a) => a + 1), 800)
        return
      }
      setErrorText(e instanceof Error ? e.message : String(e))
      setFailed(true)
    }
    // Thanh tiến độ: tải code 30%, tải file 45% (theo số byte), khởi động 5%, dựng cảnh 18% (nhích dần theo thời gian).
    let lastSig = ''
    let lastChange = performance.now()
    watch = window.setInterval(() => {
      const { loaded, total } = fishProgress()
      const f = filesDone ? 1 : loaded / total
      const now = performance.now()
      let p = (codeDone ? 0.3 : 0) + 0.45 * f
      if (step === 'start') p = 0.78
      else if (step === 'scene') p = 0.8 + 0.18 * (1 - Math.exp(-(now - stepStart) / 2500))
      const mb = `${(loaded / 1e6).toFixed(1)}/${(total / 1e6).toFixed(1)} MB`
      setLoad({ step, progress: p, mb })
      const sig = `${codeDone}|${Math.round(f * 200)}|${step}`
      if (sig !== lastSig) {
        lastSig = sig
        lastChange = now
      } else if (now - lastChange > STALL_MS) {
        const tf = textRef.current.fish
        fail(new Error(`${tf.stuck}: ${tf.steps[step]} (${Math.round(p * 100)}%)`))
      }
    }, 250)
    const files = preloadFish().then((p) => {
      if (cancelled) {
        releaseFishPreload(p)
        return null
      }
      pre = p
      filesDone = true
      return p
    })
    const code = import('./FishScene').then((m) => {
      codeDone = true
      return m
    })
    Promise.all([code, files])
      .then(([{ createFishScene }, p]) => {
        const host = hostRef.current
        if (cancelled || !host || !p) return null
        host.replaceChildren()
        return createFishScene(host, (e) => onEvent.current(e), {
          urls: p.urls,
          onStage: (s) => {
            step = s
            stepStart = performance.now()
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
        handle = h
        sceneRef.current = h
        h.startStage(stageRef.current, eatenRef.current)
        if (import.meta.env.DEV) (window as unknown as { __fish?: FishHandle }).__fish = h
        setLoading(false)
      })
      .catch(fail)
    return () => {
      cancelled = true
      window.clearInterval(watch)
      handle?.destroy()
      sceneRef.current = null
      releaseFishPreload(pre)
      window.clearTimeout(timer.current)
      window.clearTimeout(hintTimer.current)
    }
  }, [attempt])

  // Báo cho cảnh biết phần trên màn hình bị thanh nút (←, chia sẻ, nhạc) che.
  const measure = useCallback(() => {
    const host = hostRef.current
    const bar = document.querySelector('.game-screen .game-header')
    if (!host || !bar) return
    sceneRef.current?.setInsets(Math.max(0, bar.getBoundingClientRect().bottom - host.getBoundingClientRect().top), 0)
  }, [])
  useEffect(() => {
    const ro = new ResizeObserver(measure)
    if (hostRef.current) ro.observe(hostRef.current)
    const iv = window.setInterval(measure, 1000)
    return () => {
      ro.disconnect()
      window.clearInterval(iv)
    }
  }, [measure])

  const retry = () => {
    setFailed(false)
    setLoading(true)
    setAttempt((a) => a + 1)
  }

  const replay = () => {
    session.restart()
    goStage(0)
  }

  return (
    <div className="g-game fi-game">
      <div className="fi-scene">
        <div ref={hostRef} className="fi-canvas" />
      </div>

      {(loading || failed) && (
        <div className="glass fi-loading" role={failed ? 'alert' : 'progressbar'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(load.progress * 100)} aria-label={failed ? t.fish.failed : t.fish.loading}>
          <span className={`fi-loading-icon${failed ? ' still' : ''}`}>
            <FishIcon />
          </span>
          <span className="fi-loading-title">{failed ? t.fish.failed : t.fish.loading}</span>
          {!failed && (
            <>
              <span className="fi-loading-bar">
                <span style={{ width: `${Math.round(load.progress * 100)}%` }} />
              </span>
              <span className="fi-loading-step">
                {t.fish.steps[load.step]}
                {load.step === 'download' && load.mb ? ` · ${lang === 'vi' ? load.mb.replace(/\./g, ',') : load.mb}` : ''} · {Math.round(load.progress * 100)}%
              </span>
            </>
          )}
          {failed && errorText && <small className="fi-loading-error">{errorText}</small>}
          {failed && (
            <button type="button" className="fi-loading-retry" onClick={retry}>
              <span aria-hidden="true">↻</span> {t.fish.retry}
            </button>
          )}
        </div>
      )}

      {/* Câu nhắc khi số của cá bé đổi: "Ăn cá có số nhỏ hơn 5!" */}
      {!loading && hint && !cleared && !lost && !session.finished && (
        <div key={hint.key} className="glass fi-hint" aria-live="polite">
          {t.fish.hint.replace('{n}', String(hint.n))}
        </div>
      )}

      {/* Thẻ kính góc dưới bên phải: 5 màn, số của cá bé, thanh tiến độ. */}
      {!loading && (
        <div className="fi-hud">
          <div className="fi-card">
            <div className="fi-stages" aria-label={`${stage + 1}/${STAGE_COUNT}`}>
              {Array.from({ length: STAGE_COUNT }, (_, i) => (
                <span
                  key={i}
                  className={i < stage || (i === stage && cleared) ? 'done' : i === stage ? 'now' : ''}
                  style={{ background: i <= stage ? STAGE_COLORS[i] : undefined }}
                />
              ))}
            </div>
            <div className="fi-bar">
              <span className="fi-bar-icon">
                <FishIcon />
              </span>
              <span className="fi-bar-track">
                <span className="fi-bar-fill" style={{ transform: `scaleX(${Math.max(0, Math.min(1, progress))})` }} />
              </span>
            </div>
          </div>
          <div key={num} className="fi-num" aria-label={t.fish.yourNumber.replace('{n}', String(num))}>
            {num}
          </div>
        </div>
      )}

      {!loading && !failed && !lost && !cleared && !session.finished && (
        <Joystick label={t.fish.stick} onMove={(x, y) => sceneRef.current?.setStick(x, y)} />
      )}

      {cleared && !session.finished && (
        <div className="fi-clear" aria-hidden="true">
          <span className="fi-clear-badge" style={{ background: STAGE_COLORS[stage] }}>
            <svg viewBox="0 0 40 40">
              <path d="M10 21 L17 28 L31 13" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </div>
      )}

      {/* Thua: thẻ kính giữa màn hình, nói vì sao thua (so sánh hai số), nút chơi lại màn này. */}
      {lost && !session.finished && (
        <div className="glass fi-lost" role="alert">
          <span className="fi-lost-compare">
            <b className="fi-lost-num mine">{lost.mine}</b> &lt; <b className="fi-lost-num">{lost.big}</b>
          </span>
          <span className="fi-lost-title">{t.fish.lost.replace('{big}', String(lost.big)).replace('{mine}', String(lost.mine))}</span>
          {lost.minus > 0 && (
            <span className="fi-lost-minus" aria-label={t.fish.lostFish.replace('{n}', String(lost.minus))}>
              −{lost.minus}
              <FishIcon />
            </span>
          )}
          <button type="button" className="fi-loading-retry" onClick={() => goStage(stage, lost.keep)}>
            <span aria-hidden="true">↻</span> {t.fish.playAgain}
          </button>
        </div>
      )}

      {session.finished && <FinishScreen onReplay={replay} onExit={onExit} />}
    </div>
  )
}
