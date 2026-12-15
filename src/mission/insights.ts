/**
 * Plain-English sentences about the current numbers, for the rotating line
 * above the city map — so anyone glancing at the TV gets what it means, not
 * just what it counts. Pure, so it is easy to test.
 */
import { BUILDINGS, CHEER_STEP_CENTS, TIMEZONE } from './config'
import { busiestPage, formatMoney } from './snapshot'
import type { Feature, Snapshot } from './types'

const FEATURE_NAME: Record<Feature, string> = {
  video: 'Video dubbing',
  live: 'Real-time dubbing',
  tts: 'Text to speech',
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

export function insightsFor(s: Snapshot | null, now = Date.now()): string[] {
  if (!s) return []
  const out: string[] = []

  if (s.peopleNow > 0) {
    out.push(`${plural(s.peopleNow, 'person is', 'people are')} on TH-Labs right now.`)
  }

  const busiest = busiestPage(s)
  if (busiest) {
    const name = BUILDINGS.find((b) => b.id === busiest)?.name ?? busiest
    out.push(
      s.pageVisitsAreLive
        ? `Most people are in ${name} right now.`
        : `${name} is the busiest page today.`,
    )
  }

  const uses = s.featureUsesToday
  const top = (Object.keys(uses) as Feature[]).sort((a, b) => uses[b] - uses[a])[0]
  if (top && uses[top] > 0) {
    out.push(`${FEATURE_NAME[top]} is today's top feature: ${plural(uses[top], 'use')}.`)
  }

  if (s.newAccountsToday > 0) {
    out.push(`${plural(s.newAccountsToday, 'new person', 'new people')} signed up today.`)
  }

  if (s.purchasesToday > 0 && s.visitorsToday > 0) {
    const k = Math.max(1, Math.round(s.visitorsToday / s.purchasesToday))
    out.push(`1 in ${k} visitors bought something today.`)
  }

  if (s.earnedToday > 0) {
    const next = (Math.floor(s.earnedToday / CHEER_STEP_CENTS) + 1) * CHEER_STEP_CENTS
    out.push(
      `${formatMoney(next - s.earnedToday, s.currency)} more today and we celebrate!`,
    )
  }

  const hourly = s.activity24h
  if (hourly?.length) {
    const peak = hourly.indexOf(Math.max(...hourly))
    const at = new Date(now - (hourly.length - 1 - peak) * 3_600_000).toLocaleTimeString('en-GB', {
      timeZone: TIMEZONE,
      hour: '2-digit',
      hour12: false,
    })
    out.push(`Busiest hour in the last day: ${at}:00.`)
  }

  return out
}
