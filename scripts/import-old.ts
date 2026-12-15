import { openDb } from '../src/server/db';
import { importOld } from '../src/server/importOld';

const [oldPath] = process.argv.slice(2);
if (!oldPath) {
  console.error('Usage: npx tsx scripts/import-old.ts <old development.sqlite3>');
  process.exit(1);
}
const db = openDb(process.env.DB_PATH || './data/todotwo.db');
console.log(importOld(oldPath, db));
