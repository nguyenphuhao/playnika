// Trò "Đua thú vui" (cho bé khoảng 5 tuổi): bé chọn một bạn khủng long hoặc bạn thú, rồi chạy đua 3D với ba bạn máy.
// Bạn thú tự chạy; bé chạm nửa trái / nửa phải màn hình (hoặc nút ◀ ▶) để đổi làn, vuốt lên hoặc bấm nút nhảy để
// nhảy qua khúc gỗ. Đâm khúc gỗ chỉ chậm lại một chút, không thua. Trên đường có táo để nhặt, tấm tăng tốc, dốc nhảy.
// Phần học: ba cổng câu hỏi mỗi lượt (theo mức chơi: màu, đếm 1–5, cộng trong phạm vi 5). Câu hỏi hiện trên thẻ và
// được đọc to; chạy qua cổng đúng thì được tăng tốc thật mạnh, qua cổng sai thì chạy tiếp bình thường.
// Về đích: màn hình hoàn thành (hạng, số táo) và cộng một cúp như các trò khác.
//
// Cảnh 3D (three.js) trong RaceScene.ts, chỉ tải khi mở trò. Màn hình tải theo AGENTS.md: thẻ kính có thanh tiến độ
// (đếm byte thật của các mô hình), tên bước; tiến độ đứng yên quá STALL_MS thì tự thử lại một lần rồi báo lỗi kèm nút
// "Thử lại". Lớp CSS dùng tiền tố rc-.

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { playLine, speakText } from '../../audio/audio'
import { sfxBoing, sfxBump, sfxChime, sfxHorn, sfxPop, sfxPowerUp } from '../../audio/sfx'
import { useLanguage } from '../../i18n/useLanguage'
import { loadValue, saveValue } from '../../lib/storage'
import { FinishScreen } from '../shared/Rewards'
import { useSession, type GameProps } from '../shared/session'
import { LEVELS, useLevel } from '../shared/useLevel'
import { RACERS, racerById, type RacerId } from './characters'
import { COLOR_HEX, makeQuestions, type Question } from './questions'
import { ITEMS, SLOTS, loadOutfits, loadOwned, loadWallet, saveOutfits, saveOwned, saveWallet, type ItemId, type Outfit, type ShopItem, type Slot } from './shop'
import type { LoadStage, RaceHandle, RaceLoading, RaceStatus } from './RaceScene'
import { WORLDS, loadUnlocked, loadWorld, saveUnlocked, saveWorld, type WorldId } from './worlds'
import '../shared/game.css'
import './race.css'

/** Số cổng câu hỏi mỗi lượt. */
const GATES = 3
const STALL_MS = 20000
const PICK_KEY = 'race-racer'
const SLOT_ICON: Record<Slot, string> = { fur: '🎨', hat: '🎩', glasses: '👓', extra: '🎈' }

type Phase = 'select' | 'countdown' | 'race' | 'finished'

export function RaceGame({ id, onExit }: GameProps) {
  const session = useSession(id)
  const { lang, t } = useLanguage()
  const [level, setLevel] = useLevel(id)
  const [loading, setLoading] = useState(true)
  const [load, setLoad] = useState<{ step: LoadStage; progress: number; mb: string }>({ step: 'download', progress: 0, mb: '' })
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  const [errorText, setErrorText] = useState('')
  const autoRetried = useRef(false)

  const [phase, setPhase] = useState<Phase>('select')
  const [racer, setRacer] = useState<RacerId>(() => {
    const saved = loadValue<RacerId>(PICK_KEY, 'trex')
    return RACERS.some((r) => r.id === saved) ? saved : 'trex'
  })
  const [count, setCount] = useState(3)
  const [apples, setApples] = useState(0)
  const [applePop, setApplePop] = useState(0)
  const [results, setResults] = useState<(boolean | null)[]>([])
  const [question, setQuestion] = useState<Question | null>(null)
  const [feedback, setFeedback] = useState<'great' | 'wrong' | null>(null)
  const [status, setStatus] = useState<RaceStatus | null>(null)
  const [place, setPlace] = useState(1)
  const [showResult, setShowResult] = useState(false)
  // Cửa hàng: túi táo, đồ đã mua, bộ đồ của từng bạn (lưu trên máy).
  const [wallet, setWallet] = useState(loadWallet)
  const [owned, setOwned] = useState<ItemId[]>(loadOwned)
  const [outfits, setOutfits] = useState(loadOutfits)
  const [shopOpen, setShopOpen] = useState(false)
  const [slot, setSlot] = useState<Slot>('hat')
  const [shake, setShake] = useState<ItemId | null>(null)
  const [earned, setEarned] = useState(0)
  // Năm màn: về nhất hoặc nhì màn mới nhất thì mở màn tiếp theo.
  const [unlocked, setUnlocked] = useState(loadUnlocked)
  const [world, setWorld] = useState<WorldId>(() => loadWorld(loadUnlocked()))
  const [newWorld, setNewWorld] = useState<WorldId | null>(null)
  /** Về nhất hoặc nhì và màn sau đã mở: nút cuối lượt chuyển thẳng sang màn sau. */
  const [nextWorld, setNextWorld] = useState<WorldId | null>(null)
  const [lockShake, setLockShake] = useState<WorldId | null>(null)
  const outfit: Outfit = outfits[racer] ?? {}

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const handleRef = useRef<RaceHandle | null>(null)
  const questionsRef = useRef<Question[]>([])
  const phaseRef = useRef<Phase>('select')
  const timers = useRef<number[]>([])

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }
  const setPhaseBoth = (p: Phase) => {
    phaseRef.current = p
    setPhase(p)
  }

  const questionText = (q: Question) => {
    if (q.level === 'easy' && q.color) return t.race.color.replace('{color}', t.race.colors[q.color])
    if (q.level === 'medium') return t.race.count
    return t.race.add.replace('{a}', String(q.a)).replace('{b}', String(q.b))
  }

  // ---- Sự kiện từ cảnh 3D (qua ref để luôn dùng trạng thái, ngôn ngữ mới nhất) ----
  const events = {
    onApple: (n: number) => {
      setApples(n)
      setApplePop((x) => x + 1)
      sfxPop()
    },
    onApproach: (i: number) => {
      const q = questionsRef.current[i]
      if (!q) return
      setFeedback(null)
      setQuestion(q)
      speakText(lang, questionText(q))
    },
    onGate: (i: number, ok: boolean) => {
      setResults((r) => {
        const next = [...r]
        next[i] = ok
        return next
      })
      setFeedback(ok ? 'great' : 'wrong')
      if (ok) {
        sfxChime()
        sfxPowerUp()
      } else sfxBoing()
      speakText(lang, ok ? t.race.great : t.race.wrong)
      later(() => {
        setQuestion(null)
        setFeedback(null)
      }, 1800)
    },
    onBump: () => sfxBump(),
    onBoost: () => sfxPowerUp(),
    onJump: () => {},
    onSplash: () => sfxBoing(),
    onFinish: (p: number) => {
      setPhaseBoth('finished')
      setPlace(p)
      const wi = WORLDS.findIndex((w) => w.id === world)
      let open = unlocked
      if (p <= 2 && wi === unlocked - 1 && unlocked < WORLDS.length) {
        open = unlocked + 1
        setUnlocked(open)
        saveUnlocked(open)
        setNewWorld(WORLDS[unlocked].id)
      } else setNewWorld(null)
      setNextWorld(p <= 2 && wi + 1 < open ? WORLDS[wi + 1].id : null)
      // Táo nhặt được cộng vào túi táo để mua đồ ở cửa hàng.
      setEarned(apples)
      setWallet((w) => {
        const next = w + apples
        saveWallet(next)
        return next
      })
      setQuestion(null)
      sfxHorn()
      later(() => {
        setShowResult(true)
        session.finish()
      }, 1600)
    },
  }
  const eventsRef = useRef(events)
  const textRef = useRef(t)
  useLayoutEffect(() => {
    eventsRef.current = events
    textRef.current = t
  })

  // ---- Tạo cảnh 3D (tải three.js và mô hình khi mở trò), huỷ khi rời trò hoặc khi thử lại ----
  useEffect(() => {
    let cancelled = false
    let handle: RaceHandle | null = null
    let step: LoadStage = 'download'
    let stepStart = performance.now()
    const ctrl = new AbortController()
    const loadingCtl: RaceLoading = { signal: ctrl.signal }
    let watch = 0
    const fail = (e: unknown) => {
      if (cancelled) return
      window.clearInterval(watch)
      ctrl.abort()
      console.error('Race: không dựng được cảnh', e)
      handle?.destroy()
      handle = null
      handleRef.current = null
      if (!autoRetried.current) {
        autoRetried.current = true
        window.setTimeout(() => setAttempt((a) => a + 1), 800)
        return
      }
      setErrorText(e instanceof Error ? e.message : String(e))
      setFailed(true)
    }
    // Tiến độ: tải code và mô hình 85% (theo byte), dựng cảnh, biên dịch shader 15% (nhích dần theo thời gian).
    let lastSig = ''
    let lastChange = performance.now()
    watch = window.setInterval(() => {
      const now = performance.now()
      const p = loadingCtl.progress?.() ?? { loaded: 0, total: 1 }
      const w = p.total ? p.loaded / p.total : 0
      const progress = step === 'scene' ? 0.85 + 0.14 * (1 - Math.exp(-(now - stepStart) / 2000)) : 0.02 + 0.83 * w
      const mb = `${(p.loaded / 1048576).toFixed(1)}/${(p.total / 1048576).toFixed(1)} MB`
      setLoad({ step, progress, mb })
      const sig = `${Math.round(w * 400)}|${step}|${step === 'scene' ? Math.floor((now - stepStart) / 1000) : ''}`
      if (sig !== lastSig) {
        lastSig = sig
        lastChange = now
      } else if (now - lastChange > STALL_MS) {
        const tr = textRef.current.race
        fail(new Error(`${tr.stuck}: ${tr.steps[step]} (${Math.round(progress * 100)}%)`))
      }
    }, 250)
    import('./RaceScene')
      .then(({ createRace }) => {
        if (cancelled || !canvasRef.current) return null
        return createRace(
          canvasRef.current,
          {
            onStage: (s) => {
              step = s
              stepStart = performance.now()
            },
            onApple: (n) => eventsRef.current.onApple(n),
            onApproach: (i) => eventsRef.current.onApproach(i),
            onGate: (i, ok) => eventsRef.current.onGate(i, ok),
            onBump: () => eventsRef.current.onBump(),
            onBoost: () => eventsRef.current.onBoost(),
            onJump: () => eventsRef.current.onJump(),
            onSplash: () => eventsRef.current.onSplash(),
            onFinish: (p) => eventsRef.current.onFinish(p),
          },
          loadingCtl,
        )
      })
      .then((h) => {
        if (!h) return
        if (cancelled) {
          h.destroy()
          return
        }
        window.clearInterval(watch)
        handle = h
        handleRef.current = h
        setLoading(false)
      })
      .catch(fail)
    return () => {
      cancelled = true
      window.clearInterval(watch)
      ctrl.abort()
      handle?.destroy()
      handleRef.current = null
    }
  }, [attempt])

  const retry = () => {
    setFailed(false)
    setErrorText('')
    setLoading(true)
    setAttempt((a) => a + 1)
  }

  // Huỷ các hẹn giờ khi rời trò.
  useEffect(() => () => timers.current.forEach((x) => window.clearTimeout(x)), [])

  // Màn chọn bạn: bạn đang chọn đứng ở vạch xuất phát.
  useEffect(() => {
    if (!loading && phase === 'select') handleRef.current?.showSelect(racer, outfits[racer] ?? {}, world)
  }, [loading, phase, racer, outfits, world])

  useEffect(() => {
    if (!loading) speakText(lang, t.race.pick)
  }, [lang, loading, t.race.pick])

  // Đọc vị trí các bạn cho thanh đường đua và thẻ hạng.
  useEffect(() => {
    if (phase !== 'race' && phase !== 'finished') return
    const timer = window.setInterval(() => {
      const s = handleRef.current?.status()
      if (s) setStatus(s)
    }, 200)
    return () => window.clearInterval(timer)
  }, [phase])

  // Đếm 3, 2, 1, chạy.
  useEffect(() => {
    if (phase !== 'countdown') return
    playLine(lang, `number-${count}`)
    sfxPop()
    const x = window.setTimeout(() => {
      if (count > 1) {
        setCount(count - 1)
        return
      }
      setCount(0)
      sfxHorn()
      handleRef.current?.go()
      setPhaseBoth('race')
      later(() => setCount(-1), 800)
      later(() => speakText(lang, `${textRef.current.race.worldIntro[world]} ${textRef.current.race.intro}`), 500)
    }, 900)
    return () => window.clearTimeout(x)
  }, [phase, count, lang, world])

  const pick = (rid: RacerId) => {
    setRacer(rid)
    saveValue(PICK_KEY, rid)
    sfxPop()
    speakText(lang, t.race.names[rid])
  }

  const pickWorld = (w: WorldId, i: number) => {
    if (i >= unlocked) {
      setLockShake(w)
      later(() => setLockShake(null), 500)
      sfxBoing()
      speakText(lang, t.race.locked.replace('{world}', t.race.worlds[WORLDS[unlocked - 1].id]))
      return
    }
    setWorld(w)
    saveWorld(w)
    sfxPop()
    speakText(lang, t.race.worlds[w])
  }

  const start = (w: WorldId = world) => {
    const qs = makeQuestions(level, GATES)
    questionsRef.current = qs
    session.restart()
    setApples(0)
    setResults(qs.map(() => null))
    setQuestion(null)
    setFeedback(null)
    setStatus(null)
    setShowResult(false)
    setShopOpen(false)
    handleRef.current?.prepare(racer, qs, outfit, w)
    setCount(3)
    setPhaseBoth('countdown')
  }

  // ---- Cửa hàng ----
  const itemName = (it: ShopItem) => t.race.items[it.id]
  const tapItem = (it: ShopItem) => {
    const equipped = outfit[it.slot] === it.id
    const has = owned.includes(it.id)
    if (!has && wallet < it.price) {
      setShake(it.id)
      later(() => setShake(null), 500)
      sfxBoing()
      speakText(lang, t.race.need.replace('{n}', String(it.price - wallet)))
      return
    }
    if (!has) {
      const w = wallet - it.price
      setWallet(w)
      saveWallet(w)
      const o = [...owned, it.id]
      setOwned(o)
      saveOwned(o)
      sfxChime()
      speakText(lang, `${itemName(it)}! ${t.race.bought}`)
    } else {
      sfxPop()
      if (!equipped) speakText(lang, itemName(it))
    }
    const next = { ...outfits, [racer]: { ...outfit, [it.slot]: equipped && has ? undefined : it.id } }
    setOutfits(next)
    saveOutfits(next)
  }
  const openShop = () => {
    setShopOpen(true)
    sfxPop()
    speakText(lang, t.race.shopHint)
  }

  const replay = () => {
    setShowResult(false)
    setPhaseBoth('select')
    speakText(lang, t.race.pick)
  }

  // ---- Điều khiển: chạm hai bên, vuốt, phím ----
  const down = useRef<{ x: number; y: number; id: number } | null>(null)
  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    down.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
  }
  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = down.current
    down.current = null
    if (!d || d.id !== e.pointerId || phaseRef.current !== 'race') return
    const h = handleRef.current
    if (!h) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (dy < -40 && Math.abs(dy) > Math.abs(dx)) h.jump()
    else if (Math.abs(dx) > 40) (dx < 0 ? h.left : h.right)()
    else {
      const rect = e.currentTarget.getBoundingClientRect()
      ;(e.clientX - rect.left < rect.width / 2 ? h.left : h.right)()
    }
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'race') return
      const h = handleRef.current
      if (!h) return
      if (e.key === 'ArrowLeft') h.left()
      else if (e.key === 'ArrowRight') h.right()
      else if (e.key === 'ArrowUp' || e.key === ' ') h.jump()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const placeWord = (p: number) => t.race.places[Math.min(t.race.places.length, p) - 1]
  const finishText = [
    t.race.finish.replace('{place}', placeWord(place)).replace('{apples}', String(earned)),
    newWorld ? t.race.unlocked.replace('{world}', t.race.worlds[newWorld]) : '',
    t.race.walletNow.replace('{n}', String(wallet)),
  ]
    .filter(Boolean)
    .join(' ')
  useEffect(() => {
    if (showResult) {
      const x = window.setTimeout(() => speakText(lang, finishText), 1600)
      return () => window.clearTimeout(x)
    }
  }, [showResult, lang, finishText])

  const shownPlace = phase === 'finished' ? place : (status?.place ?? 1)

  return (
    <div className="rc-game">
      <canvas
        key={attempt}
        ref={canvasRef}
        className="rc-canvas"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (down.current = null)}
      />

      {loading && !failed && (
        <div
          className="glass rc-loading"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(load.progress * 100)}
          aria-label={t.race.loading}
        >
          <span className="rc-loading-icon" aria-hidden="true">🦖</span>
          <span className="rc-loading-title">{t.race.loading}</span>
          <span className="rc-bar">
            <span style={{ width: `${Math.round(load.progress * 100)}%` }} />
          </span>
          <span className="rc-loading-step">
            {t.race.steps[load.step]}
            {load.step === 'download' && load.mb ? ` · ${lang === 'vi' ? load.mb.replace(/\./g, ',') : load.mb}` : ''} ·{' '}
            {Math.round(load.progress * 100)}%
          </span>
        </div>
      )}

      {failed && (
        <button type="button" className="glass rc-retry" onClick={retry}>
          <span className="rc-retry-text">{t.race.failed}</span>
          <span className="rc-retry-button">
            <span aria-hidden="true">↻</span> {t.race.retry}
          </span>
          {errorText && <small className="rc-error">{errorText}</small>}
        </button>
      )}

      {!loading && phase === 'select' && (
        <>
          <div className="rc-top">
            <button type="button" className="glass rc-prompt" onClick={() => speakText(lang, t.race.pick)} aria-label={t.common.replay}>
              <span aria-hidden="true">🔊</span>
              <span>{t.race.pick}</span>
            </button>
            <div className="glass rc-levels" role="group" aria-label={t.common.level}>
              {LEVELS.map((l) => (
                <button key={l} type="button" className={l === level ? 'active' : ''} aria-pressed={l === level} onClick={() => setLevel(l)}>
                  {t.common[l]}
                </button>
              ))}
            </div>
          </div>
          <div className="rc-select">
            <div className="rc-worlds" role="radiogroup" aria-label={t.race.worldPick}>
              {WORLDS.map((w, i) => {
                const locked = i >= unlocked
                return (
                  <button
                    key={w.id}
                    type="button"
                    role="radio"
                    aria-checked={w.id === world}
                    aria-label={`${t.race.worlds[w.id]}${locked ? ` · ${t.race.lockedShort}` : ''}`}
                    className={`glass rc-world rc-world-${w.id}${w.id === world ? ' active' : ''}${locked ? ' locked' : ''}${lockShake === w.id ? ' shake' : ''}`}
                    onClick={() => pickWorld(w.id, i)}
                  >
                    <span className="rc-world-icon" aria-hidden="true">{locked ? '🔒' : w.icon}</span>
                    <span className="rc-world-name">{t.race.worlds[w.id]}</span>
                  </button>
                )
              })}
            </div>
            <div className="rc-select-bar">
              <span className="glass rc-chip rc-wallet" aria-label={t.race.wallet}>
                <span aria-hidden="true">🍎</span>
                <b>{wallet}</b>
              </span>
              <button type="button" className={`glass rc-shop-btn${shopOpen ? ' active' : ''}`} onClick={() => (shopOpen ? setShopOpen(false) : openShop())}>
                <span aria-hidden="true">{shopOpen ? '✓' : '🛍️'}</span> {shopOpen ? t.race.done : t.race.shop}
              </button>
            </div>
            {shopOpen ? (
              <div className="glass rc-shop" role="dialog" aria-label={t.race.shop}>
                <div className="rc-tabs" role="tablist">
                  {SLOTS.map((sl) => (
                    <button key={sl} type="button" role="tab" aria-selected={sl === slot} className={sl === slot ? 'active' : ''} onClick={() => setSlot(sl)}>
                      <span aria-hidden="true">{SLOT_ICON[sl]}</span> {t.race.slots[sl]}
                    </button>
                  ))}
                </div>
                <div className="rc-items">
                  {ITEMS.filter((it) => it.slot === slot).map((it) => {
                    const has = owned.includes(it.id)
                    const on = outfit[it.slot] === it.id
                    return (
                      <button
                        key={it.id}
                        type="button"
                        className={`rc-item${on ? ' on' : ''}${has ? ' owned' : ''}${!has && wallet < it.price ? ' poor' : ''}${shake === it.id ? ' shake' : ''}`}
                        aria-pressed={on}
                        aria-label={`${itemName(it)}${has ? '' : ` · ${it.price} 🍎`}`}
                        onClick={() => tapItem(it)}
                      >
                        {it.slot === 'fur' ? <span className="rc-fur" style={{ background: it.color }} /> : <span className="rc-item-icon">{it.icon}</span>}
                        <span className="rc-price">{on ? '✓' : has ? t.race.wear : `🍎 ${it.price}`}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              <div className="rc-cards" role="radiogroup" aria-label={t.race.pick}>
                {RACERS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    role="radio"
                    aria-checked={r.id === racer}
                    className={`glass rc-card${r.id === racer ? ' active' : ''}`}
                    style={{ ['--rc-color' as string]: r.color }}
                    onClick={() => pick(r.id)}
                  >
                    <img src={r.thumb} alt="" draggable={false} />
                    <span>{t.race.names[r.id]}</span>
                  </button>
                ))}
              </div>
            )}
            <button type="button" className="rc-start" onClick={() => start()}>
              <span aria-hidden="true">🏁</span> {t.race.start}
            </button>
          </div>
        </>
      )}

      {(phase === 'countdown' || (phase === 'race' && count === 0)) && (
        <div className="rc-count" aria-live="assertive">
          <span key={count}>{count > 0 ? count : t.race.go}</span>
        </div>
      )}

      {(phase === 'race' || phase === 'finished') && !showResult && (
        <>
          <div className="rc-hud">
            <div className="glass rc-chip" aria-label={t.race.place}>
              <span aria-hidden="true">🏁</span>
              <b>
                {shownPlace}/{status?.progress.length ?? 4}
              </b>
            </div>
            <div className="glass rc-chip" aria-label={t.race.apples} aria-live="polite">
              <span aria-hidden="true">🍎</span>
              <b key={applePop} className={applePop ? 'pop' : ''}>
                {apples}
              </b>
            </div>
            <div className="glass rc-chip rc-gates" aria-label={`${t.race.gates}: ${results.filter(Boolean).length}/${results.length}`}>
              {results.map((r, i) => (
                <span key={i} className={r === true ? 'on' : r === false ? 'off' : ''}>
                  ★
                </span>
              ))}
            </div>
          </div>
          <div className="glass rc-track" aria-label={t.race.progress}>
            <div className="rc-track-line">
              {status?.progress.map((p) => (
                <span
                  key={p.id}
                  className={`rc-dot${p.me ? ' me' : ''}`}
                  style={{ left: `${p.t * 100}%`, ['--rc-color' as string]: racerById(p.id).color }}
                >
                  {p.me && <img src={racerById(p.id).thumb} alt="" />}
                </span>
              ))}
              <span className="rc-flag" aria-hidden="true">🏁</span>
            </div>
          </div>
        </>
      )}

      {question && phase === 'race' && (
        <button
          type="button"
          className={`glass rc-question${feedback ? ` ${feedback}` : ''}`}
          onClick={() => speakText(lang, questionText(question))}
          aria-label={questionText(question)}
        >
          <span className="rc-q-visual" aria-hidden="true">
            {question.level === 'easy' && question.color && <span className="rc-swatch" style={{ background: COLOR_HEX[question.color] }} />}
            {question.level === 'medium' && <span className="rc-apples">{'🍎'.repeat(question.count ?? 0)}</span>}
            {question.level === 'hard' && (
              <span className="rc-apples">
                {'🍎'.repeat(question.a ?? 0)}
                <b>+</b>
                {'🍎'.repeat(question.b ?? 0)}
                <b>= ?</b>
              </span>
            )}
          </span>
          <span className="rc-q-text">{feedback === 'great' ? t.race.great : feedback === 'wrong' ? t.race.wrong : questionText(question)}</span>
        </button>
      )}

      {phase === 'race' && (
        <div className="rc-controls">
          <button type="button" className="glass rc-btn" aria-label={t.race.left} onClick={() => handleRef.current?.left()}>
            ◀
          </button>
          <button type="button" className="glass rc-btn rc-jump" aria-label={t.race.jump} onClick={() => handleRef.current?.jump()}>
            ⤒<small>{t.race.jump}</small>
          </button>
          <button type="button" className="glass rc-btn" aria-label={t.race.right} onClick={() => handleRef.current?.right()}>
            ▶
          </button>
        </div>
      )}

      {showResult && (
        <FinishScreen
          onReplay={replay}
          onExit={onExit}
          text={finishText}
          onNext={
            nextWorld
              ? () => {
                  // Sang thẳng màn sau (cùng bạn thú, cùng bộ đồ), đếm 3, 2, 1 rồi chạy.
                  setWorld(nextWorld)
                  saveWorld(nextWorld)
                  start(nextWorld)
                }
              : undefined
          }
        />
      )}
    </div>
  )
}
