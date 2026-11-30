import type { HTMLAttributes, KeyboardEvent, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';

function cx(className: string, extra = '') {
  return `${className} ${extra}`;
}

export function Table({ className = '', children }: { className?: string; children: ReactNode }) {
  return <table className={cx('w-full border-collapse text-left text-base', className)}>{children}</table>;
}

export function THead({ children }: { children: ReactNode }) {
  return <thead className="border-b border-brand-100 bg-brand-50">{children}</thead>;
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-brand-100">{children}</tbody>;
}

export interface TRProps extends HTMLAttributes<HTMLTableRowElement> {
  /** Makes the whole row clickable and keyboard accessible (Enter or Space), e.g. to open a detail. */
  onActivate?: () => void;
}

export function TR({ className = '', children, onActivate, onClick, onKeyDown, ...rest }: TRProps) {
  if (!onActivate) {
    return (
      <tr className={className} onClick={onClick} onKeyDown={onKeyDown} {...rest}>
        {children}
      </tr>
    );
  }
  const handleKeyDown = (event: KeyboardEvent<HTMLTableRowElement>) => {
    onKeyDown?.(event);
    if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      onActivate();
    }
  };
  return (
    <tr
      tabIndex={0}
      className={cx(
        'cursor-pointer hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500',
        className,
      )}
      onClick={(event) => {
        onClick?.(event);
        onActivate();
      }}
      onKeyDown={handleKeyDown}
      {...rest}
    >
      {children}
    </tr>
  );
}

export function TH({ className = '', children, ...rest }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th className={cx('px-3 py-2 text-sm font-semibold text-neutral-700', className)} {...rest}>
      {children}
    </th>
  );
}

export function TD({ className = '', children, ...rest }: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td className={cx('px-3 py-2 align-top', className)} {...rest}>
      {children}
    </td>
  );
}
