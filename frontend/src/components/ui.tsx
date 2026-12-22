import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { clsx } from 'clsx';
import { AlertCircle, AlertTriangle, Check, CheckCircle2, ChevronDown, Copy, Info, Loader2, X } from 'lucide-react';
import { copyText } from '../utils/clipboard';
import { pingLabel, pingTone } from '../utils/formatters';

export const cx = clsx;

type IconType = React.ComponentType<{ className?: string; strokeWidth?: number }>;

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-soft' | 'warn';
type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-white hover:bg-accent-hover',
  secondary: 'bg-raised text-fg border border-line hover:border-line-strong hover:bg-hover',
  ghost: 'text-fg-muted hover:text-fg hover:bg-hover',
  danger: 'bg-danger text-white hover:bg-[#f47e91]',
  'danger-soft': 'bg-danger/10 text-danger border border-danger/30 hover:bg-danger/18',
  warn: 'bg-warn text-[#1a1203] hover:bg-[#f5c46c]',
};

const buttonSizes: Record<ButtonSize, string> = {
  xs: 'h-6 px-2 text-[11px] gap-1 rounded-md',
  sm: 'h-7 px-2.5 text-xs gap-1.5 rounded-md',
  md: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  lg: 'h-10 px-4 text-[13px] gap-2 rounded-lg',
};

/* Square, icon-only below 520px; regular padding and label from there up. */
const collapsedSizes: Record<ButtonSize, string> = {
  xs: 'h-6 w-6 min-[520px]:w-auto min-[520px]:px-2 text-[11px] gap-1 rounded-md',
  sm: 'h-7 w-7 min-[520px]:w-auto min-[520px]:px-2.5 text-xs gap-1.5 rounded-md',
  md: 'h-8 w-8 min-[520px]:w-auto min-[520px]:px-3 text-xs gap-1.5 rounded-lg',
  lg: 'h-10 w-10 min-[520px]:w-auto min-[520px]:px-4 text-[13px] gap-2 rounded-lg',
};

const iconSizes: Record<ButtonSize, string> = {
  xs: 'w-3 h-3',
  sm: 'w-3.5 h-3.5',
  md: 'w-3.5 h-3.5',
  lg: 'w-4 h-4',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconType;
  loading?: boolean;
  block?: boolean;
  /** Collapse to a square icon-only button in narrow windows. Needs an icon and an aria-label. */
  collapseLabel?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  loading = false,
  block = false,
  collapseLabel = false,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center font-medium select-none transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:active:scale-100',
        loading ? 'disabled:opacity-80' : 'disabled:opacity-50',
        buttonVariants[variant],
        collapseLabel ? collapsedSizes[size] : buttonSizes[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Loader2 className={cx(iconSizes[size], 'animate-spin shrink-0')} />
      ) : (
        Icon && <Icon className={cx(iconSizes[size], 'shrink-0')} />
      )}
      {children !== undefined && children !== null && children !== false && (
        // Hide this wrapper itself, not a child: an empty flex item still takes the gap and shifts the icon.
        <span className={cx('truncate', collapseLabel && 'hidden min-[520px]:inline')}>{children}</span>
      )}
    </button>
  );
}

export interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconType;
  label: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tone?: 'default' | 'danger' | 'accent' | 'warn';
  active?: boolean;
  loading?: boolean;
  spin?: boolean;
}

const iconButtonSizes = {
  xs: 'w-6 h-6 rounded-md',
  sm: 'w-7 h-7 rounded-md',
  md: 'w-8 h-8 rounded-lg',
  lg: 'w-9 h-9 rounded-lg',
};

const iconButtonTones = {
  default: 'text-fg-muted hover:text-fg hover:bg-hover',
  danger: 'text-fg-muted hover:text-danger hover:bg-danger/10',
  accent: 'text-fg-muted hover:text-accent-text hover:bg-accent/10',
  warn: 'text-fg-muted hover:text-warn hover:bg-warn/10',
};

export function IconButton({
  icon: Icon,
  label,
  size = 'sm',
  tone = 'default',
  active = false,
  loading = false,
  spin = false,
  className,
  type = 'button',
  disabled,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      title={label}
      aria-label={label}
      aria-pressed={active || undefined}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center shrink-0 transition-colors duration-150 disabled:hover:bg-transparent disabled:hover:text-fg-muted',
        !loading && !spin && 'disabled:opacity-40',
        iconButtonSizes[size],
        active ? 'bg-accent/15 text-accent-text hover:bg-accent/20' : iconButtonTones[tone],
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <Icon className={cx(size === 'lg' ? 'w-[18px] h-[18px]' : size === 'xs' ? 'w-3 h-3' : 'w-4 h-4', spin && 'animate-spin')} />
      )}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Form controls                                                       */
/* ------------------------------------------------------------------ */

const controlBase =
  'w-full bg-sunken border border-line text-fg placeholder:text-fg-subtle text-xs transition-colors outline-none hover:border-line-strong focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:opacity-60';

export interface FieldProps {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
  htmlFor?: string;
}

export function Field({ label, hint, error, aside, className, children, htmlFor }: FieldProps) {
  return (
    <div className={cx('flex flex-col gap-1.5 min-w-0', className)}>
      {(label || aside) && (
        <div className="flex items-center justify-between gap-2 min-h-4">
          {label && (
            <label htmlFor={htmlFor} className="text-[11px] font-medium text-fg-muted truncate">
              {label}
            </label>
          )}
          {aside && <div className="flex items-center gap-2 shrink-0">{aside}</div>}
        </div>
      )}
      {children}
      {error ? (
        <p className="text-[11px] text-danger">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-fg-subtle leading-relaxed">{hint}</p>
      ) : null}
    </div>
  );
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  mono?: boolean;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
}

export function Input({ mono, leading, trailing, className, ...rest }: InputProps) {
  if (leading || trailing) {
    return (
      <div className="relative flex items-center w-full">
        {leading && <span className="absolute left-2.5 text-fg-subtle pointer-events-none flex">{leading}</span>}
        <input
          className={cx(controlBase, 'h-8 rounded-lg', leading ? 'pl-8' : 'pl-3', trailing ? 'pr-8' : 'pr-3', mono && 'font-mono', className)}
          {...rest}
        />
        {trailing && <span className="absolute right-1.5 flex">{trailing}</span>}
      </div>
    );
  }
  return <input className={cx(controlBase, 'h-8 px-3 rounded-lg', mono && 'font-mono', className)} {...rest} />;
}

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  mono?: boolean;
}

export function Textarea({ mono, className, ...rest }: TextareaProps) {
  return (
    <textarea
      className={cx(controlBase, 'px-3 py-2 rounded-lg resize-none leading-relaxed', mono && 'font-mono', className)}
      {...rest}
    />
  );
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  mono?: boolean;
}

export function Select({ mono, className, children, ...rest }: SelectProps) {
  return (
    <div className="relative flex items-center w-full">
      <select
        className={cx(controlBase, 'h-8 pl-3 pr-8 rounded-lg appearance-none cursor-pointer', mono && 'font-mono', className)}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown className="absolute right-2.5 w-3.5 h-3.5 text-fg-subtle pointer-events-none" />
    </div>
  );
}

export interface SwitchProps {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  loading?: boolean;
  label: string;
  size?: 'sm' | 'md';
  tone?: 'accent' | 'ok';
}

export function Switch({ checked, onChange, disabled, loading, label, size = 'md', tone = 'accent' }: SwitchProps) {
  const dims = size === 'sm' ? { track: 'w-7 h-4', knob: 'w-3 h-3', on: 'translate-x-3' } : { track: 'w-9 h-5', knob: 'w-4 h-4', on: 'translate-x-4' };
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled || loading}
      onClick={e => {
        e.stopPropagation();
        onChange();
      }}
      className={cx(
        'relative inline-flex items-center shrink-0 rounded-full p-0.5 transition-colors duration-200 disabled:opacity-50',
        dims.track,
        checked ? (tone === 'ok' ? 'bg-ok' : 'bg-accent') : 'bg-line-strong',
      )}
    >
      <span
        className={cx(
          'flex items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-200',
          dims.knob,
          checked ? dims.on : 'translate-x-0',
        )}
      >
        {loading && <Loader2 className="w-2.5 h-2.5 animate-spin text-fg-subtle" />}
      </span>
    </button>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: IconType;
  title?: string;
}

export interface SegmentedProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  block?: boolean;
  /** Hide labels below the `sm` breakpoint (icons only). */
  compactLabels?: boolean;
  ariaLabel?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  block = false,
  compactLabels = false,
  ariaLabel,
}: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cx(
        'inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-sunken border border-line',
        block && 'w-full',
      )}
    >
      {options.map(opt => {
        const selected = opt.value === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            title={opt.title || opt.label}
            onClick={() => onChange(opt.value)}
            className={cx(
              'inline-flex items-center justify-center gap-1.5 font-medium transition-colors duration-150',
              size === 'sm' ? 'h-6 px-2 text-[11px] rounded-md' : 'h-7 px-2.5 text-xs rounded-md',
              block && 'flex-1',
              selected
                ? 'bg-raised text-fg shadow-[0_0_0_1px_var(--color-line-strong),0_1px_2px_rgb(0_0_0/0.4)]'
                : 'text-fg-muted hover:text-fg',
            )}
          >
            {Icon && <Icon className={cx('w-3.5 h-3.5 shrink-0', selected && 'text-accent-text')} />}
            <span className={cx(compactLabels && 'hidden sm:inline')}>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Display                                                             */
/* ------------------------------------------------------------------ */

type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'danger' | 'down' | 'up';

const badgeTones: Record<Tone, string> = {
  neutral: 'bg-hover text-fg-muted border-line',
  accent: 'bg-accent/12 text-accent-text border-accent/25',
  ok: 'bg-ok/10 text-ok border-ok/25',
  warn: 'bg-warn/10 text-warn border-warn/25',
  danger: 'bg-danger/10 text-danger border-danger/25',
  down: 'bg-down/10 text-down border-down/25',
  up: 'bg-up/10 text-up border-up/25',
};

export function Badge({
  tone = 'neutral',
  mono = false,
  caps = true,
  className,
  children,
  title,
}: {
  tone?: Tone;
  mono?: boolean;
  /** Uppercase label style (ignored for mono badges). */
  caps?: boolean;
  className?: string;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cx(
        'inline-flex items-center gap-1 h-[18px] px-1.5 rounded border text-[10px] font-medium leading-none whitespace-nowrap',
        mono ? 'font-mono' : caps ? 'uppercase tracking-wide' : '',
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export type ConnState = 'connected' | 'connecting' | 'disconnecting' | 'idle' | 'error';

export function StatusDot({ state, className }: { state: ConnState; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        'inline-block w-2 h-2 rounded-full shrink-0',
        state === 'connected' && 'bg-ok animate-breathe',
        (state === 'connecting' || state === 'disconnecting') && 'bg-warn animate-pulse',
        state === 'idle' && 'bg-fg-subtle/60',
        state === 'error' && 'bg-danger',
        className,
      )}
    />
  );
}

export function Card({
  className,
  children,
  as: Tag = 'div',
}: {
  className?: string;
  children: React.ReactNode;
  as?: 'div' | 'section';
}) {
  return <Tag className={cx('rounded-xl border border-line bg-raised', className)}>{children}</Tag>;
}

export function SectionTitle({
  icon: Icon,
  title,
  description,
  actions,
  className,
}: {
  icon?: IconType;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('flex items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-[13px] font-semibold text-fg">
          {Icon && <Icon className="w-4 h-4 text-fg-subtle shrink-0" />}
          <span className="truncate">{title}</span>
        </h3>
        {description && <p className="text-xs text-fg-muted mt-1 leading-relaxed">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cx('text-[11px] font-medium text-fg-subtle', className)}>
      {children}
    </span>
  );
}

const calloutTones = {
  info: { box: 'bg-accent/8 border-accent/25 text-fg', icon: Info, iconClass: 'text-accent-text' },
  ok: { box: 'bg-ok/8 border-ok/25 text-fg', icon: CheckCircle2, iconClass: 'text-ok' },
  warn: { box: 'bg-warn/8 border-warn/25 text-fg', icon: AlertTriangle, iconClass: 'text-warn' },
  danger: { box: 'bg-danger/8 border-danger/25 text-fg', icon: AlertCircle, iconClass: 'text-danger' },
};

export function Callout({
  tone = 'info',
  title,
  children,
  className,
}: {
  tone?: keyof typeof calloutTones;
  title?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  const t = calloutTones[tone];
  const Icon = t.icon;
  return (
    <div role={tone === 'danger' ? 'alert' : undefined} className={cx('flex items-start gap-2.5 px-3 py-2.5 rounded-lg border text-xs animate-fade-in', t.box, className)}>
      <Icon className={cx('w-4 h-4 shrink-0 mt-px', t.iconClass)} />
      <div className="min-w-0 flex-1 leading-relaxed">
        {title && <div className="font-semibold">{title}</div>}
        {children && <div className={cx(title ? 'text-fg-muted mt-0.5' : 'text-fg-muted', 'break-words')}>{children}</div>}
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: IconType;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('flex flex-col items-center justify-center text-center gap-3 px-6 py-10', className)}>
      <div className="w-11 h-11 rounded-xl bg-raised border border-line flex items-center justify-center text-fg-subtle">
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <div className="text-[13px] font-semibold text-fg">{title}</div>
        {description && <p className="text-xs text-fg-muted mt-1 max-w-xs mx-auto leading-relaxed">{description}</p>}
      </div>
      {action}
    </div>
  );
}

const pingToneClasses = {
  idle: 'text-fg-subtle hover:text-fg',
  ok: 'text-ok',
  warn: 'text-warn',
  bad: 'text-danger',
};

export function PingChip({
  ms,
  pinging,
  onClick,
  size = 'sm',
}: {
  ms?: number;
  pinging?: boolean;
  onClick?: () => void;
  size?: 'sm' | 'md';
}) {
  const tone = pingTone(ms);
  return (
    <button
      type="button"
      onClick={e => {
        e.stopPropagation();
        onClick?.();
      }}
      disabled={pinging}
      title={pinging ? 'Measuring latency…' : 'Measure latency'}
      className={cx(
        'inline-flex items-center gap-1.5 font-medium tabular transition-colors shrink-0',
        size === 'sm'
          ? 'h-5 min-w-[52px] justify-end px-1.5 rounded text-[11px] hover:bg-hover'
          : 'h-8 min-w-[76px] justify-center px-3 rounded-lg text-xs border border-line bg-raised hover:border-line-strong hover:bg-hover',
        pinging ? 'text-fg-muted' : size === 'md' && tone === 'idle' ? 'text-fg' : pingToneClasses[tone],
      )}
    >
      {pinging ? (
        <>
          <Loader2 className={cx(size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5', 'animate-spin')} />
          {size === 'md' && <span>Pinging</span>}
        </>
      ) : (
        <span>{size === 'md' && tone === 'idle' ? 'Ping' : pingLabel(ms)}</span>
      )}
    </button>
  );
}

export function CopyButton({
  text,
  label = 'Copy',
  size = 'sm',
  iconOnly = false,
  onCopied,
  variant = 'ghost',
}: {
  text: string;
  label?: string;
  size?: ButtonSize;
  iconOnly?: boolean;
  onCopied?: (ok: boolean) => void;
  variant?: ButtonVariant;
}) {
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const handle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await copyText(text);
    setState(ok ? 'ok' : 'fail');
    onCopied?.(ok);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 1600);
  };

  const Icon = state === 'ok' ? Check : Copy;
  const shown = state === 'ok' ? 'Copied' : state === 'fail' ? 'Copy failed' : label;

  if (iconOnly) {
    return (
      <IconButton
        icon={Icon}
        label={state === 'idle' ? label : shown}
        size={size === 'lg' ? 'md' : size === 'md' ? 'sm' : 'xs'}
        onClick={handle}
        className={cx(state === 'ok' && 'text-ok hover:text-ok')}
      />
    );
  }
  return (
    <Button variant={variant} size={size} icon={Icon} onClick={handle} className={cx(state === 'ok' && 'text-ok hover:text-ok')}>
      {shown}
    </Button>
  );
}

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */

// Only the top-most open modal reacts to Escape.
const modalStack: number[] = [];
let modalSeq = 0;

function useEscapeLayer(active: boolean, onEscape: () => void) {
  const handlerRef = useRef(onEscape);
  useEffect(() => {
    handlerRef.current = onEscape;
  });
  useEffect(() => {
    if (!active) return;
    const id = ++modalSeq;
    modalStack.push(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (modalStack[modalStack.length - 1] !== id) return;
      e.preventDefault();
      handlerRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      const idx = modalStack.indexOf(id);
      if (idx !== -1) modalStack.splice(idx, 1);
    };
  }, [active]);
}

const modalSizes = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-2xl',
};

const modalIconTones = {
  accent: 'bg-accent/12 text-accent-text border-accent/25',
  ok: 'bg-ok/10 text-ok border-ok/25',
  warn: 'bg-warn/10 text-warn border-warn/25',
  danger: 'bg-danger/10 text-danger border-danger/25',
};

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: IconType;
  iconTone?: keyof typeof modalIconTones;
  size?: keyof typeof modalSizes;
  headerExtra?: React.ReactNode;
  footer?: React.ReactNode;
  /** Prevent closing (Escape / X) while a blocking operation runs. */
  locked?: boolean;
  children?: React.ReactNode;
  bodyClassName?: string;
  /** Render body as a form; footer buttons with type=submit submit it. */
  onSubmit?: (e: React.FormEvent) => void;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  icon: Icon,
  iconTone = 'accent',
  size = 'md',
  headerExtra,
  footer,
  locked = false,
  children,
  bodyClassName,
  onSubmit,
}: ModalProps) {
  const titleId = useId();
  useEscapeLayer(open, () => {
    if (!locked) onClose();
  });

  if (!open) return null;

  const Body = onSubmit ? 'form' : 'div';

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#04050a]/80 animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cx(
          'w-full flex flex-col max-h-[calc(100vh-24px)] sm:max-h-[88vh] rounded-xl border border-line-strong bg-surface shadow-[0_24px_64px_-12px_rgb(0_0_0/0.7)] animate-pop-in overflow-hidden',
          modalSizes[size],
        )}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-5 pt-4 pb-3.5 border-b border-line shrink-0">
          {Icon && (
            <div className={cx('w-8 h-8 rounded-lg border flex items-center justify-center shrink-0', modalIconTones[iconTone])}>
              <Icon className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0 flex-1 pt-px">
            <h2 id={titleId} className="text-sm font-semibold text-fg truncate">
              {title}
            </h2>
            {description && <p className="text-xs text-fg-muted mt-0.5 leading-relaxed">{description}</p>}
          </div>
          {headerExtra}
          {!locked && <IconButton icon={X} label="Close" size="sm" onClick={onClose} className="-mr-1.5 -mt-0.5" />}
        </div>
        <Body
          className="flex flex-col min-h-0 flex-1"
          {...(onSubmit ? { onSubmit, noValidate: true } : {})}
        >
          <div className={cx('flex-1 overflow-y-auto px-5 py-4', bodyClassName)}>{children}</div>
          {footer && (
            <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3 border-t border-line bg-canvas/40 shrink-0">
              {footer}
            </div>
          )}
        </Body>
      </div>
    </div>,
    document.body,
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: React.ReactNode;
  message?: React.ReactNode;
  confirmLabel?: string;
  tone?: 'danger' | 'accent';
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onCancel}
      locked={busy}
      size="sm"
      icon={tone === 'danger' ? AlertTriangle : Info}
      iconTone={tone === 'danger' ? 'danger' : 'accent'}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={handleConfirm} loading={busy} autoFocus>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message && <div className="text-xs text-fg-muted leading-relaxed">{message}</div>}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Toast                                                               */
/* ------------------------------------------------------------------ */

export type ToastType = 'success' | 'error' | 'info';

export function Toast({ message, type, onDismiss }: { message: string; type: ToastType; onDismiss: () => void }) {
  const Icon = type === 'success' ? CheckCircle2 : type === 'error' ? AlertCircle : Info;
  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      aria-live="polite"
      className="fixed bottom-5 left-1/2 z-[70] flex items-center gap-2.5 pl-3 pr-1.5 py-1.5 max-w-[min(30rem,calc(100vw-2rem))] rounded-lg border border-line-strong bg-raised shadow-[0_12px_32px_-8px_rgb(0_0_0/0.7)] text-xs text-fg animate-slide-up"
      style={{ transform: 'translateX(-50%)' }}
    >
      <Icon
        className={cx(
          'w-4 h-4 shrink-0',
          type === 'success' && 'text-ok',
          type === 'error' && 'text-danger',
          type === 'info' && 'text-accent-text',
        )}
      />
      <span className="min-w-0 line-clamp-2 leading-snug">{message}</span>
      <IconButton icon={X} label="Dismiss" size="xs" onClick={onDismiss} />
    </div>
  );
}
