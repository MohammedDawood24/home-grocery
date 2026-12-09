import { useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISS_KEY = 'gharlist.installDismissed'

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

/**
 * Android: shows an Install button using the browser's install prompt.
 * iPhone: install is manual, so show the Share > Add to Home Screen steps once.
 */
export function InstallBanner() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === '1')

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault()
      setDeferred(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  if (dismissed || isStandalone()) return null
  if (!deferred && !isIOS()) return null

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1')
    setDismissed(true)
  }

  return (
    <div className="card mb-4 border-brand-100 bg-brand-50 dark:border-brand-800 dark:bg-brand-800/20">
      <p className="font-medium">Add GharList to your home screen</p>
      {deferred ? (
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">It opens like an app and works offline in the shop.</p>
      ) : (
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          In Safari, tap <strong>Share</strong> (the square with an arrow), then <strong>Add to Home Screen</strong>.
        </p>
      )}
      <div className="mt-3 flex gap-2">
        {deferred && (
          <button
            className="btn-primary flex-1"
            onClick={async () => {
              await deferred.prompt()
              await deferred.userChoice
              setDeferred(null)
              dismiss()
            }}
          >
            Install
          </button>
        )}
        <button className="btn-secondary flex-1" onClick={dismiss}>
          Not now
        </button>
      </div>
    </div>
  )
}
