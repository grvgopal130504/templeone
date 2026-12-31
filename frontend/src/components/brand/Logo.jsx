import { cn } from '@/utils/cn';
import { FLAME } from './flame';

/** The flame mark. `animated` draws the outline and then fills it, as in the TradeOne design. */
export function FlameMark({ size = 30, animated = false, className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 298 441" fill="none" aria-hidden className={cn('shrink-0', animated && 'nx-breathe', className)}>
      {FLAME.map((path, i) => (
        <g key={path.transform} transform={path.transform}>
          <path d={path.d} fill="currentColor" style={animated ? { animation: `nx-flame-fill .35s ease ${1.45 + i * 0.1}s both` } : undefined} />
          {animated && (
            <path d={path.d} stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" pathLength="100" strokeDasharray="100" strokeDashoffset="100"
              style={{ animation: `nx-flame-draw .75s cubic-bezier(.4, 0, .2, 1) ${i * 0.25}s forwards` }} />
          )}
        </g>
      ))}
    </svg>
  );
}

/** The mark and wordmark, with the product name typing itself underneath as in the TradeOne logo. */
export default function Logo({ size = 30, animated, className }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <FlameMark size={size} animated={animated} className="text-[#FF6A03]" />
      <span className="flex flex-col items-start leading-none">
        <span className="font-black tracking-[0.08em]" style={{ fontSize: size * 0.72 }} aria-label="NEXORA">
          NEX<span className="text-[#FF6A03]">O</span>RA
        </span>
        <span className="nx-typing mt-1 font-bold tracking-[3px] whitespace-nowrap text-[#FF6A03] uppercase" style={{ fontSize: Math.max(size * 0.32, 9) }}>
          TempleOne
        </span>
      </span>
    </span>
  );
}
