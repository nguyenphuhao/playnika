// Màn xem truyện hoạt hình 3D "Máy Bay Container giải cứu thành phố" (RescueScene.ts). Không có chữ, không có lời đọc.
// Cảnh phủ kín màn hình; nút ⏸/▶ và thanh tiến độ là kính mờ ở mép dưới (theo AGENTS.md); xem hết thì hiện nút ↻ xem lại.
// Lúc tải: thẻ kính giữa màn hình có thanh tiến độ và tên bước (tải truyện, dựng cảnh). Tiến độ đứng yên quá STALL_MS
// hoặc dựng cảnh lỗi thì tự thử lại một lần, rồi báo lỗi kèm nút "Thử lại". Lỗi tải file code (web vừa cập nhật) thì
// tải lại trang một lần. Lớp CSS dùng tiền tố rs-.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PlayScreen } from '../../components/PlayScreen'
import { useLanguage } from '../../i18n/useLanguage'
import { RESCUE } from '../films'
import type { RescueHandle } from './RescueScene'
import '../../games/shared/game.css'
import './rescue.css'

const STALL_MS = 20000
const RELOAD_FLAG = 'rescue-chunk-reload'

type LoadStep = 'download' | 'scene'

const TEXT = {
  vi: { loading: 'Đang tải truyện', steps: { download: 'Đang tải truyện', scene: 'Đang dựng cảnh' }, stuck: 'Tải bị kẹt', failed: 'Chưa mở được truyện', retry: 'Thử lại', play: 'Xem tiếp', pause: 'Tạm dừng', replay: 'Xem lại' },
  en: { loading: 'Loading story', steps: { download: 'Loading story', scene: 'Building the scene' }, stuck: 'Loading got stuck', failed: 'Could not open the story', retry: 'Try again', play: 'Play', pause: 'Pause', replay: 'Watch again' },
}

function isChunkError(e: unknown) {
  const m = e instanceof Error ? e.message : String(e)
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(m)
}

export function RescueScreen({ onBack }: { onBack: () => void }) {
  const { lang } = useLanguage()
  const tx = TEXT[lang]
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const handleRef = useRef<RescueHandle | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [errorText, setErrorText] = useState('')
  const [load, setLoad] = useState<{ step: LoadStep; progress: number }>({ step: 'download', progress: 0 })
  const [playing, setPlaying] = useState(false)
  const [ended, setEnded] = useState(false)
  const [progress, setProgress] = useState(0)
  const autoRetried = useRef(false)
  const txRef = useRef(tx)
  useLayoutEffect(() => {
    txRef.current = tx
  })

  useEffect(() => {
    let cancelled = false
    let handle: RescueHandle | null = null
    let step: LoadStep = 'download'
    let stepStart = performance.now()
    let assetK = 0
    let lastK = -1
    let lastMove = performance.now()
    const fail = (e: unknown) => {
      if (cancelled) return
      window.clearInterval(watch)
      console.error('Rescue: không dựng được cảnh', e)
      handle?.destroy()
      handle = null
      handleRef.current = null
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
    // Tải code 0–30% (nhích theo thời gian), dựng cảnh 30–100% theo số mô hình đã tải.
    const watch = window.setInterval(() => {
      const now = performance.now()
      const progress = step === 'download' ? 0.3 * (1 - Math.exp(-(now - stepStart) / 2500)) : 0.3 + 0.68 * Math.max(assetK, 0.9 * (1 - Math.exp(-(now - stepStart) / 6000)) * 0.5)
      if (Math.abs(progress - lastK) > 0.002) {
        lastK = progress
        lastMove = now
      }
      setLoad({ step, progress })
      if (now - lastMove > STALL_MS) fail(new Error(`${txRef.current.stuck}: ${txRef.current.steps[step]} (${Math.round(progress * 100)}%)`))
    }, 250)
    import('./RescueScene')
      .then(({ createRescueScene }) => {
        if (cancelled || !canvasRef.current) return null
        step = 'scene'
        stepStart = performance.now()
        return createRescueScene(canvasRef.current, {
          onLoad: (k) => {
            assetK = k
          },
          onEnd: () => {
            setEnded(true)
            setPlaying(false)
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
        handleRef.current = h
        setLoading(false)
        // Bản dev: ?t=<giây> nhảy tới đoạn đó, ?pause=1 dừng lại (để chụp từng cảnh).
        const q = new URLSearchParams(window.location.search)
        if (import.meta.env.DEV) (window as unknown as { __rescue?: RescueHandle }).__rescue = h
        if (import.meta.env.DEV && q.has('t')) h.seek(Number(q.get('t')))
        if (import.meta.env.DEV && q.has('pause')) return
        h.play()
        setPlaying(true)
      })
      .catch(fail)
    return () => {
      cancelled = true
      window.clearInterval(watch)
      handle?.destroy()
      handleRef.current = null
    }
  }, [attempt])

  // Thanh tiến độ của truyện.
  useEffect(() => {
    if (loading) return
    const id = window.setInterval(() => setProgress(handleRef.current?.progress() ?? 0), 250)
    return () => window.clearInterval(id)
  }, [loading])

  // Ẩn app thì tạm dừng.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden && handleRef.current?.playing) {
        handleRef.current.pause()
        setPlaying(false)
      }
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])

  const toggle = () => {
    const h = handleRef.current
    if (!h) return
    if (h.playing) {
      h.pause()
      setPlaying(false)
    } else {
      h.play()
      setPlaying(true)
      setEnded(false)
    }
  }

  const replay = () => {
    handleRef.current?.restart()
    setEnded(false)
    setPlaying(true)
  }

  const retry = () => {
    if (isChunkError(errorText)) {
      window.location.reload()
      return
    }
    setFailed(false)
    setErrorText('')
    setLoading(true)
    setAttempt((a) => a + 1)
  }

  return (
    <PlayScreen title={RESCUE.title[lang]} color={RESCUE.color} page={{ kind: 'story', id: RESCUE.id }} onBack={onBack} immersive>
      <div className="rs-film">
        <canvas key={attempt} ref={canvasRef} className="rs-canvas" onClick={() => !loading && !ended && toggle()} />
        {loading && !failed && (
          <div className="glass rs-loading" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(load.progress * 100)} aria-label={tx.loading}>
            <span className="rs-loading-icon" aria-hidden="true">
              🛩️
            </span>
            <span className="rs-loading-title">{tx.loading}</span>
            <span className="rs-bar">
              <span style={{ width: `${Math.round(load.progress * 100)}%` }} />
            </span>
            <span className="rs-loading-step">
              {tx.steps[load.step]} · {Math.round(load.progress * 100)}%
            </span>
          </div>
        )}
        {failed && (
          <div className="glass rs-loading" role="alert">
            <span className="rs-loading-title">{tx.failed}</span>
            <button type="button" className="glass rs-retry" onClick={retry}>
              {tx.retry}
            </button>
            {errorText && <span className="rs-error">{errorText}</span>}
          </div>
        )}
        {!loading && !failed && (
          <div className="rs-controls">
            <button type="button" className="glass rs-btn" onClick={ended ? replay : toggle} aria-label={ended ? tx.replay : playing ? tx.pause : tx.play}>
              {ended ? '↻' : playing ? '❚❚' : '▶'}
            </button>
            <span className="glass rs-progress" aria-hidden="true">
              <span style={{ width: `${progress * 100}%` }} />
            </span>
          </div>
        )}
        {ended && (
          <button type="button" className="glass rs-replay" onClick={replay} aria-label={tx.replay}>
            ↻
          </button>
        )}
      </div>
    </PlayScreen>
  )
}
