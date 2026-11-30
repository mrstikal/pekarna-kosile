import type { ReactNode } from 'react';
import { RequireRole } from '@/components/auth/RequireRole';

export default function PickupLayout({ children }: { children: ReactNode }) {
  return <RequireRole roles={['OWNER', 'STAFF']}>{children}</RequireRole>;
}
