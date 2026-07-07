import type { ReactNode } from 'react';

interface Props { children: ReactNode; className?: string }

export function AdminTableShell({ children, className }: Props) {
  return (
    <div className={`rounded-lg border bg-card overflow-x-auto admin-page-in ${className ?? ''}`}>
      {children}
    </div>
  );
}
