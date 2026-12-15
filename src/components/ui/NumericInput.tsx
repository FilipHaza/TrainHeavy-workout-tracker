import { useState } from 'react';
import { formatDecimal, parseDecimalInput, parseIntegerInput } from '../../domain/numbers';

interface NumericInputProps {
  value: number | null;
  onCommit: (next: number | null) => void;
  mode: 'decimal' | 'integer';
  placeholder?: string;
  ariaLabel?: string;
  min?: number;
  max?: number;
  prefix?: string;
  className?: string;
  disabled?: boolean;
}

/**
 * Mobile-optimized numeric input:
 * - Always renders <input type="text" inputMode="decimal" | "numeric" />
 * - Maintains a raw string buffer while focused so Czech decimal comma ("72,")
 *   is never stripped mid-entry.
 * - Normalizes "," -> "." and parses via domain helpers on blur or valid change.
 */
export function NumericInput({
  value,
  onCommit,
  mode,
  placeholder = '0',
  ariaLabel,
  min = 0,
  max,
  prefix,
  className = '',
  disabled = false,
}: NumericInputProps) {
  const [focused, setFocused] = useState(false);
  const [raw, setRaw] = useState<string>('');
  const formattedValue = value !== null ? formatDecimal(value) : '';
  const displayRaw = focused ? raw : formattedValue;

  const parseValue = (text: string): number | null => {
    if (mode === 'integer') {
      return parseIntegerInput(text, { min, max });
    }
    return parseDecimalInput(text, { min, max });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextRaw = e.target.value;
    // Allow digits, optional single comma/dot (for decimal mode)
    const pattern = mode === 'decimal' ? /^[0-9]*[.,]?[0-9]*$/ : /^[0-9]*$/;
    if (!pattern.test(nextRaw)) return;

    setRaw(nextRaw);

    if (nextRaw.trim() === '') {
      onCommit(null);
      return;
    }

    // Wait to commit while trailing separator is being typed, e.g. "72," or "72."
    if (nextRaw.endsWith(',') || nextRaw.endsWith('.')) {
      return;
    }

    const parsed = parseValue(nextRaw);
    if (parsed !== null) {
      onCommit(parsed);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    if (raw.trim() === '') {
      onCommit(null);
      setRaw('');
      return;
    }
    // Strip trailing comma/dot before final parse
    const cleaned = raw.replace(/[.,]+$/, '');
    const parsed = parseValue(cleaned);
    if (parsed !== null) {
      onCommit(parsed);
      setRaw(formatDecimal(parsed));
    } else {
      // Revert to last valid value if invalid (e.g. out of RPE range)
      setRaw(value !== null ? formatDecimal(value) : '');
    }
  };

  return (
    <div className={`relative flex items-center ${className}`}>
      {prefix && (
        <span className="pointer-events-none pl-1.5 text-xs font-semibold text-[#8E8EA0] select-none">
          {prefix}
        </span>
      )}
      <input
        type="text"
        inputMode={mode === 'decimal' ? 'decimal' : 'numeric'}
        enterKeyHint="done"
        aria-label={ariaLabel}
        value={displayRaw}
        placeholder={placeholder}
        disabled={disabled}
        onFocus={(e) => {
          setRaw(formattedValue);
          setFocused(true);
          e.currentTarget.select();
        }}
        onChange={handleChange}
        onBlur={handleBlur}
        className={`h-10 w-full rounded-lg bg-[#1B1B24]/90 text-center text-[16px] font-semibold tabular-nums text-[#F4F4F7] placeholder:text-[#555568] border border-white/[0.06] focus:border-[#3B82F6] focus:bg-[#1B1B24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] transition-colors ${
          prefix ? 'pl-0.5 pr-1' : 'px-1'
        } disabled:opacity-50`}
      />
    </div>
  );
}
