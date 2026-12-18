import { randomBytes } from 'node:crypto';
import { R2StorageService } from './r2-storage.service';
import { createStorage } from './storage.module';
import { LocalStorageService } from './local-storage.service';
describe('R2 storage contract', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = saved;
    jest.restoreAllMocks();
  });
  beforeEach(() => {
    process.env = {
      ...saved,
      R2_ACCOUNT_ID: 'a'.repeat(32),
      R2_ACCESS_KEY_ID: 'fixture',
      R2_SECRET_ACCESS_KEY: randomBytes(32).toString('hex'),
      R2_BUCKET: 'logs',
      STORAGE_PROVIDER: 'r2',
      LEGACY_LOG_STORAGE: 'local',
    };
  });
  it('keeps previous local logs accessible and routes new logs to the configured bucket', async () => {
    const local = jest
      .spyOn(LocalStorageService.prototype, 'download')
      .mockResolvedValue(Buffer.from('old'));
    const transport = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('new'));
    const store = createStorage();
    const key = store.uploadPrefix + 'projects/p/log.txt';
    expect(key).toMatch(/^r2\/[a-f0-9]{24}\//);
    expect(await store.download('projects/p/old.log')).toEqual(
      Buffer.from('old'),
    );
    expect(await store.download(key)).toEqual(Buffer.from('new'));
    expect(local).toHaveBeenCalledTimes(1);
    expect(transport).toHaveBeenCalledTimes(1);
  });
  it('defers cloud reads and cleanup in local mode or with the wrong bucket', async () => {
    const key = createStorage().uploadPrefix + 'projects/p/log.txt';
    const transport = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('unexpected request'));
    const local = jest
      .spyOn(LocalStorageService.prototype, 'delete')
      .mockResolvedValue();
    process.env.R2_BUCKET = 'different';
    for (const provider of ['r2', 'local']) {
      process.env.STORAGE_PROVIDER = provider;
      const store = createStorage();
      await expect(store.download(key)).rejects.toMatchObject({ status: 503 });
      await expect(store.delete(key)).rejects.toMatchObject({ status: 503 });
    }
    expect(local).not.toHaveBeenCalled();
    expect(transport).not.toHaveBeenCalled();
  });
  it('keeps legacy cloud keys available for existing R2 deployments', async () => {
    delete process.env.LEGACY_LOG_STORAGE;
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('old'));
    expect(await createStorage().download('projects/p/log.txt')).toEqual(
      Buffer.from('old'),
    );
  });
  it('maps missing files, permissions and connection failures without exposing provider details', async () => {
    const store = new R2StorageService();
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response('secret', { status: 403 }))
      .mockRejectedValueOnce(new Error('private transport details'));
    await expect(store.download('key')).rejects.toMatchObject({ status: 404 });
    await expect(store.upload('key', Buffer.from('test'))).rejects.toThrow(
      'R2 access denied',
    );
    await expect(store.delete('key')).rejects.toThrow(
      'Cloudflare R2 connection failed',
    );
  });
  it('signs requests for the configured Cloudflare bucket and returns the original bytes', async () => {
    const content = Buffer.from('WARN retry');
    const transport = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const req = input as Request;
        expect(new URL(req.url).hostname).toBe(
          'a'.repeat(32) + '.r2.cloudflarestorage.com',
        );
        expect(new URL(req.url).pathname).toBe('/logs/projects/p/log.txt');
        expect(req.headers.get('Authorization')).toMatch(/^AWS4-HMAC-SHA256 /);
        if (req.method === 'PUT')
          expect(Buffer.from(await req.arrayBuffer())).toEqual(content);
        return new Response(
          req.method === 'GET' ? new Uint8Array(content) : null,
          { status: 200 },
        );
      });
    const storage = new R2StorageService();
    await storage.upload('projects/p/log.txt', content);
    expect(await storage.download('projects/p/log.txt')).toEqual(content);
    await storage.delete('projects/p/log.txt');
    await expect(storage.download('../secrets')).rejects.toThrow(
      'Invalid storage key',
    );
    expect(transport).toHaveBeenCalledTimes(3);
  });
});
