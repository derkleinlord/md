import type { FastifyInstance } from 'fastify';
import { AssignInputSchema, CreateEmployeeInputSchema, LoginInputSchema, SetDutyInputSchema, CalendarEventSchema } from '@witch-town/shared';
import { auditRoutes } from './routes/audit';
import { authRoutes } from './routes/auth';
import { calendarRoutes } from './routes/calendar';
import { documentRoutes } from './routes/documents';
import { employeeRoutes } from './routes/employees';
import { unitRoutes } from './routes/units';
import { adminRoutes } from './routes/admin';
import { notificationRoutes } from './routes/notifications';

// Keeping route schemas imported here makes the API's shared contract visible to tooling.
void [AssignInputSchema, CreateEmployeeInputSchema, LoginInputSchema, SetDutyInputSchema, CalendarEventSchema];

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(employeeRoutes, { prefix: '/api/employees' });
  await app.register(unitRoutes, { prefix: '/api/units' });
  await app.register(calendarRoutes, { prefix: '/api/calendar' });
  await app.register(documentRoutes, { prefix: '/api/documents' });
  await app.register(auditRoutes, { prefix: '/api/audit' });
  await app.register(adminRoutes, { prefix: '/api/admin' });
  await app.register(notificationRoutes, { prefix: '/api/notifications' });
}
