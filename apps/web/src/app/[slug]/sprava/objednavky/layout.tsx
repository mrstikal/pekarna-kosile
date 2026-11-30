import type { ReactNode } from 'react';
import { RequireRole } from '@/components/auth/RequireRole';

export default function PurchaseOrdersLayout({ children }: { children: ReactNode }) {
  return <RequireRole roles={['OWNER', 'BAKER']}>{children}</RequireRole>;
}
