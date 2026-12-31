/** Shared isometric 3D projection:
 *  Right axis (u): dx = 0.866, dy = 0.5
 *  Down-left axis (v): dx = -0.866, dy = 0.5
 *  Up axis (z): dx = 0, dy = -1
 */
const UX = 0.866
const UY = 0.5
const VX = -0.866
const VY = 0.5

/** Convert a horizontal plane rectangle (x,y,w,h) to an SVG polygon point string at origin (ox,oy). */
function isoPoly(ox, oy, w, h) {
  const p0 = [ox, oy]
  const p1 = [ox + w * UX, oy + w * UY]
  const p2 = [ox + w * UX + h * VX, oy + w * UY + h * VY]
  const p3 = [ox + h * VX, oy + h * VY]
  return [p0, p1, p2, p3].map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
}

/** A thick rounded glass isometric vertical card (faces bottom-left / right axis). */
function GlassCard({
  x,
  y,
  w,
  h,
  stroke,
  badgeGrad,
  badgeIcon,
  title,
  subtitle,
  floatClass = 'nx-float',
  delay = '0s',
  isDark = true,
}) {
  return (
    <g className={floatClass} style={{ animationDelay: delay }}>
      <g transform={`translate(${x} ${y}) matrix(0.866 0.5 0 1 0 0)`}>
        {/* Soft ambient shadow */}
        <rect x="4" y="9" width={w} height={h} rx="9" fill={isDark ? '#020617' : '#312e81'} opacity={isDark ? '0.58' : '0.16'} filter="url(#il-soft)" />
        {/* 3D thickness edge */}
        <rect x="-2" y="2.5" width={w} height={h} rx="9" fill={isDark ? '#0b1128' : '#e0e7ff'} stroke={isDark ? '#94a3b8' : '#a5b4fc'} strokeOpacity={isDark ? '0.28' : '0.55'} strokeWidth="1" />
        {/* Frosted glass body */}
        <rect x="0" y="0" width={w} height={h} rx="9" fill="url(#il-glass-card)" stroke={isDark ? '#cbd5e1' : '#a5b4fc'} strokeOpacity={isDark ? '0.46' : '0.68'} strokeWidth="1.15" />
        {/* Subtle colored glow accent behind badge inside card */}
        <circle cx="23" cy="23" r="18" fill={stroke} opacity={isDark ? '0.16' : '0.14'} filter="url(#il-blur-sm)" />
        {/* Glass reflection sweep */}
        <path d={`M0 9 Q0 0 9 0 H${w * 0.52} L${w * 0.28} ${h} H9 Q0 ${h} 0 ${h - 9} Z`} fill="#fff" fillOpacity={isDark ? '0.05' : '0.35'} />
        {/* Top bright rim */}
        <line x1="9" y1="0.8" x2={w - 9} y2="0.8" stroke="#fff" strokeOpacity={isDark ? '0.38' : '0.9'} strokeWidth="1" />
        {/* Icon badge with soft glow */}
        <rect x="9" y="9" width="28" height="28" rx="7" fill={`url(#${badgeGrad})`} opacity={isDark ? '0.45' : '0.28'} filter="url(#il-blur-sm)" />
        <rect x="10" y="10" width="26" height="26" rx="7" fill={`url(#${badgeGrad})`} stroke="#fff" strokeOpacity="0.45" strokeWidth="0.8" />
        <g transform="translate(15 15)">{badgeIcon}</g>
        {/* Text */}
        <text x="44" y="21.5" fontSize="11.2" fontWeight="700" fill={isDark ? '#f8fafc' : '#0f172a'} fontFamily="Inter, sans-serif">
          {title}
        </text>
        <text x="44" y="34" fontSize="8.6" fontWeight="500" fill={isDark ? '#94a3b8' : '#64748b'} fontFamily="Inter, sans-serif">
          {subtitle}
        </text>
      </g>
    </g>
  )
}

/** 3D beveled glowing neon bar (left face, right face, bright top cap). */
function NeonBar3D({ x, y, w = 10, h, grad, topColor, delay = '0s' }) {
  const hw = w * 0.55
  const d = w * 0.34
  return (
    <g className="nx-bar-pulse" style={{ animationDelay: delay }}>
      {/* Soft bloom */}
      <rect x={x - hw - 1} y={y - h - 1} width={hw * 2 + 2} height={h + 2} rx="3" fill={topColor} opacity="0.24" filter="url(#il-blur-sm)" />
      {/* Left face */}
      <polygon points={`${x - hw},${y} ${x},${y + d} ${x},${y - h + d} ${x - hw},${y - h}`} fill={`url(#${grad})`} opacity="0.88" />
      {/* Right face */}
      <polygon points={`${x},${y + d} ${x + hw},${y} ${x + hw},${y - h} ${x},${y - h + d}`} fill={`url(#${grad})`} opacity="0.62" />
      {/* Bright top cap */}
      <polygon points={`${x - hw},${y - h} ${x},${y - h - d} ${x + hw},${y - h} ${x},${y - h + d}`} fill={topColor} />
    </g>
  )
}

/** Stylized circular illustrated user avatar. */
function Avatar({ cx, cy, r = 11.5, bg, skin, hair, shirt, rim = '#c4b5fd', isDark = true }) {
  const cid = `nx-av-${Math.round(cx)}-${Math.round(cy)}-${Math.round(r)}`
  return (
    <g>
      <defs>
        <clipPath id={cid}>
          <circle cx={cx} cy={cy} r={r} />
        </clipPath>
      </defs>
      <circle cx={cx} cy={cy} r={r + 1.6} fill={isDark ? '#080c1e' : '#ffffff'} />
      <circle cx={cx} cy={cy} r={r} fill={bg} />
      <g clipPath={`url(#${cid})`}>
        <ellipse cx={cx} cy={cy + r * 0.94} rx={r * 0.72} ry={r * 0.56} fill={shirt} />
        <circle cx={cx} cy={cy - r * 0.08} r={r * 0.39} fill={skin} />
        <path
          d={`M${cx - r * 0.42} ${cy - r * 0.12} a${r * 0.42} ${r * 0.42} 0 0 1 ${r * 0.84} 0 c0 -${r * 0.36} -${r * 0.84} -${r * 0.36} -${r * 0.84} 0 Z`}
          fill={hair}
        />
      </g>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={rim} strokeOpacity="0.65" strokeWidth="1.2" />
    </g>
  )
}

/** Laptop hinge exact geometry: back-left (176, 226) -> back-right (376, 341.5). */
const SCR_X = 176
const SCR_Y = 66
const SCR_W = 231 // 231 * 0.866 = 200px horizontal span
const SCR_H = 174
const BASE_D = 128 // depth extending forward-left

export function LoginIllustration({ className, isDark = true, labels, kind }) {
  const ink = isDark ? '#fff' : '#334155'
  const muted = isDark ? '#94a3b8' : '#64748b'
  const shadowColor = isDark ? '#020617' : '#312e81'
  const shadowOp = isDark ? '0.6' : '0.16'

  // Exact 4 corners of the horizontal laptop base slab (aligned directly to the bottom edge of the screen)
  const hingeL = [SCR_X, SCR_Y + SCR_H] // (176, 240)
  const hingeR = [SCR_X + SCR_W * UX, SCR_Y + SCR_H + SCR_W * UY] // (376, 355.5)
  const frontR = [hingeR[0] + BASE_D * VX, hingeR[1] + BASE_D * VY] // (265.2, 419.5)
  const frontL = [hingeL[0] + BASE_D * VX, hingeL[1] + BASE_D * VY] // (65.2, 304)
  const slabPts = (dy = 0) => [hingeL, hingeR, frontR, frontL].map(([x, y]) => `${x.toFixed(1)},${(y + dy).toFixed(1)}`).join(' ')

  return (
    <svg viewBox="0 0 620 500" className={className} aria-hidden>
      <defs>
        {/* Surface & glass gradients */}
        <linearGradient id="il-glass-card" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isDark ? '#26315e' : '#ffffff'} stopOpacity={isDark ? '0.82' : '0.94'} />
          <stop offset="55%" stopColor={isDark ? '#141a38' : '#f5f7ff'} stopOpacity={isDark ? '0.78' : '0.9'} />
          <stop offset="100%" stopColor={isDark ? '#0d1229' : '#e8edff'} stopOpacity={isDark ? '0.85' : '0.92'} />
        </linearGradient>
        <linearGradient id="il-screen-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isDark ? '#252e5c' : '#ffffff'} stopOpacity={isDark ? '0.88' : '0.96'} />
          <stop offset="50%" stopColor={isDark ? '#141a38' : '#f1f5ff'} stopOpacity={isDark ? '0.86' : '0.94'} />
          <stop offset="100%" stopColor={isDark ? '#0d132e' : '#e6ecff'} stopOpacity={isDark ? '0.92' : '0.96'} />
        </linearGradient>
        <linearGradient id="il-deck-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isDark ? '#2e3766' : '#f8faff'} stopOpacity={isDark ? '0.86' : '0.96'} />
          <stop offset="55%" stopColor={isDark ? '#171e40' : '#e5ebff'} stopOpacity={isDark ? '0.9' : '0.94'} />
          <stop offset="100%" stopColor={isDark ? '#0e132c' : '#d6dfff'} stopOpacity={isDark ? '0.94' : '0.96'} />
        </linearGradient>
        <linearGradient id="il-edge-rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isDark ? '#93c5fd' : '#6366f1'} stopOpacity={isDark ? '0.8' : '0.55'} />
          <stop offset="45%" stopColor={isDark ? '#a78bfa' : '#8b5cf6'} stopOpacity={isDark ? '0.7' : '0.5'} />
          <stop offset="100%" stopColor={isDark ? '#38bdf8' : '#38bdf8'} stopOpacity={isDark ? '0.65' : '0.55'} />
        </linearGradient>

        {/* Wave chart */}
        <linearGradient id="il-wave-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fb923c" stopOpacity="0.58" />
          <stop offset="52%" stopColor="#a855f7" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.04" />
        </linearGradient>
        <linearGradient id="il-wave-stroke" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#c084fc" />
          <stop offset="55%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#fbbf24" />
        </linearGradient>

        {/* Bar gradients */}
        <linearGradient id="il-b-purple" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#4c1d95" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
        <linearGradient id="il-b-indigo" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#312e81" />
          <stop offset="100%" stopColor="#818cf8" />
        </linearGradient>
        <linearGradient id="il-b-cyan" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#1d4ed8" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
        <linearGradient id="il-b-orange" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#c2410c" />
          <stop offset="100%" stopColor="#fb923c" />
        </linearGradient>

        {/* Badges */}
        <linearGradient id="il-bg-orange" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
        <linearGradient id="il-bg-purple" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a78bfa" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
        <linearGradient id="il-bg-blue" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#2563eb" />
        </linearGradient>

        {/* Glowing neon donut & floor bars */}
        <linearGradient id="il-ring-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f97316" />
          <stop offset="50%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>

        {/* Radial ambient blooms */}
        <radialGradient id="il-bloom-main" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#6366f1" stopOpacity="0.42" />
          <stop offset="55%" stopColor="#7c3aed" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#4f46e5" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="il-bloom-orange" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f97316" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="il-bloom-cyan" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>

        {/* Grid radial fade mask */}
        <radialGradient id="il-grid-fade" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff" stopOpacity="1" />
          <stop offset="68%" stopColor="#fff" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <mask id="il-floor-mask">
          <rect x="0" y="0" width="620" height="500" fill="url(#il-grid-fade)" />
        </mask>

        {/* Glow filters */}
        <filter id="il-soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="8" />
        </filter>
        <filter id="il-blur-sm" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <filter id="il-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Ambient radial lighting */}
      <g className="nx-glow">
        <ellipse cx="290" cy="275" rx="220" ry="150" fill="url(#il-bloom-main)" />
        <ellipse cx="145" cy="365" rx="125" ry="70" fill="url(#il-bloom-orange)" />
        <ellipse cx="445" cy="255" rx="120" ry="85" fill="url(#il-bloom-cyan)" />
      </g>

      {/* Subtle twinkling background sparkles */}
      {[
        [102, 82, 1.4, '#c4b5fd'],
        [458, 72, 1.6, '#fde68a'],
        [520, 128, 1.2, '#7dd3fc'],
        [54, 294, 1.5, '#fdba74'],
        [72, 336, 1.1, '#7dd3fc'],
        [235, 444, 1.2, '#c4b5fd'],
        [496, 260, 1.1, '#f9a8d4'],
      ].map(([cx, cy, r, fill], i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill={fill} className="nx-twinkle" style={{ animationDelay: `${i * 0.55}s` }} />
      ))}

      {/* Faint perspective isometric grid floor with soft edge fade */}
      <g mask="url(#il-floor-mask)">
        <g transform="translate(268 188) matrix(0.866 0.5 -0.866 0.5 0 0)" stroke="#818cf8" strokeOpacity="0.2" strokeWidth="0.9">
          {Array.from({ length: 14 }).map((_, i) => (
            <line key={`gx-${i}`} x1={-120 + i * 32} y1="-120" x2={-120 + i * 32} y2="300" />
          ))}
          {Array.from({ length: 14 }).map((_, i) => (
            <line key={`gy-${i}`} x1="-120" y1={-120 + i * 32} x2="300" y2={-120 + i * 32} />
          ))}
        </g>
        {/* Tiny glowing grid intersections */}
        {[[188, 378], [268, 424], [380, 360], [116, 344]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="1.8" fill="#a5b4fc" opacity="0.45" />
        ))}
      </g>

      {/* Connector lines behind cards */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {/* Top-center screen -> Nexora Labs */}
        <path d="M276 112 V72 Q276 62 286 64 L322 82" stroke="#818cf8" strokeOpacity="0.35" strokeWidth="2.2" />
        <path d="M276 112 V72 Q276 62 286 64 L322 82" stroke="#7dd3fc" strokeWidth="1.7" className="nx-flow" filter="url(#il-glow)" />

        {/* Nexora Labs -> Acme Enterprise */}
        <path d="M402 152 V190 Q402 198 410 202 L456 226" stroke="#a855f7" strokeOpacity="0.38" strokeWidth="2" />
        <path d="M402 152 V190 Q402 198 410 202 L456 226" stroke="#c084fc" strokeWidth="1.6" className="nx-flow-slow" filter="url(#il-glow)" />

        {/* Left wave card -> screen */}
        <path d="M108 214 L176 174" stroke="#38bdf8" strokeOpacity="0.38" strokeWidth="1.8" />
        <path d="M108 214 L176 174" stroke="#7dd3fc" strokeWidth="1.5" className="nx-flow" filter="url(#il-glow)" />

        {/* Base left orange cable -> Stellar Media */}
        <path d="M118 294 L66 324 Q58 329 58 338 V364 Q58 372 66 376 L108 398" stroke="#f97316" strokeOpacity="0.4" strokeWidth="2.2" />
        <path d="M118 294 L66 324 Q58 329 58 338 V364 Q58 372 66 376 L108 398" stroke="#fdba74" strokeWidth="1.7" className="nx-flow" filter="url(#il-glow)" />

        {/* Stellar Media bottom -> cyan floor line */}
        <path d="M196 424 L232 444 Q242 450 252 444 L296 418" stroke="#38bdf8" strokeOpacity="0.36" strokeWidth="1.8" />
        <path d="M196 424 L232 444 Q242 450 252 444 L296 418" stroke="#7dd3fc" strokeWidth="1.5" className="nx-flow-slow" filter="url(#il-glow)" />

        {/* Right base edge -> single avatar -> Apex Org */}
        <path d="M350 326 L388 304 Q396 299 406 304 L452 328" stroke="#a855f7" strokeOpacity="0.38" strokeWidth="2" />
        <path d="M350 326 L388 304 Q396 299 406 304 L452 328" stroke="#c084fc" strokeWidth="1.5" className="nx-flow" filter="url(#il-glow)" />

        <path d="M406 350 L452 376" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="1.8" />
        <path d="M406 350 L452 376" stroke="#7dd3fc" strokeWidth="1.4" className="nx-flow" filter="url(#il-glow)" />
      </g>

      {/* Main Isometric 3D Laptop Hub (Screen + Seamless Connected Base) */}
      <g className="nx-float-hub">
        {/* Soft cast shadow beneath laptop base */}
        <polygon points={slabPts(18)} fill={shadowColor} opacity={shadowOp} filter="url(#il-soft)" />

        {/* Laptop Horizontal Base Slab (exact hinge match + slight right-rear lip) */}
        <polygon points={slabPts(7)} fill={isDark ? '#0f1530' : '#c7d2fe'} stroke="#6366f1" strokeOpacity="0.32" strokeWidth="1" />
        <polygon
          points={`${frontL[0]},${frontL[1]} ${frontR[0]},${frontR[1]} ${frontR[0]},${frontR[1] + 7} ${frontL[0]},${frontL[1] + 7}`}
          fill={isDark ? '#1b224a' : '#c7d2fe'}
        />
        <polygon
          points={`${frontR[0]},${frontR[1]} ${hingeR[0]},${hingeR[1]} ${hingeR[0]},${hingeR[1] + 7} ${frontR[0]},${frontR[1] + 7}`}
          fill={isDark ? '#111735' : '#b4c0f8'}
        />
        {/* Small rounded base edge peeking behind the right hinge */}
        <polygon
          points={`${hingeR[0] - 8},${hingeR[1] - 4} ${hingeR[0] + 22},${hingeR[1] - 20} ${hingeR[0] + 22},${hingeR[1] - 11} ${hingeR[0] - 8},${hingeR[1] + 5}`}
          fill={isDark ? '#161d3e' : '#dbe4ff'}
          stroke="#818cf8"
          strokeOpacity="0.35"
          strokeWidth="0.9"
        />
        {/* Deck top glass face */}
        <polygon points={slabPts(0)} fill="url(#il-deck-top)" stroke="url(#il-edge-rim)" strokeWidth="1.2" />
        {/* Soft warm peach/indigo light wash spilled onto the deck from the screen */}
        <ellipse cx="225" cy="306" rx="88" ry="38" fill="#818cf8" opacity="0.22" filter="url(#il-soft)" />
        <ellipse cx="182" cy="316" rx="52" ry="26" fill="#fb923c" opacity="0.16" filter="url(#il-soft)" />

        {/* Glowing front edge accents */}
        <line x1={hingeL[0]} y1={hingeL[1]} x2={hingeR[0]} y2={hingeR[1]} stroke="#a78bfa" strokeOpacity="0.45" strokeWidth="1" />
        <circle cx={hingeL[0] - 58} cy={hingeL[1] + 54} r="3.4" fill="#fb923c" filter="url(#il-glow)" />
        <circle cx={hingeL[0] + 6} cy={hingeL[1] + 82} r="3.2" fill="#38bdf8" filter="url(#il-glow)" />

        {/* Floating mini glass widget sitting cleanly aligned on front-right of base deck */}
        <g transform="translate(262 314)">
          <polygon points={isoPoly(0, 9, 68, 48)} fill={shadowColor} opacity={isDark ? '0.58' : '0.16'} filter="url(#il-blur-sm)" />
          <polygon points={isoPoly(0, 3, 68, 48)} fill={isDark ? '#101733' : '#c7d2fe'} />
          <polygon points={isoPoly(0, 0, 68, 48)} fill="url(#il-glass-card)" stroke={isDark ? '#cbd5e1' : '#a5b4fc'} strokeOpacity="0.52" strokeWidth="1.05" />
          {/* 3 small glowing metric dots + bars on widget */}
          <g transform="matrix(0.866 0.5 -0.866 0.5 0 0)">
            <circle cx="15" cy="14" r="3.2" fill="#fb923c" />
            <rect x="23" y="12" width="33" height="4.2" rx="2.1" fill="url(#il-b-orange)" />
            <circle cx="15" cy="25" r="3.2" fill="#818cf8" />
            <rect x="23" y="23" width="27" height="4.2" rx="2.1" fill="url(#il-b-indigo)" />
            <circle cx="15" cy="36" r="3.2" fill="#38bdf8" />
            <rect x="23" y="34" width="35" height="4.2" rx="2.1" fill="url(#il-b-cyan)" />
          </g>
        </g>

        {/* Smooth S-curved neon fiber-optic cables converging cleanly inside lower-center screen and fanning gracefully across deck */}
        <g fill="none" strokeLinecap="round" filter="url(#il-glow)">
          <path d="M248 258 C218 268, 194 272, 160 288" stroke="#f97316" strokeOpacity="0.65" strokeWidth="2" />
          <path d="M248 258 C218 268, 194 272, 160 288" stroke="#fed7aa" strokeWidth="1.4" className="nx-flow" />

          <path d="M252 260 C226 276, 206 286, 178 306" stroke="#fb7185" strokeOpacity="0.65" strokeWidth="1.9" />
          <path d="M252 260 C226 276, 206 286, 178 306" stroke="#fecdd3" strokeWidth="1.35" className="nx-flow-slow" />

          <path d="M256 262 C234 282, 220 294, 200 318" stroke="#a855f7" strokeOpacity="0.68" strokeWidth="1.9" />
          <path d="M256 262 C234 282, 220 294, 200 318" stroke="#e9d5ff" strokeWidth="1.35" className="nx-flow" />

          <path d="M260 264 C244 288, 234 304, 222 330" stroke="#38bdf8" strokeOpacity="0.68" strokeWidth="2" />
          <path d="M260 264 C244 288, 234 304, 222 330" stroke="#bae6fd" strokeWidth="1.4" className="nx-flow-slow" />

          <path d="M264 265 C254 294, 248 312, 242 338" stroke="#818cf8" strokeOpacity="0.68" strokeWidth="1.9" />
          <path d="M264 265 C254 294, 248 312, 242 338" stroke="#c7d2fe" strokeWidth="1.35" className="nx-flow" />
        </g>

        {/* Central glowing convergence bloom */}
        <circle cx="256" cy="262" r="15" fill="#c4b5fd" opacity="0.32" filter="url(#il-blur-sm)" />

        {/* Glowing node dots on cable ends */}
        {[
          [160, 288, '#fb923c'],
          [178, 306, '#fb7185'],
          [200, 318, '#c084fc'],
          [222, 330, '#38bdf8'],
          [242, 338, '#818cf8'],
          [256, 262, '#e9d5ff'],
        ].map(([cx, cy, c], i) => (
          <g key={i}>
            <circle cx={cx} cy={cy} r="6.5" fill={c} opacity="0.32" filter="url(#il-blur-sm)" />
            <circle cx={cx} cy={cy} r="2.7" fill="#fff" stroke={c} strokeWidth="1.4" />
          </g>
        ))}

        {/* Upright Laptop Glass Screen */}
        <g transform={`translate(${SCR_X} ${SCR_Y}) matrix(0.866 0.5 0 1 0 0)`}>
          {/* Screen outer rim */}
          <rect x="-3" y="-3" width={SCR_W + 6} height={SCR_H + 6} rx="12" fill={isDark ? '#0b1024' : '#e0e7ff'} stroke="url(#il-edge-rim)" strokeWidth="1.5" />
          {/* Screen glass panel */}
          <rect x="0" y="0" width={SCR_W} height={SCR_H} rx="9" fill="url(#il-screen-glass)" stroke={isDark ? '#fff' : '#a5b4fc'} strokeOpacity={isDark ? '0.16' : '0.45'} strokeWidth="1" />
          {/* Window traffic dots */}
          <circle cx="14" cy="11" r="2.8" fill="#fb923c" />
          <circle cx="23" cy="11" r="2.8" fill="#fbbf24" />
          <circle cx="32" cy="11" r="2.8" fill="#34d399" />

          {/* Top thin bar on right */}
          <rect x="192" y="8" width="28" height="6" rx="3" fill={ink} fillOpacity="0.1" />

          {/* Sidebar */}
          <rect x="8" y="21" width="44" height={SCR_H - 29} rx="6" fill={isDark ? '#1e2952' : '#c7d2fe'} fillOpacity={isDark ? '0.48' : '0.42'} />
          <rect x="13" y="28" width="34" height="9" rx="4.5" fill="#6366f1" fillOpacity="0.88" />
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <circle cx="18" cy={49 + i * 16} r="2.6" fill={i === 0 ? '#7c3aed' : muted} fillOpacity={i === 0 ? 0.95 : 0.45} />
              <rect x="25" y={46.8 + i * 16} width="20" height="4.2" rx="2.1" fill={ink} fillOpacity={i === 0 ? 0.5 : 0.2} />
            </g>
          ))}

          {/* Main Dashboard Panel: Left Column (3 stacked cards) */}
          {[
            { y: 24, icon: '#f97316', pill: '#22c55e', w1: 38 },
            { y: 60, icon: '#38bdf8', pill: '#6366f1', w1: 34 },
            { y: 96, icon: '#a855f7', pill: '#34d399', w1: 42 },
          ].map((c, i) => (
            <g key={i}>
              <rect x="60" y={c.y} width="84" height="30" rx="6" fill={isDark ? '#fff' : '#ffffff'} fillOpacity={isDark ? '0.065' : '0.88'} stroke={isDark ? '#fff' : '#c7d2fe'} strokeOpacity={isDark ? '0.12' : '0.7'} />
              <rect x="67" y={c.y + 8} width="14" height="14" rx="4" fill={c.icon} fillOpacity="0.9" />
              <rect x="86" y={c.y + 9} width={c.w1} height="4.2" rx="2" fill={ink} fillOpacity={isDark ? '0.6' : '0.5'} />
              <rect x="86" y={c.y + 17} width="24" height="3.2" rx="1.6" fill={muted} fillOpacity="0.45" />
              <rect x="116" y={c.y + 11} width="21" height="7" rx="3.5" fill={c.pill} fillOpacity="0.85" />
            </g>
          ))}

          {/* Main Dashboard Panel: Right Column (CTA + 2 status cards) */}
          <rect x="152" y="24" width="68" height="13" rx="6.5" fill="url(#il-bg-purple)" />
          <rect x="166" y="29" width="40" height="3.2" rx="1.6" fill="#fff" fillOpacity="0.85" />
          {[0, 1].map((i) => (
            <g key={i}>
              <rect x="152" y={44 + i * 41} width="68" height="34" rx="6" fill={isDark ? '#fff' : '#ffffff'} fillOpacity={isDark ? '0.055' : '0.85'} stroke="#818cf8" strokeOpacity={isDark ? '0.22' : '0.35'} />
              <circle cx="163" cy={56 + i * 41} r="4.5" fill={i === 0 ? '#a855f7' : '#38bdf8'} fillOpacity="0.9" />
              <rect x="172" y={54 + i * 41} width="32" height="4" rx="2" fill={ink} fillOpacity={isDark ? '0.55' : '0.45'} />
              <rect x="160" y={67 + i * 41} width="30" height="3.2" rx="1.6" fill={muted} fillOpacity="0.42" />
              <rect x="195" y={65 + i * 41} width="18" height="6.5" rx="3.2" fill={i === 0 ? '#22c55e' : '#f97316'} fillOpacity="0.85" />
            </g>
          ))}

          {/* Bottom soft glow reflecting cables into screen */}
          <ellipse cx="115" cy="158" rx="70" ry="22" fill="#818cf8" opacity="0.22" filter="url(#il-soft)" />
          {/* Diagonal glass sheen across screen */}
          <polygon points="0,0 82,0 32,174 0,174" fill="#fff" fillOpacity="0.05" />
        </g>
      </g>

      {/* Top-Left Hollow Glowing Ring */}
      <g className="nx-float-b" style={{ animationDelay: '-0.7s' }}>
        <circle cx="96" cy="126" r="8" fill="none" stroke="url(#il-ring-grad)" strokeWidth="2.6" filter="url(#il-glow)" />
      </g>

      {/* Top-Left Rising 3D Neon Bar Chart */}
      <g className="nx-float" style={{ animationDelay: '-1.3s' }}>
        <NeonBar3D x={112} y={178} w={10} h={22} grad="il-b-purple" topColor="#e9d5ff" delay="0s" />
        <NeonBar3D x={125} y={171} w={10} h={34} grad="il-b-indigo" topColor="#c7d2fe" delay="0.4s" />
        <NeonBar3D x={138} y={163} w={10} h={46} grad="il-b-cyan" topColor="#bae6fd" delay="0.8s" />
        <NeonBar3D x={151} y={155} w={10} h={58} grad="il-b-orange" topColor="#fed7aa" delay="1.2s" />
      </g>

      {/* Left Floating Translucent Wave/Area Chart Card */}
      <g className="nx-float-c" style={{ animationDelay: '-0.9s' }}>
        <g transform="translate(50 184) matrix(0.866 0.5 0 1 0 0)">
          <rect x="4" y="9" width="108" height="72" rx="10" fill={shadowColor} opacity={isDark ? '0.52' : '0.16'} filter="url(#il-soft)" />
          <rect x="0" y="0" width="108" height="72" rx="10" fill="url(#il-glass-card)" stroke={isDark ? '#cbd5e1' : '#a5b4fc'} strokeOpacity={isDark ? '0.5' : '0.68'} strokeWidth="1.1" />
          <line x1="9" y1="0.8" x2="99" y2="0.8" stroke="#fff" strokeOpacity={isDark ? '0.38' : '0.9'} strokeWidth="1" />
          {/* Soft wave graph with higher warm orange peak */}
          <path d="M8 54 C20 34, 30 34, 42 46 C54 56, 68 20, 82 32 C90 38, 95 16, 100 22 V62 H8 Z" fill="url(#il-wave-fill)" className="nx-glow" />
          <path d="M8 54 C20 34, 30 34, 42 46 C54 56, 68 20, 82 32 C90 38, 95 16, 100 22" fill="none" stroke="url(#il-wave-stroke)" strokeWidth="2.4" strokeLinecap="round" filter="url(#il-glow)" />
          <circle cx="42" cy="46" r="2.5" fill="#fff" stroke="#a855f7" strokeWidth="1.4" />
          <circle cx="82" cy="32" r="2.5" fill="#fff" stroke="#fb923c" strokeWidth="1.4" />
          {/* Subtle top-left card line */}
          <rect x="10" y="10" width="32" height="4" rx="2" fill={ink} fillOpacity={isDark ? '0.28' : '0.2'} />
        </g>
      </g>

      {/* Top-Right Card: Nexora Labs */}
      <GlassCard
        x={312}
        y={68}
        w={134}
        h={46}
        stroke="#fb923c"
        badgeGrad="il-bg-orange"
        badgeIcon={
          <g transform="translate(2.6 0) scale(0.0363)" fill="#fff">
            <path
              transform="translate(296,0)"
              d="M0 0 C0.093 9.389 0.164 18.778 0.207 28.168 C0.228 32.53 0.256 36.891 0.302 41.252 C0.346 45.473 0.369 49.694 0.38 53.915 C0.387 55.513 0.401 57.112 0.423 58.71 C0.676 77.985 -4.069 95.515 -16 111 C-16.619 111.834 -17.238 112.668 -17.875 113.527 C-29.845 129.189 -46.058 138.387 -63.438 146.875 C-64.857 147.576 -66.277 148.277 -67.696 148.979 C-71.791 150.999 -75.894 153.003 -80 155 C-81.044 155.508 -82.088 156.016 -83.164 156.54 C-92.343 160.993 -101.576 165.333 -110.812 169.668 C-113.667 171.008 -116.521 172.348 -119.375 173.688 C-120.094 174.025 -120.812 174.362 -121.552 174.709 C-135.894 181.443 -150.151 188.347 -164.398 195.28 C-170.254 198.128 -176.124 200.944 -182 203.75 C-182.898 204.18 -183.796 204.61 -184.721 205.053 C-189.651 207.412 -194.591 209.746 -199.543 212.059 C-222.471 222.817 -241.716 233.858 -251.715 258.336 C-254.625 266.634 -256.127 275.267 -257 284 C-258.68 284.781 -258.68 284.781 -261 285 C-280.295 270.945 -291.311 243.907 -295.312 221.312 C-298.459 196.002 -290.925 169.586 -276 149 C-272.31 144.364 -268.207 140.163 -264 136 C-263.161 135.139 -262.322 134.278 -261.457 133.391 C-245.888 118.232 -225.557 109.674 -206.206 100.462 C-196.392 95.777 -186.686 90.875 -176.976 85.978 C-169.18 82.047 -161.369 78.158 -153.479 74.418 C-139.216 67.655 -125.099 60.608 -110.991 53.53 C-107.613 51.835 -104.233 50.144 -100.853 48.452 C-92.317 44.179 -83.784 39.902 -75.25 35.625 C-65.987 30.983 -56.725 26.341 -47.46 21.703 C-43.465 19.703 -39.472 17.702 -35.479 15.699 C-33.594 14.753 -31.71 13.809 -29.824 12.866 C-27.543 11.723 -25.262 10.58 -22.982 9.435 C-17.989 6.938 -12.979 4.483 -7.921 2.12 C-7.483 1.915 -7.483 1.915 -5.268 0.88 C-3 0 -3 0 0 0 Z"
            />
            <path
              transform="translate(297,157)"
              d="M0 0 C0.094 8.442 0.164 16.884 0.207 25.326 C0.228 29.248 0.256 33.17 0.302 37.092 C0.683 70.611 0.683 70.611 -4 84 C-4.283 84.855 -4.565 85.71 -4.856 86.591 C-8.111 95.649 -12.829 103.632 -19 111 C-19.824 111.986 -20.647 112.972 -21.496 113.988 C-41.431 137.127 -71.97 148.118 -99 161 C-101.843 162.358 -104.686 163.716 -107.529 165.075 C-109.349 165.945 -111.17 166.814 -112.991 167.683 C-121.385 171.694 -129.756 175.751 -138.125 179.812 C-138.827 180.153 -139.529 180.494 -140.252 180.845 C-140.954 181.185 -141.656 181.526 -142.38 181.877 C-150.981 186.052 -159.584 190.221 -168.194 194.378 C-169.993 195.247 -171.792 196.116 -173.59 196.985 C-179.261 199.723 -184.937 202.45 -190.625 205.152 C-196.765 208.071 -202.891 211.018 -209 214 C-209.976 214.476 -210.951 214.951 -211.957 215.441 C-232.456 225.525 -232.456 225.525 -240 234 C-240.637 234.705 -241.274 235.41 -241.93 236.137 C-249.232 244.865 -253.573 254.954 -256 266 C-256.227 266.99 -256.454 267.98 -256.688 269 C-257.173 273.662 -257.075 278.317 -257 283 C-262.327 283 -263.669 281.179 -267.438 277.652 C-287.043 257.36 -297.083 232.199 -297 204 C-296.049 176.834 -284.195 151.362 -264.57 132.636 C-251.825 120.856 -236.858 113.166 -221.312 105.75 C-219.773 105.009 -218.234 104.268 -216.695 103.526 C-206.204 98.482 -195.661 93.551 -185.088 88.677 C-173.717 83.431 -162.446 77.985 -151.174 72.53 C-147.209 70.618 -143.233 68.729 -139.257 66.84 C-129.006 61.967 -118.84 56.94 -108.7 51.84 C-100.648 47.799 -92.541 43.886 -84.402 40.023 C-77.894 36.927 -71.437 33.741 -65 30.5 C-56.742 26.341 -48.428 22.317 -40.071 18.36 C-34.489 15.705 -28.946 12.984 -23.43 10.195 C-22.79 9.873 -22.151 9.55 -21.492 9.218 C-18.341 7.626 -15.193 6.028 -12.05 4.419 C-11.483 4.131 -11.483 4.131 -8.609 2.676 C-7.598 2.159 -6.587 1.643 -5.546 1.111 C-3 0 -3 0 0 0 Z"
            />
            <path
              transform="translate(296,307)"
              d="M0 0 C0.33 0.165 0.33 0.165 2 1 C2 44.89 2 88.78 2 134 C-1.883 133.223 -4.047 132.658 -7.397 130.934 C-8.236 130.506 -9.075 130.078 -9.94 129.636 C-10.839 129.17 -11.738 128.703 -12.664 128.223 C-13.611 127.737 -14.557 127.252 -15.533 126.752 C-18.567 125.194 -21.596 123.629 -24.625 122.062 C-26.609 121.043 -28.593 120.024 -30.578 119.006 C-40.507 113.904 -50.406 108.749 -60.277 103.536 C-65.311 100.88 -70.36 98.258 -75.426 95.664 C-76.086 95.326 -76.745 94.988 -77.425 94.639 C-80.064 93.287 -82.704 91.935 -85.346 90.588 C-87.333 89.575 -89.317 88.558 -91.301 87.539 C-92.447 86.953 -93.594 86.368 -94.775 85.764 C-100.841 82.446 -105.441 79.652 -108 73 C-109.701 66.996 -108.958 62.665 -106.398 57.043 C-102.366 51.152 -95.447 48.537 -89.242 45.492 C-88.185 44.967 -87.127 44.441 -86.037 43.9 C-82.653 42.219 -79.264 40.547 -75.875 38.875 C-71.454 36.688 -67.035 34.498 -62.617 32.305 C-61.534 31.767 -60.45 31.229 -59.334 30.675 C-50.541 26.299 -41.838 21.769 -33.169 17.153 C-27.604 14.194 -22.021 11.268 -16.432 8.355 C-15.07 7.643 -13.71 6.929 -12.352 6.211 C-10.341 5.15 -8.326 4.099 -6.309 3.051 C-5.141 2.439 -3.974 1.827 -2.771 1.197 C-1.857 0.802 -0.942 0.407 0 0 Z"
            />
          </g>
        }
        title={labels[0]}
        subtitle={kind}
        floatClass="nx-float-b"
        delay="-0.6s"
        isDark={isDark}
      />

      {/* Mid-Right Card: Acme Enterprise (cleanly right of avatar card, zero clipping) */}
      <GlassCard
        x={468}
        y={168}
        w={148}
        h={46}
        stroke="#a78bfa"
        badgeGrad="il-bg-purple"
        badgeIcon={<path d="M2 13 L8 3 L14 13 M4.5 9.8 H11.5" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        title={labels[1]}
        subtitle={kind}
        floatClass="nx-float"
        delay="-1.8s"
        isDark={isDark}
      />

      {/* Mid-Right Floating Avatar Card (cleanly clear of screen edge, Acme card, and mini chart) */}
      <g className="nx-float-c" style={{ animationDelay: '-2.1s' }}>
        <g transform="translate(384 214) matrix(0.866 0.5 0 1 0 0)">
          <rect x="2" y="7" width="92" height="34" rx="9" fill={shadowColor} opacity={isDark ? '0.52' : '0.16'} filter="url(#il-blur-sm)" />
          <rect x="-1.5" y="2" width="92" height="34" rx="9" fill={isDark ? '#0d132b' : '#e0e7ff'} stroke={isDark ? '#94a3b8' : '#a5b4fc'} strokeOpacity={isDark ? '0.3' : '0.55'} strokeWidth="0.9" />
          <rect x="0" y="0" width="92" height="34" rx="9" fill="url(#il-glass-card)" stroke={isDark ? '#cbd5e1' : '#a5b4fc'} strokeOpacity={isDark ? '0.46' : '0.68'} strokeWidth="1.1" />
          <Avatar cx={17} cy={17} r={9.5} bg="#fb923c" skin="#f6d1b6" hair="#3b1d0e" shirt="#1e293b" rim="#fde68a" isDark={isDark} />
          <Avatar cx={36} cy={17} r={9.5} bg="#38bdf8" skin="#e9b894" hair="#1e293b" shirt="#f97316" rim="#bae6fd" isDark={isDark} />
          <Avatar cx={55} cy={17} r={9.5} bg="#a855f7" skin="#f2c6a6" hair="#451a03" shirt="#10b981" rim="#e9d5ff" isDark={isDark} />
          <Avatar cx={74} cy={17} r={9.5} bg="#6366f1" skin="#dfa880" hair="#0f172a" shirt="#38bdf8" rim="#c7d2fe" isDark={isDark} />
        </g>
      </g>

      {/* Bottom-Right 3D Mini Bar + Filled Wave Chart (cleanly BELOW Acme & avatar card, ABOVE Apex Org) */}
      <g className="nx-float-b" style={{ animationDelay: '-2.5s' }}>
        <g transform="translate(476 286)">
          {/* Soft filled wave underneath bars */}
          <path d="M-4 38 C10 10, 22 36, 36 24 C44 18, 52 28, 58 10 V42 H-4 Z" fill="url(#il-wave-fill)" opacity="0.7" />
          <NeonBar3D x={4} y={38} w={8.5} h={22} grad="il-b-indigo" topColor="#c7d2fe" delay="0.2s" />
          <NeonBar3D x={17} y={34} w={8.5} h={14} grad="il-b-purple" topColor="#e9d5ff" delay="0.6s" />
          <NeonBar3D x={30} y={30} w={8.5} h={28} grad="il-b-cyan" topColor="#bae6fd" delay="1s" />
          <NeonBar3D x={43} y={26} w={8.5} h={36} grad="il-b-orange" topColor="#fed7aa" delay="1.4s" />
          <path d="M-4 38 C10 10, 22 36, 36 24 C44 18, 52 28, 58 10" fill="none" stroke="url(#il-wave-stroke)" strokeWidth="2.1" strokeLinecap="round" filter="url(#il-glow)" />
        </g>
      </g>

      {/* Single Floating Circular Avatar Node with soft warm/violet glow halo */}
      <g className="nx-float" style={{ animationDelay: '-3s' }}>
        <circle cx="404" cy="348" r="19" fill="#a855f7" opacity="0.22" filter="url(#il-blur-sm)" />
        <circle cx="404" cy="348" r="16.5" fill="none" stroke="url(#il-ring-grad)" strokeWidth="1.5" opacity="0.85" />
        <Avatar cx={404} cy={348} r={13.5} bg="#3b82f6" skin="#e6b08a" hair="#0f172a" shirt="#1e293b" rim="#93c5fd" isDark={isDark} />
      </g>

      {/* Bottom-Left Card: Stellar Media */}
      <GlassCard
        x={106}
        y={334}
        w={128}
        h={46}
        stroke="#a78bfa"
        badgeGrad="il-bg-purple"
        badgeIcon={<path d="M8 1.5 L9.9 6.2 L14.8 6.6 L11.1 9.8 L12.2 14.6 L8 12 L3.8 14.6 L4.9 9.8 L1.2 6.6 L6.1 6.2 Z" fill="#fff" />}
        title={labels[2]}
        subtitle={kind}
        floatClass="nx-float-c"
        delay="-1.1s"
        isDark={isDark}
      />

      {/* Bottom-Right Card: Apex Org */}
      <GlassCard
        x={448}
        y={360}
        w={126}
        h={46}
        stroke="#38bdf8"
        badgeGrad="il-bg-blue"
        badgeIcon={<path d="M8 2 L14 13.5 H2 Z" stroke="#fff" strokeWidth="1.7" fill="none" strokeLinejoin="round" />}
        title={labels[3]}
        subtitle={kind}
        floatClass="nx-float"
        delay="-2.2s"
        isDark={isDark}
      />

      {/* Bottom-Center FULL Closed Isometric Glowing Neon Ring + 3 Spaced Diagonal Metric Bars */}
      <g transform="translate(362 390) matrix(0.866 0.5 -0.866 0.5 0 0)">
        <circle cx="0" cy="0" r="16" fill="none" stroke="#818cf8" strokeOpacity="0.22" strokeWidth="7" filter="url(#il-blur-sm)" />
        <circle cx="0" cy="0" r="16" fill="none" stroke="url(#il-ring-grad)" strokeWidth="3.8" className="nx-glow" filter="url(#il-glow)" />
      </g>
      <g transform="translate(268 442) matrix(0.866 -0.5 0.866 0.5 0 0)" filter="url(#il-glow)">
        <rect x="0" y="0" width="70" height="3.6" rx="1.8" fill="url(#il-b-cyan)" opacity="0.92" />
        <rect x="8" y="11" width="64" height="3.6" rx="1.8" fill="url(#il-b-purple)" opacity="0.92" />
        <rect x="16" y="22" width="58" height="3.6" rx="1.8" fill="url(#il-b-orange)" opacity="0.92" />
      </g>
    </svg>
  )
}
