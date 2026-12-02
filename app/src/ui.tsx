import { useEffect, useRef, type ReactNode } from 'react';
import { CaretLeft, CaretRight, type Icon as PhIcon } from '@phosphor-icons/react';

export function IconSquare({ icon: I, color, size = 32 }: { icon: PhIcon; color: string; size?: number }) {
  return (
    <span className="isq" style={{ width: size, height: size, borderRadius: Math.round(size * 0.24), background: color }} aria-hidden="true">
      <I size={Math.round(size * 0.6)} weight="fill" />
    </span>
  );
}

export function Chevron() {
  return <CaretRight className="chev" size={14} weight="bold" aria-hidden="true" />;
}

export function NavBar({ back, left, title, right }: { back?: { label: string; onClick: () => void }; left?: ReactNode; title?: string; right?: ReactNode }) {
  return (
    <div className="navbar">
      {left ? (
        <div style={{ display: 'flex', alignItems: 'center', minWidth: 76 }}>{left}</div>
      ) : back ? (
        <button className="nav-btn" onClick={back.onClick} style={{ justifyContent: 'flex-start', paddingLeft: 0 }}>
          <CaretLeft size={22} weight="bold" aria-hidden="true" />
          {back.label}
        </button>
      ) : (
        <span />
      )}
      {title ? <span className="nav-title">{title}</span> : <span className="spacer" />}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', minWidth: left ? 76 : undefined }}>{right}</div>
    </div>
  );
}

export function Section({ title, right, footer, children }: { title?: ReactNode; right?: ReactNode; footer?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      {title !== undefined && (
        <h2 className="section-title">
          <span>{title}</span>
          {right}
        </h2>
      )}
      <div className="list">{children}</div>
      {footer && <div className="section-foot">{footer}</div>}
    </section>
  );
}

interface RowProps {
  icon?: PhIcon;
  color?: string;
  iconSize?: number;
  title: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  amount?: ReactNode;
  amountClass?: string;
  chevron?: boolean;
  onClick?: () => void;
  right?: ReactNode;
  className?: string;
  label?: string;
}

export function Row({ icon, color, iconSize = 32, title, sub, value, amount, amountClass, chevron, onClick, right, className, label }: RowProps) {
  const inner = (
    <>
      {icon && <IconSquare icon={icon} color={color || '#8E8E93'} size={iconSize} />}
      <span className="row-body">
        <span className="row-text">
          <span className="row-title">{title}</span>
          {sub && <span className="row-sub">{sub}</span>}
        </span>
        {value !== undefined && <span className="row-value">{value}</span>}
        {amount !== undefined && <span className={'row-amount ' + (amountClass || '')}>{amount}</span>}
        {right}
        {chevron && <Chevron />}
      </span>
    </>
  );
  if (onClick) {
    return (
      <button type="button" className={'row ' + (className || '')} onClick={onClick} aria-label={label}>
        {inner}
      </button>
    );
  }
  return <div className={'row ' + (className || '')}>{inner}</div>;
}

export function ToggleRow({ id, icon, color, title, sub, checked, onChange }: {
  id: string; icon?: PhIcon; color?: string; title: string; sub?: string; checked: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <div className="row">
      {icon && <IconSquare icon={icon} color={color || '#8E8E93'} />}
      <span className="row-body">
        <label htmlFor={id} className="row-text">
          <span className="row-title">{title}</span>
          {sub && <span className="row-sub">{sub}</span>}
        </label>
        <input id={id} type="checkbox" className="sw" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      </span>
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string;
}) {
  return (
    <div className="seg" role="tablist" aria-label={label} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button key={o.id} type="button" role="tab" aria-selected={o.id === value} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="chips">
      {options.map((o) => (
        <button key={o.id} type="button" className="chip" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Sheet({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const viewport = window.visualViewport;
    const element = ref.current;
    const fitViewport = () => {
      const covered = viewport ? window.innerHeight - viewport.height - viewport.offsetTop : 0;
      element?.style.setProperty('--keyboard-inset', Math.max(0, Math.round(covered)) + 'px');
    };
    viewport?.addEventListener('resize', fitViewport);
    viewport?.addEventListener('scroll', fitViewport);
    fitViewport();
    element?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      viewport?.removeEventListener('resize', fitViewport);
      viewport?.removeEventListener('scroll', fitViewport);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} ref={ref} tabIndex={-1}>
        <div className="sheet-inner">
          <div className="grabber" aria-hidden="true" />
          {children}
        </div>
      </div>
    </>
  );
}

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className="bar" role="presentation">
      <div style={{ width: pct + '%', background: color }} />
    </div>
  );
}
