import 'dotenv/config';
import { seedValidationDataset } from '../src/db/seedValidation.ts';
import { pool } from '../src/db/index.ts';

async function main() {
  const res = await seedValidationDataset();
  console.log(JSON.stringify(res, null, 2));
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
