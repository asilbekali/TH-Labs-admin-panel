import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { setAccessToken } from '../lib/api'
import { MAIL_TEMPLATES } from '../lib/mail'

/**
 * Role locks, the password reveal, staff email and the break room — against a
 * stubbed API that records every write, so a test can say both what the
 * screen showed and what it did (or did not) send.
 */

const ADMIN = {
  id: 5,
  email: 'admin@th-labs.uz',
  name: 'Plain Admin',
  role: 'ADMIN',
  createdAt: '2026-01-01T00:00:00.000Z',
}

const PROGRESS = {
  at: '2026-12-26T00:00:00.000Z',
  users: { total: 120, last30Days: 30, previous30Days: 20, weekly: [{ from: '2026-12-21T00:00:00.000Z', count: 9 }] },
  revenue: { currency: 'usd', allTimeCents: 50000, payments: 9, last30DaysCents: 12000, previous30DaysCents: 9000, monthly: [{ from: '2026-12-01T00:00:00.000Z', cents: 12000 }] },
  companies: { active: 3, people: 14 },
  dubbing: { last30Days: 40, previous30Days: 50, weekly: [{ from: '2026-12-21T00:00:00.000Z', count: 11 }] },
  live: { sessionsLast30Days: 6, minutesLast30Days: 90 },
}
const SUPERADMIN = { ...ADMIN, id: 1, email: 'super@th-labs.uz', name: 'Super', role: 'SUPERADMIN' }

const FEEDBACK = {
  id: 7,
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  subject: 'Dub drifts',
  message: 'The voice drifts out of sync after three minutes.',
  kind: 'BUG',
  status: 'NEW',
  rating: null,
  pagePath: null,
  userId: 42,
  adminNote: null,
  userAgent: null,
  createdAt: new Date().toISOString(),
}

interface Write {
  method: string
  url: string
  body: unknown
}

let writes: Write[] = []

function stubApi({
  me,
  signedIn = true,
  mailStatus = 200,
  giftStatus = 201,
}: {
  me: typeof ADMIN
  signedIn?: boolean
  mailStatus?: number
  giftStatus?: number
}) {
  writes = []
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method !== 'GET' && !url.includes('/auth/')) {
        writes.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      }

      const reply = (status: number, payload: unknown) =>
        Promise.resolve({
          ok: status < 400,
          status,
          text: () => Promise.resolve(payload == null ? '' : JSON.stringify(payload)),
          json: () => Promise.resolve(payload),
        } as Response)

      if (url.includes('/auth/refresh')) {
        return signedIn ? reply(200, { accessToken: 'tok', user: me }) : reply(401, { statusCode: 401, message: 'Unauthorized' })
      }
      if (url.includes('/credits')) {
        if (giftStatus === 404) return reply(404, { statusCode: 404, message: `Cannot POST ${url}` })
        const sent = init?.body ? JSON.parse(String(init.body)) : {}
        return sent.wallet === 'REALTIME'
          ? reply(200, {
              user: { id: 42, email: 'ada@example.com', name: 'Ada' },
              granted: sent.credits,
              wallet: 'REALTIME',
              balance: 120 + sent.credits,
            })
          : reply(200, {
              user: { id: 42, email: 'ada@example.com', name: 'Ada' },
              granted: 500,
              wallet: 'DUB',
              balance: 800,
            })
      }
      if (url.includes('/admin/games')) return reply(200, { items: [{ id: '1', title: 'Test Racer', description: '', howToPlay: 'Arrow keys', url: 'https://html5.gamemonetize.co/x/', thumb: 'https://img.gamemonetize.com/x.jpg', width: 800, height: 600 }] })
      if (url.includes('/admin/progress')) return reply(200, PROGRESS)
      if (url.includes('/admin/mail/preview')) return reply(200, { html: '<p>rendered</p>' })
      if (url.includes('/admin/mail')) {
        if (mailStatus === 404) return reply(404, { statusCode: 404, message: 'Cannot POST /v1/admin/mail' })
        return reply(200, { total: 1, sent: 1, failed: [] })
      }
      if (url.includes('/users/all-users-data')) {
        return reply(200, [
          me,
          { id: 42, email: 'ada@example.com', name: 'Ada', role: 'USER', dubCredits: 300, realtimeSeconds: 120, createdAt: '2026-09-01T00:00:00.000Z' },
        ])
      }
      if (url.includes('/feedback')) {
        if (method === 'PATCH') return reply(200, { ...FEEDBACK, status: 'RESOLVED' })
        return reply(200, { rows: [FEEDBACK], total: 1, page: 1, limit: 25 })
      }
      if (url.includes('/health')) return reply(200, { mode: 'ok', database: 'up', pipeline: 'up' })
      return reply(200, [])
    }),
  )
}

beforeEach(() => {
  setAccessToken(null)
  try {
    localStorage.clear()
  } catch {
    /* not needed */
  }
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

async function open(path: string) {
  window.history.pushState({}, '', path)
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  await waitFor(() => expect(screen.queryByText(/Restoring session/i)).toBeNull())
}

describe('login', () => {
  it('shows and hides the password', async () => {
    stubApi({ me: ADMIN, signedIn: false })
    await open('/login')

    const field = document.querySelector('input[autocomplete="current-password"]') as HTMLInputElement
    expect(field.type).toBe('password')

    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(field.type).toBe('text')

    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(field.type).toBe('password')
  })

  it('shows the TH-Labs logo', async () => {
    stubApi({ me: ADMIN, signedIn: false })
    await open('/login')
    expect(screen.getByRole('img', { name: 'TH-Labs' })).toBeTruthy()
  })
})

describe('role locks for an ADMIN', () => {
  it("locks the role button on the ADMIN's own row and explains instead of calling the API", async () => {
    stubApi({ me: ADMIN })
    await open('/users')

    const ownRow = (await screen.findByText('admin@th-labs.uz')).closest('tr')!
    const ownButton = within(ownRow).getByRole('button', { name: 'Change role' })
    expect(ownButton.className).toContain('locked')

    fireEvent.click(ownButton)
    expect(await screen.findByText(/You don't have access to do this/)).toBeTruthy()
    expect(screen.getByText(/Changing this account's role/)).toBeTruthy()
    expect(writes).toEqual([])
  })

  it("locks roles of other people too: only a SUPERADMIN changes them", async () => {
    stubApi({ me: ADMIN })
    await open('/users')
    const adaRow = (await screen.findByText('ada@example.com')).closest('tr')!
    expect(within(adaRow).getByRole('button', { name: 'Change role' }).className).toContain('locked')
  })

  it('lets an ADMIN add a guest, and nobody else', async () => {
    stubApi({ me: ADMIN })
    await open('/admins')
    expect(screen.queryByRole('button', { name: 'New admin' })).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: 'New guest' }))
    fireEvent.change(screen.getByPlaceholderText('Jane Doe'), { target: { value: 'Teacher One' } })
    fireEvent.change(screen.getByPlaceholderText('jane.doe@example.com'), { target: { value: 'teacher@example.com' } })
    fireEvent.change(document.querySelector('input[type="password"]')!, { target: { value: 'Teacher-pass-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add guest' }))
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0]).toMatchObject({ method: 'POST', body: { email: 'teacher@example.com', role: 'GUEST' } })
  })

  it('does not lock anything for a SUPERADMIN', async () => {
    stubApi({ me: SUPERADMIN })
    await open('/users')
    const roleButtons = await screen.findAllByRole('button', { name: 'Change role' })
    expect(roleButtons[0].className).not.toContain('locked')
  })
})

describe('a guest', () => {
  it('sees the progress and nothing to change', async () => {
    stubApi({ me: { ...ADMIN, id: 9, name: 'Teacher One', role: 'GUEST' } })
    await open('/')
    expect((await screen.findAllByText('New users each week')).length).toBeGreaterThan(0)
    const menu = screen.getByRole('navigation', { name: 'Main' })
    expect(within(menu).getAllByRole('link').map((a) => a.textContent)).toEqual(['Dashboard', 'Mission control'])
    expect(screen.queryByRole('button', { name: /Edit layout/ })).toBeNull()
  })

  it('cannot open another page by its address', async () => {
    stubApi({ me: { ...ADMIN, id: 9, name: 'Teacher One', role: 'GUEST' } })
    await open('/users')
    expect((await screen.findAllByText('New users each week')).length).toBeGreaterThan(0)
    expect(screen.queryByText('ada@example.com')).toBeNull()
  })
})

describe('gifting tokens and real-time minutes', () => {
  async function openGiftDialog() {
    const adaRow = (await screen.findByText('ada@example.com')).closest('tr')!
    fireEvent.click(within(adaRow).getByRole('button', { name: 'Gift tokens or minutes' }))
    await screen.findByText('Gift for free')
    return document.querySelector('#gift-credits-form') as HTMLFormElement
  }

  it('locks the gift button for an ADMIN and explains instead of calling the API', async () => {
    stubApi({ me: ADMIN })
    await open('/users')

    const adaRow = (await screen.findByText('ada@example.com')).closest('tr')!
    const button = within(adaRow).getByRole('button', { name: 'Gift tokens or minutes' })
    expect(button.className).toContain('locked')

    fireEvent.click(button)
    expect(await screen.findByText(/You don't have access to do this/)).toBeTruthy()
    expect(screen.getByText(/Gifting tokens or minutes/)).toBeTruthy()
    expect(writes).toEqual([])
  })

  it('lets a SUPERADMIN gift AI-dubbing tokens with a note', async () => {
    stubApi({ me: SUPERADMIN })
    await open('/users')

    const form = await openGiftDialog()
    const submit = document.querySelector('button[form="gift-credits-form"]') as HTMLButtonElement
    expect(submit.disabled).toBe(true)

    fireEvent.change(form.querySelector('input[type="number"]')!, { target: { value: '500' } })
    expect(screen.getByText('New balance: 800 tokens.')).toBeTruthy()
    fireEvent.change(form.querySelector('input[maxlength="200"]')!, {
      target: { value: ' Thanks for the bug reports ' },
    })
    fireEvent.click(submit)

    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0]).toMatchObject({
      method: 'POST',
      body: { credits: 500, wallet: 'DUB', note: 'Thanks for the bug reports' },
    })
    expect(writes[0].url).toMatch(/\/admin\/billing\/users\/42\/credits$/)
    expect(
      await screen.findByText(/Gifted 500 tokens of ai dubbing to ada@example.com — balance 800 tokens/),
    ).toBeTruthy()
  })

  it('gifts real-time dubbing as minutes typed and seconds sent', async () => {
    stubApi({ me: SUPERADMIN })
    await open('/users')

    const form = await openGiftDialog()
    fireEvent.click(within(form).getByRole('tab', { name: /Real-time dubbing/ }))
    expect(screen.getByText('Minutes to gift')).toBeTruthy()

    const input = form.querySelector('input[type="number"]')!
    const submit = document.querySelector('button[form="gift-credits-form"]') as HTMLButtonElement
    // 100,000 is the API's cap on the number it receives — seconds here — so
    // 1,667 minutes (100,020 s) must be refused before it is sent.
    fireEvent.change(input, { target: { value: '1667' } })
    expect(submit.disabled).toBe(true)

    fireEvent.change(input, { target: { value: '10' } })
    fireEvent.click(submit)

    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0]).toMatchObject({ method: 'POST', body: { credits: 600, wallet: 'REALTIME' } })
  })

  it('refuses a fractional or out-of-range amount without calling the API', async () => {
    stubApi({ me: SUPERADMIN })
    await open('/users')

    const form = await openGiftDialog()
    const input = form.querySelector('input[type="number"]')!
    const submit = document.querySelector('button[form="gift-credits-form"]') as HTMLButtonElement

    for (const bad of ['0', '-5', '1.5', '100001']) {
      fireEvent.change(input, { target: { value: bad } })
      expect(submit.disabled).toBe(true)
    }
    fireEvent.submit(form)
    expect(writes).toEqual([])
  })

  it('says so when the API build has no gift route', async () => {
    stubApi({ me: SUPERADMIN, giftStatus: 404 })
    await open('/users')

    const form = await openGiftDialog()
    fireEvent.change(form.querySelector('input[type="number"]')!, { target: { value: '50' } })
    fireEvent.click(document.querySelector('button[form="gift-credits-form"]')!)

    expect(await screen.findByText('The API cannot gift yet')).toBeTruthy()
    expect(screen.getByText('Gift for free')).toBeTruthy()
  })
})

describe('staff email', () => {
  it('replies to feedback and marks it resolved with a note', async () => {
    stubApi({ me: ADMIN })
    await open('/feedback')

    fireEvent.click(await screen.findByText(/Dub drifts/))
    fireEvent.click(screen.getByRole('button', { name: /Reply by email/ }))

    const message = await screen.findByPlaceholderText('Write your message…')
    fireEvent.change(message, { target: { value: 'Fixed in today’s release — thanks!' } })
    fireEvent.click(screen.getByRole('button', { name: /Send email/ }))

    await waitFor(() => expect(writes.some((w) => w.method === 'PATCH')).toBe(true))

    const mail = writes.find((w) => w.url.endsWith('/admin/mail'))
    expect(mail?.body).toMatchObject({
      recipients: [{ email: 'ada@example.com', name: 'Ada Lovelace' }],
      subject: 'Re: Dub drifts',
      feedbackId: 7,
    })
    const patch = writes.find((w) => w.method === 'PATCH')
    expect(patch?.body).toMatchObject({ status: 'RESOLVED' })
    expect((patch?.body as { adminNote?: string } | undefined)?.adminNote).toMatch(/Replied by email/)
  })

  it('offers the mail app when the API build has no mail route', async () => {
    stubApi({ me: ADMIN, mailStatus: 404 })
    await open('/mail?to=ada@example.com')

    fireEvent.change(await screen.findByPlaceholderText('About your dub from yesterday'), {
      target: { value: 'Hello' },
    })
    fireEvent.change(screen.getByPlaceholderText('Write your message…'), {
      target: { value: 'A note from the team.' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Send email/ }))

    const link = (await screen.findByText(/Open in mail app/)).closest('a') as HTMLAnchorElement
    expect(link.getAttribute('href')).toMatch(/^mailto:ada@example\.com\?subject=Hello/)
  })
})

describe('email templates', () => {
  it('fills the form from a template, previews it, and sends exactly that', async () => {
    stubApi({ me: ADMIN })
    await open('/mail?to=ada@example.com')

    fireEvent.change(await screen.findByDisplayValue('Start from a template…'), {
      target: { value: 'dub-failed' },
    })
    await screen.findByDisplayValue('About your dub that did not finish')
    const frame = (await screen.findByTitle('Email preview')) as HTMLIFrameElement
    expect(frame.getAttribute('srcdoc')).toContain('rendered')
    expect(frame.getAttribute('sandbox')).toBe('')

    fireEvent.click(screen.getByRole('button', { name: /Send email/ }))
    await waitFor(() => expect(writes.some((w) => w.url.endsWith('/admin/mail'))).toBe(true))
    expect(writes.find((w) => w.url.endsWith('/admin/mail'))?.body).toMatchObject({
      recipients: [{ email: 'ada@example.com' }],
      subject: 'About your dub that did not finish',
      heading: 'Your credits are back',
    })
  })

  it('has unique ids and no sign-off the API already adds', () => {
    expect(new Set(MAIL_TEMPLATES.map((t) => t.id)).size).toBe(MAIL_TEMPLATES.length)
    for (const t of MAIL_TEMPLATES) expect(t.message).not.toMatch(/The TH.Labs team/)
  })
})

describe('break room', () => {
  it('lists the games', async () => {
    stubApi({ me: ADMIN })
    await open('/games')
    expect(await screen.findByText('Test Racer')).toBeTruthy()
    expect(screen.getByText('Chess with a teammate')).toBeTruthy()
  })
})
