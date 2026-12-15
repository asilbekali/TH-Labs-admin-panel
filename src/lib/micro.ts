/**
 * Arms arrow micro-interactions for their reverse flight (the same system as
 * the Business panel). business.css plays an arrow's forward flight while its
 * host (a link, button, tab, label or `.group` / `.mi-host`) is hovered or
 * focused, and the reverse flight once it is left. The reverse is keyed on
 * `data-arrow-armed`, set here the first time a host is entered, so arrows
 * stay still on page load instead of every host playing its reverse at once.
 */
const HOST = 'a, button, [role="tab"], label, .group, .mi-host'
const ARROW =
  '.lucide-arrow-right, .lucide-arrow-left, .lucide-arrow-up-right, .lucide-send, .lucide-external-link, .lucide-log-out, .lucide-trending-up, .lucide-chevron-right'

function arm(event: Event) {
  const target = event.target
  if (!(target instanceof Element)) return
  let host = target.closest(HOST)
  while (host) {
    if (!host.hasAttribute('data-arrow-armed') && host.querySelector(ARROW)) host.setAttribute('data-arrow-armed', '')
    host = host.parentElement?.closest(HOST) ?? null
  }
}

let installed = false

export function installMicroInteractions() {
  if (installed || typeof document === 'undefined') return
  installed = true
  document.addEventListener('pointerover', arm, { passive: true })
  document.addEventListener('focusin', arm)
}
