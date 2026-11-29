import { formatCzk } from '@bakery/domain';

export function MoneyText({ halers }: { halers: number }) {
  return <span className="tabular-nums">{formatCzk(halers)}</span>;
}
