// src/storage.js
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const UPLOADS_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../uploads'
);
const DOCUMENTS_DIR = path.join(UPLOADS_ROOT, 'documents');

export async function initStorage() {
  await mkdir(DOCUMENTS_DIR, { recursive: true });
}

export async function save(fileBuffer, ext = '.pdf') {
  const storageKey = `${randomUUID()}${ext}`;
  await writeFile(path.join(DOCUMENTS_DIR, storageKey), fileBuffer);
  return storageKey;
}

export function getPath(storageKey) {
  if (!/^[a-f0-9-]+\.pdf$/i.test(storageKey)) {
    throw new Error('Invalid storage key');
  }
  return path.join(DOCUMENTS_DIR, storageKey);
}

export async function remove(storageKey) {
  try {
    await unlink(getPath(storageKey));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}