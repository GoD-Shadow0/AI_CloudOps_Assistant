import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import request from 'supertest';
import { App } from 'supertest/types';
import { z } from 'zod';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { configure } from '../src/configure';

const idOf = (body: unknown) => z.object({ id: z.string() }).parse(body).id;
describe('Workspace ownership and dashboard', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  async function account() {
    const credentials = {
      email: randomUUID() + '@example.test',
      password: randomUUID(),
    };
    const user = await http()
      .post('/users')
      .send({ ...credentials, name: 'Operator' })
      .expect(201);
    const session = await http()
      .post('/auth/login')
      .send(credentials)
      .expect(201);
    return {
      id: idOf(user.body),
      auth:
        'Bearer ' +
        z.object({ access_token: z.string() }).parse(session.body).access_token,
    };
  }
  beforeAll(async () => {
    const m = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = configure(
      m.createNestApplication<INestApplication<App>>({ logger: false }),
    );
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  it('pages owned records consistently and filters before slicing', async () => {
    const owner = await account(),
      outsider = await account();
    const db = app.get(PrismaService);
    try {
      const project = await db.project.create({
        data: { name: 'Page sample', userId: owner.id },
      });
      const createdAt = new Date();
      await db.deployment.createMany({
        data: Array.from({ length: 23 }, (_, i) => ({
          id: project.id + '-' + String(i).padStart(2, '0'),
          projectId: project.id,
          createdAt,
          status: i < 12 ? ('FAILED' as const) : ('SUCCESS' as const),
          environment: i === 0 ? 'QA_01' : 'qaX01',
        })),
      });
      const read = async (query: string, auth = owner.auth) => {
        const r = await http()
          .get('/workspace?view=' + query)
          .set('Authorization', auth)
          .expect(200);
        return z
          .object({
            total: z.number(),
            deployments: z.array(z.object({ id: z.string() })),
          })
          .parse(r.body);
      };
      const first = await read('deployments'),
        second = await read('deployments&page=2');
      expect(first.total).toBe(23);
      expect(
        new Set([...first.deployments, ...second.deployments].map((d) => d.id))
          .size,
      ).toBe(20);
      expect(
        (await read('projects&id=' + project.id + '&page=3')).deployments,
      ).toHaveLength(3);
      expect((await read('deployments&q=qa_01')).total).toBe(1);
      expect(
        (await read('deployments&q=sample&status=FAILED&page=2')).deployments,
      ).toHaveLength(2);
      expect((await read('deployments', outsider.auth)).total).toBe(0);
      expect(
        (await read('projects&id=' + project.id, outsider.auth)).total,
      ).toBe(0);
      for (const view of ['logs', 'analysis', 'predictions', 'reports'])
        expect((await read(view)).total).toBe(0);
      for (const bad of [
        'page=0',
        'limit=500',
        'status=broken',
        'userId=' + owner.id,
      ]) {
        await http()
          .get('/workspace?view=deployments&' + bad)
          .set('Authorization', owner.auth)
          .expect(400);
      }
      const overview = await http()
        .get('/workspace?view=overview')
        .set('Authorization', owner.auth)
        .expect(200);
      expect(overview.body).toMatchObject({
        dashboard: {
          failed: 12,
          successful: 11,
        },
      });
      expect(
        z
          .object({ dashboard: z.object({ daily: z.array(z.unknown()) }) })
          .parse(overview.body).dashboard.daily,
      ).toContainEqual({
        date: createdAt.toISOString().slice(0, 10),
        success: 11,
        failed: 12,
      });
    } finally {
      await db.user.deleteMany({
        where: { id: { in: [owner.id, outsider.id] } },
      });
    }
  }, 30000);
  it('scopes profiles, projects, deployments, aggregates, predictions and reports to their owner', async () => {
    const owner = await account(),
      other = await account();
    const p = idOf(
      (
        await http()
          .post('/projects')
          .set('Authorization', owner.auth)
          .send({ name: 'Private' })
          .expect(201)
      ).body,
    );
    const d = idOf(
      (
        await http()
          .post('/deployments')
          .set('Authorization', owner.auth)
          .send({ projectId: p, environment: 'test' })
          .expect(201)
      ).body,
    );
    await http()
      .get('/users/' + owner.id)
      .set('Authorization', other.auth)
      .expect(403);
    await http()
      .get('/projects/' + p)
      .set('Authorization', other.auth)
      .expect(403);
    await http()
      .get('/deployments/' + d + '/workspace')
      .set('Authorization', other.auth)
      .expect(404);
    for (const action of ['prediction', 'reports'])
      await http()
        .post('/deployments/' + d + '/' + action)
        .set('Authorization', other.auth)
        .expect(404);
    await http()
      .post('/deployments/' + d + '/analysis')
      .set('Authorization', other.auth)
      .expect(403);
    await http()
      .patch('/deployments/' + d + '/status')
      .set('Authorization', other.auth)
      .send({ status: 'FAILED' })
      .expect(403);
    await http()
      .patch('/deployments/' + d + '/status')
      .set('Authorization', owner.auth)
      .send({ status: 'FAILED' })
      .expect(200);
    const dashboard = await http()
      .get('/dashboard')
      .set('Authorization', owner.auth)
      .expect(200);
    expect(dashboard.body).toMatchObject({
      projects: 1,
      deployments: 1,
      failed: 1,
    });
    const isolated = await http()
      .get('/dashboard')
      .set('Authorization', other.auth)
      .expect(200);
    expect(isolated.body).toMatchObject({
      projects: 0,
      deployments: 0,
      failed: 0,
      recent: [],
    });
    if (process.env.CLOUDOPS_FULL_TEST === '1') {
      await http()
        .post('/logs/deployment/' + d)
        .set('Authorization', owner.auth)
        .attach('file', Buffer.from('ERROR connection refused'), 'run.log')
        .expect(201);
      const path = '/deployments/' + d;
      await http()
        .post(path + '/analysis')
        .set('Authorization', owner.auth)
        .expect(202);
      let state = '';
      for (let i = 0; i < 80 && state !== 'COMPLETED'; i++) {
        await sleep(200);
        const r = await http()
          .get(path + '/workspace')
          .set('Authorization', owner.auth)
          .expect(200);
        state = z
          .object({
            logFile: z.object({ analysis: z.object({ status: z.string() }) }),
          })
          .parse(r.body).logFile.analysis.status;
        expect(state).not.toBe('FAILED');
      }
      expect(state).toBe('COMPLETED');
      await http()
        .post(path + '/prediction')
        .set('Authorization', owner.auth)
        .expect(201);
      const report = idOf(
        (
          await http()
            .post(path + '/reports')
            .set('Authorization', owner.auth)
            .expect(201)
        ).body,
      );
      await http()
        .get('/reports/' + report + '/download')
        .set('Authorization', other.auth)
        .expect(404);
      await http()
        .get('/reports/' + report + '/download')
        .set('Authorization', owner.auth)
        .expect('Content-Type', /pdf/)
        .expect(200);
    }
  }, 35000);
});
