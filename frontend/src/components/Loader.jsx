import { useEffect, useId, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { usePreferences } from '@/context/PreferencesContext'
import { FlameMark } from './brand/Logo'

const MESSAGES = ['loading.init', 'loading.workspace', 'loading.modules', 'loading.ready']

// Deterministic particle coordinates (keeps renders pure and flicker-free)
const AMBIENT_PARTICLES = [
  { left: '12%', top: '22%', size: 2, delay: '0s', dur: '7.5s' },
  { left: '22%', top: '68%', size: 3, delay: '1.1s', dur: '9s' },
  { left: '34%', top: '18%', size: 2, delay: '2.3s', dur: '8.2s' },
  { left: '46%', top: '82%', size: 2.5, delay: '0.6s', dur: '6.8s' },
  { left: '62%', top: '16%', size: 2, delay: '1.8s', dur: '9.4s' },
  { left: '74%', top: '72%', size: 3, delay: '0.9s', dur: '7.9s' },
  { left: '84%', top: '28%', size: 2, delay: '2.7s', dur: '8.6s' },
  { left: '90%', top: '58%', size: 2.5, delay: '1.5s', dur: '7.2s' },
  { left: '16%', top: '46%', size: 2, delay: '3.1s', dur: '10s' },
  { left: '78%', top: '46%', size: 2, delay: '2.0s', dur: '8.8s' },
  { left: '38%', top: '76%', size: 2, delay: '0.4s', dur: '9.2s' },
  { left: '58%', top: '26%', size: 2.5, delay: '2.9s', dur: '7.6s' },
]

// While the app is starting, several parts wait one after another (session, temple, page data).
// They share one full-window screen, so its animation runs through without restarting.
const waiting = new Map()
const listeners = new Set()
const notify = () => listeners.forEach((f) => f())
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f) }
let started = false

/** Signing in starts the app again, so it gets the full-window screen again. */
export const restartLoader = () => { started = false }

/** Put this wherever something is loading. */
export default function Loader({ label }) {
  const id = useId()
  const [full] = useState(() => !started)
  useLayoutEffect(() => {
    if (!full) return undefined
    waiting.set(id, label)
    notify()
    return () => { waiting.delete(id); notify() }
  }, [full, id, label])
  // After start-up a page's own loading stays inside the page.
  return full ? null : <LoaderCard label={label} />
}

/** The one start-up screen, rendered once for the whole app. */
export function LoaderScreen() {
  const active = useSyncExternalStore(subscribe, () => waiting.size > 0)
  const [shown, setShown] = useState(false)
  useLayoutEffect(() => {
    if (active) {
      setShown(true)
      return undefined
    }
    if (!shown) return undefined
    // Bridges the moment between one stage finishing and the next one starting.
    const timer = window.setTimeout(() => { started = true; setShown(false) }, 250)
    return () => window.clearTimeout(timer)
  }, [active, shown])
  return shown ? <LoaderCard full label={[...waiting.values()].find(Boolean)} /> : null
}

/** The loading animation of the TradeOne design. */
function LoaderCard({ label, full = false }) {
  const { t } = usePreferences()
  const [stage, setStage] = useState(0)
  const [progress, setProgress] = useState(14)

  useEffect(() => {
    const msgTimer = window.setInterval(() => {
      setStage((s) => (s + 1) % MESSAGES.length)
    }, 1700)
    const progTimer = window.setInterval(() => {
      setProgress((p) => (p >= 94 ? 94 : Math.min(94, p + (p < 55 ? 7 : p < 80 ? 3 : 1))))
    }, 240)
    return () => {
      window.clearInterval(msgTimer)
      window.clearInterval(progTimer)
    }
  }, [])

  const message = label ?? t(MESSAGES[stage])

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message}
      className={`nexora-cine-bg flex flex-col items-center justify-center overflow-hidden px-6 text-slate-900 dark:text-white ${full ? 'fixed inset-0 z-[60]' : 'relative min-h-[56vh] w-full rounded-2xl border border-slate-200/70 py-14 shadow-card dark:border-white/[0.06]'}`}
    >
      {/* Subtle light/dark luxury radial depth vignette */}
      <div
        aria-hidden
        className="nexora-cine-vignette pointer-events-none absolute inset-0"
      />

      {/* Elegant diagonal light streaks */}
      <span aria-hidden className="nexora-streak nexora-streak-1 pointer-events-none" />
      <span aria-hidden className="nexora-streak nexora-streak-2 pointer-events-none" />

      {/* Subtle ambient floating particles */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {AMBIENT_PARTICLES.map((p, i) => (
          <span
            key={i}
            className="nexora-ambient-dot absolute rounded-full bg-[#ff7a1f]"
            style={{
              left: p.left,
              top: p.top,
              width: p.size,
              height: p.size,
              animationDelay: p.delay,
              animationDuration: p.dur,
            }}
          />
        ))}
      </div>

      {/* Central 3D Energy Stage */}
      <div className="relative z-10 flex flex-col items-center">
        <div
          className="relative flex h-44 w-44 items-center justify-center sm:h-52 sm:w-52"
          style={{ perspective: '900px' }}
        >
          {/* Deep soft orange radial backlight glow */}
          <span
            aria-hidden
            className="nexora-cine-glow pointer-events-none absolute h-32 w-32 rounded-full sm:h-40 sm:w-40"
            style={{
              background: 'radial-gradient(circle, rgba(255,106,3,0.32) 0%, rgba(255,106,3,0.12) 50%, transparent 72%)',
              filter: 'blur(22px)',
            }}
          />

          {/* Outer subtle circular energy ring */}
          <svg
            aria-hidden
            viewBox="0 0 220 220"
            className="nexora-ring-outer pointer-events-none absolute inset-0 h-full w-full"
            fill="none"
          >
            <circle cx="110" cy="110" r="102" stroke="rgba(255,106,3,0.18)" strokeWidth="1" />
            <circle
              cx="110"
              cy="110"
              r="102"
              stroke="url(#nx-energy-grad-a)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="110 530"
            />
            <defs>
              <linearGradient id="nx-energy-grad-a" x1="0" y1="0" x2="220" y2="220" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#ff6a03" stopOpacity="0" />
                <stop offset="50%" stopColor="#ff7a1f" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#ff6a03" stopOpacity="0.18" />
              </linearGradient>
            </defs>
          </svg>

          {/* Inner counter-rotating energy ring */}
          <svg
            aria-hidden
            viewBox="0 0 220 220"
            className="nexora-ring-inner pointer-events-none absolute inset-4 h-[calc(100%-32px)] w-[calc(100%-32px)]"
            fill="none"
          >
            <circle
              cx="110"
              cy="110"
              r="98"
              stroke="url(#nx-energy-grad-b)"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="68 240 28 280"
            />
            <defs>
              <linearGradient id="nx-energy-grad-b" x1="220" y1="0" x2="0" y2="220" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fb923c" stopOpacity="0.9" />
                <stop offset="60%" stopColor="#f97316" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#7c1d2e" stopOpacity="0" />
              </linearGradient>
            </defs>
          </svg>

          {/* Orbiting orange light particles around the logo */}
          <div aria-hidden className="nexora-orbit-track pointer-events-none absolute inset-0">
            <span className="absolute left-1/2 top-[3px] h-2 w-2 -translate-x-1/2 rounded-full bg-[#ff7a1f] shadow-[0_0_12px_3px_rgba(255,106,3,0.85)]" />
          </div>
          <div aria-hidden className="nexora-orbit-track-slow pointer-events-none absolute inset-4">
            <span className="absolute bottom-[2px] left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#ff6a03] shadow-[0_0_10px_2px_rgba(255,106,3,0.8)]" />
          </div>

          {/* Exact existing Nexora orange logo — untouched proportions, subtle 3D depth & glowing reveal */}
          <div className="nexora-logo-reveal relative z-10 flex items-center justify-center text-[#FF6A03] drop-shadow-[0_12px_26px_rgba(255,106,3,0.42)]">
            <FlameMark size={76} />
          </div>
        </div>

        {/* Premium NEXORA Brand Typography */}
        <p className="nexora-brand-reveal mt-5 select-none text-2xl font-extrabold tracking-[0.38em] text-[#111827] dark:text-white sm:text-3xl">
          NEX<span className="text-[#FF6A03]">O</span>RA
        </p>

        {/* Thin orange gradient progress bar */}
        <div
          aria-hidden
          className="relative mt-6 h-[2.5px] w-56 overflow-hidden rounded-full bg-slate-900/[0.08] dark:bg-white/[0.08] sm:w-72"
        >
          <div
            className="relative h-full rounded-full bg-gradient-to-r from-[#b93110] via-[#FF6A03] to-[#ffb074] transition-all duration-300 ease-out"
            style={{ width: `${progress}%` }}
          >
            <span className="nexora-bar-glint absolute inset-y-0 right-0 w-14 bg-gradient-to-r from-transparent via-white/80 to-transparent" />
          </div>
        </div>

        {/* Smoothly transitioning dynamic stage message */}
        <div className="mt-3.5 flex h-5 items-center justify-center overflow-hidden">
          <p
            key={message}
            className="nexora-stage-msg text-xs font-medium tracking-[0.08em] text-[#5c6270] dark:text-[#b8bac4] sm:text-[13px]"
          >
            {message}
          </p>
        </div>
      </div>
    </div>
  )
}
