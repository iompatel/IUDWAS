import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface AppleModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl';
  actions?: React.ReactNode;
}

/**
 * Reference-counted body scroll lock so nested modals behave correctly:
 * opening modal B while A is open keeps the page locked; closing B must NOT
 * unlock it while A is still on screen.
 */
let scrollLockCount = 0;

const lockBodyScroll = () => {
  scrollLockCount += 1;
  if (scrollLockCount === 1) {
    document.body.style.overflow = 'hidden';
  }
};

const unlockBodyScroll = () => {
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) {
    document.body.style.overflow = '';
  }
};

/**
 * Global window stack. Every open modal registers itself; Escape closes ONLY
 * the topmost window, and each window sits at a higher z-index than the one
 * beneath it — so approval/confirm dialogs that open on top of detail dialogs
 * stack cleanly instead of fighting over the same layer.
 */
const modalStack: string[] = [];

const AppleModal: React.FC<AppleModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'lg',
  actions,
}) => {
  const titleId = useRef(`apple-modal-title-${Math.random().toString(36).slice(2, 10)}`).current;
  const dialogRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  const [stackLevel, setStackLevel] = useState(0);

  // Focus management: move focus into the dialog on open, restore it on close
  useEffect(() => {
    if (!isOpen) return;
    previouslyFocused.current = document.activeElement as HTMLElement | null;

    // Wait a tick so the panel is mounted in the DOM
    const raf = requestAnimationFrame(() => {
      const focusable = dialogRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      (focusable ?? dialogRef.current)?.focus();
    });

    return () => {
      cancelAnimationFrame(raf);
      previouslyFocused.current?.focus?.();
    };
  }, [isOpen]);

  // Stack position: register while open, drops this window to the top of the
  // overlay order (z 60, 70…) so stacked windows always render above earlier ones.
  useEffect(() => {
    if (!isOpen) return;
    if (!modalStack.includes(titleId)) modalStack.push(titleId);
    setStackLevel(modalStack.indexOf(titleId));
    return () => {
      const idx = modalStack.indexOf(titleId);
      if (idx >= 0) modalStack.splice(idx, 1);
    };
  }, [isOpen, titleId]);

  // Escape closes ONLY the topmost window + Tab focus trap
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const topmost = modalStack[modalStack.length - 1];
        if (topmost !== titleId) return; // a window opened above us stays focused
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        } else if (!dialogRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown, false);
    return () => document.removeEventListener('keydown', handleKeyDown, false);
  }, [isOpen, onClose, titleId]);

  useEffect(() => {
    if (!isOpen) return;
    lockBodyScroll();
    return () => unlockBodyScroll();
  }, [isOpen]);

  if (!isOpen) return null;

  // Responsive width ladder: each tier starts smaller on phones/laptops and
  // grows to use the available window width on large screens, so dialogs with
  // dense content (document details, version history, forms) never look
  // postage-stamped on a desktop monitor.
  const maxWidthClasses = {
    sm: 'w-full sm:max-w-sm',
    md: 'w-full sm:max-w-md',
    lg: 'w-full sm:max-w-lg md:max-w-2xl',
    xl: 'w-full sm:max-w-xl md:max-w-3xl',
    '2xl': 'w-full sm:max-w-2xl md:max-w-3xl lg:max-w-4xl',
    '3xl': 'w-full sm:max-w-2xl md:max-w-3xl lg:max-w-5xl',
    '4xl': 'w-full sm:max-w-3xl md:max-w-4xl lg:max-w-6xl',
    '5xl': 'w-full sm:max-w-3xl md:max-w-5xl lg:max-w-6xl',
  }[maxWidth];

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      style={{ zIndex: 50 + stackLevel * 10 }}
    >
      {/* Dimming & Frosted Backdrop */}
      <div
        className="fixed inset-0 bg-black/35 dark:bg-black/65 backdrop-blur-xl transition-opacity animate-apple-fade-in"
        aria-hidden="true"
        onClick={onClose}
      />

      {/* Floating sheet. Rendered through a portal so it is never trapped in a
          parent transform/stacking context. */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative w-full ${maxWidthClasses} material-panel rounded-[26px] overflow-hidden flex flex-col animate-apple-modal max-h-[90vh] my-auto outline-none`}
      >
        {/* iOS sheet grabber */}
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-[color:var(--label-quaternary)] opacity-60 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-[color:var(--separator)] px-6 pb-4 pt-5">
          <div className="min-w-0 pr-3">
            <h3 id={titleId} className="truncate text-title3 text-[color:var(--label-primary)]">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-1 truncate text-[12px] leading-relaxed text-[color:var(--label-secondary)]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="apple-press flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[color:var(--fill)] text-[color:var(--label-secondary)] transition-colors hover:bg-[color:var(--fill-strong)] hover:text-[color:var(--label-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="space-y-4 overflow-y-auto p-6">{children}</div>

        {/* Footer actions */}
        {actions && (
          <div className="flex items-center justify-end gap-2 border-t border-[color:var(--separator)] bg-[color:var(--fill)] px-6 py-4">
            {actions}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export { AppleModal };
