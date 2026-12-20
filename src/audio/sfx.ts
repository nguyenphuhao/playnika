// Tiếng hiệu ứng tổng hợp bằng Web Audio (không cần file): tiếng động cơ xe, tiếng chạm bạn thú,
// chạm cây cối, còi xe, chuông vui. Dùng chung AudioContext với câu thoại (audio.ts).

import { sfxOutput } from './audio'

function tone(type: OscillatorType, from: number, to: number, start: number, dur: number, peak: number) {
  const o = sfxOutput()
  if (!o || o.ctx.state !== 'running') return
  const { ctx, out } = o
  const t = ctx.currentTime + start
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(g).connect(out)
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

/** Chạm bạn thú: tiếng "boing" nảy lên. */
export function sfxBoing() {
  tone('sine', 220, 660, 0, 0.18, 0.35)
  tone('sine', 660, 440, 0.16, 0.14, 0.2)
}

/** Chạm cây, bụi, hoa, nấm, mây: tiếng "bụp" nhỏ. */
export function sfxPop() {
  tone('sine', 520, 180, 0, 0.1, 0.3)
}

/** Chạm xe: hai tiếng còi "bíp bíp". */
export function sfxHorn() {
  tone('square', 440, 430, 0, 0.12, 0.12)
  tone('square', 440, 430, 0.18, 0.14, 0.12)
}

/** Nhận chữ, cứu được bạn, qua cổng: chuông vui ba nốt. */
export function sfxChime() {
  ;[784, 988, 1319].forEach((f, i) => tone('triangle', f, f, i * 0.09, 0.35, 0.18))
}

/**
 * Tiếng động cơ xe: hai dao động trầm qua bộ lọc thấp, nhịp "phành phạch" nhẹ.
 * setSpeed(0…1): 0 là xe đứng (tắt dần), càng nhanh tiếng càng cao và to.
 */
export class Engine {
  private nodes: { ctx: AudioContext; gain: GainNode; oscs: OscillatorNode[]; lfo: OscillatorNode } | null = null
  private speed = 0

  private ensure() {
    if (this.nodes) return this.nodes
    const o = sfxOutput()
    if (!o || o.ctx.state !== 'running') return null
    const { ctx, out } = o
    const gain = ctx.createGain()
    gain.gain.value = 0
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 420
    const oscs = [
      Object.assign(ctx.createOscillator(), { type: 'sawtooth' as OscillatorType }),
      Object.assign(ctx.createOscillator(), { type: 'square' as OscillatorType }),
    ]
    oscs[0].frequency.value = 45
    oscs[1].frequency.value = 90
    // Nhịp nổ của máy: dao động chậm làm âm lượng lên xuống.
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 14
    const lfoDepth = ctx.createGain()
    lfoDepth.gain.value = 0.35
    const am = ctx.createGain()
    am.gain.value = 0.65
    lfo.connect(lfoDepth).connect(am.gain)
    oscs.forEach((osc) => osc.connect(filter))
    filter.connect(am).connect(gain).connect(out)
    oscs.forEach((osc) => osc.start())
    lfo.start()
    this.nodes = { ctx, gain, oscs, lfo }
    return this.nodes
  }

  setSpeed(speed: number) {
    if (Math.abs(speed - this.speed) < 0.05 && !(speed === 0 && this.speed !== 0)) return
    this.speed = speed
    const n = this.ensure()
    if (!n) return
    const t = n.ctx.currentTime
    n.gain.gain.setTargetAtTime(speed > 0 ? 0.05 + 0.1 * speed : 0, t, speed > 0 ? 0.08 : 0.25)
    n.oscs[0].frequency.setTargetAtTime(45 + 40 * speed, t, 0.15)
    n.oscs[1].frequency.setTargetAtTime(90 + 80 * speed, t, 0.15)
    n.lfo.frequency.setTargetAtTime(12 + 14 * speed, t, 0.15)
  }

  stop() {
    if (!this.nodes) return
    const { ctx, gain, oscs, lfo } = this.nodes
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05)
    const end = ctx.currentTime + 0.3
    oscs.forEach((o) => o.stop(end))
    lfo.stop(end)
    this.nodes = null
    this.speed = 0
  }
}

/** Bắn tia laser: tiếng "piu" trượt xuống. */
export function sfxLaser() {
  tone('square', 1400, 320, 0, 0.16, 0.07)
  tone('sine', 1800, 500, 0, 0.12, 0.1)
}

/** Thiên thạch nổ: tiếng ồn trắng qua bộ lọc thấp, tắt dần, kèm tiếng trầm. */
export function sfxBoom() {
  const o = sfxOutput()
  if (!o || o.ctx.state !== 'running') return
  const { ctx, out } = o
  const dur = 0.5
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2
  const src = ctx.createBufferSource()
  src.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(1800, ctx.currentTime)
  filter.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + dur)
  const g = ctx.createGain()
  g.gain.value = 0.5
  src.connect(filter).connect(g).connect(out)
  src.start()
  tone('sine', 140, 40, 0, 0.35, 0.35)
}

/** Nhặt vật phẩm: chuỗi nốt đi lên. */
export function sfxPowerUp() {
  ;[523, 659, 784, 1047, 1319].forEach((f, i) => tone('square', f, f, i * 0.06, 0.12, 0.06))
}

/** Trùm sắp tới: còi báo hai nốt, lặp ba lần. */
export function sfxAlarm() {
  for (let i = 0; i < 3; i++) {
    tone('sawtooth', 440, 440, i * 0.5, 0.22, 0.08)
    tone('sawtooth', 330, 330, i * 0.5 + 0.24, 0.22, 0.08)
  }
}

/** Tia sét: tiếng "xẹt" rè. */
export function sfxZap() {
  tone('sawtooth', 1800, 120, 0, 0.18, 0.09)
  tone('square', 900, 200, 0.02, 0.14, 0.06)
}

/** Quả cầu lửa: tiếng "vù" trầm. */
export function sfxPlasma() {
  tone('sine', 300, 90, 0, 0.3, 0.3)
  tone('triangle', 600, 150, 0, 0.25, 0.12)
}

/** Phi thuyền bị trúng bom của trùm: tiếng "bùm" nhỏ. */
export function sfxBump() {
  tone('square', 160, 60, 0, 0.2, 0.15)
}

/** Thang ngũ cung (Đô, Rê, Mi, Son, La) từ Đô 5, đi lên theo quãng tám: tiếng domino đổ nghe như phím đàn. */
function pentatonic(step: number): number {
  const notes = [0, 2, 4, 7, 9]
  const octave = Math.floor(step / notes.length) % 3
  return 523.25 * 2 ** ((notes[step % notes.length] + 12 * octave) / 12)
}

/** Đặt một quân domino: tiếng "bụp" nhỏ, cao dần theo thứ tự quân trong nét vẽ. */
export function sfxPlace(step: number) {
  const f = pentatonic(step % 10) / 2
  tone('sine', f * 1.4, f, 0, 0.08, 0.18)
}

/** Tiếng ồn ngắn qua bộ lọc dải (tiếng trống con, tiếng "xoẹt"). */
function noise(start: number, dur: number, freq: number, q: number, peak: number) {
  const o = sfxOutput()
  if (!o || o.ctx.state !== 'running') return
  const { ctx, out } = o
  const t = ctx.currentTime + start
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2
  const src = ctx.createBufferSource()
  src.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = freq
  filter.Q.value = q
  const g = ctx.createGain()
  g.gain.value = peak
  src.connect(filter).connect(g).connect(out)
  src.start(t)
}

/** Tiếng con vật: dao động qua bộ lọc, cao độ trượt theo đường from → mid → to. */
function voice(type: OscillatorType, from: number, mid: number, to: number, dur: number, cutoff: number, peak: number) {
  const o = sfxOutput()
  if (!o || o.ctx.state !== 'running') return
  const { ctx, out } = o
  const t = ctx.currentTime
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(mid, t + dur * 0.4)
  osc.frequency.exponentialRampToValueAtTime(to, t + dur)
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = cutoff
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + 0.03)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(filter).connect(g).connect(out)
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

/** Bộ tiếng khi domino đổ (chọn trong cửa hàng của trò Đổ domino). */
export type ClackSound = 'piano' | 'drum' | 'animal'

/**
 * Một quân domino đổ: tiếng "tách" gỗ kèm một tiếng theo bộ đang dùng, cao dần theo số quân đã đổ liên tiếp.
 * piano: nốt đàn ngũ cung. drum: trống trầm, trống con, trống tom luân phiên. animal: chim hót, vịt kêu, mèo kêu
 * luân phiên (tiếng tổng hợp, không dùng file ghi âm).
 */
export function sfxClack(step: number, kind: ClackSound = 'piano') {
  const f = pentatonic(step)
  tone('square', 2400, 900, 0, 0.025, 0.06)
  if (kind === 'drum') {
    const k = step % 3
    if (k === 0) tone('sine', 160, 45, 0, 0.22, 0.5)
    else if (k === 1) {
      noise(0, 0.16, 1800, 0.8, 0.9)
      tone('triangle', 220, 180, 0, 0.08, 0.15)
    } else tone('sine', f / 2, f / 3, 0, 0.2, 0.35)
    return
  }
  if (kind === 'animal') {
    const k = step % 3
    const lift = 2 ** ((step % 10) / 12)
    if (k === 0) {
      // Chim: hai tiếng "chíp" cao.
      tone('sine', 2200 * lift, 3200 * lift, 0, 0.07, 0.12)
      tone('sine', 2400 * lift, 3400 * lift, 0.09, 0.07, 0.12)
    } else if (k === 1) {
      // Vịt: "quác" rè, trượt xuống.
      voice('sawtooth', 520 * lift, 600 * lift, 380 * lift, 0.2, 1400, 0.18)
    } else {
      // Mèo: "meo" lên rồi xuống.
      voice('sawtooth', 500 * lift, 950 * lift, 600 * lift, 0.32, 2200, 0.12)
    }
    return
  }
  tone('triangle', f, f, 0.005, 0.22, 0.14)
}
