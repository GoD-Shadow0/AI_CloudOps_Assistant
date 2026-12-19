import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

// No local .env files, administrative credentials or existing user IDs.
const site = 'https://ai-cloudops-assistant.vercel.app';
const backend = 'https://backend-staging-f0e9db30.up.railway.app';
const args = process.argv.slice(2);
if (args.length > 1 || (args.length && args[0] !== '--isolation')) {
  throw new Error('Usage: npm run check:staging [-- --isolation]');
}
const isolation = args[0] === '--isolation';

async function check(label, url, expected, options = {}) {
  const response = await fetch(url, {
    ...options,
    redirect: 'error',
    signal: AbortSignal.timeout(60000),
  });
  if (response.status !== expected) {
    throw new Error(
      `${label} returned HTTP ${response.status}, expected ${expected}`,
    );
  }
  return response;
}

function session() {
  let cookie = '';
  const credentials = {
    email: `railcheck-${randomUUID()}@example.test`,
    password: randomUUID(),
  };
  let attempted = false;
  let id;
  async function api(method, path, status, data) {
    return check(
      method + ' ' + path.split('/')[0],
      site + '/api/gateway/' + path,
      status,
      {
        method,
        headers: {
          origin: site,
          ...(cookie && { cookie }),
          ...(data && { 'content-type': 'application/json' }),
        },
        body: JSON.stringify(data),
      },
    );
  }
  async function login() {
    const response = await api('POST', 'auth/login', 200, credentials);
    const value = response.headers
      .getSetCookie()
      .find((v) => v.startsWith('cloudops_session='));
    if (!value) throw new Error('Missing session cookie');
    cookie = value.split(';')[0];
    return value;
  }
  return {
    api,
    async register() {
      attempted = true;
      const user = await (
        await api('POST', 'users', 201, {
          ...credentials,
          name: 'Staging check',
        })
      ).json();
      id = user.id;
      assert.ok(id && /^[a-zA-Z0-9_-]+$/.test(id));
      const value = await login();
      for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax']) {
        assert.ok(
          value
            .split(';')
            .some((v) => v.trim().toLowerCase() === flag.toLowerCase()),
          'Missing ' + flag,
        );
      }
      return id;
    },
    async cleanup() {
      if (!attempted) return;
      if (!cookie) await login();
      const profile = await (await api('GET', 'auth/profile', 200)).json();
      if (
        profile.email !== credentials.email ||
        !profile.userId ||
        !/^[a-zA-Z0-9_-]+$/.test(profile.userId) ||
        (id && profile.userId !== id)
      ) {
        throw new Error('Refusing cleanup for an unverified account');
      }
      await api('DELETE', 'users/' + profile.userId, 200);
    },
  };
}

const owner = session();
const other = session();
try {
  await check('Registration page', site + '/register', 200);
  await check('Backend health', backend + '/health', 200);
  await owner.api('GET', 'dashboard', 401);
  console.log('PASS   Frontend, backend and signed-out dashboard');
  if (isolation) {
    const user = await owner.register();
    await other.register();
    const project = await (
      await owner.api('POST', 'projects', 201, { name: 'Isolation check' })
    ).json();
    const deployment = await (
      await owner.api('POST', 'deployments', 201, {
        projectId: project.id,
        environment: 'staging',
      })
    ).json();
    assert.ok(project.id && deployment.id);
    await owner.api('GET', 'deployments/' + deployment.id + '/workspace', 200);
    await other.api('GET', 'users/' + user, 403);
    await other.api('GET', 'projects/' + project.id, 403);
    await other.api('GET', 'deployments/' + deployment.id + '/workspace', 404);
    const dashboard = await (await other.api('GET', 'dashboard', 200)).json();
    assert.ok(
      dashboard.projects === 0 && dashboard.deployments === 0,
      'Nonempty second dashboard',
    );
    console.log(
      'PASS   Secure sessions and isolation of profiles, projects, deployments and totals',
    );
  }
  console.log('PASS   Requested staging checks');
} finally {
  const results = await Promise.allSettled([owner.cleanup(), other.cleanup()]);
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('Cleanup incomplete:', result.reason.message);
      process.exitCode = 1;
    }
  }
  if (isolation && !process.exitCode)
    console.log('PASS   Test account cleanup');
}
