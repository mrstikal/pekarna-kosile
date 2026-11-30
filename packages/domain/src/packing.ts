import { ovenMinutesAvailable } from './capacity';
import type { PlanContext, ResourceDef, WaveDef } from './types';

export interface LoadEntry {
  productId: string;
  units: number;
  pieces: number;
}

export interface Load {
  programId: string;
  resourceId: string;
  index: number;
  entries: LoadEntry[];
  usedUnits: number;
  capacityUnits: number;
}

export function packWave(ctx: PlanContext, quantities: Record<string, number>): Load[] {
  const loads: Load[] = [];
  const programs = [...ctx.programs].sort((a, b) => a.sortOrder - b.sortOrder);

  for (const program of programs) {
    const resource = ctx.resources.find((item) => item.id === program.resourceId);
    const products = ctx.products
      .filter((product) => (quantities[product.id] ?? 0) > 0 && product.programId === program.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    if (!resource || products.length === 0) {
      continue;
    }
    if (resource.capacityUnits <= 0) {
      loads.push({
        programId: program.id,
        resourceId: program.resourceId,
        index: 1,
        entries: [],
        usedUnits: 0,
        capacityUnits: 0,
      });
      continue;
    }

    let current: Load | null = null;
    let programLoads = 0;

    for (const product of products) {
      if (!(product.piecesPerUnit > 0)) {
        continue;
      }
      let remainingPieces = quantities[product.id];
      let remainingUnits = Math.ceil(remainingPieces / product.piecesPerUnit);
      while (remainingUnits > 0) {
        if (!current || current.usedUnits >= resource.capacityUnits) {
          programLoads += 1;
          current = {
            programId: program.id,
            resourceId: program.resourceId,
            index: programLoads,
            entries: [],
            usedUnits: 0,
            capacityUnits: resource.capacityUnits,
          };
          loads.push(current);
        }
        const freeUnits = resource.capacityUnits - current.usedUnits;
        const unitsHere = Math.min(remainingUnits, freeUnits);
        const piecesHere = Math.min(remainingPieces, unitsHere * product.piecesPerUnit);
        const entry = current.entries.find((item) => item.productId === product.id);
        if (entry) {
          entry.units += unitsHere;
          entry.pieces += piecesHere;
        } else {
          current.entries.push({ productId: product.id, units: unitsHere, pieces: piecesHere });
        }
        current.usedUnits += unitsHere;
        remainingUnits -= unitsHere;
        remainingPieces -= piecesHere;
      }
    }
  }

  return loads;
}

export function ovenUsage(
  ctx: PlanContext,
  wave: WaveDef,
  loads: Load[],
): { resourceId: string; usedMinutes: number; availableMinutes: number }[] {
  const resources = ctx.resources.filter((resource) => resource.kind === 'OVEN' || resource.kind === 'FRYER');
  return resources.map((resource: ResourceDef) => {
    let usedMinutes = 0;
    for (const program of ctx.programs) {
      if (program.resourceId !== resource.id) {
        continue;
      }
      const count = loads.filter((load) => load.programId === program.id).length;
      usedMinutes += count * program.cycleMinutes;
    }
    return {
      resourceId: resource.id,
      usedMinutes,
      availableMinutes: ovenMinutesAvailable(wave, resource),
    };
  });
}

export function waveFits(ctx: PlanContext, wave: WaveDef, loads: Load[]): boolean {
  if (loads.some((load) => load.capacityUnits <= 0)) {
    return false;
  }
  return ovenUsage(ctx, wave, loads).every((usage) => usage.usedMinutes <= usage.availableMinutes);
}
