'use client';

import type { SlotsInput, WaveDto, WaveInput, SlotDto } from '@bakery/contracts';
import { useState } from 'react';
import { Button, Input, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { minuteFromInput, timeInputValue } from './times';

interface WaveRow {
  id: string;
  name: string;
  start: string;
  oven: string;
  ready: string;
}

interface SlotRow {
  id: string;
  from: string;
  to: string;
}

interface WavesSlotsTabProps {
  waves: WaveDto[];
  slots: SlotDto[];
  savingWave: boolean;
  savingSlots: boolean;
  error: string | null;
  onSaveWave: (id: string, input: WaveInput) => void;
  onSaveSlots: (input: SlotsInput) => void;
}

export function WavesSlotsTab({
  waves,
  slots,
  savingWave,
  savingSlots,
  error,
  onSaveWave,
  onSaveSlots,
}: WavesSlotsTabProps) {
  const [waveRows, setWaveRows] = useState<WaveRow[]>(
    waves.map((wave) => ({
      id: wave.id,
      name: wave.name,
      start: timeInputValue(wave.startMinute),
      oven: timeInputValue(wave.ovenStartMinute),
      ready: timeInputValue(wave.readyMinute),
    })),
  );
  const [slotRows, setSlotRows] = useState<SlotRow[]>(
    slots.map((slot) => ({
      id: slot.id,
      from: timeInputValue(slot.startMinute),
      to: timeInputValue(slot.endMinute),
    })),
  );

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-brand-700">Vlny pečení</h2>
        <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
          <Table>
            <THead>
              <TR>
                <TH>Název</TH>
                <TH>Začátek přípravy těsta</TH>
                <TH>Start pece</TH>
                <TH>Hotovo</TH>
                <TH>Akce</TH>
              </TR>
            </THead>
            <TBody>
              {waveRows.map((row, index) => (
                <TR key={row.id}>
                  <TD>
                    <Input
                      aria-label="Název"
                      value={row.name}
                      onChange={(event) =>
                        setWaveRows((current) =>
                          current.map((item, i) =>
                            i === index ? { ...item, name: event.target.value } : item,
                          ),
                        )
                      }
                      className="w-44"
                    />
                  </TD>
                  <TD>
                    <input
                      aria-label="Začátek přípravy těsta"
                      type="time"
                      value={row.start}
                      onChange={(event) =>
                        setWaveRows((current) =>
                          current.map((item, i) =>
                            i === index ? { ...item, start: event.target.value } : item,
                          ),
                        )
                      }
                      className="min-h-11 rounded-md border border-neutral-300 bg-white px-2 text-base"
                    />
                  </TD>
                  <TD>
                    <input
                      aria-label="Start pece"
                      type="time"
                      value={row.oven}
                      onChange={(event) =>
                        setWaveRows((current) =>
                          current.map((item, i) =>
                            i === index ? { ...item, oven: event.target.value } : item,
                          ),
                        )
                      }
                      className="min-h-11 rounded-md border border-neutral-300 bg-white px-2 text-base"
                    />
                  </TD>
                  <TD>
                    <input
                      aria-label="Hotovo"
                      type="time"
                      value={row.ready}
                      onChange={(event) =>
                        setWaveRows((current) =>
                          current.map((item, i) =>
                            i === index ? { ...item, ready: event.target.value } : item,
                          ),
                        )
                      }
                      className="min-h-11 rounded-md border border-neutral-300 bg-white px-2 text-base"
                    />
                  </TD>
                  <TD>
                    <Button
                      variant="secondary"
                      loading={savingWave}
                      onClick={() =>
                        onSaveWave(row.id, {
                          name: row.name,
                          startMinute: minuteFromInput(row.start),
                          ovenStartMinute: minuteFromInput(row.oven),
                          readyMinute: minuteFromInput(row.ready),
                        })
                      }
                    >
                      Uložit
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-brand-700">Výdejní okna</h2>
        <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
          <Table>
            <THead>
              <TR>
                <TH>Od</TH>
                <TH>Do</TH>
              </TR>
            </THead>
            <TBody>
              {slotRows.map((row, index) => (
                <TR key={row.id}>
                  <TD>
                    <input
                      aria-label="Od"
                      type="time"
                      value={row.from}
                      onChange={(event) =>
                        setSlotRows((current) =>
                          current.map((item, i) =>
                            i === index ? { ...item, from: event.target.value } : item,
                          ),
                        )
                      }
                      className="min-h-11 rounded-md border border-neutral-300 bg-white px-2 text-base"
                    />
                  </TD>
                  <TD>
                    <input
                      aria-label="Do"
                      type="time"
                      value={row.to}
                      onChange={(event) =>
                        setSlotRows((current) =>
                          current.map((item, i) =>
                            i === index ? { ...item, to: event.target.value } : item,
                          ),
                        )
                      }
                      className="min-h-11 rounded-md border border-neutral-300 bg-white px-2 text-base"
                    />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
        <Button
          loading={savingSlots}
          onClick={() =>
            onSaveSlots({
              slots: slotRows.map((row) => ({
                id: row.id,
                startMinute: minuteFromInput(row.from),
                endMinute: minuteFromInput(row.to),
              })),
            })
          }
        >
          Uložit okna
        </Button>
      </section>

      {error ? <p className="text-sm text-bad-600">{error}</p> : null}
    </div>
  );
}
