import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.1] bg-[#121217]/60 px-6 py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1B1B24] text-[#8E8EA0]">
        {icon}
      </div>
      <h3 className="text-sm font-bold text-[#F4F4F7]">{title}</h3>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#8E8EA0]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
