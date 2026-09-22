import { describe, expect, it } from 'vitest';
import { AssignInputSchema, EmployeeSchema } from './index';

describe('shared validation', () => {
  it('rejects an invalid assignment position', () => {
    expect(AssignInputSchema.safeParse({ employeeId: crypto.randomUUID(), unitId: crypto.randomUUID(), position: 0 }).success).toBe(false);
  });

  it('accepts a complete RP employee', () => {
    expect(EmployeeSchema.safeParse({
      id: crypto.randomUUID(), serviceNumber: '04', name: 'Mystik Luong', phone: '902-959-6651',
      rank: 'Dr. med.', species: 'Werwolf', specialties: ['Runenmagie'], qualifications: ['City'],
      permissions: ['city', 'tablet'], dutyState: 'active', inDuty: true, hiredAt: '2026-06-06',
      promotedAt: '2026-07-04', note: null,
    }).success).toBe(true);
  });
});
