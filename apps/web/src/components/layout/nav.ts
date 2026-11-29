export type Role = 'OWNER' | 'STAFF' | 'BAKER' | 'CUSTOMER';

export const ADMIN_NAV: { href: string; label: string; roles: Role[] }[] = [
  { href: 'sprava', label: 'Přehled', roles: ['OWNER', 'STAFF', 'BAKER'] },
];

export const ROLE_LABELS_CS: Record<Role, string> = {
  OWNER: 'Majitel',
  STAFF: 'Prodavačka',
  BAKER: 'Pekař',
  CUSTOMER: 'Zákazník',
};
