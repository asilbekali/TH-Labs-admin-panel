import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { ArrowLeft, Lightbulb, Maximize, Target, Volume2, VolumeX } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { isMissingRoute } from '../lib/api'
import { CHEER_STEP_CENTS } from './config'
import { useIdle, useLiveSnapshot, useNow } from './hooks'
import { eventLine, formatMoney } from './snapshot'
import { insightsFor } from './insights'
import { playMilestone, playPurchase, playReady, unlockSound } from './sound'
import { City } from './components/City'
import { ActivityFeed, FeatureUse, KpiRow, MilestoneToast, PurchaseToast, Terminal, type PurchaseToastData } from './components/Panels'
import { RevenueCard } from './components/RevenueCard'
import { GoalEditor } from './components/GoalEditor'
import { useGoals } from './goals'
import { TopBar } from './components/TopBar'
import './mission.css'

const STAGE_W = 1920
const STAGE_H = 1080
const TOAST_MS = 4_000
const MILESTONE_MS = 9_000
const ACTIVE_MS = 4_000
const POLL_MS = 5_000
const INSIGHT_MS = 7_000

/**
 * Mission Control — the office TV. A fixed 1920×1080 stage scaled to fit
 * whatever screen it is on, fed by one live snapshot (see hooks.ts). Every
 * purchase rings and pops a card; every CHEER_STEP_CENTS earned today is
 * spoken out loud. ?demo=1 runs on fake data for testing and pitching.
 */
export function MissionControl() {
  const [params] = useSearchParams()
  const demo = params.get('demo') === '1'
  const { isGuest } = useAuth()
  const live = useLiveSnapshot(demo, isGuest)
  const s = live.snapshot
  const now = useNow(1_000)
  const idle = useIdle(5_000)
  const scale = useStageScale()

  const [sound, setSound] = useState(false)
  const soundRef = useRef(sound)
  useEffect(() => {
    soundRef.current = sound
  })

  /** What the sound button did, in words, for a few seconds. */
  const [heard, setHeard] = useState<string | null>(null)
  const toggleSound = useCallback(async () => {
    if (soundRef.current) {
      setSound(false)
      return setHeard('Sound is off')
    }
    const works = unlockSound() && (await playReady())
    setSound(works)
    setHeard(works ? 'Sound is on. You should hear a chime now. If not, check the volume.' : 'The browser blocked the sound. Click the button once more.')
  }, [])
  useEffect(() => {
    if (!heard) return
    const t = setTimeout(() => setHeard(null), 6_000)
    return () => clearTimeout(t)
  }, [heard])

  /* ---- keyboard: S sound, F full screen ---- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      // Typing in the goal editor is not a shortcut.
      if ((e.target as HTMLElement | null)?.closest('input, select, textarea')) return
      const k = e.key.toLowerCase()
      if (k === 'g' && !isGuest) setGoalEdit((v) => v ?? {})
      if (k === 's') void toggleSound()
      if (k === 'f') toggleFullscreen()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isGuest, toggleSound])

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

  const offline = !!live.error && !live.demo

  /* ---- team goals: admins set them here ---- */
  const goals = useGoals()
  const [goalEdit, setGoalEdit] = useState<{ next?: { id: string; target: number } } | null>(null)

  /* ---- one plain-English sentence at a time about what the numbers mean ---- */
  const insights = useMemo(() => insightsFor(s), [s])
  const [insightAt, setInsightAt] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setInsightAt((i) => i + 1), INSIGHT_MS)
    return () => clearInterval(t)
  }, [])
  const insight = insights.length ? insights[insightAt % insights.length] : null

  return (
    <MotionConfig reducedMotion="user">
      <div className="mc-viewport">
        <div
          className={`mc-stage${isGuest ? ' no-log' : ''}`}
          style={{ width: STAGE_W, height: STAGE_H, transform: `translate(-50%, -50%) scale(${scale})` }}
        >
          <div className="mc-glow" />

          <TopBar now={now} offline={offline} updatedAt={live.updatedAt} pollMs={POLL_MS} s={s} />

          <main className="mc-main">
            <RevenueCard s={s} onEditGoals={isGuest ? undefined : (next) => setGoalEdit({ next })} />

            <section className="mc-card mc-city-card">
              <div className="mc-section-head">
                <span className="mc-eyebrow mc-nowrap">03 · Live map</span>
              {/* A rotating, plain-English reading of the numbers. */}
              <div className="mc-insight">
                <Lightbulb size={18} strokeWidth={2} className="mc-insight-icon" />
                <AnimatePresence mode="wait">
                  {insight && (
                    <motion.span
                      key={insight}
                      className="mc-insight-text"
                      initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -10, filter: 'blur(4px)' }}
                      transition={{ duration: 0.45 }}
                    >
                      {insight}
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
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
          {/* The log is not for guests, so neither is its strip. */}
          {!isGuest && <Terminal lines={terminal} online={!offline && !!s} />}

          <PurchaseToast toast={toast} />
          <MilestoneToast amount={milestone} />

          {live.demo && <div className="mc-demo">Demo data</div>}
        </div>

        {goalEdit && <GoalEditor goals={goals} focus={goalEdit.next} onClose={() => setGoalEdit(null)} />}

        {heard && <p className="mc-heard" role="status">{heard}</p>}

        <div className={`mc-controls${idle ? ' hidden' : ''}`}>
          <button
            type="button"
            className={`mc-btn${sound ? '' : ' nudge'}`}
            onClick={() => void toggleSound()}
          >
            {sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
            {sound ? 'Sound on' : 'Turn sound on'}
            <kbd className="mc-kbd">S</kbd>
          </button>
          {!isGuest && (
            <button type="button" className="mc-btn" onClick={() => setGoalEdit({})}>
              <Target size={16} /> Goals
              <kbd className="mc-kbd">G</kbd>
            </button>
          )}
          <button type="button" className="mc-btn" onClick={toggleFullscreen}>
            <Maximize size={16} /> Full screen
            <kbd className="mc-kbd">F</kbd>
          </button>
          <Link to="/" className="mc-btn">
            <ArrowLeft size={16} /> Back to panel
          </Link>
        </div>
      </div>
    </MotionConfig>
  )
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen?.()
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
