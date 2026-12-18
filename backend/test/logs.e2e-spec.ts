import { z } from 'zod';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Deployment log HTTP contract', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let token: string;
  let other: string;
  let projectId: string;
  const content = Buffer.from(
    'ERROR database connection refused\r\nContainer exited with code 1\n',
  );
  const api = () => request(app.getHttpServer());
  async function register() {
    const credentials = {
      email: randomUUID() + '@example.test',
      password: randomUUID(),
    };
    await api()
      .post('/users')
      .send({ name: 'Operator', ...credentials })
      .expect(201);
    const login = await api().post('/auth/login').send(credentials).expect(201);
    return (
      'Bearer ' +
      z.object({ access_token: z.string() }).parse(login.body).access_token
    );
  }
  async function deployment() {
    const response = await api()
      .post('/deployments')
      .set('Authorization', token)
      .send({ projectId, environment: 'test' })
      .expect(201);
    return String(z.object({ id: z.string() }).parse(response.body).id);
  }
  const pathFor = (id: string) => '/logs/deployment/' + id;
  const upload = (id: string) =>
    api().post(pathFor(id)).set('Authorization', token);
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    prisma = app.get(PrismaService);
    token = await register();
    other = await register();
    const project = await api()
      .post('/projects')
      .set('Authorization', token)
      .send({ name: 'Upload verification' })
      .expect(201);
    projectId = String(z.object({ id: z.string() }).parse(project.body).id);
  });
  afterAll(async () => {
    await app?.close();
  });
  it('persists one actual file, its PostgreSQL metadata and the original download bytes', async () => {
    const id = await deployment();
    const saved = await upload(id)
      .attach('file', content, {
        filename: 'deployment.log',
        contentType: 'text/plain',
      })
      .expect(201);
    const metadata = await prisma.logFile.findUniqueOrThrow({
      where: { deploymentId: id },
    });
    expect(metadata.id).toBe(z.object({ id: z.string() }).parse(saved.body).id);
    expect(metadata.fileSize).toBe(content.length);
    expect(
      await readFile(join(process.env.LOG_STORAGE_DIR!, metadata.storageKey)),
    ).toEqual(content);
    await api()
      .get(pathFor(id))
      .set('Authorization', token)
      .expect(200)
      .expect(saved.body);
    const downloaded = await api()
      .get(pathFor(id) + '/download')
      .set('Authorization', token)
      .expect(200);
    expect(downloaded.text).toBe(content.toString());
    await upload(id).attach('file', content, 'again.log').expect(409);
    for (const suffix of ['', '/download'])
      await api()
        .get(pathFor(id) + suffix)
        .set('Authorization', other)
        .expect(403);
    await api()
      .post(pathFor(id))
      .set('Authorization', other)
      .attach('file', content, 'foreign.log')
      .expect(403);
    await api().get(pathFor(id)).expect(401);
  });
  it('restricts short-lived direct transfers to the owner, operation and deployment', async () => {
    const id = await deployment();
    await api()
      .post(pathFor(id) + '/transfer')
      .set('Authorization', other)
      .send({ action: 'upload' })
      .expect(403);
    const grant = await api()
      .post(pathFor(id) + '/transfer')
      .set('Authorization', token)
      .send({ action: 'upload' })
      .expect(201);
    const scoped =
      'Bearer ' + z.object({ token: z.string() }).parse(grant.body).token;
    await api().get('/dashboard').set('Authorization', scoped).expect(401);
    await api()
      .get(pathFor(id) + '/download')
      .set('Authorization', scoped)
      .expect(401);
    await api()
      .post(pathFor(await deployment()))
      .set('Authorization', scoped)
      .attach('file', content, 'a.log')
      .expect(401);
    await api()
      .post(pathFor(id))
      .set('Authorization', scoped)
      .attach('file', Buffer.alloc(10 * 1024 * 1024, 65), 'limit.log')
      .expect(201);
    const download = await api()
      .post(pathFor(id) + '/transfer')
      .set('Authorization', token)
      .send({ action: 'download' })
      .expect(201);
    await api()
      .get(pathFor(id) + '/download')
      .set(
        'Authorization',
        'Bearer ' + z.object({ token: z.string() }).parse(download.body).token,
      )
      .expect(200);
  });
  it('rejects missing, incorrectly named and duplicate file parts', async () => {
    const id = await deployment();
    await upload(id).expect(400);
    await upload(id).attach('document', content, 'a.log').expect(400);
    await upload(id)
      .attach('file', content, 'a.log')
      .attach('file', content, 'b.log')
      .expect(400);
  });
  it('rejects unsupported extension, MIME, binary content, malformed JSON and oversized text', async () => {
    const id = await deployment();
    for (const [filename, type, bytes] of [
      ['a.exe', 'text/plain', content],
      ['a.log', 'image/png', content],
      ['a.txt', 'text/plain', Buffer.from([0, 1])],
      ['a.json', 'application/json', content],
    ] as const)
      await upload(id)
        .attach('file', bytes, { filename, contentType: type })
        .expect(400);
    await upload(id)
      .attach('file', Buffer.alloc(10 * 1024 * 1024 + 1, 65), 'large.txt')
      .expect(413);
    expect(await prisma.logFile.count({ where: { deploymentId: id } })).toBe(0);
  });
  it('accepts JSON and generic MIME for a valid UTF-8 log', async () => {
    await upload(await deployment())
      .attach('file', Buffer.from('{"ok":true}'), 'data.json')
      .expect(201);
    await upload(await deployment())
      .attach('file', content, {
        filename: 'client.log',
        contentType: 'application/octet-stream',
      })
      .expect(201);
  });
  it('removes stored bytes after project deletion commits', async () => {
    const p = await api()
      .post('/projects')
      .set('Authorization', token)
      .send({ name: 'Cleanup fixture' })
      .expect(201);
    const ownerProject = z.object({ id: z.string() }).parse(p.body).id;
    const d = await api()
      .post('/deployments')
      .set('Authorization', token)
      .send({ projectId: ownerProject, environment: 'test' })
      .expect(201);
    const id = z.object({ id: z.string() }).parse(d.body).id;
    await upload(id).attach('file', content, 'cleanup.log').expect(201);
    const metadata = await prisma.logFile.findUniqueOrThrow({
      where: { deploymentId: id },
    });
    const file = join(process.env.LOG_STORAGE_DIR!, metadata.storageKey);
    expect(await readFile(file)).toEqual(content);
    await api()
      .delete('/projects/' + ownerProject)
      .set('Authorization', token)
      .expect(200);
    for (
      let i = 0;
      i < 50 &&
      (await prisma.pendingDeletion.count({
        where: { key: metadata.storageKey },
      }));
      i++
    ) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    expect(
      await prisma.pendingDeletion.count({
        where: { key: metadata.storageKey },
      }),
    ).toBe(0);
    await expect(readFile(file)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await prisma.logFile.count({ where: { deploymentId: id } })).toBe(0);
  });
  it('removes the written file when PostgreSQL refuses the metadata insert', async () => {
    const id = await deployment();
    // A temporary constraint on this isolated database forces a real insert error.
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "LogFile" ADD CONSTRAINT "fixture_refuse" CHECK ("originalName" <> 'refused.log')`,
    );
    try {
      await upload(id).attach('file', content, 'refused.log').expect(500);
      const folder = join(
        process.env.LOG_STORAGE_DIR!,
        'projects',
        projectId,
        'deployments',
        id,
      );
      expect(await readdir(folder)).toEqual([]);
      expect(await prisma.logFile.count({ where: { deploymentId: id } })).toBe(
        0,
      );
    } finally {
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "LogFile" DROP CONSTRAINT "fixture_refuse"',
      );
    }
  });
});
