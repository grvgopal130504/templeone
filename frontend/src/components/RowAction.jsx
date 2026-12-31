import { cn } from '@/utils/cn';

/** A row's action as a bare icon. The label is its accessible name and hover tooltip. */
export default function RowAction({ icon: Icon, label, danger, className, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-fg/5 pointer-coarse:h-11 pointer-coarse:w-11 disabled:cursor-not-allowed disabled:opacity-60 aria-pressed:text-brand-700',
        danger ? 'hover:text-red-600' : 'hover:text-fg',
        className,
      )}
      {...props}
    >
      <Icon size={18} aria-hidden />
    </button>
  );
}
