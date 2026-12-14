import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icons';

/** Tấm trượt từ dưới lên (điện thoại) / hộp giữa màn hình (máy tính). Esc hoặc bấm nền để đóng. */
export function Sheet({ title, kicker, aside, onClose, children }: {
  title: string;
  /** dòng nhỏ phía trên tiêu đề */
  kicker?: string;
  aside?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    (box.current?.querySelector<HTMLElement>('[data-autofocus]') ?? box.current)?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (back?.isConnected) back.focus();
    };
  }, []);

  return createPortal(
    <div
      className="sheet-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeRef.current();
      }}
    >
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={id} ref={box} tabIndex={-1}>
        <div className="sheet-grip" aria-hidden="true" />
        <div className="sheet-head">
          <div className="sheet-title">
            {kicker && <span className="small muted">{kicker}</span>}
            <h2 id={id} className="h2">
              {title}
            </h2>
          </div>
          {aside}
          <button type="button" className="icon-btn light" aria-label="Đóng" onClick={() => closeRef.current()}>
            <Icon name="close" size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
