import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { ArrowLeft, Maximize, Volume2, VolumeX } from 'lucide-react'
import { isMissingRoute } from '../lib/api'
import { BUILDINGS, CHEER_STEP_CENTS } from './config'
import { useIdle, useLiveSnapshot, useNow } from './hooks'
import { busiestPage, eventLine, formatMoney } from './snapshot'
import { playMilestone, playPurchase, unlockSound } from './sound'
import { City } from './components/City'
import { ActivityFeed, FeatureUse, KpiRow, MilestoneToast, PurchaseToast, Terminal, type PurchaseToastData } from './components/Panels'
import { RevenueCard } from './components/RevenueCard'
import { TopBar } from './components/TopBar'
import './mission.css'

const STAGE_W = 1920
const STAGE_H = 1080
const TOAST_MS = 4_000
const MILESTONE_MS = 9_000
const ACTIVE_MS = 4_000

/**
 * Mission Control — the office TV. A fixed 1920×1080 stage scaled to fit
 * whatever screen it is on, fed by one live snapshot (see hooks.ts). Every
 * purchase rings and pops a card; every CHEER_STEP_CENTS earned today is
 * spoken out loud. ?demo=1 runs on fake data for testing and pitching.
 */
export function MissionControl() {
  const [params] = useSearchParams()
  const demo = params.get('demo') === '1'
  const live = useLiveSnapshot(demo)
  const s = live.snapshot
  const now = useNow(1_000)
  const idle = useIdle(5_000)
  const scale = useStageScale()

  const [sound, setSound] = useState(false)
  const soundRef = useRef(sound)
  useEffect(() => {
    soundRef.current = sound
  })

  /* ---- purchases: one card at a time, a ring for each ---- */
  const [queue, setQueue] = useState<PurchaseToastData[]>([])
  const handled = useRef(0)
  useEffect(() => {
    const fresh = live.events.filter((e) => e.key > handled.current)
    if (!fresh.length) return
    handled.current = fresh[fresh.length - 1].key
    const bought = fresh.filter((e) => e.type === 'purchase')
    if (!bought.length || !s) return
    if (soundRef.current) playPurchase()
    setQueue((q) =>
      [
        ...q,
        ...bought.map((e) => ({
          key: e.key,
          name: e.user.name,
          pack: e.pack ?? 'Purchase',
          amount: e.amount ?? 0,
          currency: s.currency,
        })),
      ].slice(-5),
    )
  }, [live.events, s])
  const toast = queue[0] ?? null
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setQueue((q) => q.slice(1)), TOAST_MS)
    return () => clearTimeout(t)
  }, [toast])

  /* ---- every $1,000 today: speak and celebrate ---- */
  const [milestone, setMilestone] = useState<string | null>(null)
  const passed = useRef<{ level: number; currency: string } | null>(null)
  useEffect(() => {
    if (!s) return
    const level = Math.floor(s.earnedToday / CHEER_STEP_CENTS)
    const prev = passed.current
    passed.current = { level, currency: s.currency }
    // First value, a new day, or a currency switch: nothing to celebrate.
    if (!prev || prev.currency !== s.currency || level <= prev.level) return
    const amount = formatMoney(level * CHEER_STEP_CENTS, s.currency)
    setMilestone(amount)
    if (soundRef.current) {
      playMilestone(`You made it, team! We just passed ${amount} today. Amazing work, keep going!`)
    }
  }, [s])
  useEffect(() => {
    if (!milestone) return
    const t = setTimeout(() => setMilestone(null), MILESTONE_MS)
    return () => clearTimeout(t)
  }, [milestone])

  /* ---- whose drone tag lights up ---- */
  const activeIds = useMemo(
    () =>
      new Set(
        live.events
          .filter((e) => e.type !== 'leave' && now - Date.parse(e.at) < ACTIVE_MS)
          .map((e) => e.user.id),
      ),
    [live.events, now],
  )

  /* ---- the terminal: audited requests and city events, oldest first ---- */
  const terminal = useMemo(() => {
    const fromEvents = live.events.flatMap((e) => eventLine(e, e.key, s?.currency ?? 'usd') ?? [])
    return [...(s?.terminal ?? []), ...fromEvents]
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
      .slice(-12)
  }, [s, live.events])

  const busiest = busiestPage(s)
  const offline = !!live.error && !live.demo

  return (
    <MotionConfig reducedMotion="user">
      <div className="mc-viewport">
        <div
          className="mc-stage"
          style={{ width: STAGE_W, height: STAGE_H, transform: `translate(-50%, -50%) scale(${scale})` }}
        >
          <div className="mc-glow" />

          <TopBar now={now} offline={offline} />

          <main className="mc-main">
            <RevenueCard s={s} />

            <section className="mc-card mc-city-card">
              <div className="mc-section-head">
                <span className="mc-eyebrow">03 / TH-Labs city · Where users are now</span>
                {busiest && (
                  <span className="mc-eyebrow">
                    Busiest {s?.pageVisitsAreLive ? 'now' : 'today'}:{' '}
                    <span className="mc-ink">{BUILDINGS.find((b) => b.id === busiest)!.name}</span>
                  </span>
                )}
              </div>
              <City s={s} activeIds={activeIds} />
              <FeatureUse s={s} />
              {!s && (
                <div className="mc-status">
                  {live.error
                    ? isMissingRoute(live.error)
                      ? 'Mission control needs GET /v1/admin/city on the API.'
                      : `Cannot reach the API: ${live.error.message}`
                    : 'Starting mission control…'}
                </div>
              )}
            </section>

            <ActivityFeed s={s} now={now} />
          </main>

          <KpiRow s={s} />
          <Terminal lines={terminal} online={!offline && !!s} />

          <PurchaseToast toast={toast} />
          <MilestoneToast amount={milestone} />

          {live.demo && <div className="mc-demo">Demo data</div>}
        </div>

        <div className={`mc-controls${idle ? ' hidden' : ''}`}>
          <button
            type="button"
            className={`mc-btn${sound ? '' : ' nudge'}`}
            onClick={() => setSound(!sound && unlockSound())}
          >
            {sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
            {sound ? 'Sound on' : 'Turn sound on'}
          </button>
          <button
            type="button"
            className="mc-btn"
            onClick={() =>
              document.fullscreenElement
                ? void document.exitFullscreen()
                : void document.documentElement.requestFullscreen?.()
            }
          >
            <Maximize size={16} /> Full screen
          </button>
          <Link to="/" className="mc-btn">
            <ArrowLeft size={16} /> Back to panel
          </Link>
        </div>
      </div>
    </MotionConfig>
  )
}

/** Largest scale at which the stage fits the window, letterboxed on black. */
function useStageScale() {
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  return scale
}
