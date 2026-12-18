import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AwsClient } from 'aws4fetch';
import { createHash } from 'node:crypto';
import { StorageService, validateKey } from './storage.service';
@Injectable()
export class R2StorageService implements StorageService {
  readonly uploadPrefix: string;
  private readonly client: AwsClient;
  private readonly base: string;
  constructor() {
    const {
      R2_ACCOUNT_ID: account,
      R2_BUCKET: bucket,
      R2_ACCESS_KEY_ID: accessKeyId,
      R2_SECRET_ACCESS_KEY: secretAccessKey,
    } = process.env;
    if (
      !account ||
      !/^[a-f0-9]{32}$/i.test(account) ||
      !bucket ||
      !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) ||
      !accessKeyId ||
      !secretAccessKey
    )
      throw new Error('Incomplete R2 configuration');
    this.base =
      'https://' +
      account.toLowerCase() +
      '.r2.cloudflarestorage.com/' +
      bucket +
      '/';
    const id = createHash('sha256')
      .update(this.base)
      .digest('hex')
      .slice(0, 24);
    this.uploadPrefix = 'r2/' + id + '/';
    this.client = new AwsClient({
      accessKeyId,
      secretAccessKey,
      region: 'auto',
      service: 's3',
      retries: 1,
    });
  }
  private async send(method: string, key: string, buffer?: Buffer) {
    validateKey(key);
    if (key.startsWith('r2/') && !key.startsWith(this.uploadPrefix))
      throw new ServiceUnavailableException('Log belongs to another R2 bucket');
    const response = await this.client
      .fetch(this.base + key, {
        method,
        redirect: 'error',
        body: buffer ? new Uint8Array(buffer) : undefined,
        signal: AbortSignal.timeout(20000),
      })
      .catch(() => {
        throw new ServiceUnavailableException(
          'Cloudflare R2 connection failed',
        );
      });
    if (response.status === 403)
      throw new ServiceUnavailableException(
        'R2 access denied. Check bucket permissions and credentials.',
      );
    if (response.status === 404 && method === 'GET')
      throw new NotFoundException('Log unavailable');
    if (!response.ok)
      throw new ServiceUnavailableException('Object storage request failed');
    return response;
  }
  async upload(key: string, buffer: Buffer) {
    await this.send('PUT', key, buffer);
  }
  async download(key: string) {
    const response = await this.send('GET', key);
    return Buffer.from(
      await response.arrayBuffer().catch(() => {
        throw new ServiceUnavailableException('R2 download interrupted');
      }),
    );
  }
  async delete(key: string) {
    await this.send('DELETE', key);
  }
}
