
export type LoadUnit = "kg" | "lb";
export type DisplayUnit = LoadUnit | "original";

const POUNDS_PER_KILOGRAM = 2.20462262185;

export function convertLoad(
  value: number,
  from: LoadUnit,
  to: LoadUnit
): number {
  if (from === to) return value;

  return from === "kg"
    ? value * POUNDS_PER_KILOGRAM
    : value / POUNDS_PER_KILOGRAM;
}

export function formatLoad(
  value: number | null,
  originalUnit: LoadUnit | null,
  displayUnit: DisplayUnit
): string {
  if (value === null || originalUnit === null) {
    return "Sin informar";
  }

  const targetUnit =
    displayUnit === "original"
      ? originalUnit
      : displayUnit;

  const converted = convertLoad(
    value,
    originalUnit,
    targetUnit
  );

  const formatted = new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(converted);

  return `${formatted} ${targetUnit}`;
}