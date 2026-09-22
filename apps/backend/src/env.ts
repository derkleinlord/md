import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z.string().min(1).default('postgres://witchtown:witchtown@localhost:5432/witchtown'),
  SESSION_SECRET: z.string().min(32).default('development-only-secret-change-before-production'),
  CORS_ORIGIN: z.string().default('http://127.0.0.1:5173'),
  BOOTSTRAP_ADMIN_USERNAME: z.string().min(3).default('admin'),
  BOOTSTRAP_ADMIN_PASSWORD: z.string().min(10).default('ChangeMe-2026!'),
});

export const env = EnvSchema.parse(process.env);
