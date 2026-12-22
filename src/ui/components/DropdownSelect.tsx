import { useEffect, useId, useRef, useState } from 'react';

export interface DropdownOption<T extends string | number> {
  readonly value: T;
  readonly label: string;
}

interface DropdownSelectProps<T extends string | number> {
  readonly label: string;
  readonly value: T;
  readonly options: ReadonlyArray<DropdownOption<T>>;
  readonly onChange: (value: T) => void;
  readonly mono?: boolean;
  readonly align?: 'left' | 'right';
  readonly fullWidth?: boolean;
}

export function DropdownSelect<T extends string | number>({
  label,
  value,
  options,
  onChange,
  mono = false,
  align = 'left',
  fullWidth = false,
}: DropdownSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selectedOption =
    options.find((opt) => opt.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className={fullWidth ? 'relative flex w-full' : 'relative inline-flex'}
    >
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border bg-canvas px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:min-h-10 ${
          fullWidth ? 'w-full min-w-0 justify-between' : 'whitespace-nowrap'
        } ${
          open
            ? 'border-line-strong text-ink'
            : 'border-line text-ink hover:border-line-strong'
        } ${mono ? 'font-mono text-ink-muted hover:text-ink' : ''}`}
      >
        <span className={fullWidth ? 'truncate text-left' : ''}>
          {selectedOption?.label ?? ''}
        </span>
        <svg
          className={`h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m6 8 4 4 4-4" />
        </svg>
      </button>

      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label={label}
          className={`agy-pop-in absolute top-[calc(100%+6px)] z-40 max-h-64 overflow-y-auto rounded-xl border border-line-strong/80 bg-surface p-1 shadow-[var(--shadow-card)] ${
            fullWidth ? 'w-full min-w-[10.5rem]' : 'min-w-[10.5rem]'
          } ${align === 'right' ? 'right-0' : 'left-0'}`}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs transition-colors sm:min-h-0 ${
                  active
                    ? 'bg-surface-raised font-semibold text-ink'
                    : 'text-ink-muted hover:bg-surface-raised/70 hover:text-ink'
                } ${mono ? 'font-mono' : ''}`}
              >
                <span className="truncate">{opt.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="shrink-0 text-brand text-[11px]"
                  >
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
