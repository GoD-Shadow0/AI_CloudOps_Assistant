import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { tracker } from './shared-throttle';

it('groups rotating Railway peers only on the configured public domain', () => {
  const env = process.env;
  const jwt = new JwtService({ secret: 'test' });
  const identify = (
    ip: string,
    address: string,
    hostname = 'example.up.railway.app',
  ) =>
    tracker(jwt, {
      ip,
      hostname,
      path: '/',
      headers: { 'x-real-ip': address, 'x-forwarded-for': '192.0.2.9' },
    } as unknown as Request);
  try {
    process.env = { ...env, RAILWAY_PUBLIC_DOMAIN: 'example.up.railway.app' };
    expect(identify('10.0.0.1', '192.0.2.1')).toBe('ip:192.0.2.1');
    expect(identify('10.0.0.2', '192.0.2.1')).toBe('ip:192.0.2.1');
    expect(identify('10.0.0.2', '192.0.2.1,192.0.2.2')).toBe('ip:10.0.0.2');
    expect(identify('10.0.0.2', '192.0.2.1', 'internal')).toBe('ip:10.0.0.2');
    delete process.env.RAILWAY_PUBLIC_DOMAIN;
    expect(identify('10.0.0.2', '192.0.2.1')).toBe('ip:10.0.0.2');
  } finally {
    process.env = env;
  }
});

it('shares budgets across signed tokens for one account and ignores invalid identities', () => {
  const jwt = new JwtService({ secret: 'local-test-only' });
  const identify = (token: string, path = '/workspace') =>
    tracker(jwt, {
      path,
      ip: '127.0.0.1',
      headers: { authorization: 'Bearer ' + token },
    } as Request);
  const session = jwt.sign({ sub: 'owner' });
  expect(identify(session)).toBe('user:owner');
  expect(identify(jwt.sign({ sub: 'owner', aud: 'log-transfer' }))).toBe(
    'user:owner',
  );
  expect(identify(jwt.sign({ sub: 'other' }))).toBe('user:other');
  expect(identify('invalid')).toBe('ip:127.0.0.1');
  expect(identify(session, '/auth/login')).toBe('ip:127.0.0.1');
});
