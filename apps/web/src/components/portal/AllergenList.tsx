import { allergenName } from '@bakery/domain';

export function AllergenList({ codes }: { codes: number[] }) {
  if (codes.length === 0) {
    return <p className="text-sm text-neutral-500">Alergeny: —</p>;
  }
  return (
    <p className="text-sm text-neutral-500">
      Alergeny:{' '}
      {codes.map((code, index) => (
        <span key={code} title={allergenName(code) ?? undefined}>
          {code}
          {index < codes.length - 1 ? ', ' : ''}
        </span>
      ))}
    </p>
  );
}
