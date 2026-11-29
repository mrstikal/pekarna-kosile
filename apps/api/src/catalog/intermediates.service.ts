import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { IntermediateDto, IntermediateInput, IntermediateLineDto } from '@bakery/contracts';
import { validateRecipeBook } from '@bakery/domain';
import type { Db } from '@bakery/db';
import { ingredients, intermediates, recipeLines, resources } from '@bakery/db';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { AppError } from '../common/errors';
import { DB } from '../db/db.tokens';
import { RecipeBookService } from './recipe-book.service';

type IntermediateRow = typeof intermediates.$inferSelect;

function pgConstraint(error: unknown): string | undefined {
  const holder = error as { cause?: { code?: unknown; constraint?: unknown }; code?: unknown; constraint?: unknown };
  if (holder.cause?.code === '23505' && typeof holder.cause.constraint === 'string') {
    return holder.cause.constraint;
  }
  if (holder.code === '23505' && typeof holder.constraint === 'string') {
    return holder.constraint;
  }
  return undefined;
}

@Injectable()
export class IntermediatesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly recipeBook: RecipeBookService,
  ) {}

  private async validateReferences(
    tenantId: string,
    input: IntermediateInput,
  ): Promise<void> {
    if (input.mixerResourceId) {
      const rows = await this.db
        .select()
        .from(resources)
        .where(and(eq(resources.tenantId, tenantId), eq(resources.id, input.mixerResourceId)))
        .limit(1);
      if (!rows[0] || rows[0].kind !== 'MIXER') {
        throw AppError.validation([
          { path: 'mixerResourceId', message: 'Vybraný prostředek není míchačka.' },
        ]);
      }
    }

    for (const line of input.lines) {
      if (line.componentType === 'INGREDIENT') {
        const rows = await this.db
          .select({ id: ingredients.id })
          .from(ingredients)
          .where(and(eq(ingredients.tenantId, tenantId), eq(ingredients.id, line.componentId)))
          .limit(1);
        if (!rows[0]) {
          throw AppError.validation([{ path: 'lines', message: 'Vybraná surovina nebyla nalezena.' }]);
        }
      } else {
        const rows = await this.db
          .select({ id: intermediates.id })
          .from(intermediates)
          .where(and(eq(intermediates.tenantId, tenantId), eq(intermediates.id, line.componentId)))
          .limit(1);
        if (!rows[0]) {
          throw AppError.validation([{ path: 'lines', message: 'Vybraný polotovar nebyl nalezen.' }]);
        }
      }
    }
  }

  private async insertLines(
    tx: Parameters<Parameters<Db['transaction']>[0]>[0],
    tenantId: string,
    ownerId: string,
    input: IntermediateInput,
  ): Promise<void> {
    for (let index = 0; index < input.lines.length; index += 1) {
      const line = input.lines[index];
      await tx.insert(recipeLines).values({
        tenantId,
        ownerType: 'INTERMEDIATE',
        ownerId,
        componentType: line.componentType,
        ingredientId: line.componentType === 'INGREDIENT' ? line.componentId : null,
        intermediateId: line.componentType === 'INTERMEDIATE' ? line.componentId : null,
        quantity: line.quantity,
        sortOrder: index + 1,
      });
    }
  }

  private async validateBook(
    tenantId: string,
    tx: Parameters<Parameters<Db['transaction']>[0]>[0],
  ): Promise<void> {
    const book = await this.recipeBook.load(tenantId, tx);
    const errors = validateRecipeBook(book);
    if (errors.length > 0) {
      throw new AppError(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Zadané údaje nejsou platné.', errors);
    }
  }

  private async assertCodeFree(tenantId: string, code: string, excludeId?: string): Promise<void> {
    const rows = await this.db
      .select()
      .from(intermediates)
      .where(and(eq(intermediates.tenantId, tenantId), eq(intermediates.code, code)))
      .limit(1);
    if (rows[0] && rows[0].id !== excludeId) {
      throw AppError.conflict('CODE_TAKEN', 'Kód už existuje.');
    }
  }

  private async requireIntermediate(tenantId: string, id: string): Promise<IntermediateRow> {
    const rows = await this.db
      .select()
      .from(intermediates)
      .where(and(eq(intermediates.tenantId, tenantId), eq(intermediates.id, id)))
      .limit(1);
    if (!rows[0]) {
      throw AppError.notFound('Polotovar');
    }
    return rows[0];
  }

  private async buildDtos(tenantId: string, rows: IntermediateRow[]): Promise<IntermediateDto[]> {
    const lineRows = await this.db
      .select()
      .from(recipeLines)
      .where(and(eq(recipeLines.tenantId, tenantId), eq(recipeLines.ownerType, 'INTERMEDIATE')));
    const ingredientRows = await this.db.select().from(ingredients).where(eq(ingredients.tenantId, tenantId));
    const intermediateRows = await this.db.select().from(intermediates).where(eq(intermediates.tenantId, tenantId));
    const ingredientById = new Map(ingredientRows.map((row) => [row.id, row]));
    const intermediateById = new Map(intermediateRows.map((row) => [row.id, row]));

    return rows.map((row) => {
      const lines: IntermediateLineDto[] = lineRows
        .filter((line) => line.ownerId === row.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((line) => {
          if (line.componentType === 'INGREDIENT' && line.ingredientId) {
            const ingredient = ingredientById.get(line.ingredientId);
            return {
              componentType: 'INGREDIENT' as const,
              componentId: line.ingredientId,
              componentCode: ingredient?.code ?? '',
              componentName: ingredient?.name ?? '',
              unit: (ingredient?.unit ?? 'g') as 'g' | 'ml' | 'pcs',
              quantity: line.quantity,
            };
          }
          const intermediate = line.intermediateId ? intermediateById.get(line.intermediateId) : undefined;
          return {
            componentType: 'INTERMEDIATE' as const,
            componentId: line.intermediateId ?? '',
            componentCode: intermediate?.code ?? '',
            componentName: intermediate?.name ?? '',
            unit: 'g' as const,
            quantity: line.quantity,
          };
        });

      return {
        id: row.id,
        code: row.code,
        name: row.name,
        kind: row.kind as 'DOUGH' | 'FILLING' | 'TOPPING' | 'STARTER',
        yieldG: row.yieldG,
        mixerResourceId: row.mixerResourceId,
        isActive: row.isActive,
        lines,
      };
    });
  }

  async list(tenantId: string): Promise<IntermediateDto[]> {
    const rows = await this.db.select().from(intermediates).where(eq(intermediates.tenantId, tenantId));
    const dtos = await this.buildDtos(tenantId, rows);
    return dtos.sort((a, b) => a.name.localeCompare(b.name, 'cs'));
  }

  async detail(tenantId: string, id: string): Promise<IntermediateDto> {
    const row = await this.requireIntermediate(tenantId, id);
    const [dto] = await this.buildDtos(tenantId, [row]);
    return dto;
  }

  async create(tenantId: string, input: IntermediateInput): Promise<IntermediateDto> {
    await this.assertCodeFree(tenantId, input.code);
    await this.validateReferences(tenantId, input);
    const id = randomUUID();
    try {
      await this.db.transaction(async (tx) => {
        await tx.insert(intermediates).values({
          id,
          tenantId,
          code: input.code,
          name: input.name,
          kind: input.kind,
          yieldG: input.yieldG,
          mixerResourceId: input.mixerResourceId,
          isActive: input.isActive,
        });
        await this.insertLines(tx, tenantId, id, input);
        await this.validateBook(tenantId, tx);
      });
    } catch (error) {
      if (pgConstraint(error) === 'intermediates_tenant_code_uq') {
        throw AppError.conflict('CODE_TAKEN', 'Kód už existuje.');
      }
      throw error;
    }
    return this.detail(tenantId, id);
  }

  async update(tenantId: string, id: string, input: IntermediateInput): Promise<IntermediateDto> {
    await this.requireIntermediate(tenantId, id);
    await this.assertCodeFree(tenantId, input.code, id);
    await this.validateReferences(tenantId, input);
    try {
      await this.db.transaction(async (tx) => {
        await tx
          .update(intermediates)
          .set({
            code: input.code,
            name: input.name,
            kind: input.kind,
            yieldG: input.yieldG,
            mixerResourceId: input.mixerResourceId,
            isActive: input.isActive,
          })
          .where(and(eq(intermediates.tenantId, tenantId), eq(intermediates.id, id)));
        await tx
          .delete(recipeLines)
          .where(
            and(
              eq(recipeLines.tenantId, tenantId),
              eq(recipeLines.ownerType, 'INTERMEDIATE'),
              eq(recipeLines.ownerId, id),
            ),
          );
        await this.insertLines(tx, tenantId, id, input);
        await this.validateBook(tenantId, tx);
      });
    } catch (error) {
      if (pgConstraint(error) === 'intermediates_tenant_code_uq') {
        throw AppError.conflict('CODE_TAKEN', 'Kód už existuje.');
      }
      throw error;
    }
    return this.detail(tenantId, id);
  }
}
