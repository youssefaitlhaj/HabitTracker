import { useLayoutEffect, useRef } from 'react';
import { cx } from './cx';
import { fieldClass } from './Field';
import { Icon } from './Icon';
import { POPOVER_PANEL, useInlinePopover } from './popover';

interface TimePickerProps {
  id?: string;
  /** "HH:MM" (24-hour); null shows "No time". */
  value: string | null;
  onChange: (time: string) => void;
  /** Makes the time optional: adds a Clear button. */
  onClear?: () => void;
  /** What a first pick builds on while value is null. */
  fallback?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  /** Extra classes for the field, e.g. a compact width next to a switch. */
  className?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, h) => pad(h));
const FIVE_MINUTES = Array.from({ length: 12 }, (_, i) => pad(i * 5));

/** Minutes in steps of 5, plus the current one when it is in between (e.g. 07:32 from an import). */
export function minuteOptions(current: string): string[] {
  return FIVE_MINUTES.includes(current) ? FIVE_MINUTES : [...FIVE_MINUTES, current].sort();
}

/** Styled time picker in the app's theme (no browser default popup): hour and minute columns. */
export function TimePicker({ id, value, onChange, onClear, fallback = '09:00', disabled, invalid, describedBy, className }: TimePickerProps) {
  const { open, setOpen, root, panel } = useInlinePopover();
  const [hour = '09', minute = '00'] = (value ?? fallback).split(':');

  return (
    <div ref={root} className="flex flex-col gap-1.5">
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-describedby={describedBy}
        onClick={() => setOpen(!open)}
        className={fieldClass(invalid, cx('flex h-12 items-center justify-between gap-2 text-left', open && 'border-whisky', className))}
      >
        {value ? <span className="tabular-nums">{value}</span> : <span className="text-muted">No time</span>}
        <Icon name="clock" className="shrink-0 text-whisky" />
      </button>
      {open && (
        <div ref={panel} role="dialog" aria-label="Choose a time" className={cx(POPOVER_PANEL, 'w-[220px] max-w-full')}>
          <div className="grid grid-cols-2 gap-2">
            <Column label="Hour" options={HOURS} anchor={hour} selected={value ? hour : null} onPick={(h) => onChange(`${h}:${minute}`)} />
            <Column
              label="Minute"
              options={minuteOptions(minute)}
              anchor={minute}
              selected={value ? minute : null}
              onPick={(m) => {
                onChange(`${hour}:${m}`);
                setOpen(false);
              }}
            />
          </div>
          <div className="flex justify-end border-t border-line-soft pt-2">
            {onClear && value ? (
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setOpen(false);
                }}
                className="min-h-9 px-2.5 font-semibold text-muted"
              >
                Clear time
              </button>
            ) : (
              <button type="button" onClick={() => setOpen(false)} className="min-h-9 px-2.5 font-semibold text-whisky">
                Done
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Column({ label, options, anchor, selected, onPick }: { label: string; options: string[]; anchor: string; selected: string | null; onPick: (v: string) => void }) {
  const list = useRef<HTMLDivElement>(null);
  // Start with the chosen (or fallback) value in the middle of its column (scrollTop only: the page itself mustn't move).
  useLayoutEffect(() => {
    const el = list.current?.querySelector<HTMLElement>(`[data-value="${anchor}"]`);
    if (list.current && el) list.current.scrollTop = el.offsetTop - list.current.clientHeight / 2 + el.clientHeight / 2;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-1">
      <span className="text-center text-xs font-semibold text-muted">{label}</span>
      <div ref={list} role="group" aria-label={label} className="relative flex h-[196px] flex-col gap-0.5 overflow-y-auto overscroll-contain [scrollbar-width:none]">
        {options.map((o) => (
          <button
            key={o}
            data-value={o}
            type="button"
            aria-pressed={o === selected}
            onClick={() => onPick(o)}
            className={cx(
              'min-h-9 shrink-0 rounded-[10px] text-[15px] tabular-nums',
              o === selected ? 'bg-whisky font-bold text-on-accent' : 'hover:bg-oat',
            )}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}
