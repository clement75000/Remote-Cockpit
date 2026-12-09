import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { z } from 'zod';

export const isNotFound = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

/** The file's text, or `null` when it does not exist. Other read errors are thrown. */
export async function readTextIfExists(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

/**
 * The file's JSON validated by `schema`, or `null` when the file is missing, is not JSON or does
 * not match: an unreadable file means "nothing stored", never an error.
 */
export async function readJsonFile<S extends z.ZodType>(
  filePath: string,
  schema: S,
): Promise<z.infer<S> | null> {
  const raw = await readTextIfExists(filePath);
  if (raw === null) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Writes JSON atomically (temporary file, then rename), so a crash never leaves half a file. */
export async function writeJsonAtomic(
  filePath: string,
  value: unknown,
  indent?: number,
): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp`;
  await writeFile(temporary, JSON.stringify(value, null, indent), 'utf8');
  await rename(temporary, filePath);
}
