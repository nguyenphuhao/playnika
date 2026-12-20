// Trò "Đổ domino" cho bé: bản đồ màn, các màn nối domino tới đích, và sân chơi tự do.
// Cảnh 3D và vật lý nằm ở DominoScene.ts, dữ liệu các màn ở levels.ts.
//
// - Bản đồ màn (mở trò là thấy): các nút tròn kính mờ nối bằng đường chấm, từ màn 1 đi lên, cuối đường là cổng Sân
//   chơi tự do. Màn chưa mở có ổ khoá; màn đang chờ chơi nhấp nháy; màn đã qua có viên kẹo. Thẻ kẹo ở trên.
// - Màn (10 màn, levels.ts): đường domino có sẵn, chỗ trống là quân trắng mờ nhấp nháy; bé chạm (hoặc kéo ngón tay
//   qua) để lấp, rồi chạm quân đầu. Chuỗi đổ (qua cầu thang, ngã ba, bóng lăn, quân khổng lồ, bập bênh) tới mọi đích
//   (nút đỏ, chuông rung hay hộp quà bật nắp): thẻ kết quả (khen, số kẹo nhận được, Màn tiếp, Chơi lại, Về bản đồ). Đổ mà không tới đích thì nghe "Thử lại nhé", các quân tự dựng lại, chỗ trống giữ
//   nguyên những quân đã lấp; mũi tên chỉ chỗ trống còn lại.
// - Sân chơi tự do: bé tự vẽ đường domino (phần lõi ở bước 1), có thẻ số quân, kỷ lục, nút Xếp mới.
// - Cửa hàng (nút 🛍️ trên bản đồ, dữ liệu ở shop.ts): đổi kẹo lấy bộ domino (màu, hoa văn) và âm thanh khi đổ.
//   Chạm món đã có thì dùng; chưa có mà đủ kẹo thì mua và dùng luôn; thiếu kẹo thì ô mờ, ghi số kẹo còn thiếu.
//   Chạm món âm thanh thì nghe thử.
// Không có thẻ chữ hướng dẫn, không có thanh sao (AGENTS.md).
//
// Kẹo: qua màn được số kẹo bằng số quân đã đổ. Tiến độ (số màn đã mở, màn đã qua, tổng kẹo) lưu trên máy, khoá
// PROGRESS_KEY; kỷ lục sân chơi tự do ở khoá RECORD_KEY. Cổng Sân chơi tự do đang mở sẵn (FREE_NEEDS = 0); muốn bé
// qua đủ màn mới mở cổng thì đặt FREE_NEEDS bằng số màn phải qua.
//
// Lúc tải: thẻ kính giữa màn hình có thanh tiến độ và tên bước (tải trò kèm số MB của file vật lý, khởi động vật lý,
// dựng thảm cỏ). Tiến độ đứng yên quá STALL_MS, hoặc dựng cảnh lỗi, thì tự thử lại một lần; vẫn lỗi thì hiện thẻ báo
// lỗi (kèm chi tiết, chữ nhỏ) và nút "Thử lại". Code cũ bị xoá sau khi đẩy bản mới thì tải lại trang (như Bắn trứng).
//
// Âm thanh: common-great khi tới đích, khi đổ hết từ 10 quân trở lên hay phá kỷ lục ở sân chơi tự do; common-retry
// khi đổ mà chưa tới đích. Tiếng đặt quân, tiếng "tách" kèm nốt nhạc khi đổ, chuông vui tổng hợp bằng Web Audio.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { playLine } from '../../audio/audio'
import { sfxBoing, sfxChime, sfxClack } from '../../audio/sfx'
import { useLanguage } from '../../i18n/useLanguage'
import { loadValue, saveValue } from '../../lib/storage'
import { abortHavokWasm, havokProgress, loadHavokWasm } from '../bowling/havokWasm'
import { GameLoading } from '../shared/GameLoading'
import type { GameProps } from '../shared/session'
import type { DominoHandle } from './DominoScene'
import { LEVELS } from './levels'
import { isOwned, loadShop, saveShop, SKINS, SOUNDS, type ShopState, type SkinId, type SoundId } from './shop'
import './domino.css'

/** Tiến độ tải không nhích chút nào trong chừng này thì coi là kẹt. */
const STALL_MS = 20000
/** Kỷ lục số quân đổ trong một lượt ở sân chơi tự do, lưu trên máy. */
const RECORD_KEY = 'record-domino'
/** Tiến độ các màn và số kẹo, lưu trên máy. */
const PROGRESS_KEY = 'domino-progress'
/** Số màn phải qua để mở cổng Sân chơi tự do (0: mở sẵn). */
const FREE_NEEDS = 0
/** Sân chơi tự do: đổ hết từ chừng này quân trở lên thì bắn pháo kẹo và khen. */
const CELEBRATE_MIN = 10
/** Đổ mà chưa tới đích: chờ chừng này (ms) rồi dựng lại các quân. */
const RETRY_MS = 1300
/** Đánh dấu đã tải lại trang vì lỗi code cũ, để không tải lại mãi. */
const RELOAD_FLAG = 'domino-chunk-reload'

type LoadStep = 'download' | 'physics' | 'scene'
type Screen = { kind: 'map' } | { kind: 'level'; index: number } | { kind: 'free' }
type Progress = { open: number; cleared: number[]; candies: number }
type Result =
  | { kind: 'free'; fallen: number; total: number; isRecord: boolean }
  | { kind: 'level'; index: number; candies: number }

function isChunkError(e: unknown) {
  const m = e instanceof Error ? e.message : String(e)
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(m)
}

function loadProgress(): Progress {
  const p = loadValue<Partial<Progress>>(PROGRESS_KEY, {})
  return {
    open: Math.min(LEVELS.length, Math.max(1, p.open ?? 1)),
    cleared: Array.isArray(p.cleared) ? p.cleared : [],
    candies: p.candies ?? 0,
  }
}

export function DominoGame(_props: GameProps) {
  const { lang, t } = useLanguage()
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [errorText, setErrorText] = useState('')
  const [load, setLoad] = useState<{ step: LoadStep; progress: number; mb: string }>({ step: 'download', progress: 0, mb: '' })
  const [attempt, setAttempt] = useState(0)
  const autoRetried = useRef(false)

  const [screen, setScreen] = useState<Screen>({ kind: 'map' })
  const [progress, setProgress] = useState(loadProgress)
  const [count, setCount] = useState(0)
  const [running, setRunning] = useState(false)
  const [fallen, setFallen] = useState(0)
  const [drawing, setDrawing] = useState(false)
  const [record, setRecord] = useState(() => loadValue<number>(RECORD_KEY, 0))
  const [result, setResult] = useState<Result | null>(null)
  const [shop, setShop] = useState(loadShop)
  const [shopOpen, setShopOpen] = useState(false)

  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hudRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<DominoHandle | null>(null)
  const timers = useRef<number[]>([])

  const langRef = useRef(lang)
  const textRef = useRef(t)
  const screenRef = useRef(screen)
  const shopRef = useRef(shop)
  useLayoutEffect(() => {
    langRef.current = lang
    textRef.current = t
    screenRef.current = screen
    shopRef.current = shop
  })

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }
  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id))
    timers.current = []
  }
  useEffect(() => clearTimers, [])

  /** Mở một màn hình: dựng cảnh tương ứng trong DominoScene. */
  const open = (next: Screen) => {
    clearTimers()
    setResult(null)
    setRunning(false)
    setFallen(0)
    setScreen(next)
    const h = sceneRef.current
    if (!h) return
    h.setSkin(shopRef.current.skin)
    h.setSound(shopRef.current.sound)
    if (next.kind === 'level') h.setMode({ kind: 'level', level: LEVELS[next.index] })
    else h.setMode({ kind: next.kind === 'free' ? 'free' : 'idle' })
    h.setEnabled(next.kind !== 'map')
  }

  const onGoal = () => {
    sfxChime()
    playLine(langRef.current, 'common-great')
  }

  const onRunEnd = (n: number, total: number, goal: boolean) => {
    setRunning(false)
    const h = sceneRef.current
    const sc = screenRef.current
    if (sc.kind === 'level') {
      if (!goal) {
        // Chưa tới đích: dựng lại các quân (giữ những chỗ trống đã lấp), cho bé thử tiếp.
        playLine(langRef.current, 'common-retry')
        later(() => {
          sceneRef.current?.rebuild()
          setFallen(0)
        }, RETRY_MS)
        return
      }
      h?.setEnabled(false)
      const index = sc.index
      setProgress((p) => {
        const next: Progress = {
          open: Math.min(LEVELS.length, Math.max(p.open, index + 2)),
          cleared: p.cleared.includes(index) ? p.cleared : [...p.cleared, index],
          candies: p.candies + n,
        }
        saveValue(PROGRESS_KEY, next)
        return next
      })
      later(() => setResult({ kind: 'level', index, candies: n }), 900)
      return
    }
    // Sân chơi tự do.
    h?.setEnabled(false)
    const best = loadValue<number>(RECORD_KEY, 0)
    const isRecord = n > 0 && n > best
    if (isRecord) {
      saveValue(RECORD_KEY, n)
      setRecord(n)
    }
    if (isRecord || (n === total && n >= CELEBRATE_MIN)) {
      h?.celebrate()
      sfxChime()
      playLine(langRef.current, 'common-great')
    }
    // Đợi một chút cho bé ngắm cả dãy nằm xuống rồi mới hiện thẻ kết quả.
    later(() => setResult({ kind: 'free', fallen: n, total, isRecord }), 700)
  }
  const handlers = useRef({ onRunEnd, onGoal })
  useLayoutEffect(() => {
    handlers.current = { onRunEnd, onGoal }
  })

  // ---------- Dựng cảnh 3D (tải Babylon.js khi mở trò; file vật lý tải song song) ----------
  useEffect(() => {
    let cancelled = false
    let handle: DominoHandle | null = null
    let codeDone = false
    let step: LoadStep = 'download'
    let stepStart = performance.now()
    let lastSig = ''
    let lastChange = performance.now()
    const fail = (e: unknown) => {
      if (cancelled) return
      cancelled = true
      window.clearInterval(watch)
      abortHavokWasm()
      console.error('Domino: không dựng được cảnh', e)
      handle?.destroy()
      handle = null
      sceneRef.current = null
      // Code cũ đã bị xoá sau khi đẩy bản mới: tải lại trang một lần, không import lại.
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
    // Thanh tiến độ: tải code 20%, tải wasm 50%, khởi động vật lý 10%, dựng cảnh 20% (nhích dần theo thời gian).
    const watch = window.setInterval(() => {
      const w = havokProgress()
      const now = performance.now()
      let progress = (codeDone ? 0.2 : 0) + 0.5 * w
      if (step === 'scene') progress = 0.8 + 0.18 * (1 - Math.exp(-(now - stepStart) / 2500))
      else if (step === 'physics' && w >= 1) progress = 0.75
      const shown: LoadStep = step === 'scene' ? 'scene' : !codeDone || w < 1 ? 'download' : step
      setLoad({ step: shown, progress, mb: `${(w * 2.1).toFixed(1)}/2.1 MB` })
      const sig = `${codeDone}|${Math.round(w * 200)}|${step}|${step === 'scene' ? Math.floor((now - stepStart) / 1000) : ''}`
      if (sig !== lastSig) {
        lastSig = sig
        lastChange = now
      } else if (now - lastChange > STALL_MS) {
        const td = textRef.current.domino
        fail(new Error(`${td.stuck}: ${td.steps[shown]} (${Math.round(progress * 100)}%)`))
      }
    }, 250)
    loadHavokWasm().catch(() => {})
    import('./DominoScene')
      .then(({ createDominoScene }) => {
        codeDone = true
        if (cancelled || !canvasRef.current) return null
        return createDominoScene(canvasRef.current, {
          onStage: (s) => {
            step = s
            stepStart = performance.now()
          },
          onCount: setCount,
          onDrawing: setDrawing,
          onRunStart: () => {
            setFallen(0)
            setRunning(true)
          },
          onFall: setFallen,
          onGoal: () => handlers.current.onGoal(),
          onRunEnd: (n, total, goal) => handlers.current.onRunEnd(n, total, goal),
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
        // Dựng lại màn hình đang mở (lần đầu là bản đồ; bấm "Thử lại" thì giữ màn đang chơi).
        const sc = screenRef.current
        h.setSkin(shopRef.current.skin)
        h.setSound(shopRef.current.sound)
        if (sc.kind === 'level') h.setMode({ kind: 'level', level: LEVELS[sc.index] })
        else h.setMode({ kind: sc.kind === 'free' ? 'free' : 'idle' })
        h.setEnabled(sc.kind !== 'map')
        setRunning(false)
        setResult(null)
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

  // ---------- Chừa chỗ cho thẻ ở trên và nút ở dưới ----------
  useEffect(() => {
    if (loading) return
    const host = hostRef.current
    if (!host) return
    const update = () => {
      const box = host.getBoundingClientRect()
      const top = hudRef.current ? hudRef.current.getBoundingClientRect().bottom - box.top : 0
      const bottom = barRef.current ? box.bottom - barRef.current.getBoundingClientRect().top : 0
      sceneRef.current?.setInsets(Math.max(0, top), Math.max(0, bottom))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(host)
    if (hudRef.current) ro.observe(hudRef.current)
    if (barRef.current) ro.observe(barRef.current)
    return () => ro.disconnect()
  }, [loading, screen.kind])

  /** Chạm một món trong cửa hàng: đã có thì dùng; chưa có mà đủ kẹo thì mua và dùng luôn; thiếu kẹo thì kêu "boing". */
  const pickItem = (kind: 'skin' | 'sound', id: SkinId | SoundId, price: number) => {
    const apply = (next: ShopState) => {
      setShop(next)
      saveShop(next)
      if (kind === 'sound') {
        // Nghe thử: bốn tiếng đổ liên tiếp.
        for (let i = 0; i < 4; i++) window.setTimeout(() => sfxClack(i, id as SoundId), i * 160)
      }
    }
    const cur = shopRef.current
    const select = (st: ShopState): ShopState => (kind === 'skin' ? { ...st, skin: id as SkinId } : { ...st, sound: id as SoundId })
    if (isOwned(cur, id)) {
      apply(select(cur))
      return
    }
    if (progress.candies < price) {
      sfxBoing()
      return
    }
    const nextProgress = { ...progress, candies: progress.candies - price }
    setProgress(nextProgress)
    saveValue(PROGRESS_KEY, nextProgress)
    apply(select({ ...cur, owned: [...cur.owned, id] }))
    sfxChime()
    playLine(lang, 'common-great')
  }

  const rebuild = () => {
    setResult(null)
    sceneRef.current?.rebuild()
    sceneRef.current?.setEnabled(true)
  }

  const clearAll = () => {
    setResult(null)
    sceneRef.current?.clear()
    sceneRef.current?.setEnabled(true)
  }

  const retry = () => {
    if (isChunkError(errorText)) {
      window.location.reload()
      return
    }
    setFailed(false)
    setErrorText('')
    setLoading(true)
    setLoad({ step: 'download', progress: 0, mb: '' })
    setAttempt((a) => a + 1)
  }

  const td = t.domino
  const mb = lang === 'vi' ? load.mb.replace(/\./g, ',') : load.mb
  const stepText = `${td.steps[load.step]}${load.step === 'download' && load.mb ? ` · ${mb}` : ''}`
  const ready = !loading && !failed

  return (
    <div ref={hostRef} className="dm-game">
      <canvas key={attempt} ref={canvasRef} className="dm-canvas" aria-label={td.field} />

      {(loading || failed) && (
        <GameLoading
          icon={<DominoIcon />}
          title={td.loading}
          progress={load.progress}
          step={stepText}
          failed={failed ? { title: td.failed, detail: errorText, retry: td.retry, onRetry: retry } : undefined}
        />
      )}

      {ready && screen.kind === 'map' && !shopOpen && (
        <LevelMap
          progress={progress}
          onPlay={(index) => open({ kind: 'level', index })}
          onFree={() => open({ kind: 'free' })}
          onShop={() => setShopOpen(true)}
        />
      )}

      {ready && screen.kind === 'map' && shopOpen && (
        <ShopPanel shop={shop} candies={progress.candies} onPick={pickItem} onClose={() => setShopOpen(false)} />
      )}

      {ready && screen.kind !== 'map' && (
        <>
          <div ref={hudRef} className="dm-hud">
            {screen.kind === 'level' ? (
              <>
                <span className="glass dm-chip" aria-label={td.level.replace('{n}', String(screen.index + 1))}>
                  <span aria-hidden="true">🚩</span>
                  <b>{screen.index + 1}</b>
                </span>
                <span className="glass dm-chip" aria-label={`${td.candies}: ${progress.candies}`}>
                  <span aria-hidden="true">🍬</span>
                  <b key={progress.candies} className="pop">
                    {progress.candies}
                  </b>
                </span>
              </>
            ) : (
              <>
                <span className="glass dm-chip" aria-label={`${running ? td.fallen : td.count}: ${running ? fallen : count}`}>
                  <span className="dm-chip-icon" aria-hidden="true">
                    <DominoIcon />
                  </span>
                  <b key={running ? fallen : count} className={running ? 'pop' : undefined}>
                    {running ? fallen : count}
                  </b>
                </span>
                <span className="glass dm-chip" aria-label={`${td.record}: ${record}`}>
                  <span aria-hidden="true">🏆</span>
                  <b>{record}</b>
                </span>
              </>
            )}
          </div>

          {screen.kind === 'free' && count === 0 && !drawing && !result && (
            <div className="dm-draw-hint" aria-hidden="true">
              <svg viewBox="0 0 300 160" className="dm-draw-path">
                <path d="M20 120 C 80 20, 140 20, 160 80 S 250 150, 280 40" />
              </svg>
              <span className="dm-draw-hand">👆</span>
            </div>
          )}

          <div ref={barRef} className="dm-bar">
            {!running && !result && (
              <button type="button" className="glass dm-btn" onClick={() => open({ kind: 'map' })} aria-label={td.map}>
                <span aria-hidden="true">🗺️</span>
              </button>
            )}
            {screen.kind === 'free' && count > 0 && !running && !result && (
              <button type="button" className="glass dm-btn" onClick={clearAll} aria-label={td.clear}>
                <span aria-hidden="true">🧹</span>
              </button>
            )}
          </div>

          {result?.kind === 'free' && (
            <div className="glass dm-result" role="dialog" aria-live="polite">
              <span className="dm-result-title">
                {result.fallen === result.total && result.fallen > 0 ? td.allDown : td.result.replace('{n}', String(result.fallen))}
              </span>
              {result.fallen === result.total && result.fallen > 0 && (
                <span className="dm-result-score">{td.result.replace('{n}', String(result.fallen))}</span>
              )}
              <span className="dm-result-best">{result.isRecord ? `🏆 ${td.newRecord}` : `${td.record}: ${record}`}</span>
              <div className="dm-result-actions">
                <button type="button" className="dm-action primary" onClick={rebuild}>
                  ↺ {td.rebuild}
                </button>
                <button type="button" className="dm-action" onClick={clearAll}>
                  🧹 {td.clear}
                </button>
              </div>
            </div>
          )}

          {result?.kind === 'level' && (
            <div className="glass dm-result" role="dialog" aria-live="polite">
              <span className="dm-result-title">🎉 {td.win}</span>
              <span className="dm-result-score">🍬 {td.gotCandies.replace('{n}', String(result.candies))}</span>
              <div className="dm-result-actions">
                {result.index + 1 < LEVELS.length && (
                  <button type="button" className="dm-action primary" onClick={() => open({ kind: 'level', index: result.index + 1 })}>
                    ▶ {td.next}
                  </button>
                )}
                <button type="button" className="dm-action" onClick={() => open({ kind: 'level', index: result.index })}>
                  ↺ {td.replay}
                </button>
                <button
                  type="button"
                  className={`dm-action${result.index + 1 < LEVELS.length ? '' : ' primary'}`}
                  onClick={() => open({ kind: 'map' })}
                >
                  🗺️ {td.map}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** Bản đồ màn: nút tròn nối bằng đường chấm, màn 1 ở dưới, cổng Sân chơi tự do ở trên cùng (màn ngang: trái → phải). */
function LevelMap({
  progress,
  onPlay,
  onFree,
  onShop,
}: {
  progress: Progress
  onPlay: (i: number) => void
  onFree: () => void
  onShop: () => void
}) {
  const { t } = useLanguage()
  const td = t.domino
  const [wide, setWide] = useState(() => window.innerWidth > window.innerHeight * 1.2)
  useEffect(() => {
    const onResize = () => setWide(window.innerWidth > window.innerHeight * 1.2)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const n = LEVELS.length + 1
  // Chỗ từng nút (phần trăm của khung bản đồ): đi dích dắc.
  const spots = Array.from({ length: n }, (_, i) => {
    const along = 10 + (i / (n - 1)) * 80
    const side = i % 2 === 0 ? 34 : 66
    return wide ? { x: along, y: side } : { x: side, y: 100 - along }
  })
  const freeOpen = progress.cleared.length >= FREE_NEEDS
  const nextToPlay = LEVELS.findIndex((_, i) => !progress.cleared.includes(i) && i < progress.open)

  return (
    <div className={`dm-map${wide ? ' wide' : ''}`}>
      <div className="dm-hud dm-map-hud">
        <span className="glass dm-chip" aria-label={`${td.candies}: ${progress.candies}`}>
          <span aria-hidden="true">🍬</span>
          <b>{progress.candies}</b>
        </span>
        <button type="button" className="glass dm-chip dm-shop-btn" onClick={onShop} aria-label={td.shop}>
          <span aria-hidden="true">🛍️</span>
        </button>
      </div>
      <div className="dm-map-board" role="list" aria-label={td.map}>
        <svg className="dm-map-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={spots.map((s) => `${s.x},${s.y}`).join(' ')} />
        </svg>
        {LEVELS.map((_, i) => {
          const locked = i >= progress.open
          const cleared = progress.cleared.includes(i)
          return (
            <button
              key={i}
              type="button"
              role="listitem"
              className={`glass dm-node${locked ? ' locked' : ''}${i === nextToPlay ? ' current' : ''}`}
              style={{ left: `${spots[i].x}%`, top: `${spots[i].y}%` }}
              disabled={locked}
              onClick={() => onPlay(i)}
              aria-label={`${td.level.replace('{n}', String(i + 1))}${locked ? ` · ${td.locked}` : ''}`}
            >
              <span className="dm-node-num">{locked ? '🔒' : i + 1}</span>
              {cleared && (
                <span className="dm-node-badge" aria-hidden="true">
                  🍬
                </span>
              )}
            </button>
          )
        })}
        <button
          type="button"
          role="listitem"
          className={`glass dm-node dm-node-free${freeOpen ? '' : ' locked'}`}
          style={{ left: `${spots[n - 1].x}%`, top: `${spots[n - 1].y}%` }}
          disabled={!freeOpen}
          onClick={onFree}
          aria-label={`${td.free}${freeOpen ? '' : ` · ${td.locked}`}`}
        >
          <span className="dm-node-num" aria-hidden="true">
            {freeOpen ? '✏️' : '🔒'}
          </span>
        </button>
      </div>
    </div>
  )
}

/**
 * Cửa hàng: hai hàng món (bộ domino, âm thanh). Mỗi món là một ô kính: hình xem trước, tên, và giá kẹo (chưa có),
 * hoặc dấu ✓ (đang dùng). Thiếu kẹo thì ô mờ đi, ghi số kẹo còn thiếu.
 */
function ShopPanel({
  shop,
  candies,
  onPick,
  onClose,
}: {
  shop: ShopState
  candies: number
  onPick: (kind: 'skin' | 'sound', id: SkinId | SoundId, price: number) => void
  onClose: () => void
}) {
  const { t } = useLanguage()
  const td = t.domino
  const tile = (kind: 'skin' | 'sound', id: SkinId | SoundId, price: number, preview: ReactNode) => {
    const owned = isOwned(shop, id)
    const using = kind === 'skin' ? shop.skin === id : shop.sound === id
    const short = !owned && candies < price
    const name = td.items[id]
    const state = using ? td.using : owned ? td.use : short ? td.needMore.replace('{n}', String(price - candies)) : `${price} 🍬`
    return (
      <button
        key={id}
        type="button"
        className={`dm-item${using ? ' using' : ''}${short ? ' short' : ''}`}
        onClick={() => onPick(kind, id, price)}
        aria-label={`${name} · ${state}`}
        aria-pressed={using}
      >
        <span className="dm-item-preview" aria-hidden="true">
          {preview}
        </span>
        <span className="dm-item-name">{name}</span>
        <span className="dm-item-price" aria-hidden="true">
          {using ? '✓' : owned ? '' : `🍬 ${price}`}
        </span>
      </button>
    )
  }
  return (
    <div className="dm-shop">
      <div className="glass dm-shop-card" role="dialog" aria-label={td.shop}>
        <div className="dm-shop-head">
          <span className="dm-shop-title">🛍️ {td.shop}</span>
          <span className="dm-shop-candies" aria-label={`${td.candies}: ${candies}`}>
            🍬 <b>{candies}</b>
          </span>
          <button type="button" className="dm-shop-close" onClick={onClose} aria-label={td.close}>
            ✕
          </button>
        </div>
        <span className="dm-shop-label">{td.skins}</span>
        <div className="dm-shop-row">
          {SKINS.map((k) =>
            tile(
              'skin',
              k.id,
              k.price,
              <svg viewBox="0 0 60 48">
                {k.palette.slice(0, 3).map((c, i) => (
                  <rect key={i} x={6 + i * 17} y={8} width={13} height={34} rx={4} fill={c} />
                ))}
                <text x="52" y="44" fontSize="16" textAnchor="middle">
                  {k.icon}
                </text>
              </svg>,
            ),
          )}
        </div>
        <span className="dm-shop-label">{td.sounds}</span>
        <div className="dm-shop-row">
          {SOUNDS.map((k) => tile('sound', k.id, k.price, <span className="dm-item-icon">{k.icon}</span>))}
        </div>
      </div>
    </div>
  )
}

/** Ba quân domino đang đổ, dùng cho thẻ tải và thẻ số quân. */
function DominoIcon() {
  return (
    <svg viewBox="0 0 48 48" className="dm-icon">
      <rect x="4" y="12" width="10" height="28" rx="3" fill="#ff5d73" />
      <rect x="18" y="12" width="10" height="28" rx="3" fill="#ffd23f" transform="rotate(18 23 40)" />
      <rect x="32" y="12" width="10" height="28" rx="3" fill="#4aa8ff" transform="rotate(40 37 40)" />
    </svg>
  )
}
