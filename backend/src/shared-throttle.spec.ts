import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { tracker } from './shared-throttle';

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
