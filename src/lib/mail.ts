import type { MailContent, MailRecipient } from './types'

export interface MailTemplate {
  id: string
  label: string
  subject: string
  heading?: string
  message: string
}

/**
 * Starting points, not policy. The API's email already opens with "Hi {name},"
 * and signs off as the TH Labs team, so the messages here do neither. Words
 * only: the send route rejects buttons, offers and other extras.
 */
export const MAIL_TEMPLATES: MailTemplate[] = [
  { id: 'blank', label: 'Blank', subject: '', message: '' },
  {
    id: 'feedback',
    label: 'Thanks for your feedback',
    subject: 'Thanks for your feedback',
    heading: 'We read every message',
    message:
      'Thank you for taking the time to write to us.\n\n' +
      'We have looked into what you reported and will keep you posted as soon as there is news.',
  },
  {
    id: 'more-info',
    label: 'Need more details',
    subject: 'A few details about your dub',
    heading: 'Help us reproduce it',
    message:
      'Thanks for reporting this. To track it down we need a little more:\n\n' +
      '1. A link to the video, or its title in your Studio\n' +
      '2. The source and target languages\n' +
      '3. Roughly where in the video it goes wrong\n\n' +
      'Just reply to this email with whatever you have.',
  },
  {
    id: 'fixed',
    label: 'Issue fixed',
    subject: 'Good news — it is fixed',
    heading: 'It is fixed',
    message:
      'The problem you told us about has been fixed and the update is live.\n\n' +
      'Give it another try, and just reply if anything still looks off.',
  },
  {
    id: 'dub-failed',
    label: 'Dub failed — credits returned',
    subject: 'About your dub that did not finish',
    heading: 'Your credits are back',
    message:
      'One of your dubs stopped before it finished. That one is on us: the credits it used are back in your wallet.\n\n' +
      'You can start it again from the Studio whenever you like. If it fails a second time, reply to this email and we will look at that video ourselves.',
  },
  {
    id: 'credits-added',
    label: 'Credits added',
    subject: 'We added credits to your account',
    heading: 'A little extra, on us',
    message:
      'We just added credits to your TH Labs account. They are already in your wallet and ready to use.\n\n' +
      'Use them for dubbing in the Studio or for real-time translation with the Chrome extension.',
  },
  {
    id: 'promo',
    label: 'Promo code',
    subject: 'A promo code for you',
    heading: 'Your promo code',
    message:
      'Here is a promo code for your next TH Labs plan: CODE\n\n' +
      'Enter it at checkout on the plans page. It is valid until DATE.',
  },
  {
    id: 'low-balance',
    label: 'Running low on minutes',
    subject: 'You are running low on minutes',
    heading: 'Almost out of minutes',
    message:
      'Your TH Labs balance is nearly used up. When it reaches zero, new dubs and live translation will pause.\n\n' +
      'Top up or pick a plan from the plans page to keep going without a break. Your videos and settings stay as they are.',
  },
  {
    id: 'guest-invite',
    label: 'Two-way guest invite',
    subject: 'You are invited to a two-way call on TH Labs',
    heading: 'Talk in your own language',
    message:
      'You have been invited to a two-way call on TH Labs. Each side speaks their own language and hears the other translated in real time.\n\n' +
      'Open the link you were sent, allow the microphone, and start talking.',
  },
  {
    id: 'company-welcome',
    label: 'Company onboarding',
    subject: 'Your company workspace on TH Labs is ready',
    heading: 'Welcome aboard',
    message:
      'Your company workspace on TH Labs is set up. You can now invite your team and share minutes across everyone.\n\n' +
      'If you would like a short walkthrough for your team, reply with a time that suits you and we will set it up.',
  },
  {
    id: 'feature',
    label: 'New feature',
    subject: 'Something new in TH Labs',
    heading: 'New in TH Labs',
    message:
      'We just shipped something we think you will like.\n\n' +
      'Open the Studio to try it out — and tell us what you think.',
  },
  {
    id: 'come-back',
    label: 'We miss you',
    subject: 'Your videos could speak every language',
    heading: 'It has been a while',
    message:
      'It has been a while since your last dub. Since then we have made voices sound more like you and dubs finish faster.\n\n' +
      'Upload a video in the Studio and hear the difference — your account and remaining minutes are still there.',
  },
  {
    id: 'maintenance',
    label: 'Maintenance notice',
    subject: 'Scheduled maintenance',
    heading: 'Short maintenance window',
    message:
      'We will be doing scheduled maintenance shortly. The Studio and live translation may be unavailable for a few minutes.\n\n' +
      'Your projects and credits are safe. Thanks for your patience.',
  },
]

/**
 * Problems worth a look before an email goes to real people, one sentence
 * each. Advisory: they are shown above the Send button and never block it.
 */
export function preflight(content: MailContent): string[] {
  const problems: string[] = []
  // TODO(human): push a sentence for each problem you find in `content`.
  void content
  return problems
}

/**
 * A `mailto:` link for the same message — the way out when the API cannot
 * send (an older build without the route, or no SMTP credentials). Several
 * recipients go in BCC so nobody sees anyone else's address.
 */
export function mailtoHref(recipients: MailRecipient[], subject: string, message: string) {
  const emails = recipients.map((r) => r.email)
  const params = new URLSearchParams()
  if (emails.length > 1) params.set('bcc', emails.join(','))
  if (subject) params.set('subject', subject)
  if (message) params.set('body', message)
  // URLSearchParams encodes spaces as "+", which mail clients show literally.
  const query = params.toString().replace(/\+/g, '%20')
  return `mailto:${emails.length === 1 ? encodeURI(emails[0]) : ''}${query ? `?${query}` : ''}`
}
