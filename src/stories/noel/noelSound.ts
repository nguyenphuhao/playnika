// Âm thanh của truyện "Ông già Noel đi thu ước mơ": nhạc nền và tiếng hiệu ứng tổng hợp bằng Web Audio (không có file),
// cộng tiếng cười "Hô hô hô" của Ông già Noel (3 đoạn mp3 trong public/audio/noel, xem LICENSE.txt ở đó).
//
// Nhạc chạy theo đồng hồ của phim (không theo đồng hồ âm thanh): phim dừng thì nhạc dừng, tua thì nhạc chơi tiếp đúng chỗ.
// Nhạc đi qua nút nhạc của PlayScreen (setMusicProvider), tiếng hiệu ứng đi qua sfxOutput như các trò khác.
//   0–24 s     ru ngủ: hộp nhạc chậm (nhạc tự viết)
//   24–96 s    "Jingle Bells" (giai điệu đã hết bản quyền, tự chơi lại bằng code) + chuông xe trượt
//   96–114 s   xưởng làm quà: tiết tấu đồ chơi lách cách (nhạc tự viết)
//   114–144 s  "Jingle Bells" nhẹ, chậm (rón rén đi tặng quà)
//   144–160 s  "Jingle Bells" rộn ràng (bình minh)
//   160–170 s  ru ngủ, nhỏ dần

import { sfxOutput, type MusicProvider } from '../../audio/audio'

// ---------------------------------------------------------------- Nốt nhạc

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const N: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
/** "E5" → số MIDI. */
const m = (s: string) => 12 * (Number(s.slice(-1)) + 1) + N[s[0]] + (s[1] === '#' ? 1 : 0)

type Note = { beat: number; len: number; midi: number; vel: number; inst: Inst }
type Inst = 'bell' | 'celesta' | 'bass' | 'pluck' | 'sleigh' | 'block' | 'chime'

/** Giai điệu "Jingle Bells" (điệp khúc), mỗi phách = 1 nốt đen. 64 phách. */
const JINGLE: [string, number][] = [
  ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5], ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2],
  ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5], ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4],
]
/** Hợp âm mỗi ô nhịp (4 phách): nốt gốc và quãng năm của bè trầm. */
const JINGLE_BASS = ['C3', 'C3', 'C3', 'C3', 'F2', 'C3', 'D3', 'G2', 'C3', 'C3', 'C3', 'C3', 'F2', 'C3', 'G2', 'C3']

function jingle(vel: number, bells: boolean, bass: boolean): Note[] {
  const out: Note[] = []
  let b = 0
  for (const [n, len] of JINGLE) {
    out.push({ beat: b, len, midi: m(n), vel, inst: 'bell' })
    b += len
  }
  if (bass) {
    JINGLE_BASS.forEach((root, i) => {
      out.push({ beat: i * 4, len: 1, midi: m(root), vel: vel * 0.9, inst: 'bass' })
      out.push({ beat: i * 4 + 2, len: 1, midi: m(root) + 7, vel: vel * 0.7, inst: 'bass' })
    })
  }
  if (bells) for (let i = 0; i < 128; i++) out.push({ beat: i / 2, len: 0.25, midi: 0, vel: i % 2 ? 0.5 : 1, inst: 'sleigh' })
  return out
}

/** Ru ngủ (tự viết): hộp nhạc 3/4 chậm, hợp âm C – Am – F – G rải. 12 ô nhịp = 36 phách. */
function lullaby(vel: number): Note[] {
  const bars: [string[], string][] = [
    [['C4', 'G4', 'E5'], 'G5'], [['A3', 'E4', 'C5'], 'E5'], [['F3', 'C4', 'A4'], 'A5'], [['G3', 'D4', 'B4'], 'G5'],
    [['C4', 'G4', 'E5'], 'E5'], [['A3', 'E4', 'C5'], 'C6'], [['F3', 'C4', 'A4'], 'A5'], [['G3', 'D4', 'B4'], 'B5'],
    [['F3', 'C4', 'A4'], 'A5'], [['G3', 'D4', 'B4'], 'G5'], [['C4', 'G4', 'E5'], 'E5'], [['C4', 'G4', 'E5'], 'C5'],
  ]
  const out: Note[] = []
  bars.forEach(([arp, top], i) => {
    const b = i * 3
    out.push({ beat: b, len: 3, midi: m(top), vel, inst: 'celesta' })
    arp.forEach((n, k) => out.push({ beat: b + k, len: 1, midi: m(n), vel: vel * 0.45, inst: 'celesta' }))
    out.push({ beat: b + 1.5, len: 1, midi: m(arp[2]) + 12, vel: vel * 0.25, inst: 'celesta' })
  })
  return out
}

/** Xưởng đồ chơi (tự viết): tiếng gảy nảy nảy và mõ gõ nhịp. 8 ô nhịp = 32 phách. */
function workshop(vel: number): Note[] {
  const riff = ['C5', 'G4', 'E5', 'G4', 'D5', 'G4', 'F5', 'G4', 'E5', 'C5', 'G5', 'C5', 'D5', 'B4', 'G4', 'B4']
  const out: Note[] = []
  for (let rep = 0; rep < 4; rep++) {
    riff.forEach((n, i) => out.push({ beat: rep * 8 + i / 2, len: 0.4, midi: m(n) + (rep === 2 ? 5 : 0), vel: vel * (i % 2 ? 0.6 : 1), inst: 'pluck' }))
    for (let i = 0; i < 8; i++) out.push({ beat: rep * 8 + i, len: 0.2, midi: i % 2 ? 76 : 72, vel: vel * 0.8, inst: 'block' })
    out.push({ beat: rep * 8, len: 2, midi: m(rep === 2 ? 'F2' : 'C3'), vel: vel * 0.8, inst: 'bass' })
    out.push({ beat: rep * 8 + 4, len: 2, midi: m('G2'), vel: vel * 0.8, inst: 'bass' })
  }
  return out
}

type Section = { from: number; to: number; bpm: number; loop: number; notes: Note[]; gain: number; fadeIn?: number; fadeOut?: number }

const SECTIONS: Section[] = [
  { from: 0, to: 24, bpm: 66, loop: 36, notes: lullaby(1), gain: 0.9, fadeIn: 1.5, fadeOut: 1 },
  { from: 24, to: 96, bpm: 138, loop: 64, notes: jingle(1, true, true), gain: 1, fadeIn: 0.3, fadeOut: 1.5 },
  { from: 96, to: 114, bpm: 120, loop: 32, notes: workshop(1), gain: 0.9, fadeIn: 0.5, fadeOut: 1 },
  { from: 114, to: 144, bpm: 104, loop: 64, notes: jingle(0.6, false, true), gain: 0.75, fadeIn: 1, fadeOut: 1 },
  { from: 144, to: 160, bpm: 144, loop: 64, notes: jingle(1, true, true), gain: 1, fadeIn: 0.3, fadeOut: 1.5 },
  { from: 160, to: 171, bpm: 60, loop: 36, notes: lullaby(1), gain: 0.85, fadeIn: 1, fadeOut: 6 },
]

// ---------------------------------------------------------------- Nhạc cụ

function env(ctx: AudioContext, t: number, peak: number, attack: number, decay: number, dest: AudioNode): GainNode {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  g.connect(dest)
  return g
}

function osc(ctx: AudioContext, type: OscillatorType, f: number, t: number, stop: number, dest: AudioNode) {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.value = f
  o.connect(dest)
  o.start(t)
  o.stop(stop)
  return o
}

let noiseBuf: AudioBuffer | null = null
function noise(ctx: AudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  noiseBuf = b
  return b
}

function play(ctx: AudioContext, dest: AudioNode, n: Note, t: number, beatSec: number, vel: number) {
  const f = hz(n.midi)
  const dur = n.len * beatSec
  switch (n.inst) {
    case 'bell': {
      // Chuông glockenspiel: tiếng gốc + bồi âm không hoà âm, tắt dần.
      const d = Math.max(0.5, dur * 1.6)
      osc(ctx, 'sine', f, t, t + d + 0.1, env(ctx, t, 0.16 * vel, 0.005, d, dest))
      osc(ctx, 'sine', f * 2.76, t, t + 0.5, env(ctx, t, 0.04 * vel, 0.002, 0.35, dest))
      osc(ctx, 'triangle', f * 2, t, t + d * 0.6, env(ctx, t, 0.035 * vel, 0.005, d * 0.5, dest))
      break
    }
    case 'celesta':
    case 'chime': {
      const d = Math.max(0.8, dur * 1.4)
      osc(ctx, 'sine', f, t, t + d + 0.1, env(ctx, t, 0.12 * vel, 0.01, d, dest))
      osc(ctx, 'sine', f * 3, t, t + d * 0.4, env(ctx, t, 0.02 * vel, 0.005, d * 0.3, dest))
      break
    }
    case 'bass': {
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 700
      lp.connect(dest)
      osc(ctx, 'triangle', f, t, t + dur + 0.2, env(ctx, t, 0.22 * vel, 0.01, Math.min(0.6, dur), lp))
      break
    }
    case 'pluck': {
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(3500, t)
      lp.frequency.exponentialRampToValueAtTime(600, t + 0.25)
      lp.connect(dest)
      osc(ctx, 'square', f, t, t + 0.35, env(ctx, t, 0.05 * vel, 0.003, 0.25, lp))
      osc(ctx, 'sine', f, t, t + 0.35, env(ctx, t, 0.08 * vel, 0.003, 0.3, dest))
      break
    }
    case 'block': {
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(f * 1.6, t)
      o.frequency.exponentialRampToValueAtTime(f, t + 0.04)
      o.connect(env(ctx, t, 0.12 * vel, 0.002, 0.07, dest))
      o.start(t)
      o.stop(t + 0.12)
      break
    }
    case 'sleigh': {
      // Chuông xe trượt: tiếng ồn tần cao lắc nhanh + vài tiếng leng keng nhỏ.
      const src = ctx.createBufferSource()
      src.buffer = noise(ctx)
      const hp = ctx.createBiquadFilter()
      hp.type = 'bandpass'
      hp.frequency.value = 7500
      hp.Q.value = 1.4
      src.connect(hp).connect(env(ctx, t, 0.09 * vel, 0.004, 0.12, dest))
      src.start(t, Math.random())
      src.stop(t + 0.2)
      for (const k of [6.1, 7.3]) osc(ctx, 'sine', 600 * k + Math.random() * 200, t, t + 0.12, env(ctx, t, 0.012 * vel, 0.002, 0.1, dest))
      break
    }
  }
}

// ---------------------------------------------------------------- Bộ chơi nhạc theo đồng hồ phim

export type NoelMusic = MusicProvider & {
  /** Gọi mỗi khung hình: thời điểm phim (giây) và phim có đang chạy không. */
  tick: (filmT: number, playing: boolean) => void
  /** Sau khi tua hoặc xem lại: xếp lịch lại từ thời điểm mới. */
  jump: () => void
}

export function createNoelMusic(): NoelMusic {
  let ctx: AudioContext | null = null
  let bus: GainNode | null = null
  let done = -1 // đã xếp lịch tới thời điểm phim này
  let wasPlaying = false
  const LOOK = 0.35

  const flush = () => {
    // Dừng mọi nốt đã xếp lịch: tách bus cũ ra, tạo bus mới.
    if (!ctx || !bus) return
    const old = bus
    old.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
    window.setTimeout(() => old.disconnect(), 200)
    const dest = outNode
    bus = ctx.createGain()
    bus.gain.value = 1
    if (dest) bus.connect(dest)
  }
  let outNode: AudioNode | null = null

  const schedule = (from: number, to: number, filmNow: number) => {
    if (!ctx || !bus) return
    const now = ctx.currentTime
    for (const s of SECTIONS) {
      if (to <= s.from || from >= s.to) continue
      const beatSec = 60 / s.bpm
      const loopSec = s.loop * beatSec
      const a = Math.max(from, s.from)
      const b = Math.min(to, s.to)
      const k0 = Math.floor((a - s.from) / loopSec)
      const k1 = Math.floor((b - s.from) / loopSec)
      for (let k = k0; k <= k1; k++) {
        for (const n of s.notes) {
          const ft = s.from + k * loopSec + n.beat * beatSec
          if (ft < a || ft >= b) continue
          let g = s.gain
          if (s.fadeIn) g *= Math.min(1, (ft - s.from) / s.fadeIn + 0.15)
          if (s.fadeOut) g *= Math.max(0, Math.min(1, (s.to - ft) / s.fadeOut))
          if (g <= 0.01) continue
          play(ctx, bus, n, now + (ft - filmNow) + 0.02, beatSec, n.vel * g)
        }
      }
    }
  }

  return {
    start(c, out) {
      ctx = c
      outNode = out
      bus = c.createGain()
      bus.connect(out)
      done = -1
    },
    stop() {
      flush()
      bus?.disconnect()
      bus = null
      ctx = null
      outNode = null
      done = -1
    },
    jump() {
      flush()
      done = -1
    },
    tick(filmT, playing) {
      if (!ctx || !bus || ctx.state !== 'running') {
        wasPlaying = false
        return
      }
      if (!playing) {
        if (wasPlaying) flush()
        wasPlaying = false
        done = -1
        return
      }
      if (!wasPlaying || done < 0 || filmT < done - LOOK * 2 || filmT > done + 1) done = filmT
      wasPlaying = true
      const until = filmT + LOOK
      if (until > done) {
        schedule(done, until, filmT)
        done = until
      }
    },
  }
}

// ---------------------------------------------------------------- Tiếng hiệu ứng

type Out = { ctx: AudioContext; out: GainNode }
function out(): Out | null {
  const o = sfxOutput()
  if (!o || o.ctx.state !== 'running') return null
  return o
}

function tone(type: OscillatorType, from: number, to: number, start: number, dur: number, peak: number, attack = 0.015) {
  const o = out()
  if (!o) return
  const { ctx } = o
  const t = ctx.currentTime + start
  const s = ctx.createOscillator()
  s.type = type
  s.frequency.setValueAtTime(from, t)
  s.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur)
  s.connect(env(ctx, t, peak, attack, dur, o.out))
  s.start(t)
  s.stop(t + attack + dur + 0.05)
}

function hiss(type: BiquadFilterType, f0: number, f1: number, start: number, dur: number, peak: number, q = 1) {
  const o = out()
  if (!o) return
  const { ctx } = o
  const t = ctx.currentTime + start
  const src = ctx.createBufferSource()
  src.buffer = noise(ctx)
  src.loop = true
  const f = ctx.createBiquadFilter()
  f.type = type
  f.Q.value = q
  f.frequency.setValueAtTime(f0, t)
  f.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.3)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f).connect(g).connect(o.out)
  src.start(t, Math.random())
  src.stop(t + dur + 0.05)
}

/** "Ting": ước mơ thành ngôi sao rơi vào lọ. */
export function ting(n = 0) {
  const base = [1568, 1760, 1976, 2349][n % 4]
  tone('sine', base, base, 0, 0.9, 0.22, 0.003)
  tone('sine', base * 2.01, base * 2.01, 0.05, 0.6, 0.06, 0.003)
}

/** Lấp lánh: bong bóng ước mơ bay lên, sao bay. */
export function sparkle() {
  ;[2093, 2637, 3136, 3951].forEach((f, i) => tone('triangle', f, f, i * 0.07, 0.3, 0.06))
}

/** Bong bóng "bóp" ra khỏi đầu bé / ngôi sao co lại. */
export function bloop(pitch = 1) {
  tone('sine', 300 * pitch, 900 * pitch, 0, 0.18, 0.22)
}

/** Bụp: quà rơi vào túi, chui qua cửa. */
export function pop(pitch = 1) {
  tone('sine', 700 * pitch, 180 * pitch, 0, 0.12, 0.32)
}

/** Vù: xe trượt lướt qua. */
export function whoosh(big = false) {
  hiss('bandpass', big ? 300 : 700, big ? 2400 : 3200, 0, big ? 1.2 : 0.5, big ? 0.45 : 0.25, 1.2)
}

/** Gió thổi mạnh (cuốn bay bong bóng). */
export function gust() {
  hiss('bandpass', 250, 900, 0, 2.2, 0.35, 0.8)
  hiss('bandpass', 1200, 400, 0.6, 1.6, 0.15, 2)
}

/** Đồng hồ điểm chuông "boong" `n` lần. */
export function clockChime(n = 3) {
  for (let i = 0; i < n; i++) {
    tone('sine', 523, 520, i * 0.7, 1.4, 0.2, 0.004)
    tone('sine', 523 * 2.4, 523 * 2.4, i * 0.7, 0.6, 0.05, 0.004)
  }
}

/** Tích tắc. */
export function tick() {
  tone('square', 2400, 2000, 0, 0.02, 0.04, 0.001)
}

/** Ngáy "khò… khò": tiếng trầm rung + hơi thở ra. */
export function snore() {
  const o = out()
  if (!o) return
  const { ctx } = o
  const t = ctx.currentTime
  const s = ctx.createOscillator()
  s.type = 'sawtooth'
  s.frequency.value = 70
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 28
  const lg = ctx.createGain()
  lg.gain.value = 25
  lfo.connect(lg).connect(s.frequency)
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 400
  s.connect(lp).connect(env(ctx, t, 0.12, 0.35, 0.6, o.out))
  s.start(t)
  lfo.start(t)
  s.stop(t + 1.1)
  lfo.stop(t + 1.1)
  hiss('lowpass', 900, 500, 1.1, 0.9, 0.08)
}

/** Ư…ư… vươn vai. */
export function stretch() {
  tone('sine', 160, 300, 0, 0.7, 0.16, 0.2)
  tone('sine', 300, 180, 0.7, 0.5, 0.12, 0.05)
}

/** Hắt xì! */
export function sneeze() {
  tone('sine', 300, 700, 0, 0.35, 0.12, 0.25)
  hiss('bandpass', 2500, 1200, 0.45, 0.35, 0.5, 0.8)
  tone('triangle', 500, 250, 0.45, 0.2, 0.12)
}

/** Ục ục: bụng kẹt ở cửa ban công, cố lách. */
export function squeeze() {
  for (let i = 0; i < 3; i++) tone('sine', 180 + i * 30, 120 + i * 30, i * 0.32, 0.22, 0.2, 0.04)
}

/** Máy kêu lạch cạch, xì hơi. */
export function clank() {
  tone('square', 260, 120, 0, 0.09, 0.12)
  tone('triangle', 1700, 900, 0, 0.12, 0.07)
  hiss('bandpass', 2500, 1200, 0, 0.12, 0.12, 3)
}

export function steam() {
  hiss('highpass', 4000, 2500, 0, 0.6, 0.12)
}

/** Nhóp nhép ăn bánh. */
export function munch() {
  for (let i = 0; i < 4; i++) hiss('bandpass', 1800, 1400, i * 0.18, 0.08, 0.2, 2)
}

/** Vẫy tay, reo nhỏ của các bé. */
export function yay() {
  tone('triangle', 660, 990, 0, 0.18, 0.12)
  tone('triangle', 990, 1320, 0.16, 0.25, 0.1)
}

/** Sóng biển rì rào (kéo dài `dur` giây). */
export function waves(dur = 6) {
  for (let i = 0; i < dur / 2.5; i++) hiss('lowpass', 500, 1400, i * 2.5, 2.4, 0.12, 0.5)
}

/** Trẻ đạp xe "kính coong". */
export function bikeBell() {
  for (let i = 0; i < 2; i++) {
    tone('sine', 2200, 2200, i * 0.18, 0.4, 0.12, 0.002)
    tone('sine', 3100, 3100, i * 0.18, 0.25, 0.05, 0.002)
  }
}

/** Lửa lò sưởi lách tách. */
export function crackle(dur = 3) {
  for (let i = 0; i < dur * 4; i++) hiss('highpass', 3000, 2000, i * 0.25 + Math.random() * 0.2, 0.03, 0.08 + Math.random() * 0.06)
}

// ---------------------------------------------------------------- Tiếng cười (mp3)

const LAUGHS = ['big', 'soft', 'joy'] as const
export type Laugh = (typeof LAUGHS)[number]
const laughBuf = new Map<Laugh, AudioBuffer>()

/** Tải sẵn 3 đoạn tiếng cười (gọi lúc tải truyện; lỗi thì bỏ qua, phim vẫn chạy không có tiếng cười). */
export async function preloadLaughs(onEach?: () => void): Promise<void> {
  const o = sfxOutput()
  await Promise.all(
    LAUGHS.map(async (k) => {
      try {
        if (!o || laughBuf.has(k)) return
        const r = await fetch(`${import.meta.env.BASE_URL}audio/noel/laugh-${k}.mp3`)
        if (!r.ok) return
        const buf = await o.ctx.decodeAudioData(await r.arrayBuffer())
        laughBuf.set(k, buf)
      } catch {
        // Không có tiếng cười cũng không sao.
      } finally {
        onEach?.()
      }
    }),
  )
}

export function laugh(k: Laugh) {
  const o = out()
  const buf = laughBuf.get(k)
  if (!o || !buf) return
  const src = o.ctx.createBufferSource()
  src.buffer = buf
  const g = o.ctx.createGain()
  g.gain.value = 1.1
  src.connect(g).connect(o.out)
  src.start()
}
