import { useEffect, useState, type FormEvent } from 'react'
import { ApiError, endpoints, isMissingRoute } from '../lib/api'
import { useMutation, useQuery } from '../lib/useApi'
import {
  MAIL_RECIPIENT_LIMIT,
  type DraftMailInput,
  type MailContent,
  type MailExtras,
  type MailRecipient,
  type SendMailInput,
  type SendMailResult,
} from '../lib/types'
import {
  MAIL_TEMPLATES,
  contentFromDraft,
  mailtoHref,
  preflight,
  type MailTemplate,
} from '../lib/mail'
import { useToast } from './Toast'
import { Field, InfoNote } from './ui'
import { IconAlert, IconExternal, IconSend, IconSparkle } from './icons'

interface ComposeFormProps {
  recipients: MailRecipient[]
  initial?: Partial<Pick<MailTemplate, 'subject' | 'heading' | 'message'>>
  feedbackId?: number
  /** Offer Claude as the writer, and preview the email as it will arrive. */
  assist?: boolean
  /** Extra controls rendered above the send button (e.g. "mark resolved"). */
  extra?: React.ReactNode
  onSent?: (result: SendMailResult) => void
  onCancel?: () => void
}

export function ComposeForm({
  recipients,
  initial,
  feedbackId,
  assist,
  extra,
  onSent,
  onCancel,
}: ComposeFormProps) {
  const { toast } = useToast()
  const [templateId, setTemplateId] = useState('')
  const [subject, setSubject] = useState(initial?.subject ?? '')
  const [heading, setHeading] = useState(initial?.heading ?? '')
  const [message, setMessage] = useState(initial?.message ?? '')
  const [extras, setExtras] = useState<MailExtras>({})
  const [task, setTask] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  /** What Claude's last draft replaced, so it can be taken back. */
  const [replaced, setReplaced] = useState<MailContent | null>(null)
  const [result, setResult] = useState<SendMailResult | null>(null)

  const draft = useMutation((input: DraftMailInput) => endpoints.draftMail(input))
  const send = useMutation((input: SendMailInput) => endpoints.sendMail(input))

  const tooMany = recipients.length > MAIL_RECIPIENT_LIMIT
  const written = subject.trim() !== '' && message.trim() !== ''
  const canSend = recipients.length > 0 && !tooMany && written && !draft.pending

  const content: MailContent = {
    subject: subject.trim(),
    message: message.trim(),
    heading: heading.trim() || undefined,
    ...extras,
  }
  const preview = usePreview(assist && written ? content : null)
  const problems = assist && written ? [...warnings, ...preflight(content)] : []

  function load({ subject, heading, message, ...rest }: MailContent) {
    setSubject(subject)
    setHeading(heading ?? '')
    setMessage(message)
    setExtras(rest)
    setWarnings([])
    setResult(null)
  }

  function applyTemplate(id: string) {
    setTemplateId(id)
    const t = MAIL_TEMPLATES.find((x) => x.id === id)
    if (!t) return
    load({ subject: t.subject, heading: t.heading, message: t.message })
    setReplaced(null)
  }

  async function askClaude() {
    const before: MailContent = { ...extras, subject, heading, message }
    try {
      const res = await draft.mutate({
        task: task.trim(),
        current: written ? content : undefined,
      })
      load(contentFromDraft(res))
      setWarnings(res.warnings)
      setReplaced(before)
      setTemplateId('')
      setTask('')
    } catch {
      /* rendered below from draft.error */
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canSend) return
    setResult(null)
    try {
      const res = await send.mutate({
        recipients,
        ...content,
        feedbackId,
      })
      setResult(res)
      if (res.sent > 0) {
        toast(
          res.failed.length
            ? `Sent to ${res.sent} of ${res.total} — ${res.failed.length} failed`
            : `Email sent to ${res.sent} ${res.sent === 1 ? 'person' : 'people'}`,
          res.failed.length ? 'info' : 'success',
        )
        onSent?.(res)
      }
    } catch {
      /* rendered below from send.error */
    }
  }

  const error = send.error
  const unavailable =
    isMissingRoute(error) || (error instanceof ApiError && error.status === 503)

  return (
    <form className="compose" onSubmit={onSubmit}>
      {assist && (
        <div className="assist">
          <Field
            label={written ? 'Ask Claude to change it' : 'Ask Claude to write it'}
            hint="Claude writes, you review. Nothing is sent until you press Send, and Claude never sees who it goes to."
          >
            <textarea
              className="input"
              rows={3}
              maxLength={2000}
              value={task}
              disabled={draft.pending}
              onChange={(e) => setTask(e.target.value)}
              placeholder={
                written
                  ? 'Make it shorter, and mention the Chrome extension…'
                  : 'Announce real-time dubbing and invite people to try it with 15 free minutes…'
              }
            />
          </Field>
          <div className="compose-foot">
            <div className="spacer" />
            {replaced && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={draft.pending}
                onClick={() => {
                  load(replaced)
                  setReplaced(null)
                }}
              >
                Undo draft
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              disabled={!task.trim() || draft.pending}
              onClick={askClaude}
            >
              {draft.pending ? <span className="spinner" /> : <IconSparkle />}
              {draft.pending ? 'Writing…' : written ? 'Revise with Claude' : 'Write with Claude'}
            </button>
          </div>
          {draft.error && (
            <InfoNote tone="warn" title="Claude could not write this">
              {isMissingRoute(draft.error) ? (
                <>
                  This API build has no <code>POST /v1/admin/mail/draft</code> yet — deploy the API
                  to use it. You can still write the email yourself.
                </>
              ) : (
                draft.error.message
              )}
            </InfoNote>
          )}
        </div>
      )}

      {/* Claude's draft replaces these fields, so nothing typed meanwhile could survive. */}
      <fieldset className="compose-fields" disabled={draft.pending}>
        <div className="form-grid">
          <Field label="Template">
            <select
              className="select"
              value={templateId}
              onChange={(e) => applyTemplate(e.target.value)}
            >
              <option value="" disabled>
                Start from a template…
              </option>
              {MAIL_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Headline" hint="Optional — shown big inside the email.">
            <input
              className="input"
              value={heading}
              maxLength={120}
              onChange={(e) => setHeading(e.target.value)}
              placeholder="Defaults to “Hey <name>”"
            />
          </Field>
        </div>

        <Field label="Subject">
          <input
            className="input"
            required
            maxLength={200}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="About your dub from yesterday"
          />
        </Field>

        <Field label="Message" hint="Blank lines become paragraphs. Each person gets their own copy.">
          <textarea
            className="input"
            required
            rows={9}
            maxLength={10000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write your message…"
          />
        </Field>
      </fieldset>

      {preview.html && (
        <div className="mail-preview">
          <div className="compose-foot">
            <strong>Preview</strong>
            <span className="text-faint">
              {preview.stale ? 'Updating…' : 'As it will arrive, addressed to “Ada”.'}
            </span>
            <div className="spacer" />
            <label className="check">
              <input
                type="checkbox"
                checked={Boolean(extras.announcement)}
                onChange={(e) =>
                  setExtras({ ...extras, announcement: e.target.checked || undefined })
                }
              />
              Announcement (adds opt-out)
            </label>
          </div>
          {/* No scripts and no same-origin: the email is only ever looked at. */}
          <iframe title="Email preview" sandbox="" srcDoc={preview.html} />
          <div className="compose-foot">
            {extras.offer && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setExtras({ ...extras, offer: undefined })}
              >
                Remove offer
              </button>
            )}
            {extras.highlights && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setExtras({ ...extras, highlights: undefined })}
              >
                Remove highlights
              </button>
            )}
            {extras.cta && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setExtras({ ...extras, cta: undefined })}
              >
                Remove button
              </button>
            )}
          </div>
        </div>
      )}

      {preview.error && !isMissingRoute(preview.error) && (
        <InfoNote tone="warn" title="Could not preview this email">
          {preview.error.message}
        </InfoNote>
      )}

      {problems.length > 0 && (
        <InfoNote tone="warn" title="Check before sending">
          <ul className="fail-list">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </InfoNote>
      )}

      {tooMany && (
        <InfoNote tone="warn" title={`Too many recipients (${recipients.length})`}>
          One send reaches at most {MAIL_RECIPIENT_LIMIT} people. Narrow the selection.
        </InfoNote>
      )}

      {error && !unavailable && (
        <div className="alert error">
          <IconAlert />
          <div className="alert-body">
            <strong>Could not send</strong>
            {error.message}
          </div>
        </div>
      )}

      {unavailable && (
        <InfoNote tone="warn" title="The API cannot send email right now">
          {isMissingRoute(error) ? (
            <>
              This API build has no <code>POST /v1/admin/mail</code> yet — deploy the API to send
              from here.
            </>
          ) : (
            error?.message
          )}{' '}
          Meanwhile you can send the same message from your own mail app.
          <div style={{ marginTop: 8 }}>
            <a className="btn btn-sm" href={mailtoHref(recipients, subject, message)}>
              <IconExternal />
              Open in mail app
            </a>
          </div>
        </InfoNote>
      )}

      {result && result.failed.length > 0 && (
        <InfoNote tone="warn" title={`${result.failed.length} could not be delivered`}>
          <ul className="fail-list">
            {result.failed.map((f) => (
              <li key={f.email}>
                <code>{f.email}</code> — {f.error}
              </li>
            ))}
          </ul>
        </InfoNote>
      )}

      {extra}

      <div className="compose-foot">
        <span className="text-faint">
          {recipients.length === 0
            ? 'No recipients yet'
            : `${recipients.length} recipient${recipients.length === 1 ? '' : 's'}`}
        </span>
        <div className="spacer" />
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel} disabled={send.pending}>
            Cancel
          </button>
        )}
        <button className="btn btn-primary" type="submit" disabled={!canSend || send.pending}>
          {send.pending ? <span className="spinner" /> : <IconSend />}
          {send.pending ? 'Sending…' : 'Send email'}
        </button>
      </div>
    </form>
  )
}

/**
 * The email as the API will render it, refreshed once typing pauses. Holds the
 * last good render while the next is on its way; `stale` says which it is.
 */
function usePreview(content: MailContent | null) {
  const wanted = content ? JSON.stringify(content) : ''
  const [settled, setSettled] = useState(wanted)

  useEffect(() => {
    const timer = setTimeout(() => setSettled(wanted), 400)
    return () => clearTimeout(timer)
  }, [wanted])

  const query = useQuery(
    (signal) =>
      settled
        ? endpoints
            .previewMail(JSON.parse(settled) as MailContent, signal)
            .then((res) => ({ html: res.html, of: settled }))
        : Promise.resolve(null),
    [settled],
  )

  return {
    html: wanted && !query.error ? query.data?.html : undefined,
    stale: query.data?.of !== wanted,
    error: wanted ? query.error : null,
  }
}
