import { R2StorageService } from './r2-storage.service';
import { Module, ServiceUnavailableException } from '@nestjs/common';
import { StorageService } from './storage.service';
import { LocalStorageService } from './local-storage.service';

// Untagged keys predate provider routing. Default them to the original store.
export function createStorage(): StorageService {
  const provider = process.env.STORAGE_PROVIDER || 'local';
  if (provider !== 'local' && provider !== 'r2')
    throw new Error('Unknown storage provider');
  const local = new LocalStorageService();
  const remote = provider === 'r2' ? new R2StorageService() : undefined;
  const legacy = remote ? process.env.LEGACY_LOG_STORAGE || provider : 'local';
  if (legacy !== 'local' && legacy !== 'r2')
    throw new Error('Unknown legacy log storage provider');
  function source(key: string) {
    if (!key.startsWith('r2/') && legacy === 'local') return local;
    if (!remote)
      throw new ServiceUnavailableException('Enable R2 to access this log');
    return remote;
  }
  return {
    uploadPrefix: remote?.uploadPrefix,
    upload: (key, data) => (remote ?? local).upload(key, data),
    async download(key) {
      return source(key).download(key);
    },
    async delete(key) {
      await source(key).delete(key);
    },
  };
}

@Module({
  providers: [
    {
      provide: StorageService,
      useFactory: createStorage,
    },
  ],
  exports: [StorageService],
})
export class StorageModule {}
