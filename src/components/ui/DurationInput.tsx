import { useRef, useState } from 'react';
import { parseMinutesSeconds, splitMinutesSeconds } from '../../domain/numbers';

interface DurationInputProps {
  value: number | null;
  onCommit: (nextSec: number | null) => void;
  placeholderSec?: number | null;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
}

export function DurationInput({
  value,
  onCommit,
  placeholderSec = null,
  ariaLabel = 'Duration',
  className = '',
  disabled = false,
}: DurationInputProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const secsInputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const [minRaw, setMinRaw] = useState<string>('');
  const [secRaw, setSecRaw] = useState<string>('');

  const propParts = splitMinutesSeconds(value);
  const formattedMin = propParts ? String(propParts.mins).padStart(2, '0') : '';
  const formattedSec = propParts ? String(propParts.secs).padStart(2, '0') : '';
  const displayMin = focused ? minRaw : formattedMin;
  const displaySec = focused ? secRaw : formattedSec;

  const phParts = splitMinutesSeconds(placeholderSec);
  const minPlaceholder = phParts ? String(phParts.mins).padStart(2, '0') : '00';
  const secPlaceholder = phParts ? String(phParts.secs).padStart(2, '0') : '00';

  const handleMinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextMin = e.target.value;
    if (!/^\d{0,3}$/.test(nextMin)) return;
    setMinRaw(nextMin);
    const parsed = parseMinutesSeconds(nextMin, secRaw);
    onCommit(parsed);
    if (nextMin.length === 2 && secsInputRef.current) {
      secsInputRef.current.focus();
      secsInputRef.current.select();
    }
  };

  const handleSecChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextSec = e.target.value;
    if (!/^\d{0,3}$/.test(nextSec)) return;
    setSecRaw(nextSec);
    const parsed = parseMinutesSeconds(minRaw, nextSec);
    onCommit(parsed);
  };

  const handleContainerFocus = () => {
    if (!focused) {
      setMinRaw(formattedMin);
      setSecRaw(formattedSec);
      setFocused(true);
    }
  };

  const handleContainerBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (wrapperRef.current?.contains(e.relatedTarget as Node | null)) {
      return;
    }
    setFocused(false);
    const total = parseMinutesSeconds(minRaw, secRaw);
    if (total === null) {
      onCommit(null);
      setMinRaw('');
      setSecRaw('');
      return;
    }
    onCommit(total);
    const normalized = splitMinutesSeconds(total)!;
    setMinRaw(String(normalized.mins).padStart(2, '0'));
    setSecRaw(String(normalized.secs).padStart(2, '0'));
  };

  return (
    <div
      ref={wrapperRef}
      onFocus={handleContainerFocus}
      onBlur={handleContainerBlur}
      className={`flex h-10 items-center justify-center rounded-lg border border-white/[0.06] bg-[#1B1B24]/90 px-0.5 tabular-nums transition-colors focus-within:border-[#3B82F6] focus-within:bg-[#1B1B24] focus-within:ring-2 focus-within:ring-[#3B82F6] ${
        disabled ? 'opacity-50' : ''
      } ${className}`}
    >
      <input
        type="text"
        inputMode="numeric"
        enterKeyHint="next"
        aria-label={`${ariaLabel} minutes`}
        value={displayMin}
        placeholder={minPlaceholder}
        disabled={disabled}
        onFocus={(e) => e.currentTarget.select()}
        onChange={handleMinChange}
        className="w-[30px] bg-transparent text-right text-[16px] font-semibold text-[#F4F4F7] placeholder:text-[#555568] focus:outline-none"
      />
      <span className="px-0.5 text-xs font-bold text-[#8E8EA0] select-none">:</span>
      <input
        ref={secsInputRef}
        type="text"
        inputMode="numeric"
        enterKeyHint="done"
        aria-label={`${ariaLabel} seconds`}
        value={displaySec}
        placeholder={secPlaceholder}
        disabled={disabled}
        onFocus={(e) => e.currentTarget.select()}
        onChange={handleSecChange}
        className="w-[30px] bg-transparent text-left text-[16px] font-semibold text-[#F4F4F7] placeholder:text-[#555568] focus:outline-none"
      />
    </div>
  );
}
