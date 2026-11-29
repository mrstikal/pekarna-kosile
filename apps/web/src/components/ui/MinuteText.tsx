import { formatMinute } from '@bakery/domain';

export function MinuteText({ minute }: { minute: number }) {
  return <span className="tabular-nums">{formatMinute(minute)}</span>;
}
