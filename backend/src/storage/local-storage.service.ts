import { Injectable, NotFoundException } from '@nestjs/common';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { StorageService, validateKey } from './storage.service';

@Injectable()
export class LocalStorageService implements StorageService {
  private readonly root = resolve(
    process.env.LOG_STORAGE_DIR || 'uploads/logs',
  );
  private location(key: string) {
    validateKey(key);
    return resolve(this.root, ...key.split('/'));
  }
  async upload(key: string, buffer: Buffer) {
    const file = this.location(key);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, buffer, { flag: 'wx' });
  }
  async download(key: string) {
    try {
      return await readFile(this.location(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT')
        throw new NotFoundException('Stored file unavailable');
      throw error;
    }
  }
  async delete(key: string) {
    await rm(this.location(key), { force: true });
  }
}
