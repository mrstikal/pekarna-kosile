'use client';

import type { ShiftDto } from '@bakery/contracts';
import { useState } from 'react';
import { Button, Select, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { WEEKDAY_LABELS, minuteFromInput, timeInputValue } from './times';

interface ShiftRow {
  weekday: number;
  from: string;
  to: string;
  bakers: string;
}

interface ShiftsTabProps {
  shifts: ShiftDto[];
  saving: boolean;
  error: string | null;
  onSave: (shifts: { weekday: number; startMinute: number; endMinute: number; bakers: number }[]) => void;
}

function toRow(shift: ShiftDto): ShiftRow {
  return {
    weekday: shift.weekday,
    from: timeInputValue(shift.startMinute),
    to: timeInputValue(shift.endMinute),
    bakers: String(shift.bakers),
  };
}

export function ShiftsTab({ shifts, saving, error, onSave }: ShiftsTabProps) {
  const [rows, setRows] = useState<ShiftRow[]>(shifts.map(toRow));

  const update = (index: number, next: ShiftRow) =>
    setRows((current) => current.map((row, i) => (i === index ? next : row)));

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold text-brand-700">Směny pekařů</h2>
      <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
        <Table>
          <THead>
            <TR>
              <TH>Den</TH>
              <TH>Od</TH>
              <TH>Do</TH>
              <TH>Počet pekařů</TH>
              <TH>Akce</TH>
            </TR>
          </THead>
          <TBody>
            {rows.map((row, index) => (
              <TR key={index}>
                <TD>
                  <Select
                    aria-label="Den"
                    value={String(row.weekday)}
                    onChange={(event) =>
                      update(index, { ...row, weekday: Number(event.target.value) })
                    }
                    className="w-28"
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((weekday) => (
                      <option key={weekday} value={String(weekday)}>
                        {WEEKDAY_LABELS[weekday]}
                      </option>
                    ))}
                  </Select>
                </TD>
                <TD>
                  <input
                    aria-label="Od"
                    type="time"
                    value={row.from}
                    onChange={(event) => update(index, { ...row, from: event.target.value })}
                    className="min-h-11 rounded-md border border-neutral-300 bg-white px-2 text-base"
                  />
                </TD>
                <TD>
                  <input
                    aria-label="Do"
                    type="time"
                    value={row.to}
                    onChange={(event) => update(index, { ...row, to: event.target.value })}
                    className="min-h-11 rounded-md border border-neutral-300 bg-white px-2 text-base"
                  />
                </TD>
                <TD>
                  <input
                    aria-label="Počet pekařů"
                    type="number"
                    min={1}
                    max={10}
                    value={row.bakers}
                    onChange={(event) => update(index, { ...row, bakers: event.target.value })}
                    className="min-h-11 w-24 rounded-md border border-neutral-300 bg-white px-2 text-base"
                  />
                </TD>
                <TD>
                  <Button
                    variant="ghost"
                    onClick={() => setRows((current) => current.filter((_row, i) => i !== index))}
                  >
                    Odebrat
                  </Button>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() =>
            setRows((current) => [...current, { weekday: 1, from: '06:00', to: '14:00', bakers: '1' }])
          }
        >
          Přidat směnu
        </Button>
        <Button
          loading={saving}
          onClick={() =>
            onSave(
              rows.map((row) => ({
                weekday: row.weekday,
                startMinute: minuteFromInput(row.from),
                endMinute: minuteFromInput(row.to),
                bakers: Number(row.bakers) || 1,
              })),
            )
          }
        >
          Uložit směny
        </Button>
      </div>
      {error ? <p className="text-sm text-bad-600">{error}</p> : null}
    </div>
  );
}
