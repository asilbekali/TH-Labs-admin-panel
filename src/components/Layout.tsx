import { useEffect, useState, type MouseEvent } from 'react'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { useTheme } from '../lib/theme'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { endpoints, isMissingRoute } from '../lib/api'
import { useQuery } from '../lib/useApi'
import { useFeedbackInbox } from '../lib/feedbackInbox'
import { initialsOf } from '../lib/format'
import { Badge } from './ui'
import { BrandMark } from './Logo'
import { BoardPalette } from '../board/Board'
import { greeting, setActionsSlot } from '../lib/topbar'
import { CommandPalette } from './CommandPalette'
import { PALETTE_KEY, type Command } from '../lib/commands'
import {
  IconActivity,
  IconBuilding,
  IconTicket,
  IconCard,
  IconDashboard,
  IconGamepad,
  IconGlobe,
  IconList,
  IconLock,
  IconLogout,
  IconMail,
  IconMenu,
  IconMessage,
  IconMoon,
  IconPulse,
  IconSearch,
  IconShield,
  IconSun,
  IconUserPlus,
  IconUsers,
} from './icons'

interface NavItem {
  to: string
  label: string
  icon: (p: { className?: string }) => React.ReactElement
  end?: boolean
  /** Still listed for an ADMIN — with a lock, leading to an access-denied page. */
  superAdminOnly?: boolean
  /** Renders the untriaged-feedback count beside the label. */
  badge?: 'feedback' | 'purchases'
}

const NAV: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Manage',
    items: [
      { to: '/', label: 'Dashboard', icon: IconDashboard, end: true },
      { to: '/city', label: 'Mission control', icon: IconGlobe },
      { to: '/users', label: 'Users', icon: IconUsers },
      { to: '/feedback', label: 'Feedback', icon: IconMessage, badge: 'feedback' },
      { to: '/mail', label: 'Send email', icon: IconMail },
      { to: '/community', label: 'Community', icon: IconList },
      { to: '/guests', label: 'Two-way guests', icon: IconUserPlus },
      { to: '/companies', label: 'Companies (B2B)', icon: IconBuilding, badge: 'purchases' },
      { to: '/billing', label: 'Billing', icon: IconCard },
      { to: '/promo-codes', label: 'Promo codes', icon: IconTicket },
      { to: '/activity', label: 'Activity log', icon: IconActivity },
      { to: '/admins', label: 'Team and guests', icon: IconShield },
    ],
  },
  {
    label: 'Take a break',
    items: [{ to: '/games', label: 'Break room', icon: IconGamepad }],
  },
]

/** All a guest sees. */
const GUEST_NAV: typeof NAV = [{ label: 'TH-Labs progress', items: NAV[0].items.filter((i) => i.to === '/' || i.to === '/city') }]

const ALL_ITEMS = NAV.flatMap((group) => group.items)

/** Extra words the ⌘K palette matches, so "money" finds Billing. */
const KEYWORDS: Record<string, string> = {
  '/': 'home overview stats',
  '/city': 'tv live map office',
  '/users': 'people accounts customers',
  '/feedback': 'inbox messages bugs',
  '/mail': 'email send newsletter',
  '/community': 'waitlist landing signups',
  '/companies': 'b2b business clients',
  '/billing': 'money payments plans revenue',
  '/promo-codes': 'discount coupon',
  '/activity': 'log audit events',
  '/admins': 'staff roles admins guest shareholder',
  '/games': 'fun break',
}

export function Layout() {
  const { user, logout, isSuperAdmin, isGuest } = useAuth()
  const nav = isGuest ? GUEST_NAV : NAV
  const [theme, toggle] = useTheme()
  const onTheme = (e?: MouseEvent<HTMLButtonElement>) => {
    // Grow the new theme from the pointer, or the button's centre for keys.
    if (!e) return toggle()
    const r = e.currentTarget.getBoundingClientRect()
    const fromPointer = e.detail > 0 && (e.clientX !== 0 || e.clientY !== 0)
    toggle(fromPointer ? { x: e.clientX, y: e.clientY } : { x: r.left + r.width / 2, y: r.top + r.height / 2 })
  }
  const location = useLocation()
  const [navOpen, setNavOpen] = useState(false)
  const [palette, setPalette] = useState(false)

  // ⌘K / Ctrl+K from anywhere in the panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Cheap to rebuild, so no memo: it always sees the current theme.
  const commands: Command[] = [
    ...nav.flatMap((g) =>
      g.items.map((i) => ({
        id: i.to,
        label: i.label,
        group: g.label === 'Take a break' ? g.label : 'Go to',
        icon: i.icon,
        to: i.to,
        keywords: KEYWORDS[i.to],
      })),
    ),
    {
      id: 'city-demo',
      label: 'Mission control with demo data',
      group: 'Actions',
      icon: IconGlobe,
      to: '/city?demo=1',
      keywords: 'tv pitch fake',
    },
    {
      id: 'theme',
      label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
      group: 'Actions',
      icon: theme === 'dark' ? IconSun : IconMoon,
      run: () => toggle(),
      keywords: 'dark light mode colour color',
    },
    { id: 'logout', label: 'Sign out', group: 'Actions', icon: IconLogout, run: () => void logout(), keywords: 'log out exit' },
  ]

  const current = ALL_ITEMS.find((i) =>
    i.end ? location.pathname === i.to : location.pathname.startsWith(i.to),
  )

  const ThemeIcon = theme === 'dark' ? IconSun : IconMoon

  return (
    <MotionConfig reducedMotion="user">
    <div className="frame">
    <div className="shell">
      {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} />}

      {/* A white card inside the window. */}
      <aside className={`sidebar${navOpen ? ' open' : ''}`}>
        <div className="brand">
          <BrandMark />
          <span className="brand-name">TH-Labs</span>
          <span className="brand-chip">{isGuest ? 'Guest' : isSuperAdmin ? 'Superadmin' : 'Admin'}</span>
        </div>

        <nav className="nav" aria-label="Main">
          {nav.map((group) => (
            <div key={group.label} className="nav-group">
              <div className="nav-label">{group.label}</div>
              {group.items.map(({ to, label, icon: Icon, end, badge, superAdminOnly }) => {
                const locked = superAdminOnly && !isSuperAdmin
                return (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `nav-item${isActive ? ' active' : ''}${locked ? ' locked' : ''}`
                    }
                    title={locked ? `${label} — SUPERADMIN only` : undefined}
                    // Dismiss the mobile drawer from the navigation itself rather
                    // than reacting to the route change after the fact.
                    onClick={() => setNavOpen(false)}
                  >
                    {({ isActive }) => (
                      <>
                        {/* One ink pill that springs from page to page. */}
                        {isActive && (
                          <motion.span
                            layoutId="nav-active"
                            className="nav-pill"
                            transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                          />
                        )}
                        <Icon />
                        <span className="nav-text">{label}</span>
                        {badge === 'feedback' && <UntriagedCount />}
                        {badge === 'purchases' && <PurchaseRequestCount />}
                        {locked && <IconLock className="nav-lock" />}
                      </>
                    )}
                  </NavLink>
                )
              })}
            </div>
          ))}
          <BoardPalette />
        </nav>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="avatar">{initialsOf(user?.name, user?.email)}</div>
            <div className="user-chip-meta">
              <div className="user-chip-name">{user?.name || user?.email}</div>
              <div className="user-chip-role">{isGuest ? 'View only' : isSuperAdmin ? 'Full access' : 'Limited access'}</div>
            </div>
            <button type="button" className="user-out" aria-label="Sign out" title="Sign out" onClick={() => void logout()}>
              <IconLogout />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button
            className="btn btn-icon sidebar-toggle"
            onClick={() => setNavOpen((v) => !v)}
            aria-label="Open menu"
          >
            <IconMenu />
          </button>
          <h1 key={current?.label} className="topbar-title">
            {current?.to === '/' ? `${greeting()}, ${user?.name?.split(' ')[0] || 'there'}` : (current?.label ?? 'Admin')}
          </h1>
          {/* A page with its own buttons for the bar puts them here (usePageActions). */}
          <div ref={setActionsSlot} className="topbar-page" />
          <div className="topbar-actions">
            <button type="button" className="search-pill" onClick={() => setPalette(true)}>
              <IconSearch />
              <span>Jump to…</span>
              <kbd>{PALETTE_KEY}</kbd>
            </button>
            {!isGuest && <HealthBadge />}
            <motion.button
              type="button"
              className="theme-toggle"
              onClick={onTheme}
              whileTap={{ scale: 0.9 }}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={theme}
                  className="theme-toggle-icon"
                  initial={{ rotate: -90, scale: 0.3, opacity: 0, y: 8 }}
                  animate={{ rotate: 0, scale: 1, opacity: 1, y: 0 }}
                  exit={{ rotate: 90, scale: 0.3, opacity: 0, y: -8 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                >
                  <ThemeIcon />
                </motion.span>
              </AnimatePresence>
            </motion.button>
          </div>
        </header>

        <main className="page">
          {/* Keyed by path: every page fades in and rises 8px, its sections staggered. */}
          <div className="page-enter" key={location.pathname}>
            <Outlet />
          </div>
        </main>
      </div>

      {palette && <CommandPalette onClose={() => setPalette(false)} commands={commands} />}
    </div>
    </div>
    </MotionConfig>
  )
}

/* -------------------------------------------------------------------------- */
/* Untriaged feedback                                                          */
/* -------------------------------------------------------------------------- */

/**
 * The count of feedback nobody has looked at, on the nav item itself.
 *
 * This is the whole point of the inbox: a user writing in has to be something
 * staff *notice*, not something they remember to go and check. So it sits in
 * the sidebar on every screen, and reads the shared count so it can never
 * disagree with the inbox it links to.
 *
 * Renders nothing at zero, and nothing while the count is unknown — a "0" badge
 * is noise, and a badge invented from a failed request is a lie.
 */
function UntriagedCount() {
  const { count } = useFeedbackInbox()

  if (count == null || count <= 0) return null

  return (
    <span
      className="nav-count"
      title={`${count} feedback message${count === 1 ? '' : 's'} nobody has triaged yet`}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

/** Companies waiting for a yes or no to a smaller purchase. */
function PurchaseRequestCount() {
  const { pathname, search } = useLocation()
  // Read again on every page change, so an answered request leaves the badge.
  const q = useQuery((signal) => endpoints.b2bOverview(signal), [pathname, search])
  const n = q.data?.purchaseRequestsPending
  if (!n) return null
  return <span className="nav-count" title={`${n} to answer`}>{n > 99 ? '99+' : n}</span>
}

/* -------------------------------------------------------------------------- */
/* Topbar indicators                                                           */
/* -------------------------------------------------------------------------- */

/** Public endpoint — a cheap at-a-glance read on the API and the pipeline. */
function HealthBadge() {
  const health = useQuery((signal) => endpoints.health(signal))

  if (health.initialLoading || isMissingRoute(health.error)) return null

  if (health.error) {
    return (
      <Badge tone="red">
        <IconPulse />
        API unreachable
      </Badge>
    )
  }

  const data = health.data
  const tone = data?.mode === 'ok' ? 'green' : data?.database === 'up' ? 'amber' : 'red'

  return (
    <Badge tone={tone} >
      <IconPulse />
      <span title={`database ${data?.database} · pipeline ${data?.pipeline}`}>
        {data?.mode ?? 'unknown'}
      </span>
    </Badge>
  )
}
