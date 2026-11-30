'use client';

import type { DayInfoDto, ExceptionDto, ExceptionInput } from '@bakery/contracts';
import { formatDateCs } from '@bakery/domain';
import { useState } from 'react';
import { Button, Field, Input, Select, Table, TBody, TD, TH, THead, TR } from '@/components/ui';

interface CalendarTabProps {
  days: DayInfoDto[];
  exceptions: ExceptionDto[];
  saving: boolean;
  error: string | null;
  onAdd: (input: ExceptionInput) => void;
  onRemove: (date: string) => void;
}

function closedLabel(day: DayInfoDto): string {
  if (day.reason === 'EXCEPTION') {
    return `Výjimka – ${day.note ?? ''}`;
  }
  if (day.reason === 'HOLIDAY') {
    return `Svátek – ${day.holidayName ?? ''}`;
  }
  return 'Neděle';
}

export function CalendarTab({ days, exceptions, saving, error, onAdd, onRemove }: CalendarTabProps) {
  const [date, setDate] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [note, setNote] = useState('');
  const closed = days.filter((day) => !day.isOpen);

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-brand-700">Zavřené dny v příštích 60 dnech</h2>
        {closed.length === 0 ? (
          <p className="text-base text-neutral-600">Žádné zavřené dny.</p>
        ) : (
          <ul className="space-y-1 text-base">
            {closed.map((day) => (
              <li key={day.date} className="flex flex-wrap justify-between gap-2 border-b border-brand-100 py-1">
                <span>{formatDateCs(day.date)}</span>
                <span className="text-neutral-700">{closedLabel(day)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-brand-700">Přidat výjimku</h2>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Datum" htmlFor="exception-date">
            <Input
              id="exception-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="w-44"
            />
          </Field>
          <Field label="Stav" htmlFor="exception-state">
            <Select
              id="exception-state"
              value={isOpen ? 'open' : 'closed'}
              onChange={(event) => setIsOpen(event.target.value === 'open')}
              className="w-36"
            >
              <option value="closed">Zavřeno</option>
              <option value="open">Otevřeno</option>
            </Select>
          </Field>
          <Field label="Poznámka" htmlFor="exception-note">
            <Input
              id="exception-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="w-64"
            />
          </Field>
          <Button
            loading={saving}
            onClick={() => {
              if (date === '') {
                return;
              }
              onAdd({ date, isOpen, note });
            }}
          >
            Uložit výjimku
          </Button>
        </div>
        {error ? <p className="text-sm text-bad-600">{error}</p> : null}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-brand-700">Výjimky</h2>
        <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
          <Table>
            <THead>
              <TR>
                <TH>Datum</TH>
                <TH>Stav</TH>
                <TH>Poznámka</TH>
                <TH>Akce</TH>
              </TR>
            </THead>
            <TBody>
              {exceptions.map((exception) => (
                <TR key={exception.id}>
                  <TD>{formatDateCs(exception.date)}</TD>
                  <TD>{exception.isOpen ? 'Otevřeno' : 'Zavřeno'}</TD>
                  <TD>{exception.note}</TD>
                  <TD>
                    <Button variant="secondary" onClick={() => onRemove(exception.date)}>
                      Odebrat
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          {exceptions.length === 0 ? (
            <p className="p-4 text-base text-neutral-600">Žádné výjimky.</p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
