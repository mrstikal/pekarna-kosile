'use client';

import type { DayInfoDto, MetaDto } from '@bakery/contracts';
import { addDays, workdayStart } from '@bakery/domain';
import { useMe } from './queries/auth';
import { useCalendar } from './queries/calendar';
import { useMeta } from './queries/meta';
import { usePublicDays } from './queries/public';

/** Whose working day decides whether "today" is still relevant. The owner always keeps today. */
export type WorkdayAudience = 'STAFF' | 'BAKER' | 'PUBLIC' | 'OWNER';

export interface WorkdayStart {
  today: string;
  /** True after the audience's working day ended or when the bakery is closed today. */
  hideToday: boolean;
  /** Today, or the next open day when today is hidden. */
  defaultDate: string;
}

/** Minute after which today is over for the audience: the closing time for sales staff and customers, the end of today's last shift for bakers. */
export function workdayEndMinute(meta: MetaDto, audience: WorkdayAudience): number | null {
  switch (audience) {
    case 'STAFF':
    case 'PUBLIC':
      return meta.settings.closingMinute;
    case 'BAKER':
      return meta.now.bakerShiftEndMinute;
    default:
      return null;
  }
}

export function workdayStartFor(
  meta: MetaDto,
  audience: WorkdayAudience,
  days: Pick<DayInfoDto, 'date' | 'isOpen'>[],
): WorkdayStart {
  const today = meta.now.date;
  const result = workdayStart({
    today,
    nowMinute: meta.now.minute,
    endMinute: workdayEndMinute(meta, audience),
    days,
  });
  return { today, ...result };
}

function audienceForRole(role: string | undefined): WorkdayAudience {
  return role === 'STAFF' || role === 'BAKER' ? role : 'OWNER';
}

/** Workday start for the logged-in admin user (prodavač(ka), pekař(ka) or owner); null while loading. */
export function useStaffWorkday(): WorkdayStart | null {
  const meta = useMeta();
  const me = useMe();
  const today = meta.data?.now.date ?? '';
  const to = meta.data ? addDays(today, meta.data.settings.horizonDays) : '';
  const calendar = useCalendar(today, to, Boolean(meta.data));
  if (!meta.data || !me.data || !calendar.data) {
    return null;
  }
  return workdayStartFor(meta.data, audienceForRole(me.data.role), calendar.data);
}

/** Workday start for the public catalog (closing time of the shop); null while loading. */
export function usePublicWorkday(): WorkdayStart | null {
  const meta = useMeta();
  const days = usePublicDays();
  if (!meta.data || !days.data) {
    return null;
  }
  return workdayStartFor(meta.data, 'PUBLIC', days.data);
}
