import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Shared plumbing for the JSON files under `.data/`. Generic file IO only:
 * each repository owns its file, its schema and its seed data.
 */
export const DATA_DIR =
  process.env.DATA_DIR?.trim() ||
  path.join(import.meta.dirname, '../../../.data');

/**
 * Reads a JSON file, writing and returning `seed()` when it is missing or
 * unreadable — the same first-open seeding the original stores performed.
 */
export async function readJsonFile<T>(
  filePath: string,
  seed: () => T,
): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    const initial = seed();
    await writeJsonFile(filePath, initial);
    return initial;
  }
}

export async function writeJsonFile<T>(
  filePath: string,
  data: T,
): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}
