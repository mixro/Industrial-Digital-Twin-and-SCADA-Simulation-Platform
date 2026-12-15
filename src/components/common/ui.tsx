import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Card({ title, actions, children, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-line bg-panel p-4 ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-[15px] font-semibold">{title}</h2>}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-semibold leading-tight">{title}</h1>
        {subtitle && <div className="mt-1 text-[13px] text-muted">{subtitle}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

type BtnTone = 'default' | 'go' | 'stop' | 'warn' | 'danger' | 'ghost' | 'select';
const TONES: Record<BtnTone, string> = {
  default: 'border-line-2 bg-raised hover:bg-raised-hover',
  go: 'border-run bg-go-bg hover:bg-go-bg-hover',
  stop: 'border-idle bg-raised hover:bg-raised-hover',
  warn: 'border-warn bg-warn-bg hover:bg-warn-bg-hover',
  danger: 'border-fault bg-danger-bg hover:bg-danger-bg-hover',
  ghost: 'border-transparent bg-transparent text-link hover:underline',
  select: 'border-select bg-select-bg',
};

export function Button({
  tone = 'default',
  size = 'md',
  className = '',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: BtnTone; size?: 'sm' | 'md' }) {
  const pad = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-[13px]';
  return <button type="button" {...rest} className={`inline-flex items-center justify-center gap-1.5 rounded-md border font-medium text-ink ${pad} ${TONES[tone]} ${className}`} />;
}

export function Pill({ active, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { active: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      {...rest}
      className={`rounded-full border px-3 py-1 text-xs ${active ? 'border-select bg-select-bg text-ink' : 'border-line-2 bg-panel text-muted hover:text-ink'}`}
    />
  );
}

/** Modal confirmation for disruptive actions (requirements 3 and 14.4). */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onCancel={onCancel} className="m-auto max-w-md rounded-lg border border-warn bg-panel p-5 text-ink backdrop:bg-black/60">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="mt-2 text-[13px] leading-relaxed text-muted">{body}</div>
      <div className="mt-4 flex justify-end gap-2">
        <Button onClick={onCancel}>Cancel</Button>
        <Button tone="warn" onClick={onConfirm} autoFocus>
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}

/** Numeric setpoint with range validation; applies only on submit. */
export function SetpointInput({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  disabled,
  onApply,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  disabled?: boolean;
  onApply: (v: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [dirty, setDirty] = useState(false);
  const shown = dirty ? draft : String(Math.round(value * 10) / 10);
  const n = Number(shown);
  const valid = Number.isFinite(n) && n >= min && n <= max;
  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onApply(n);
        setDirty(false);
      }}
    >
      <label className="text-xs text-muted">
        {label} <span className="text-faint">({min} to {max} {unit})</span>
      </label>
      <div className="flex gap-2">
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={shown}
          disabled={disabled}
          aria-invalid={!valid}
          onChange={(e) => {
            setDraft(e.target.value);
            setDirty(true);
          }}
          className={`w-28 rounded-md border bg-panel-2 px-2 py-1.5 font-mono text-[13px] ${valid ? 'border-line-2' : 'border-fault'}`}
        />
        <span className="self-center text-xs text-muted">{unit}</span>
        <Button type="submit" size="sm" disabled={disabled || !valid || !dirty}>
          Apply
        </Button>
      </div>
      {!valid && <span className="text-xs text-fault">Value must be {min} to {max} {unit}</span>}
    </form>
  );
}

export function IconButton({ label, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} {...rest} className="rounded-md border border-line-2 bg-raised p-1.5 text-ink hover:bg-raised-hover">
      {children}
    </button>
  );
}

export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <IconButton label="Close" onClick={onClick}>
      <X size={14} />
    </IconButton>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-dashed border-line-2 p-6 text-center text-[13px] text-muted">{children}</div>;
}

/** General modal dialog (native <dialog>: focus trap, Escape to close). */
export function Modal({ open, title, onClose, children, footer, wide }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={`m-auto w-[95vw] ${wide ? 'max-w-3xl' : 'max-w-lg'} rounded-lg border border-line-2 bg-panel p-0 text-ink backdrop:bg-black/60`}
    >
      {open && (
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <h2 className="text-base font-semibold">{title}</h2>
            <CloseButton onClick={onClose} />
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/** Labelled form field with an optional validation message. */
export function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-muted">{label}</span>
      {children}
      {hint && !error && <span className="text-[11px] text-faint">{hint}</span>}
      {error && (
        <span role="alert" className="text-[11px] text-fault">
          {error}
        </span>
      )}
    </label>
  );
}

export const inputClass = 'rounded-md border border-line-2 bg-panel-2 px-2.5 py-1.5 text-xs text-ink disabled:opacity-60';
