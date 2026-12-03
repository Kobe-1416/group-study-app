import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { pool } from '../src/db.js';
import { getPath } from '../src/storage.js';

async function main() {
  const { rows } = await pool.query(
    `SELECT id, storage_key FROM documents WHERE page_count IS NULL`
  );
  console.log(`Found ${rows.length} documents with NULL page_count`);

  for (const row of rows) {
    try {
      const buf = await readFile(getPath(row.storage_key));
      const pdf = await PDFDocument.load(buf, { ignoreEncryption: true });
      const count = pdf.getPageCount();
      await pool.query(
        `UPDATE documents SET page_count = $1 WHERE id = $2`,
        [count, row.id]
      );
      console.log(`  ${row.id}: ${count} pages`);
    } catch (err) {
      console.warn(`  ${row.id}: failed — ${err.message}`);
    }
  }
  await pool.end();
}

main().catch((err) => { console.error(err); process.exit(1); });