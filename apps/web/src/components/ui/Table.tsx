import type { HTMLAttributes, ReactNode } from 'react';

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

export function TR({ className = '', children }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={className}>{children}</tr>;
}

export function TH({ className = '', children }: HTMLAttributes<HTMLTableCellElement>) {
  return <th className={cx('px-3 py-2 text-sm font-semibold text-neutral-700', className)}>{children}</th>;
}

export function TD({ className = '', children }: HTMLAttributes<HTMLTableCellElement>) {
  return <td className={cx('px-3 py-2 align-top', className)}>{children}</td>;
}
