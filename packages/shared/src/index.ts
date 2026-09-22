import { z } from 'zod';

export const DutyStateSchema = z.enum(['active', 'inactive', 'irregular', 'leave', 'sick', 'suspended']);
export type DutyState = z.infer<typeof DutyStateSchema>;

export const UnitStatusSchema = z.enum(['ready', 'mission', 'pause', 'free', 'unavailable']);
export type UnitStatus = z.infer<typeof UnitStatusSchema>;

export const ZoneSchema = z.enum(['city', 'sandy', 'psychology', 'other']);
export type Zone = z.infer<typeof ZoneSchema>;

export const PermissionSchema = z.enum([
  'dashboard.read', 'duty.self', 'duty.manage', 'employees.read', 'employees.write',
  'records.sensitive', 'documents.read', 'documents.create', 'documents.edit',
  'documents.comment', 'documents.manage', 'calendar.read', 'calendar.write',
  'admin.users', 'admin.roles', 'admin.catalogs', 'audit.read',
]);
export type Permission = z.infer<typeof PermissionSchema>;

export const RoleSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(2).max(80),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  permissions: z.array(PermissionSchema),
  protected: z.boolean().default(false),
});
export type Role = z.infer<typeof RoleSchema>;

export const EmployeeSchema = z.object({
  id: z.string().uuid(),
  serviceNumber: z.string().min(1).max(12),
  name: z.string().min(2).max(120),
  phone: z.string().max(40).nullable(),
  rank: z.string().min(1).max(80),
  species: z.string().min(1).max(80),
  specialties: z.array(z.string().max(80)),
  qualifications: z.array(z.string().max(80)),
  permissions: z.array(z.enum(['city', 'sandy', 'guarma', 'tablet'])),
  dutyState: DutyStateSchema,
  inDuty: z.boolean(),
  hiredAt: z.string().date(),
  promotedAt: z.string().date().nullable(),
  note: z.string().max(2000).nullable(),
});
export type Employee = z.infer<typeof EmployeeSchema>;

export const UnitSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100),
  type: z.enum(['field', 'inside', 'psychology', 'other']),
  zone: ZoneSchema,
  status: UnitStatusSchema,
  vehicleStatus: z.enum(['green', 'yellow', 'red']).nullable(),
  room: z.string().max(80).nullable(),
  radioChannel: z.string().max(20).nullable(),
  capacity: z.number().int().min(1).max(12),
  note: z.string().max(1000).nullable(),
});
export type Unit = z.infer<typeof UnitSchema>;

export const AssignmentSchema = z.object({
  id: z.string().uuid(),
  employeeId: z.string().uuid(),
  unitId: z.string().uuid(),
  position: z.number().int().min(1),
  startedAt: z.string().datetime(),
  endedAt: z.string().datetime().nullable(),
});
export type Assignment = z.infer<typeof AssignmentSchema>;

export const LoginInputSchema = z.object({
  username: z.string().min(3).max(80),
  password: z.string().min(10).max(200),
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

export const CreateEmployeeInputSchema = EmployeeSchema.omit({ id: true });
export type CreateEmployeeInput = z.infer<typeof CreateEmployeeInputSchema>;

export const SetDutyInputSchema = z.object({ employeeId: z.string().uuid(), inDuty: z.boolean() });
export const AssignInputSchema = z.object({ employeeId: z.string().uuid(), unitId: z.string().uuid(), position: z.number().int().min(1) });

export const CalendarEventSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1).max(160),
  description: z.string().max(4000).nullable(),
  location: z.string().max(160).nullable(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  visibility: z.enum(['personal', 'all', 'role']),
  roleId: z.string().uuid().nullable(),
  recurrenceRule: z.string().max(500).nullable(),
  reminderMinutes: z.number().int().min(0).max(10080).nullable(),
});
export type CalendarEvent = z.infer<typeof CalendarEventSchema>;

export type ApiError = { error: string; code: string; details?: Record<string, string[]> };
export type SessionUser = { id: string; username: string; displayName: string; employeeId: string | null; mustChangePassword: boolean; permissions: Permission[] };
