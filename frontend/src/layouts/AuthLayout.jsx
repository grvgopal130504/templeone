import { BarChart3, Landmark, Lock, HandCoins } from 'lucide-react';
import Logo from '@/components/brand/Logo';
import { LoginIllustration } from '@/components/brand/LoginIllustration';
import PreferenceControls from '@/components/PreferenceControls';
import { usePreferences } from '@/context/PreferencesContext';
import '@/styles/login.css';

const FEATURES = [[Landmark, 'login.feature1'], [HandCoins, 'login.feature2'], [BarChart3, 'login.feature3']];

/** Dotted wave mesh for a corner of the sign-in canvas. */
const DOTS = Array.from({ length: 11 * 28 }, (_, i) => {
  const r = Math.floor(i / 28);
  const c = i % 28;
  const x = c / 27;
  const y = r / 10;
  const wave = Math.sin(x * Math.PI * 2.4 + y * 1.6 + 1) * 16 + Math.cos(x * 4.2 - y * 2.1) * 7;
  const alpha = (1 - Math.abs(y - 0.5) * 1.6) * (0.25 + 0.55 * Math.sin(x * Math.PI));
  return { x: c * 15, y: r * 11 + wave + 24, r: (r + c) % 7 === 0 ? 1.55 : 0.95, o: Math.min(0.7, alpha), gold: (r + c) % 5 === 0, d: ((r * 13 + c * 7) % 40) / 10 };
}).filter((d) => d.o > 0.08);

const Mesh = ({ className }) => (
  <svg aria-hidden viewBox="0 0 420 175" preserveAspectRatio="xMidYMid slice" className={`nx-mesh-drift pointer-events-none absolute opacity-60 ${className}`}>
    {DOTS.map((d) => (
      <circle key={`${d.x}-${d.y}`} cx={d.x} cy={d.y} r={d.r} fill={d.gold ? '#d4a63a' : 'rgb(var(--c-brand-600))'} fillOpacity={d.o} className="nx-twinkle" style={{ animationDelay: `${d.d}s` }} />
    ))}
  </svg>
);

export default function AuthLayout({ title, children }) {
  const { t, theme } = usePreferences();
  return (
    <div className="relative flex min-h-dvh w-full flex-col overflow-x-hidden bg-bg lg:h-dvh lg:overflow-y-auto">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="nx-orb absolute -bottom-36 -left-28 h-[30rem] w-[30rem] rounded-full bg-saffron/15 blur-[110px]" />
        <div className="nx-orb absolute top-[18%] left-[28%] h-[34rem] w-[34rem] rounded-full bg-brand-600/12 blur-[120px]" style={{ animationDelay: '-3s' }} />
        <div className="nx-orb absolute -top-24 -right-24 h-[32rem] w-[32rem] rounded-full bg-brand-500/18 blur-[115px]" style={{ animationDelay: '-5s' }} />
        <Mesh className="top-0 right-0 h-[38%] w-[48%] -rotate-6" />
        <Mesh className="bottom-4 left-0 h-[34%] w-[46%] rotate-6" />
      </div>

      <div className="absolute top-4 right-4 z-30"><PreferenceControls /></div>

      <div className="relative z-10 grid flex-1 grid-cols-1 items-center gap-8 px-6 pt-20 pb-8 sm:px-10 lg:grid-cols-[minmax(0,30fr)_minmax(0,40fr)_minmax(0,30fr)] lg:gap-4 lg:py-12 xl:px-14">
        <section className="hidden flex-col justify-center lg:flex">
          <div className="nx-enter" style={{ animationDelay: '.05s' }}><Logo size={40} animated /></div>
          <h1 className="nx-enter mt-8 text-[clamp(2rem,2.75vw,3.15rem)] leading-[1.15] font-extrabold tracking-tight" style={{ animationDelay: '.14s' }}>
            <span className="block">{t('login.head1')}</span>
            <span className="block bg-gradient-to-r from-saffron to-gold bg-clip-text text-transparent">{t('login.head2')}</span>
            <span className="block">{t('login.head3')}</span>
          </h1>
          <p className="nx-enter mt-4 max-w-sm text-sm leading-relaxed text-muted" style={{ animationDelay: '.22s' }}>{t('app.tagline')}</p>
          <ul className="mt-7 max-w-sm space-y-3">
            {FEATURES.map(([Icon, key], i) => (
              <li key={key} className="nx-enter group flex items-center gap-3.5 rounded-2xl border border-line bg-card/75 px-4 py-3 shadow-card backdrop-blur-md" style={{ animationDelay: `${0.3 + i * 0.08}s` }}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[image:var(--brand-grad)] text-on-brand shadow-lg transition group-hover:scale-105"><Icon size={20} /></span>
                <span className="text-[13.5px] leading-snug font-medium">{t(key)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-hidden className="pointer-events-none hidden items-center justify-center lg:flex">
          <div className="nx-enter w-full max-w-[680px]" style={{ animationDelay: '.26s' }}>
            <LoginIllustration isDark={theme === 'dark'} className="h-auto w-full overflow-visible" kind={t('login.cardKind')}
              labels={[t('login.card1'), t('login.card2'), t('login.card3'), t('login.card4')]} />
          </div>
        </section>

        <main className="flex w-full items-center justify-center lg:justify-end">
          <div className="nx-enter relative w-full max-w-[400px]" style={{ animationDelay: '.2s' }}>
            <div aria-hidden className="nx-glow pointer-events-none absolute -inset-2.5 rounded-[1.4rem] bg-gradient-to-br from-brand-500/30 via-brand-600/10 to-saffron/25 blur-2xl" />
            <div className="relative rounded-2xl bg-gradient-to-br from-brand-500/60 via-line to-brand-600/45 p-px shadow-pop">
              <div className="space-y-4 rounded-2xl bg-card/95 p-6 backdrop-blur-xl sm:p-7">
                <Logo size={26} className="lg:hidden" />
                <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
                {children}
              </div>
            </div>
          </div>
        </main>
      </div>

      <footer className="relative z-10 flex w-full flex-col items-center justify-between gap-2 border-t border-line bg-card/60 px-6 py-3 text-[11.5px] text-muted backdrop-blur-md sm:flex-row sm:px-10 xl:px-14">
        <span className="flex items-center gap-2"><Lock size={14} />{t('login.foot')}</span>
        <span>© {new Date().getFullYear()} Nexora</span>
      </footer>
    </div>
  );
}
