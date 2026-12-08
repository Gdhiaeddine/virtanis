import { z } from 'zod';

export const configSchema = z.object({
  DATABASE_URL: z.string().url().or(z.string().regex(/^\.\/dev\.db$/)), // Matches URL or local SQLite path
  OBSERVE_APP_KEY: z.string().optional(),
  OBSERVE_APP_SECRET: z.string().optional(),
  // Add other required environment variables here as the project evolves
});

export type Config = z.infer<typeof configSchema>;