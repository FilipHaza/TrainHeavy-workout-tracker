import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useAppUiStore } from '../../stores/useAppUiStore';

export function ToastContainer() {
  const toasts = useAppUiStore((s) => s.toasts);
  const dismissToast = useAppUiStore((s) => s.dismissToast);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-[70] mx-auto flex w-full max-w-lg flex-col gap-2 px-4"
    >
      {toasts.map((t) => {
        const tone = t.tone ?? 'info';
        const icon =
          tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-[#10B981] shrink-0" aria-hidden="true" />
          ) : tone === 'warning' || tone === 'danger' ? (
            <AlertTriangle className="h-4 w-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
          ) : (
            <Info className="h-4 w-4 text-[#3B82F6] shrink-0" aria-hidden="true" />
          );

        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center justify-between gap-2.5 rounded-xl border border-white/[0.1] bg-[#1B1B24] px-3.5 py-2.5 text-xs font-medium text-[#F4F4F7] shadow-lg"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {icon}
              <span className="truncate">{t.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="rounded-md text-[#8E8EA0] hover:text-[#F4F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] cursor-pointer"
              aria-label="Dismiss"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
