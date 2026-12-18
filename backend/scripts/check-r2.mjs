import { randomUUID } from 'node:crypto';
import { r2Config } from './r2-config.mjs';

async function verify() {
  Object.assign(process.env, r2Config(true));
  const { R2StorageService } =
    await import('../dist/src/storage/r2-storage.service.js');
  const storage = new R2StorageService();
  const id = randomUUID();
  const key = storage.uploadPrefix + 'checks/' + id + '.txt';
  const sample = Buffer.from('CloudOps synthetic storage check ' + id);
  await storage.upload(key, sample);
  try {
    if (!(await storage.download(key)).equals(sample))
      throw Error('Downloaded bytes differ from the sample.');
  } finally {
    try {
      await storage.delete(key);
    } catch {
      throw Error('Could not remove the temporary test object ' + key);
    }
  }
  try {
    await storage.download(key);
  } catch (error) {
    if (error.getStatus?.() === 404) {
      console.log('R2 upload, byte comparison and deletion verified.');
      return;
    }
    throw error;
  }
  throw Error('The test object is still readable after deletion.');
}

verify().catch((error) => {
  console.error(
    'R2 check failed. ' +
      (error.code === 'ERR_MODULE_NOT_FOUND'
        ? 'Build the backend first.'
        : error.message),
  );
  process.exitCode = 1;
});
