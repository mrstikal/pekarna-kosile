import { formatDateCs } from '@bakery/domain';

export function DateText({ date }: { date: string }) {
  return <span>{formatDateCs(date)}</span>;
}
