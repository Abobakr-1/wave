import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";
import { Icon } from "./Icon";

const FIELD =
  "w-full rounded-[10px] border border-line bg-white px-3 text-sm text-navy-900 " +
  "placeholder:text-slate-400 transition-colors " +
  "hover:border-navy-300 focus:border-cyan-600 focus:outline-none focus:ring-4 focus:ring-cyan-600/10 " +
  "disabled:bg-slate-50 disabled:text-ink-500";

export function Label({
  htmlFor,
  children,
  required,
  hint,
}: {
  htmlFor: string;
  children: ReactNode;
  required?: boolean;
  hint?: string;
}) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <label htmlFor={htmlFor} className="text-[12.5px] font-medium text-ink-700">
        {children}
        {required && <span className="ml-0.5 text-red-600" aria-hidden="true">*</span>}
      </label>
      {hint && <span className="text-[11px] text-ink-500">{hint}</span>}
    </div>
  );
}

export function FieldError({ id, children }: { id: string; children?: ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-start gap-1 text-[11.5px] text-red-600">
      <Icon name="alert" size={12} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

type InputProps = ComponentProps<"input"> & {
  label?: string;
  error?: string;
  hint?: string;
  leadingIcon?: ReactNode;
};

export function Input({
  label,
  error,
  hint,
  id,
  leadingIcon,
  className,
  required,
  ...rest
}: InputProps) {
  const fieldId = id ?? rest.name ?? "field";
  const errId = `${fieldId}-error`;
  return (
    <div>
      {label && <Label htmlFor={fieldId} required={required} hint={hint}>{label}</Label>}
      <div className="relative">
        {leadingIcon && (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
            {leadingIcon}
          </span>
        )}
        <input
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errId : undefined}
          required={required}
          className={cn(FIELD, "h-10", leadingIcon && "pl-9", error && "border-red-400 focus:border-red-500 focus:ring-red-500/10", className)}
          {...rest}
        />
      </div>
      <FieldError id={errId}>{error}</FieldError>
    </div>
  );
}

export function Textarea({
  label,
  error,
  id,
  className,
  required,
  ...rest
}: ComponentProps<"textarea"> & { label?: string; error?: string }) {
  const fieldId = id ?? rest.name ?? "textarea";
  const errId = `${fieldId}-error`;
  return (
    <div>
      {label && <Label htmlFor={fieldId} required={required}>{label}</Label>}
      <textarea
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errId : undefined}
        className={cn(FIELD, "min-h-[84px] resize-y py-2.5", error && "border-red-400", className)}
        {...rest}
      />
      <FieldError id={errId}>{error}</FieldError>
    </div>
  );
}

export function Select({
  label,
  error,
  id,
  className,
  children,
  required,
  ...rest
}: ComponentProps<"select"> & { label?: string; error?: string }) {
  const fieldId = id ?? rest.name ?? "select";
  const errId = `${fieldId}-error`;
  return (
    <div>
      {label && <Label htmlFor={fieldId} required={required}>{label}</Label>}
      <div className="relative">
        <select
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errId : undefined}
          className={cn(FIELD, "h-10 appearance-none pr-9", error && "border-red-400", className)}
          {...rest}
        >
          {children}
        </select>
        <Icon
          name="chevron-down"
          size={15}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
      </div>
      <FieldError id={errId}>{error}</FieldError>
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
  name,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  name?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-navy-900">{label}</p>
        {description && <p className="mt-0.5 text-[12px] leading-relaxed text-ink-500">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        name={name}
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50",
          checked ? "bg-cyan-600" : "bg-slate-300",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200",
            checked ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        />
      </button>
    </div>
  );
}

/** Accessible modal built on <dialog>, used for confirmations and forms. */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={cn(
          "animate-rise w-full overflow-hidden rounded-t-2xl bg-white shadow-[var(--shadow-float)] sm:rounded-2xl",
          width,
        )}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h2 id="modal-title" className="text-[15px] font-semibold text-navy-900">{title}</h2>
            {description && <p className="mt-1 text-[12.5px] leading-relaxed text-ink-500">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-500 hover:bg-navy-50"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
        {children && <div className="max-h-[70vh] overflow-y-auto px-5 py-4 scroll-thin">{children}</div>}
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-canvas px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}