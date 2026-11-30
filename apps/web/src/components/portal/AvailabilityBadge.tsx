import { pluralCs } from '@bakery/domain';
import { Badge } from '@/components/ui';
import { unavailableReasonText } from '@/lib/labels';

export function AvailabilityBadge({
  available,
  reason,
}: {
  available: number;
  reason: string | null;
}) {
  if (available > 5) {
    return <Badge tone="ok">K dispozici</Badge>;
  }
  if (available >= 1) {
    return (
      <Badge tone="warn">
        Posledních {available} {pluralCs(available, 'kus', 'kusy', 'kusů')}
      </Badge>
    );
  }
  if (reason) {
    return <Badge tone="warn">{unavailableReasonText(reason)}</Badge>;
  }
  return <Badge tone="bad">Vyprodáno</Badge>;
}
