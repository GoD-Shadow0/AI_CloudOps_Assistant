import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const names = [
  'R2_ACCOUNT_ID',
  'R2_BUCKET',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
];
export function r2Config(enabled) {
  const path = new URL('../.env.r2', import.meta.url);
  const file =
    enabled && existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {};
  const config = {};
  for (const name of names) {
    const value = process.env[name]?.trim() || file[name]?.trim();
    delete process.env[name];
    if (!enabled) continue;
    if (!value || /\s/.test(value))
      throw Error('Set ' + name + ' in backend/.env.r2 or the shell.');
    config[name] = value;
  }
  if (enabled) {
    if (!/^[a-f0-9]{32}$/i.test(config.R2_ACCOUNT_ID))
      throw Error('Invalid R2 account ID.');
    if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(config.R2_BUCKET))
      throw Error('Invalid R2 bucket name.');
    config.STORAGE_PROVIDER = 'r2';
  }
  return config;
}
