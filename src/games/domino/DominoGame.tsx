// Trò "Đổ domino" (phần lõi, chính là sân chơi tự do): bé kéo ngón tay vẽ đường trên thảm cỏ 3D, domino mặt cười mọc
// theo nét vẽ; chạm một quân thì quân đó đổ về phía trước và kéo cả dãy đổ theo (cảnh và vật lý: DominoScene.ts).
// Không có thẻ chữ hướng dẫn, không chia mức, không có sao (AGENTS.md). Chưa có quân nào thì bàn tay nhỏ vẽ thử một
// đường trên thảm; vẽ xong thì mũi tên vàng (trong cảnh) chỉ quân cần chạm.
// Ở trên có hai thẻ kính nhỏ: số quân (lúc đổ thì đổi thành số quân đã đổ) và kỷ lục. Ở dưới có nút Xếp mới.
// Hết lượt đổ (mọi quân nằm yên) thì hiện thẻ kết quả: số quân đổ, kỷ lục mới (hoặc kỷ lục cũ), nút Dựng lại (dựng
// mọi quân ở chỗ cũ để đổ lại hay xếp thêm) và Xếp mới (dọn hết). Kỷ lục lưu trên máy, khoá RECORD_KEY.
//
// Lúc tải: thẻ kính giữa màn hình có thanh tiến độ và tên bước (tải trò kèm số MB của file vật lý, khởi động vật lý,
// dựng thảm cỏ). Tiến độ đứng yên quá STALL_MS, hoặc dựng cảnh lỗi, thì tự thử lại một lần; vẫn lỗi thì hiện thẻ báo
// lỗi (kèm chi tiết, chữ nhỏ) và nút "Thử lại". Code cũ bị xoá sau khi đẩy bản mới thì tải lại trang (như Bắn trứng).
//
// Âm thanh: common-great khi đổ hết từ 10 quân trở lên hoặc phá kỷ lục. Tiếng đặt quân, tiếng "tách" kèm nốt nhạc
// khi đổ, chuông vui tổng hợp bằng Web Audio (sfx.ts).

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { playLine } from '../../audio/audio'
import { sfxChime } from '../../audio/sfx'
import { useLanguage } from '../../i18n/useLanguage'
import { loadValue, saveValue } from '../../lib/storage'
import { abortHavokWasm, havokProgress, loadHavokWasm } from '../bowling/havokWasm'
import { GameLoading } from '../shared/GameLoading'
import type { GameProps } from '../shared/session'
import type { DominoHandle } from './DominoScene'
import './domino.css'

/** Tiến độ tải không nhích chút nào trong chừng này thì coi là kẹt. */
const STALL_MS = 20000
/** Kỷ lục số quân đổ trong một lượt, lưu trên máy. */
const RECORD_KEY = 'record-domino'
/** Đổ hết từ chừng này quân trở lên thì bắn pháo kẹo và khen. */
const CELEBRATE_MIN = 10
/** Đánh dấu đã tải lại trang vì lỗi code cũ, để không tải lại mãi. */
const RELOAD_FLAG = 'domino-chunk-reload'

type LoadStep = 'download' | 'physics' | 'scene'
type Result = { fallen: number; total: number; isRecord: boolean }

function isChunkError(e: unknown) {
  const m = e instanceof Error ? e.message : String(e)
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(m)
}

export function DominoGame(_props: GameProps) {
  const { lang, t } = useLanguage()
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [errorText, setErrorText] = useState('')
  const [load, setLoad] = useState<{ step: LoadStep; progress: number; mb: string }>({ step: 'download', progress: 0, mb: '' })
  const [attempt, setAttempt] = useState(0)
  const autoRetried = useRef(false)

  const [count, setCount] = useState(0)
  const [running, setRunning] = useState(false)
  const [fallen, setFallen] = useState(0)
  const [drawing, setDrawing] = useState(false)
  const [record, setRecord] = useState(() => loadValue<number>(RECORD_KEY, 0))
  const [result, setResult] = useState<Result | null>(null)

  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hudRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<DominoHandle | null>(null)

  const langRef = useRef(lang)
  const textRef = useRef(t)
  useLayoutEffect(() => {
    langRef.current = lang
    textRef.current = t
  })

  const onRunEnd = (n: number, total: number) => {
    setRunning(false)
    sceneRef.current?.setEnabled(false)
    const best = loadValue<number>(RECORD_KEY, 0)
    const isRecord = n > 0 && n > best
    if (isRecord) {
      saveValue(RECORD_KEY, n)
      setRecord(n)
    }
    if (isRecord || (n === total && n >= CELEBRATE_MIN)) {
      sceneRef.current?.celebrate()
      sfxChime()
      playLine(langRef.current, 'common-great')
    }
    // Đợi một chút cho bé ngắm cả dãy nằm xuống rồi mới hiện thẻ kết quả.
    window.setTimeout(() => setResult({ fallen: n, total, isRecord }), 700)
  }
  const runEndRef = useRef(onRunEnd)
  useLayoutEffect(() => {
    runEndRef.current = onRunEnd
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
          onRunEnd: (n, total) => runEndRef.current(n, total),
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
        setCount(0)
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
  }, [loading])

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

      {!loading && !failed && (
        <>
          <div ref={hudRef} className="dm-hud">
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
          </div>

          {count === 0 && !drawing && !result && (
            <div className="dm-draw-hint" aria-hidden="true">
              <svg viewBox="0 0 300 160" className="dm-draw-path">
                <path d="M20 120 C 80 20, 140 20, 160 80 S 250 150, 280 40" />
              </svg>
              <span className="dm-draw-hand">👆</span>
            </div>
          )}

          <div ref={barRef} className="dm-bar">
            {count > 0 && !running && !result && (
              <button type="button" className="glass dm-btn" onClick={clearAll} aria-label={td.clear}>
                <span aria-hidden="true">🧹</span>
              </button>
            )}
          </div>

          {result && (
            <div className="glass dm-result" role="dialog" aria-live="polite">
              <span className="dm-result-title">
                {result.fallen === result.total && result.fallen > 0 ? td.allDown : td.result.replace('{n}', String(result.fallen))}
              </span>
              {result.fallen === result.total && result.fallen > 0 && (
                <span className="dm-result-score">{td.result.replace('{n}', String(result.fallen))}</span>
              )}
              <span className="dm-result-best">
                {result.isRecord ? `🏆 ${td.newRecord}` : `${td.record}: ${record}`}
              </span>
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
        </>
      )}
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
