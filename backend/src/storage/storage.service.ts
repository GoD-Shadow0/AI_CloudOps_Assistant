export function validateKey(key: string) {
  if (
    !key.split('/').every((part) => /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(part))
  )
    throw new Error('Invalid storage key');
}
export abstract class StorageService {
  readonly uploadPrefix?: string;
  abstract upload(key: string, buffer: Buffer): Promise<void>;
  abstract download(key: string): Promise<Buffer>;
  abstract delete(key: string): Promise<void>;
}
