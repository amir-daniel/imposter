import { X } from 'lucide-react';
import { type HTMLMotionProps, motion } from 'motion/react';
import { Dialog, Switch } from 'radix-ui';
import type { ReactNode } from 'react';
import { haptic } from '@/lib/device';
import { play } from '@/lib/sound';

type Tone = 'tomato' | 'mustard' | 'teal' | 'leaf' | 'paper' | 'ink' | 'sky';

const TONES: Record<Tone, string> = {
  tomato: 'bg-tomato text-paper',
  mustard: 'bg-mustard text-ink',
  teal: 'bg-teal text-paper',
  leaf: 'bg-leaf text-paper',
  paper: 'bg-paper text-ink',
  ink: 'bg-ink text-paper',
  sky: 'bg-sky text-paper',
};

const SIZES = {
  sm: 'h-10 px-4 text-sm rounded-xl',
  md: 'h-12 px-5 text-base rounded-2xl',
  lg: 'h-14 px-6 text-lg rounded-2xl',
  xl: 'h-16 px-8 text-xl rounded-3xl',
};

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  tone?: Tone;
  size?: keyof typeof SIZES;
  block?: boolean;
  children?: ReactNode;
  quiet?: boolean;
}

export function Button({ tone = 'paper', size = 'md', block, className = '', quiet, onClick, disabled, children, ...rest }: ButtonProps) {
  return (
    <motion.button
      type="button"
      disabled={disabled}
      whileTap={disabled ? undefined : { x: 3, y: 3, boxShadow: '1px 1px 0 0 var(--color-ink)' }}
      transition={{ type: 'spring', stiffness: 700, damping: 30 }}
      onClick={(e) => {
        if (!quiet) play('click');
        haptic('tap', true);
        onClick?.(e);
      }}
      className={`inline-flex select-none items-center justify-center gap-2 border-[3px] border-ink font-display font-semibold shadow-chunky transition-colors disabled:opacity-45 disabled:shadow-none ${TONES[tone]} ${SIZES[size]} ${block ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

export function IconButton({ label, children, className = '', ...rest }: ButtonProps & { label: string }) {
  return (
    <Button aria-label={label} title={label} size="sm" className={`!h-11 !w-11 !px-0 ${className}`} {...rest}>
      {children}
    </Button>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
  label,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange(v: T): void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5 rounded-2xl border-[3px] border-ink bg-sand p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          // biome-ignore lint/a11y/useSemanticElements: a styled segmented control; role=radio inside role=radiogroup is valid ARIA.
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => {
              if (active) return;
              play('click');
              haptic('tap', true);
              onChange(o.value);
            }}
            className={`min-h-10 flex-1 whitespace-nowrap rounded-xl px-3 font-display text-sm font-semibold transition-all ${
              active ? 'border-2 border-ink bg-paper shadow-chunky-sm' : 'border-2 border-transparent text-ink-soft hover:text-ink'
            } disabled:opacity-50`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange(v: boolean): void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the Radix Switch inside renders the control (a button with role=switch).
    <label className={`flex items-center justify-between gap-4 py-2 ${disabled ? 'opacity-50' : ''}`}>
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-ink-soft">{hint}</span>}
      </span>
      <Switch.Root
        checked={checked}
        disabled={disabled}
        onCheckedChange={(v) => {
          play('click');
          haptic('tap', true);
          onChange(v);
        }}
        className="relative h-8 w-14 shrink-0 rounded-full border-[3px] border-ink bg-sand transition-colors data-[state=checked]:bg-leaf"
      >
        <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full border-2 border-ink bg-paper transition-transform data-[state=checked]:translate-x-[26px]" />
      </Switch.Root>
    </label>
  );
}

export function Sheet({
  open,
  onOpenChange,
  title,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange(v: boolean): void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-[2rem] border-[3px] border-b-0 border-ink bg-paper shadow-chunky-lg sm:bottom-6 sm:rounded-[2rem] sm:border-b-[3px]"
        >
          <div className="flex items-center justify-between gap-3 border-b-[3px] border-ink px-5 py-4">
            <Dialog.Title className="font-display text-2xl font-bold">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <IconButton label="Close">
                <X size={20} strokeWidth={3} />
              </IconButton>
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="safe-bottom border-t-[3px] border-ink px-5 pt-3">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
  disabled,
}: {
  value: number;
  min: number;
  max: number;
  onChange(v: number): void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <fieldset className="m-0 flex items-center gap-2 border-0 p-0" aria-label={label}>
      <Button size="sm" className="!w-11 !px-0" disabled={disabled || value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer ${label}`}>
        −
      </Button>
      <span className="w-8 text-center font-display text-2xl font-bold tabular-nums" aria-live="polite">
        {value}
      </span>
      <Button size="sm" className="!w-11 !px-0" disabled={disabled || value >= max} onClick={() => onChange(value + 1)} aria-label={`More ${label}`}>
        +
      </Button>
    </fieldset>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2 mt-5 flex items-center justify-between first:mt-0">
      <h3 className="label">{children}</h3>
      {aside}
    </div>
  );
}
