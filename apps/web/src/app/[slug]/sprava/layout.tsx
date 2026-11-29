import type { ReactNode } from 'react';
import { RequireRole } from '@/components/auth/RequireRole';
import { AdminLayout } from '@/components/layout/AdminLayout';

export default function AdminGroupLayout({ children }: { children: ReactNode }) {
  return (
    <RequireRole roles={['OWNER', 'STAFF', 'BAKER']}>
      <AdminLayout>{children}</AdminLayout>
    </RequireRole>
  );
}
