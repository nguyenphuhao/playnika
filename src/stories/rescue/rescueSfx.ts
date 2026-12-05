// Tiếng hiệu ứng của truyện "Máy Bay Container giải cứu thành phố", tổng hợp bằng Web Audio (không có file, không có
// lời đọc). Dùng chung AudioContext và mức âm lượng hiệu ứng với các trò khác (sfxOutput trong audio.ts).

import { sfxOutput } from '../../audio/audio'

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
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(g).connect(o.out)
  osc.start(t)
  osc.stop(t + dur + 0.05)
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

/** Tiếng ồn qua bộ lọc, tần số trượt từ f0 tới f1 (tiếng gió vù, tiếng xì). */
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

/** Vù: máy bay lướt qua, đồ vật bay. */
export function whoosh(big = false) {
  hiss('bandpass', big ? 300 : 700, big ? 2400 : 3000, 0, big ? 1.1 : 0.45, big ? 0.5 : 0.28, 1.2)
}

/** Bụp: đồ vật rơi vào bao, vào thùng. */
export function plop(pitch = 1) {
  tone('sine', 600 * pitch, 160 * pitch, 0, 0.12, 0.35)
}

/** Nảy tưng: nhân vật nhảy lên. */
export function boing(pitch = 1) {
  tone('sine', 220 * pitch, 700 * pitch, 0, 0.16, 0.3)
  tone('sine', 700 * pitch, 450 * pitch, 0.15, 0.14, 0.18)
}

/** Ơ!: ai đó giật mình (dấu chấm than hiện lên). */
export function gasp() {
  tone('triangle', 500, 1300, 0, 0.12, 0.25)
  tone('triangle', 1300, 1250, 0.1, 0.1, 0.12)
}

/** Hu hu: khóc mếu, nốt trượt xuống có rung. */
export function cry() {
  for (let i = 0; i < 2; i++) {
    tone('sine', 620, 420, i * 0.42, 0.36, 0.22, 0.05)
    tone('triangle', 640, 430, i * 0.42, 0.36, 0.06, 0.05)
  }
}

/** Còi cảnh sát "u u" (hai nốt lên xuống), kéo dài `dur` giây. */
export function siren(dur = 2.4) {
  const o = out()
  if (!o) return
  const { ctx } = o
  const t = ctx.currentTime
  const osc = ctx.createOscillator()
  osc.type = 'triangle'
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.13, t + 0.08)
  g.gain.setValueAtTime(0.13, t + dur - 0.2)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  const cycle = 0.7
  for (let k = 0; k * cycle < dur; k++) {
    osc.frequency.setValueAtTime(620, t + k * cycle)
    osc.frequency.linearRampToValueAtTime(920, t + k * cycle + cycle * 0.5)
    osc.frequency.linearRampToValueAtTime(620, t + k * cycle + cycle)
  }
  osc.connect(g).connect(o.out)
  osc.start(t)
  osc.stop(t + dur + 0.05)
}

/** Tiếng phanh "kít". */
export function brake() {
  tone('sawtooth', 2100, 1500, 0, 0.45, 0.05, 0.02)
  hiss('highpass', 3000, 2000, 0, 0.45, 0.12)
}

/** Ping ra-đa: tiếng "bíp" vang dần. */
export function radar() {
  for (let i = 0; i < 3; i++) tone('sine', 1400, 1380, i * 0.18, 0.3, 0.2 / (i + 1))
}

/** Gọi điện: chuông reo nhanh hai nốt. */
export function ring() {
  for (let i = 0; i < 6; i++) tone('square', i % 2 ? 1180 : 940, i % 2 ? 1180 : 940, i * 0.08, 0.07, 0.05)
}

/** Bíp bíp bíp khẩn cấp. */
export function beeps() {
  for (let i = 0; i < 3; i++) tone('square', 1320, 1320, i * 0.32, 0.18, 0.09)
}

/** Cạch: cửa thùng, cầu dốc. */
export function clank() {
  tone('square', 260, 120, 0, 0.09, 0.14)
  tone('triangle', 1700, 900, 0, 0.12, 0.08)
  hiss('bandpass', 2500, 1200, 0, 0.12, 0.15, 3)
}

/** Còi xe "bíp bíp". */
export function horn() {
  tone('square', 440, 430, 0, 0.12, 0.1)
  tone('square', 554, 550, 0, 0.12, 0.06)
  tone('square', 440, 430, 0.18, 0.16, 0.1)
  tone('square', 554, 550, 0.18, 0.16, 0.06)
}

/** Lấp lánh: đồ về tay chủ, sao bay. */
export function sparkle() {
  ;[1568, 1976, 2349, 3136].forEach((f, i) => tone('triangle', f, f, i * 0.06, 0.25, 0.08))
}

/** Reo vui: đám đông "yeah" (tiếng ồn) và kèn chiến thắng. */
export function cheer() {
  hiss('bandpass', 900, 1400, 0, 1.4, 0.18, 0.7)
  fanfare()
}

export function fanfare() {
  const notes = [523, 659, 784, 1047, 784, 1047]
  const times = [0, 0.14, 0.28, 0.42, 0.62, 0.76]
  notes.forEach((f, i) => {
    tone('square', f, f, times[i], i === notes.length - 1 ? 0.6 : 0.16, 0.06)
    tone('triangle', f, f, times[i], i === notes.length - 1 ? 0.6 : 0.16, 0.12)
  })
}

/** Ngáp "ừ a…": nốt trầm trượt lên rồi xuống chậm. */
export function yawn() {
  tone('sine', 180, 320, 0, 0.5, 0.18, 0.15)
  tone('sine', 320, 140, 0.5, 0.9, 0.18, 0.05)
}

/** Cười khúc khích. */
export function laugh() {
  for (let i = 0; i < 5; i++) tone('triangle', 760 - i * 40, 600 - i * 40, i * 0.13, 0.09, 0.16)
}

/** Xin lỗi: tiếng "ư…" trầm buồn trượt xuống. */
export function sorry() {
  tone('triangle', 330, 196, 0, 0.9, 0.16, 0.08)
}

/** Lén lút: bước chân rón rén. */
export function sneak() {
  for (let i = 0; i < 4; i++) tone('sine', i % 2 ? 330 : 262, i % 2 ? 330 : 262, i * 0.22, 0.12, 0.12)
}

/** Tiếng bước chân chạy (một bước). */
export function step() {
  tone('sine', 200, 90, 0, 0.06, 0.12)
}

/**
 * Tiếng động cơ phản lực: tiếng ồn qua bộ lọc (gió) cộng một nốt rít. set(0…1) chỉnh độ mạnh, 0 thì tắt dần.
 */
export class Jet {
  private n: { ctx: AudioContext; g: GainNode; f: BiquadFilterNode; osc: OscillatorNode; src: AudioBufferSourceNode; og: GainNode } | null = null
  private level = -1

  set(level: number) {
    if (Math.abs(level - this.level) < 0.02) return
    this.level = level
    if (level <= 0.001 && !this.n) return
    if (!this.n) {
      const o = out()
      if (!o) return
      const { ctx } = o
      const src = ctx.createBufferSource()
      src.buffer = noise(ctx)
      src.loop = true
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.Q.value = 0.8
      f.frequency.value = 400
      const g = ctx.createGain()
      g.gain.value = 0
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.value = 300
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1500
      const og = ctx.createGain()
      og.gain.value = 0
      src.connect(f).connect(g).connect(o.out)
      osc.connect(lp).connect(og).connect(o.out)
      src.start()
      osc.start()
      this.n = { ctx, g, f, osc, src, og }
    }
    const { ctx, g, f, osc, og } = this.n
    const t = ctx.currentTime
    g.gain.setTargetAtTime(0.22 * level, t, 0.2)
    f.frequency.setTargetAtTime(350 + 1100 * level, t, 0.25)
    og.gain.setTargetAtTime(0.025 * level, t, 0.2)
    osc.frequency.setTargetAtTime(220 + 500 * level, t, 0.3)
  }

  stop() {
    if (!this.n) return
    const { ctx, g, og, osc, src } = this.n
    g.gain.setTargetAtTime(0, ctx.currentTime, 0.05)
    og.gain.setTargetAtTime(0, ctx.currentTime, 0.05)
    osc.stop(ctx.currentTime + 0.3)
    src.stop(ctx.currentTime + 0.3)
    this.n = null
    this.level = -1
  }
}
