import type { tenantSettings, tenants, users } from '@bakery/db';

export type TenantRow = typeof tenants.$inferSelect;
export type SettingsRow = typeof tenantSettings.$inferSelect;
export type UserRow = typeof users.$inferSelect;

export interface RequestContext {
  tenant: TenantRow;
  settings: SettingsRow;
  user: UserRow | null;
}

export interface RequestWithContext {
  tenant?: TenantRow;
  tenantSettings?: SettingsRow;
  user?: UserRow;
  cookies?: Record<string, string>;
  params?: Record<string, string>;
}
