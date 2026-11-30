'use client';

import type { RecipeLineInput } from '@bakery/contracts';
import { Button, Select } from '@/components/ui';

export interface RecipeComponentOption {
  id: string;
  code: string;
  name: string;
  unit: 'g' | 'ml' | 'pcs';
}

interface RecipeLinesEditorProps {
  lines: RecipeLineInput[];
  ingredients: RecipeComponentOption[];
  intermediates: { id: string; code: string; name: string }[];
  onChange: (lines: RecipeLineInput[]) => void;
}

export function RecipeLinesEditor({
  lines,
  ingredients,
  intermediates,
  onChange,
}: RecipeLinesEditorProps) {
  const update = (index: number, next: RecipeLineInput) => {
    onChange(lines.map((line, current) => (current === index ? next : line)));
  };

  return (
    <div className="space-y-2">
      {lines.map((line, index) => {
        const options = line.componentType === 'INGREDIENT' ? ingredients : intermediates;
        const unit =
          line.componentType === 'INGREDIENT'
            ? (ingredients.find((option) => option.id === line.componentId)?.unit ?? 'g')
            : 'g';
        return (
          <div key={index} className="flex flex-wrap items-end gap-2 rounded-md border border-brand-100 p-2">
            <select
              aria-label="Typ složky"
              value={line.componentType}
              onChange={(event) =>
                update(index, {
                  ...line,
                  componentType: event.target.value as RecipeLineInput['componentType'],
                  componentId: '',
                })
              }
              className="min-h-11 rounded-md border border-neutral-300 bg-white px-2 text-base"
            >
              <option value="INGREDIENT">Surovina</option>
              <option value="INTERMEDIATE">Polotovar</option>
            </select>
            <Select
              aria-label="Složka"
              value={line.componentId}
              onChange={(event) => update(index, { ...line, componentId: event.target.value })}
              className="w-72"
            >
              <option value="">Vyberte složku</option>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.code} – {option.name}
                </option>
              ))}
            </Select>
            <input
              aria-label="Množství"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={line.quantity}
              onChange={(event) =>
                update(index, { ...line, quantity: Number(event.target.value) })
              }
              className="min-h-11 w-28 rounded-md border border-neutral-300 bg-white px-2 text-base"
            />
            <span className="pb-3 text-sm text-neutral-600">{unit}</span>
            <Button
              variant="ghost"
              onClick={() => onChange(lines.filter((_line, current) => current !== index))}
            >
              Odebrat
            </Button>
          </div>
        );
      })}
      <Button
        variant="secondary"
        onClick={() =>
          onChange([...lines, { componentType: 'INGREDIENT', componentId: '', quantity: 1 }])
        }
      >
        Přidat řádek
      </Button>
    </div>
  );
}
