export type Role = 'OWNER' | 'STAFF' | 'BAKER' | 'CUSTOMER';

export const ADMIN_NAV: { href: string; label: string; roles: Role[] }[] = [
  { href: 'sprava', label: 'Přehled', roles: ['OWNER', 'STAFF', 'BAKER'] },
  { href: 'sprava/vyroba', label: 'Výroba', roles: ['OWNER', 'STAFF', 'BAKER'] },
  { href: 'sprava/sklad', label: 'Sklad', roles: ['OWNER', 'BAKER'] },
  { href: 'sprava/objednavky', label: 'Objednávky', roles: ['OWNER', 'BAKER'] },
  { href: 'sprava/katalog', label: 'Katalog', roles: ['OWNER'] },
  { href: 'sprava/rezervace/nova', label: 'Nová rezervace', roles: ['OWNER', 'STAFF'] },
  { href: 'sprava/vydej', label: 'Výdej', roles: ['OWNER', 'STAFF'] },
  { href: 'sprava/uzaverka', label: 'Uzávěrka dne', roles: ['OWNER', 'STAFF'] },
  { href: 'sprava/rezervace', label: 'Rezervace', roles: ['OWNER', 'STAFF'] },
  { href: 'sprava/stale-objednavky', label: 'Stálé objednávky', roles: ['OWNER', 'STAFF'] },
  { href: 'sprava/zakaznici', label: 'Zákazníci', roles: ['OWNER', 'STAFF'] },
  { href: 'sprava/naklady', label: 'Náklady a ceny', roles: ['OWNER'] },
  { href: 'sprava/emaily', label: 'E-maily', roles: ['OWNER', 'STAFF'] },
  { href: 'sprava/zamestnanci', label: 'Zaměstnanci', roles: ['OWNER'] },
  { href: 'sprava/provoz', label: 'Provoz', roles: ['OWNER'] },
];

export const ROLE_LABELS_CS: Record<Role, string> = {
  OWNER: 'Majitel',
  STAFF: 'Prodavač(ka)',
  BAKER: 'Pekař(ka)',
  CUSTOMER: 'Zákazník',
};
