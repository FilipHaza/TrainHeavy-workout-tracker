import { useEffect, useId } from 'react';
import { Button } from './Button';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  extraActionLabel?: string;
  onExtraAction?: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  extraActionLabel,
  onExtraAction,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 px-4 backdrop-blur-xs overscroll-contain"
      onClick={onCancel}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-white/[0.1] bg-[#121217] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="text-base font-bold text-[#F4F4F7]">
          {title}
        </h2>
        <p id={descId} className="mt-2 text-sm leading-relaxed text-[#8E8EA0]">
          {description}
        </p>
        {extraActionLabel && onExtraAction ? (
          <div className="mt-5 flex flex-col gap-2">
            <Button variant="primary" size="sm" className="w-full" onClick={onConfirm}>
              {confirmLabel}
            </Button>
            <Button variant="danger" size="sm" className="w-full" onClick={onExtraAction}>
              {extraActionLabel}
            </Button>
            <Button variant="secondary" size="sm" className="w-full" onClick={onCancel}>
              {cancelLabel}
            </Button>
          </div>
        ) : (
          <div className="mt-5 flex items-center justify-end gap-2.5">
            <Button variant="secondary" size="sm" onClick={onCancel}>
              {cancelLabel}
            </Button>
            <Button variant={variant === 'danger' ? 'danger' : 'primary'} size="sm" onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
