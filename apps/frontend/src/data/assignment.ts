import type { DemoUnit } from '../contexts/DemoDataContext';

export function applyAssignment(units: DemoUnit[], employeeId: string, unitId: string, slot?: number): DemoUnit[] {
  const target = units.find((unit) => unit.id === unitId);
  if (!target) throw new Error('UNIT_NOT_FOUND');
  const cleaned = units.map((unit) => ({ ...unit, crewIds: unit.crewIds.filter((id) => id !== employeeId) }));
  return cleaned.map((unit) => {
    if (unit.id !== unitId) return unit;
    if (slot === undefined) {
      if (unit.crewIds.length >= unit.capacity) throw new Error('UNIT_FULL');
      return { ...unit, crewIds: [...unit.crewIds, employeeId] };
    }
    if (slot < 0 || slot >= unit.capacity) throw new Error('INVALID_SLOT');
    const next = [...unit.crewIds];
    next[slot] = employeeId;
    return { ...unit, crewIds: next.filter(Boolean) };
  });
}
