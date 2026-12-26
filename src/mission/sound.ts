/**
 * The TV's sounds. Browsers keep audio locked until someone clicks the page,
 * so Mission Control shows a "Sound on" button once; after that click every
 * purchase rings and every $1,000 is spoken out loud.
 *
 * The purchase sound is public/sounds/purchase.mp3 when that file exists, and
 * a cash-register "cha-ching" synthesised with Web Audio when it does not —
 * so there is always a sound, and swapping it needs no code change.
 */
import { PURCHASE_SOUND_URL } from './config'

let ctx: AudioContext | null = null
let purchaseFile: HTMLAudioElement | null = null
let fileOk: boolean | null = null

/** Call from a click handler — that click is what unlocks audio. */
export function unlockSound() {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return false
  ctx ??= new AudioContext()
  void ctx.resume()

  if (fileOk === null) {
    // Probe once; a 404 (or the SPA's index.html) means "use the synth".
    fetch(PURCHASE_SOUND_URL, { method: 'HEAD' })
      .then((r) => {
        fileOk = r.ok && (r.headers.get('content-type') ?? '').startsWith('audio')
        if (fileOk) {
          purchaseFile = new Audio(PURCHASE_SOUND_URL)
          purchaseFile.preload = 'auto'
        }
      })
      .catch(() => (fileOk = false))
  }
  return true
}

function tone(freq: number, at: number, dur: number, type: OscillatorType, gain: number) {
  if (!ctx) return
  const t = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const amp = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  amp.gain.setValueAtTime(0, t)
  amp.gain.linearRampToValueAtTime(gain, t + 0.01)
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(amp).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + dur + 0.05)
}

/** A short burst of filtered noise — the drawer sliding out. */
function rattle(at: number, dur: number) {
  if (!ctx) return
  const t = ctx.currentTime + at
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length)
  const src = ctx.createBufferSource()
  const band = ctx.createBiquadFilter()
  const amp = ctx.createGain()
  src.buffer = buf
  band.type = 'bandpass'
  band.frequency.value = 3200
  amp.gain.value = 0.25
  src.connect(band).connect(amp).connect(ctx.destination)
  src.start(t)
}

/** Every purchase: a cash register. */
export function playPurchase() {
  if (!ctx) return
  if (fileOk && purchaseFile) {
    purchaseFile.currentTime = 0
    void purchaseFile.play().catch(() => {})
    return
  }
  rattle(0, 0.18)
  // "Cha-ching": two bright bells, the second ringing out.
  tone(2093, 0.16, 0.25, 'triangle', 0.2) // C7
  tone(2637, 0.16, 0.25, 'sine', 0.12)
  tone(2637, 0.3, 0.9, 'triangle', 0.22) // E7
  tone(3136, 0.3, 0.9, 'sine', 0.14)
}

/** Every $1,000: a fanfare, then the voice. */
export function playMilestone(spoken: string) {
  if (!ctx) return
  const up = [523.3, 659.3, 784, 1046.5]
  up.forEach((f, i) => tone(f, i * 0.13, 0.3, 'triangle', 0.18))
  for (const f of up) tone(f, 0.55, 1.6, 'sawtooth', 0.05)
  for (const f of up) tone(f * 2, 0.55, 1.2, 'triangle', 0.05)

  const say = window.speechSynthesis
  if (!say) return
  setTimeout(() => {
    say.cancel()
    const u = new SpeechSynthesisUtterance(spoken)
    u.lang = 'en-US'
    u.rate = 0.95
    u.pitch = 1.05
    say.speak(u)
  }, 1_500)
}

/**
 * Proof that the sound works, the moment it is turned on: a chime and a voice.
 * False when the browser keeps audio blocked, so the page can say so.
 */
export async function playReady(): Promise<boolean> {
  if (!ctx) return false
  await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 800))])
  if (ctx.state !== 'running') return false
  tone(784, 0, 0.3, 'triangle', 0.25)
  tone(1046.5, 0.16, 0.3, 'triangle', 0.25)
  tone(1568, 0.32, 0.8, 'triangle', 0.25)
  const say = window.speechSynthesis
  if (say) {
    setTimeout(() => {
      say.cancel()
      const u = new SpeechSynthesisUtterance('Sound is on')
      u.lang = 'en-US'
      say.speak(u)
    }, 900)
  }
  return true
}
