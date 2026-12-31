// Small primitives in the TradeOne design.
import { forwardRef, useId } from 'react';
import { Inbox } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/utils/cn';

const variants = {
  primary: 'bg-[image:var(--brand-grad)] font-semibold text-on-brand shadow-md shadow-brand-600/25',
  outline: 'border border-line bg-card shadow-card',
  ghost: 'hover:bg-fg/5',
};

export function Button({ variant = 'primary', className, ...props }) {
  return (
    <button
      type="button"
      className={cn('inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium pointer-coarse:min-h-11 disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none', variants[variant], className)}
      {...props}
    />
  );
}

export const Card = forwardRef(function Card({ className, ...props }, ref) {
  return <div ref={ref} className={cn('rounded-2xl border border-line bg-card p-5 shadow-card', className)} {...props} />;
});

/** A headline figure with the diamond icon. `tone` is brand, emerald, amber, danger or slate. With `to` or `onClick` it opens its details. */
export function StatCard({ label, value, icon: Icon, tone = 'brand', to, onClick, className, ...props }) {
  const Tag = to ? Link : onClick ? 'button' : 'div';
  return (
    <Tag to={to} onClick={onClick} type={Tag === 'button' ? 'button' : undefined}
      className={cn('group flex w-full min-w-0 flex-col-reverse items-start justify-between gap-1 rounded-2xl border border-line bg-card p-3 text-left shadow-card sm:flex-row sm:items-center sm:gap-3 sm:p-4', (to || onClick) && 'cursor-pointer', className)}
      {...props}>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className="mt-1 text-lg font-bold tracking-tight tabular-nums break-words sm:mt-1.5 sm:text-2xl">{value}</p>
      </div>
      {Icon && <span className={`kpi-icon kpi-icon-${tone} shrink-0 max-sm:scale-75 max-sm:self-end`} aria-hidden><Icon /></span>}
    </Tag>
  );
}

const control = 'w-full rounded-xl border border-line bg-card px-3.5 text-sm shadow-sm aria-invalid:border-red-600';

export const Field = forwardRef(function Field({ label, error, options, multiline, className, required, ...props }, ref) {
  const id = useId();
  const shared = { id, ref, 'aria-invalid': Boolean(error), 'aria-required': required || undefined, 'aria-describedby': error ? `${id}-error` : undefined, ...props };
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className={cn('text-sm font-medium', required && "after:ml-0.5 after:text-danger-600 after:content-['*']")}>{label}</label>
      {options ? (
        <select {...shared} className={cn(control, 'h-10 pointer-coarse:h-11')}>
          {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      ) : multiline ? (
        <textarea rows={3} {...shared} className={cn(control, 'py-2')} />
      ) : (
        <input {...shared} className={cn(control, 'h-10 pointer-coarse:h-11')} />
      )}
      {error && <p id={`${id}-error`} className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
});

export const Alert = ({ tone = 'error', children }) => (
  <div
    role={tone === 'error' ? 'alert' : 'status'}
    className={cn('nx-rise rounded-xl border px-3.5 py-2.5 text-sm', tone === 'error' ? 'border-red-500/40 bg-red-500/10' : 'border-emerald-500/40 bg-emerald-500/10')}
  >
    {children}
  </div>
);

export const EmptyState = ({ title }) => (
  <div className="flex flex-col items-center px-6 py-10 text-center">
    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 ring-1 ring-brand-500/20">
      <Inbox className="h-5 w-5 text-brand-700" />
    </div>
    <p className="text-sm font-medium text-muted">{title}</p>
  </div>
);
