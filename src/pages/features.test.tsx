import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { setAccessToken } from '../lib/api'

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

const DRAFT = {
  subject: 'Real-time dubbing is here',
  heading: 'Speak and be understood',
  message: 'Talk in your own language.',
  offer: { title: '15 minutes free', note: 'Every day.' },
  highlights: [],
  cta: { label: 'Try it now', target: 'realtime' },
  announcement: true,
  warnings: ['Sessions are capped at 5 minutes each.'],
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
  draftStatus = 200,
}: {
  me: typeof ADMIN
  signedIn?: boolean
  mailStatus?: number
  giftStatus?: number
  draftStatus?: number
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
      if (url.includes('/admin/mail/draft')) {
        if (draftStatus === 404) return reply(404, { statusCode: 404, message: 'Cannot POST /v1/admin/mail/draft' })
        return reply(200, DRAFT)
      }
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

  it('lets an ADMIN make a USER an ADMIN, but never offers SUPERADMIN', async () => {
    stubApi({ me: ADMIN })
    await open('/users')

    const adaRow = (await screen.findByText('ada@example.com')).closest('tr')!
    const button = within(adaRow).getByRole('button', { name: 'Change role' })
    expect(button.className).not.toContain('locked')

    fireEvent.click(button)
    const dialog = (await screen.findByText("Change this user's role")).closest('[role="dialog"]') ?? document.body
    const select = (dialog as HTMLElement).querySelector('select')!
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['USER', 'ADMIN'])

    fireEvent.change(select, { target: { value: 'ADMIN' } })
    fireEvent.click(document.querySelector('button[form="change-role-form"]')!)

    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0]).toMatchObject({ method: 'PATCH', body: { role: 'ADMIN' } })
    expect(writes[0].url).toMatch(/\/users\/42\/role$/)
  })

  it('shows an access-denied page for admin records', async () => {
    stubApi({ me: ADMIN })
    await open('/admins')
    expect(await screen.findByText(/You don't have access to admin records/)).toBeTruthy()
  })

  it('does not lock anything for a SUPERADMIN', async () => {
    stubApi({ me: SUPERADMIN })
    await open('/users')
    const roleButtons = await screen.findAllByRole('button', { name: 'Change role' })
    expect(roleButtons[0].className).not.toContain('locked')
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

describe('Claude email drafts', () => {
  const ask = async (task: string) => {
    fireEvent.change(await screen.findByPlaceholderText(/Announce real-time dubbing/), {
      target: { value: task },
    })
    fireEvent.click(screen.getByRole('button', { name: /Write with Claude/ }))
  }

  it('drafts without sending, previews it, and sends exactly that on demand', async () => {
    stubApi({ me: ADMIN })
    await open('/mail?to=ada@example.com')
    await ask('Announce the launch')

    await screen.findByDisplayValue(DRAFT.subject)
    expect(await screen.findByText(DRAFT.warnings[0])).toBeTruthy()
    const frame = (await screen.findByTitle('Email preview')) as HTMLIFrameElement
    expect(frame.getAttribute('srcdoc')).toContain('rendered')
    expect(frame.getAttribute('sandbox')).toBe('')

    const asked = writes.find((w) => w.url.endsWith('/admin/mail/draft'))
    expect(asked?.body).toEqual({ task: 'Announce the launch' })
    expect(writes.some((w) => w.url.endsWith('/admin/mail'))).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: /Send email/ }))
    await waitFor(() => expect(writes.some((w) => w.url.endsWith('/admin/mail'))).toBe(true))
    expect(writes.find((w) => w.url.endsWith('/admin/mail'))?.body).toEqual({
      recipients: [{ email: 'ada@example.com' }],
      subject: DRAFT.subject,
      heading: DRAFT.heading,
      message: DRAFT.message,
      offer: DRAFT.offer,
      cta: DRAFT.cta,
      announcement: true,
    })
  })

  it('can take the draft back', async () => {
    stubApi({ me: ADMIN })
    await open('/mail')
    fireEvent.change(await screen.findByPlaceholderText('Write your message…'), {
      target: { value: 'Mine' },
    })
    await ask('Announce the launch')
    await screen.findByDisplayValue(DRAFT.subject)

    fireEvent.click(screen.getByRole('button', { name: /Undo draft/ }))
    expect(await screen.findByDisplayValue('Mine')).toBeTruthy()
    expect(screen.queryByDisplayValue(DRAFT.subject)).toBeNull()
  })

  it('says so when the API build has no draft route', async () => {
    stubApi({ me: ADMIN, draftStatus: 404 })
    await open('/mail')
    await ask('Announce the launch')

    expect(await screen.findByText('Claude could not write this')).toBeTruthy()
    expect(screen.getByText('POST /v1/admin/mail/draft')).toBeTruthy()
  })
})

describe('break room', () => {
  it('lists the games', async () => {
    stubApi({ me: ADMIN })
    await open('/games')
    expect(screen.getAllByText('Bug Squash').length).toBeGreaterThan(0)
    expect(screen.getByText('Memory Match')).toBeTruthy()
    expect(screen.getByText('Reaction Test')).toBeTruthy()
  })
})
