import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { IconAlert, IconCheck, IconInfo } from './icons'

type ToastKind = 'success' | 'error' | 'info'

interface Toast {
  id: number
  kind: ToastKind
  message: string
  ms: number
  leaving?: boolean
}

const EXIT_MS = 220

interface ToastContextValue {
  toast: (message: string, kind?: ToastKind) => void
  /** Convenience for catch blocks — pulls the message off any thrown value. */
  toastError: (error: unknown, fallback?: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  // Slide out first, then unmount, so a toast never just blinks away.
  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)))
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), EXIT_MS)
  }, [])

  const toast = useCallback(
    (message: string, kind: ToastKind = 'success') => {
      const id = nextId++
      const ms = kind === 'error' ? 6000 : 3500
      setToasts((list) => [...list, { id, kind, message, ms }])
      setTimeout(() => dismiss(id), ms)
    },
    [dismiss],
  )

  const toastError = useCallback(
    (error: unknown, fallback = 'Something went wrong') => {
      const message = error instanceof Error && error.message ? error.message : fallback
      toast(message, 'error')
    },
    [toast],
  )

  const value = useMemo(() => ({ toast, toastError }), [toast, toastError])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast ${t.kind}${t.leaving ? ' leaving' : ''}`}
            onClick={() => dismiss(t.id)}
            title="Click to dismiss"
          >
            {t.kind === 'success' && <IconCheck />}
            {t.kind === 'error' && <IconAlert />}
            {t.kind === 'info' && <IconInfo />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}
