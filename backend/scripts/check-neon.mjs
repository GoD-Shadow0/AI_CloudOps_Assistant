import { checkNeon, neonConfig } from './neon.mjs';

try {
  const pending = await checkNeon(neonConfig());
  if (pending.length) {
    console.log('Pending migrations (read-only check):', pending.join(', '));
    process.exitCode = 2;
  } else console.log('All checked-in migrations are applied.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
