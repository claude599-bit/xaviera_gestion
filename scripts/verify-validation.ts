import 'dotenv/config';
import { verifyValidationBatch } from '../src/db/seedValidation.ts';
import { pool } from '../src/db/index.ts';

async function main() {
  const res = await verifyValidationBatch();
  console.log(JSON.stringify(res, null, 2));
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
