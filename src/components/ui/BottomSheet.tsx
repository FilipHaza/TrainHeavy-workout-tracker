import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerRight?: ReactNode;
  children: ReactNode;
  maxHeightClass?: string;
  /** Set true when children manage their own internal scroll container (e.g. ExercisePickerSheet). */
  disableBodyScroll?: boolean;
}

const DISMISS_DISTANCE_PX = 90;
const DISMISS_VELOCITY_PX_MS = 0.45;

function findNearestScrollable(target: EventTarget | null, boundary: HTMLElement | null): HTMLElement | null {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== boundary) {
    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  headerRight,
  children,
  maxHeightClass = 'max-h-[88dvh]',
  disableBodyScroll = false,
}: BottomSheetProps) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Drag offset is applied straight to the DOM so swiping never re-renders the sheet content.
  const applyDrag = (y: number) => {
    if (sheetRef.current) {
      sheetRef.current.style.transform = y > 0 ? `translateY(${y}px)` : '';
    }
    if (backdropRef.current) {
      const opacity = Math.max(0.25, 0.75 * (1 - y / 380));
      backdropRef.current.style.backgroundColor = `rgba(0, 0, 0, ${opacity})`;
    }
  };

  const gestureRef = useRef<{
    active: boolean;
    fromHandle: boolean;
    startY: number;
    startTime: number;
    lastY: number;
    dragging: boolean;
    scrollableEl: HTMLElement | null;
  }>({
    active: false,
    fromHandle: false,
    startY: 0,
    startTime: 0,
    lastY: 0,
    dragging: false,
    scrollableEl: null,
  });

  useEffect(() => {
    if (!open) {
      setIsDragging(false);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const beginTouch = (clientY: number, target: EventTarget | null, fromHandle: boolean) => {
    const scrollableEl = fromHandle ? null : findNearestScrollable(target, sheetRef.current);
    gestureRef.current = {
      active: true,
      fromHandle,
      startY: clientY,
      startTime: performance.now(),
      lastY: clientY,
      dragging: fromHandle,
      scrollableEl,
    };
    if (fromHandle) {
      setIsDragging(true);
    }
  };

  const moveTouch = (clientY: number, preventDefault: () => void) => {
    const g = gestureRef.current;
    if (!g.active) return;

    const deltaY = clientY - g.startY;
    g.lastY = clientY;

    if (!g.dragging) {
      // Only hijack downward gesture from body if the inner scroll container is at the very top
      const atTop = !g.scrollableEl || g.scrollableEl.scrollTop <= 0;
      if (deltaY > 8 && atTop) {
        g.dragging = true;
        g.startY = clientY;
        g.startTime = performance.now();
        setIsDragging(true);
      } else if (deltaY < -6) {
        // User is scrolling upward into content; abort dismiss gesture
        g.active = false;
        return;
      } else {
        return;
      }
    }

    const effectiveDelta = Math.max(0, clientY - g.startY);
    if (effectiveDelta > 0) {
      preventDefault();
    }
    applyDrag(effectiveDelta);
  };

  const endTouch = () => {
    const g = gestureRef.current;
    if (!g.active) return;
    g.active = false;

    const wasDragging = g.dragging;
    const deltaY = Math.max(0, g.lastY - g.startY);
    const elapsedMs = Math.max(1, performance.now() - g.startTime);
    const velocity = deltaY / elapsedMs;

    setIsDragging(false);

    if (
      wasDragging &&
      (deltaY >= DISMISS_DISTANCE_PX || (velocity >= DISMISS_VELOCITY_PX_MS && deltaY >= 35))
    ) {
      applyDrag(0);
      onClose();
      return;
    }

    applyDrag(0);
  };

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-end justify-center backdrop-blur-xs"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.75)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      aria-label={title ? undefined : 'Dialog'}
    >
      <div
        ref={sheetRef}
        className={`w-full max-w-lg rounded-t-2xl border-t border-white/[0.1] bg-[#121217] flex flex-col ${maxHeightClass} pb-safe shadow-2xl ${
          isDragging ? '' : 'transition-transform duration-200 ease-out motion-reduce:transition-none'
        }`}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => {
          if (e.touches.length !== 1) return;
          const target = e.target as HTMLElement | null;
          // Ignore if already started by the dedicated handle/header area
          if (gestureRef.current.active) return;
          if (target?.closest('input, textarea, select')) return;
          beginTouch(e.touches[0].clientY, e.target, false);
        }}
        onTouchMove={(e) => {
          if (e.touches.length !== 1) return;
          moveTouch(e.touches[0].clientY, () => {
            if (e.cancelable) e.preventDefault();
          });
        }}
        onTouchEnd={endTouch}
        onTouchCancel={endTouch}
      >
        {/* Dedicated swipe-to-dismiss handle + header bar */}
        <div
          className="shrink-0 touch-none select-none"
          onTouchStart={(e) => {
            if (e.touches.length !== 1) return;
            const target = e.target as HTMLElement | null;
            if (target?.closest('button, a')) return;
            beginTouch(e.touches[0].clientY, e.target, true);
          }}
          onPointerDown={(e) => {
            if (e.pointerType === 'touch') return; // Handled by touch listeners above
            const target = e.target as HTMLElement | null;
            if (target?.closest('button, a')) return;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            beginTouch(e.clientY, e.target, true);
          }}
          onPointerMove={(e) => {
            if (e.pointerType === 'touch' || !gestureRef.current.active) return;
            moveTouch(e.clientY, () => {
              e.preventDefault();
            });
          }}
          onPointerUp={(e) => {
            if (e.pointerType === 'touch') return;
            endTouch();
          }}
          onPointerCancel={(e) => {
            if (e.pointerType === 'touch') return;
            endTouch();
          }}
        >
          <div className="flex justify-center pt-3 pb-1.5 cursor-grab active:cursor-grabbing">
            <div className="h-1.5 w-11 rounded-full bg-white/25" />
          </div>

          {(title || headerRight) && (
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-2.5">
              <div className="min-w-0">
                {title && (
                  <h2 id={titleId} className="truncate text-base font-bold text-[#F4F4F7]">
                    {title}
                  </h2>
                )}
                {subtitle && <p className="truncate text-xs text-[#8E8EA0]">{subtitle}</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {headerRight}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-[#8E8EA0] hover:bg-white/[0.12] hover:text-[#F4F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>

        <div
          className={
            disableBodyScroll
              ? 'flex min-h-0 flex-1 flex-col px-4 py-3'
              : 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4'
          }
        >
          {children}
        </div>
      </div>
    </div>
  );
}
