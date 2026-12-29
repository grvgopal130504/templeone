// Small shadcn/ui-style primitives.
import { forwardRef, useId } from 'react';
import { cn } from '@/utils/cn';

const variants = {
  primary: 'bg-navy text-white hover:bg-navy/90 dark:bg-gold dark:text-navy dark:hover:bg-gold/90',
  outline: 'border border-line bg-card hover:bg-bg',
  ghost: 'hover:bg-fg/5',
};

export function Button({ variant = 'primary', className, ...props }) {
  return (
    <button
      type="button"
      className={cn('inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60', variants[variant], className)}
      {...props}
    />
  );
}

export const Card = forwardRef(function Card({ className, ...props }, ref) {
  return <div ref={ref} className={cn('rounded-xl border border-line bg-card p-5 shadow-sm', className)} {...props} />;
});

const control = 'w-full rounded-md border border-line bg-card px-3 text-sm aria-invalid:border-red-600';

export const Field = forwardRef(function Field({ label, error, options, multiline, className, ...props }, ref) {
  const id = useId();
  const shared = { id, ref, 'aria-invalid': Boolean(error), 'aria-describedby': error ? `${id}-error` : undefined, ...props };
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {options ? (
        <select {...shared} className={cn(control, 'h-10')}>
          {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      ) : multiline ? (
        <textarea rows={3} {...shared} className={cn(control, 'py-2')} />
      ) : (
        <input {...shared} className={cn(control, 'h-10')} />
      )}
      {error && <p id={`${id}-error`} className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
});

export const Alert = ({ tone = 'error', children }) => (
  <div
    role={tone === 'error' ? 'alert' : 'status'}
    className={cn('rounded-md border px-3 py-2 text-sm', tone === 'error' ? 'border-red-500/40 bg-red-500/10' : 'border-emerald-500/40 bg-emerald-500/10')}
  >
    {children}
  </div>
);
