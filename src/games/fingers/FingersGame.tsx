// Trò "Cộng ngón tay": hai bàn tay hoạt hình giơ sẵn ngón (tay trái a ngón, tay phải b ngón),
// ở giữa có dấu cộng, dưới là phép tính "2 + 1 = ?".
// Bé chạm từng ngón đang giơ để đếm, đếm hết tay trái rồi mới tới tay phải (giọng đọc số theo từng
// lần chạm; chạm tay phải khi chưa đếm xong tay trái thì tay phải lắc nhẹ, không tính).
// Đếm hết mới hiện 3 nút số. Đúng thì hai tay nhảy lên, giọng đọc cả phép tính "Hai cộng một bằng ba".
// Không chia mức: trò khó dần theo câu trong lượt (theo AGENTS.md), tổng tối đa 5, 5, 6, 8, 10;
// mỗi tay giơ 1–5 ngón.
//
// Âm thanh: fingers-intro, fingers-ask, math-plus, math-equals, number-1 … number-10,
// common-retry, common-finish.

import { useEffect, useRef, useState } from 'react'
import { playLine } from '../../audio/audio'
import { useLanguage } from '../../i18n/useLanguage'
import { GameTop } from '../shared/GameTop'
import { FinishScreen, StarBar } from '../shared/Rewards'
import { useSession, type GameProps } from '../shared/session'
import { randInt, shuffle } from '../shared/util'
import './fingers.css'

type Round = { a: number; b: number; choices: number[] }
type Phase = 'count' | 'answer' | 'celebrate'

/** Tổng tối đa theo số câu đã đúng trong lượt (0 → câu đầu). */
const MAX_TOTAL = [5, 5, 6, 8, 10]

// Toạ độ trong viewBox 0 0 300 260.
const HAND_X = [74, 226]
const HAND_Y = 112
const SLEEVE = ['#42a5f5', '#ec407a']
// Màu số của mỗi tay trong phép tính (đậm hơn màu tay áo cho dễ đọc trên nền sáng).
const INK = ['#1565c0', '#c2185b']
const SKIN = '#ffcc99'
const SKIN_DARK = '#e8a878'
const SKIN_COUNTED = '#ffd6ad'

// Bốn ngón dài của bàn tay đặt bên phải (ngón cái quay vào giữa, phía -x).
// Bàn tay bên trái là hình lật ngang của bàn tay này.
// Thứ tự giơ ngón: trỏ, giữa, áp út, út, cái (giơ 4 ngón thì ngón cái gập lại).
const FINGERS = [
  { x: -27, top: -60 }, // trỏ
  { x: -9, top: -68 }, // giữa
  { x: 9, top: -62 }, // áp út
  { x: 27, top: -48 }, // út
]
const FINGER_W = 16
// Ngón cái giơ: gốc ở mép lòng bàn tay, nghiêng ra phía giữa màn hình.
const THUMB = { x: -34, y: 20, angle: -42, length: 40 }
const THUMB_TIP = {
  x: THUMB.x + Math.sin((THUMB.angle * Math.PI) / 180) * (THUMB.length + 6),
  y: THUMB.y - Math.cos((THUMB.angle * Math.PI) / 180) * (THUMB.length + 6),
}

function makeRound(step: number, previous?: Round): Round {
  const max = MAX_TOTAL[Math.min(step, MAX_TOTAL.length - 1)]
  let a = 1
  let b = 1
  // Mỗi tay 1–5 ngón; không lặp lại đúng phép tính của câu trước.
  do {
    a = randInt(1, Math.min(5, max - 1))
    b = randInt(1, Math.min(5, max - a))
  } while (previous && previous.a === a && previous.b === b)
  const sum = a + b
  // Hai đáp án nhiễu gần đáp án đúng (chênh 1–2), trong khoảng 1–10.
  const near = [sum - 2, sum - 1, sum + 1, sum + 2].filter((n) => n >= 1 && n <= 10)
  return { a, b, choices: shuffle([sum, ...shuffle(near).slice(0, 2)]) }
}

/** Số thứ tự đếm, bật lên trên đầu ngón đã chạm. */
function CountBadge({ x, y, n, flip }: { x: number; y: number; n: number; flip: boolean }) {
  // Bàn tay trái bị lật ngang, lật số lại cho khỏi ngược.
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
      <g className="fg-badge">
        <circle r="9.5" fill="#fff" stroke="#ffb300" strokeWidth="2.5" />
        <text y="5" textAnchor="middle" fontSize="14" fontWeight="800" fill="#3e2723">
          {n}
        </text>
      </g>
    </g>
  )
}

type HandProps = {
  side: 0 | 1
  count: number
  /** Số thứ tự đếm của từng ngón (chỉ số 0–3: bốn ngón dài, 4: ngón cái; 0 = chưa đếm). */
  numbers: number[]
  onTap: (finger: number) => void
  shake: boolean
  dance: boolean
  active: boolean
}

function Hand({ side, count, numbers, onTap, shake, dance, active }: HandProps) {
  const flip = side === 0
  const thumbUp = count >= 5
  const fingerUp = (i: number) => i < count && i < 4
  const label = (i: number) => (numbers[i] ? String(numbers[i]) : 'finger')
  return (
    <g transform={`translate(${HAND_X[side]} ${HAND_Y})`}>
      <g className={`${shake ? 'g-shake' : ''}${dance ? ' fg-dance' : ''}`}>
        <g transform={`scale(${flip ? -1 : 1} 1)`}>
          {/* Vòng sáng khi đang tới lượt đếm tay này */}
          {active && <ellipse cx="-4" cy="-4" rx="66" ry="80" fill="#fff59d" opacity="0.55" />}
          {/* Ngón gập: chỉ thấy đốt ngón tròn trên mép lòng bàn tay */}
          {FINGERS.map((f, i) =>
            fingerUp(i) ? null : (
              <rect key={`fold-${i}`} x={f.x - FINGER_W / 2} y="-18" width={FINGER_W} height="24" rx="8" fill={SKIN} stroke={SKIN_DARK} strokeWidth="2" />
            ),
          )}
          {/* Ngón giơ */}
          {FINGERS.map((f, i) =>
            fingerUp(i) ? (
              <g key={`up-${i}`} className="g-tap" onClick={() => onTap(i)} role="button" aria-label={label(i)}>
                <rect x={f.x - 9} y={f.top - 20} width="18" height={-f.top + 20} fill="transparent" />
                <g className="fg-raise" style={{ animationDelay: `${i * 0.08}s` }}>
                  <rect x={f.x - FINGER_W / 2} y={f.top} width={FINGER_W} height={-f.top + 8} rx="8" fill={numbers[i] ? SKIN_COUNTED : SKIN} stroke={SKIN_DARK} strokeWidth="2" />
                  {/* Móng tay và nếp đốt ngón */}
                  <rect x={f.x - 4} y={f.top + 3} width="8" height="8" rx="3.5" fill="#ffe8d6" />
                  <path d={`M${f.x - 4} ${f.top + 30} h8`} stroke={SKIN_DARK} strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
                </g>
              </g>
            ) : null,
          )}
          {/* Lòng bàn tay, mặt cười, tay áo: không nhận chạm, để chạm trúng ngón nằm sát mép */}
          <g pointerEvents="none">
            <rect x="-38" y="-8" width="76" height="58" rx="26" fill={SKIN} stroke={SKIN_DARK} strokeWidth="2" />
            {/* Ngón cái gập ngang qua lòng bàn tay */}
            {!thumbUp && (
              <rect x="-42" y="8" width="48" height={FINGER_W} rx="8" fill={SKIN} stroke={SKIN_DARK} strokeWidth="2" transform="rotate(-14 -16 16)" />
            )}
            <g transform={`translate(0 ${thumbUp ? 18 : 34}) scale(${flip ? -1 : 1} 1)`}>
              <circle cx="-9" cy="-4" r="3.6" fill="#3e2723" />
              <circle cx="9" cy="-4" r="3.6" fill="#3e2723" />
              <circle cx="-8" cy="-5.2" r="1.2" fill="#fff" />
              <circle cx="10" cy="-5.2" r="1.2" fill="#fff" />
              <circle cx="-15" cy="3" r="3.5" fill="#ff8a80" opacity="0.6" />
              <circle cx="15" cy="3" r="3.5" fill="#ff8a80" opacity="0.6" />
              <path d="M-5 2 Q0 7 5 2" stroke="#3e2723" strokeWidth="2" fill="none" strokeLinecap="round" />
            </g>
            <rect x="-33" y="44" width="66" height="26" rx="10" fill={SLEEVE[side]} />
            <rect x="-33" y="44" width="66" height="7" rx="3.5" fill="#fff" opacity="0.35" />
          </g>
          {/* Ngón cái giơ, vẽ sau lòng bàn tay cho khỏi bị che */}
          {thumbUp && (
            <g className="g-tap" onClick={() => onTap(4)} role="button" aria-label={label(4)}>
              <g transform={`translate(${THUMB.x} ${THUMB.y}) rotate(${THUMB.angle})`}>
                <rect x="-12" y={-THUMB.length - 14} width="24" height={THUMB.length + 14} fill="transparent" />
                <g className="fg-raise" style={{ animationDelay: '0.32s' }}>
                  <rect x={-FINGER_W / 2 - 0.5} y={-THUMB.length} width={FINGER_W + 1} height={THUMB.length + 6} rx="8.5" fill={numbers[4] ? SKIN_COUNTED : SKIN} stroke={SKIN_DARK} strokeWidth="2" />
                  <rect x="-4" y={-THUMB.length + 3} width="8" height="8" rx="3.5" fill="#ffe8d6" />
                </g>
              </g>
            </g>
          )}
          {/* Số đếm trên đầu ngón */}
          {FINGERS.map((f, i) => (fingerUp(i) && numbers[i] ? <CountBadge key={`n-${i}`} x={f.x} y={f.top - 11} n={numbers[i]} flip={flip} /> : null))}
          {thumbUp && numbers[4] ? <CountBadge x={THUMB_TIP.x} y={THUMB_TIP.y} n={numbers[4]} flip={flip} /> : null}
        </g>
      </g>
    </g>
  )
}

export function FingersGame({ id, onExit }: GameProps) {
  const session = useSession(id)
  const { lang, t } = useLanguage()
  const [round, setRound] = useState(() => makeRound(0))
  // Các ngón đã chạm, theo thứ tự đếm: [tay, ngón].
  const [tapped, setTapped] = useState<[number, number][]>([])
  const [phase, setPhase] = useState<Phase>('count')
  const [wrong, setWrong] = useState<number | null>(null)
  const [nudge, setNudge] = useState(false) // chạm tay phải khi chưa đếm xong tay trái
  const [message, setMessage] = useState<'intro' | 'ask' | 'retry' | 'great'>('intro')
  // Mỗi câu mới tăng số này, để chuỗi đọc phép tính của câu cũ không chạy tiếp.
  const token = useRef(0)
  const sum = round.a + round.b

  // Đọc lời mở đầu mỗi câu mới.
  useEffect(() => {
    playLine(lang, 'fingers-intro')
  }, [round, lang])

  useEffect(() => () => void token.current++, [])

  const newRound = (step: number) => {
    token.current++
    setRound((r) => makeRound(step, r))
    setTapped([])
    setPhase('count')
    setWrong(null)
    setNudge(false)
    setMessage('intro')
  }

  const numbersOf = (side: number) => {
    const list = [0, 0, 0, 0, 0]
    tapped.forEach(([s, f], i) => {
      if (s === side) list[f] = i + 1
    })
    return list
  }

  const leftCount = tapped.filter(([s]) => s === 0).length

  const tapFinger = (side: number, finger: number) => {
    if (phase === 'celebrate' || tapped.some(([s, f]) => s === side && f === finger)) return
    // Đếm tay trái trước rồi mới tới tay phải.
    if (side === 1 && leftCount < round.a) {
      setNudge(true)
      window.setTimeout(() => setNudge(false), 600)
      return
    }
    const next: [number, number][] = [...tapped, [side, finger]]
    setTapped(next)
    playLine(lang, `number-${next.length}`)
    if (next.length === sum && phase === 'count') {
      setPhase('answer')
      window.setTimeout(() => {
        setMessage('ask')
        playLine(lang, 'fingers-ask')
      }, 900)
    }
  }

  /** Đọc "a cộng b bằng tổng", xong thì sang câu mới (hoặc màn hoàn thành). */
  const readEquation = (done: boolean, step: number) => {
    const my = ++token.current
    const lines = [`number-${round.a}`, 'math-plus', `number-${round.b}`, 'math-equals', `number-${sum}`]
    const next = (i: number) => {
      if (my !== token.current) return
      if (i >= lines.length) {
        window.setTimeout(() => {
          if (my !== token.current) return
          if (done) session.finish()
          else newRound(step)
        }, 700)
        return
      }
      playLine(lang, lines[i], () => next(i + 1))
    }
    next(0)
  }

  const answer = (n: number) => {
    if (phase !== 'answer') return
    if (n !== sum) {
      setWrong(n)
      setMessage('retry')
      playLine(lang, 'common-retry')
      window.setTimeout(() => setWrong(null), 600)
      return
    }
    setPhase('celebrate')
    setMessage('great')
    readEquation(session.win(), session.stars + 1)
  }

  const replay = () => {
    if (phase === 'celebrate') return
    if (phase === 'count') {
      setMessage('intro')
      playLine(lang, 'fingers-intro')
    } else {
      setMessage('ask')
      playLine(lang, 'fingers-ask')
    }
  }

  const text =
    message === 'intro'
      ? t.fingers.intro
      : message === 'ask'
        ? t.fingers.ask
        : message === 'retry'
          ? `${t.common.retry} ${t.fingers.ask}`
          : t.common.great

  const celebrate = phase === 'celebrate'

  return (
    <div className="g-game">
      <GameTop text={text} onReplay={replay} levels={[]} />
      <StarBar stars={session.stars} />
      <svg className="g-scene" viewBox="0 0 300 260" preserveAspectRatio="xMidYMid meet">
        <rect x="-2000" y="-2000" width="4300" height="4260" fill="#fff8e1" />
        {/* key đổi theo câu để ngón tay giơ lên lại từ đầu */}
        <g key={`${session.stars}-${round.a}-${round.b}`}>
          <Hand side={0} count={round.a} numbers={numbersOf(0)} onTap={(f) => tapFinger(0, f)} shake={false} dance={celebrate} active={phase === 'count' && leftCount < round.a} />
          <Hand side={1} count={round.b} numbers={numbersOf(1)} onTap={(f) => tapFinger(1, f)} shake={nudge} dance={celebrate} active={phase === 'count' && leftCount >= round.a} />
        </g>
        {/* Dấu cộng giữa hai tay, đặt thấp hơn đầu ngón cái */}
        <g transform={`translate(150 ${HAND_Y + 34})`}>
          <circle r="13" fill="#ffb300" />
          <path d="M-7 0 H7 M0 -7 V7" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        </g>
        {/* Phép tính */}
        <text x="150" y="230" textAnchor="middle" fontSize="34" fontWeight="800" fill="#5d4037">
          <tspan fill={INK[0]}>{round.a}</tspan> + <tspan fill={INK[1]}>{round.b}</tspan> ={' '}
          <tspan fill={celebrate ? '#2e7d32' : '#ff7043'}>{celebrate ? sum : '?'}</tspan>
        </text>
      </svg>
      <div className="g-answers">
        {phase !== 'count' &&
          round.choices.map((n) => (
            <button
              key={n}
              type="button"
              className={`g-answer${wrong === n ? ' g-shake' : ''}${celebrate && n === sum ? ' g-bounce' : ''}`}
              onClick={() => answer(n)}
            >
              {n}
            </button>
          ))}
      </div>
      {session.finished && (
        <FinishScreen
          onReplay={() => {
            session.restart()
            newRound(0)
          }}
          onExit={onExit}
        />
      )}
    </div>
  )
}
