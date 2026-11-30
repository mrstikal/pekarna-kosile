'use client';

import type { BakeProgramDto, BakeProgramInput, ResourceDto, ResourceInput } from '@bakery/contracts';
import { useState } from 'react';
import { Button, Input, Select, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { percentFromPermille, permilleFromPercent } from './times';

const RESOURCE_KINDS = ['MIXER', 'OVEN', 'FRYER', 'LABOR'];
const KIND_LABELS: Record<string, string> = {
  MIXER: 'Hnětač',
  OVEN: 'Pec',
  FRYER: 'Fritéza',
  LABOR: 'Práce',
};

interface ResourceRow {
  id: string;
  name: string;
  capacityUnits: string;
  cycleMinutes: string;
  efficiency: string;
}

interface ProgramRow {
  id: string;
  name: string;
  resourceId: string;
  cycleMinutes: string;
}

interface MachinesTabProps {
  resources: ResourceDto[];
  programs: BakeProgramDto[];
  savingResource: boolean;
  savingProgram: boolean;
  error: string | null;
  onSaveResource: (id: string, input: ResourceInput) => void;
  onSaveProgram: (id: string, input: BakeProgramInput) => void;
}

export function MachinesTab({
  resources,
  programs,
  savingResource,
  savingProgram,
  error,
  onSaveResource,
  onSaveProgram,
}: MachinesTabProps) {
  const usable = resources.filter((resource) => RESOURCE_KINDS.includes(resource.kind));
  const ovens = resources.filter(
    (resource) => resource.kind === 'OVEN' || resource.kind === 'FRYER',
  );
  const [resourceRows, setResourceRows] = useState<ResourceRow[]>(
    usable.map((resource) => ({
      id: resource.id,
      name: resource.name,
      capacityUnits: String(resource.capacityUnits),
      cycleMinutes: String(resource.cycleMinutes),
      efficiency: percentFromPermille(resource.efficiencyPermille),
    })),
  );
  const [programRows, setProgramRows] = useState<ProgramRow[]>(
    programs.map((program) => ({
      id: program.id,
      name: program.name,
      resourceId: program.resourceId,
      cycleMinutes: String(program.cycleMinutes),
    })),
  );

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-brand-700">Stroje a kapacity</h2>
        <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
          <Table>
            <THead>
              <TR>
                <TH>Název</TH>
                <TH>Druh</TH>
                <TH>Kapacita</TH>
                <TH>Cyklus (min)</TH>
                <TH>Efektivita (%)</TH>
                <TH>Akce</TH>
              </TR>
            </THead>
            <TBody>
              {resourceRows.map((row, index) => {
                const resource = usable.find((item) => item.id === row.id);
                return (
                  <TR key={row.id}>
                    <TD>
                      <Input
                        aria-label="Název"
                        value={row.name}
                        onChange={(event) =>
                          setResourceRows((current) =>
                            current.map((item, i) =>
                              i === index ? { ...item, name: event.target.value } : item,
                            ),
                          )
                        }
                        className="w-56"
                      />
                    </TD>
                    <TD>{KIND_LABELS[resource?.kind ?? ''] ?? resource?.kind ?? ''}</TD>
                    <TD>
                      <input
                        aria-label="Kapacita"
                        type="number"
                        min={resource?.kind === 'OVEN' || resource?.kind === 'FRYER' ? 1 : 0}
                        value={row.capacityUnits}
                        onChange={(event) =>
                          setResourceRows((current) =>
                            current.map((item, i) =>
                              i === index ? { ...item, capacityUnits: event.target.value } : item,
                            ),
                          )
                        }
                        className="min-h-11 w-28 rounded-md border border-neutral-300 bg-white px-2 text-base"
                      />
                    </TD>
                    <TD>
                      <input
                        aria-label="Cyklus (min)"
                        type="number"
                        min={0}
                        value={row.cycleMinutes}
                        onChange={(event) =>
                          setResourceRows((current) =>
                            current.map((item, i) =>
                              i === index ? { ...item, cycleMinutes: event.target.value } : item,
                            ),
                          )
                        }
                        className="min-h-11 w-24 rounded-md border border-neutral-300 bg-white px-2 text-base"
                      />
                    </TD>
                    <TD>
                      <input
                        aria-label="Efektivita (%)"
                        type="number"
                        min={0}
                        step={0.1}
                        value={row.efficiency}
                        onChange={(event) =>
                          setResourceRows((current) =>
                            current.map((item, i) =>
                              i === index ? { ...item, efficiency: event.target.value } : item,
                            ),
                          )
                        }
                        className="min-h-11 w-24 rounded-md border border-neutral-300 bg-white px-2 text-base"
                      />
                    </TD>
                    <TD>
                      <Button
                        variant="secondary"
                        loading={savingResource}
                        onClick={() =>
                          onSaveResource(row.id, {
                            name: row.name,
                            capacityUnits: Number(row.capacityUnits) || 0,
                            cycleMinutes: Number(row.cycleMinutes) || 0,
                            efficiencyPermille: permilleFromPercent(row.efficiency),
                            note: resource?.note ?? '',
                          })
                        }
                      >
                        Uložit
                      </Button>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-brand-700">Programy pečení</h2>
        <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
          <Table>
            <THead>
              <TR>
                <TH>Název</TH>
                <TH>Pec</TH>
                <TH>Cyklus (min)</TH>
                <TH>Akce</TH>
              </TR>
            </THead>
            <TBody>
              {programRows.map((row, index) => (
                <TR key={row.id}>
                  <TD>
                    <Input
                      aria-label="Název programu"
                      value={row.name}
                      onChange={(event) =>
                        setProgramRows((current) =>
                          current.map((item, i) =>
                            i === index ? { ...item, name: event.target.value } : item,
                          ),
                        )
                      }
                      className="w-56"
                    />
                  </TD>
                  <TD>
                    <Select aria-label="Pec" value={row.resourceId} disabled className="w-56">
                      {ovens.map((oven) => (
                        <option key={oven.id} value={oven.id}>
                          {oven.name}
                        </option>
                      ))}
                    </Select>
                  </TD>
                  <TD>
                    <input
                      aria-label="Cyklus programu"
                      type="number"
                      min={1}
                      value={row.cycleMinutes}
                      onChange={(event) =>
                        setProgramRows((current) =>
                          current.map((item, i) =>
                            i === index ? { ...item, cycleMinutes: event.target.value } : item,
                          ),
                        )
                      }
                      className="min-h-11 w-24 rounded-md border border-neutral-300 bg-white px-2 text-base"
                    />
                  </TD>
                  <TD>
                    <Button
                      variant="secondary"
                      loading={savingProgram}
                      onClick={() =>
                        onSaveProgram(row.id, {
                          name: row.name,
                          cycleMinutes: Number(row.cycleMinutes) || 1,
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

      {error ? <p className="text-sm text-bad-600">{error}</p> : null}
    </div>
  );
}
