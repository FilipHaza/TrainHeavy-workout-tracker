import type { ReactNode } from 'react';

interface BadgeProps {
  tone?: 'neutral' | 'blue' | 'emerald' | 'amber' | 'cyan' | 'danger';
  children: ReactNode;
  className?: string;
}

const TONES: Record<NonNullable<BadgeProps['tone']>, string> = {
  neutral: 'bg-white/[0.07] text-[#C4C4D0] border-white/[0.06]',
  blue: 'bg-[#3B82F6]/15 text-[#60A5FA] border-[#3B82F6]/25',
  emerald: 'bg-[#10B981]/15 text-[#34D399] border-[#10B981]/25',
  amber: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/25',
  cyan: 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/25',
  danger: 'bg-[#EF4444]/15 text-[#F87171] border-[#EF4444]/25',
};

export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
