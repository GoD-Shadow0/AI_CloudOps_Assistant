import { AiClient } from './ai-client';

describe('AI service readiness', () => {
  const client = new AiClient();
  const original = process.env;
  beforeEach(() => {
    jest.useFakeTimers();
    process.env = {
      ...original,
      AI_INTERNAL_TOKEN: 'test',
      AI_SERVICE_URL: 'http://ai.test:8000',
    };
  });
  afterEach(() => {
    process.env = original;
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('waits through startup and sends the log only once', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockRejectedValueOnce(new TypeError('connection refused'))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response('ok'))
      .mockResolvedValueOnce(new Response('result'));
    const pending = client.request('analyze', { log: 'example' });
    await jest.advanceTimersByTimeAsync(1500);
    expect(await (await pending).text()).toBe('result');
    expect(fetchMock.mock.calls.map(([url]) => (url as URL).href)).toEqual([
      ...Array<string>(3).fill('http://ai.test:8000/health'),
      'http://ai.test:8000/internal/analyze',
    ]);
    for (const [, options] of fetchMock.mock.calls.slice(0, 3)) {
      expect(options?.headers).toBeUndefined();
      expect(options?.body).toBeUndefined();
    }
    expect(fetchMock.mock.calls[3][1]?.method).toBe('POST');
  });

  it.each(['analyze', 'chat'])('bounds %s startup attempts', async (path) => {
    const probe = jest
      .spyOn(global, 'fetch')
      .mockRejectedValue(new TypeError());
    const failure = expect(client.request(path, {})).rejects.toThrow(
      'AI service unavailable',
    );
    await jest.advanceTimersByTimeAsync(path === 'analyze' ? 25000 : 8000);
    await failure;
    expect(probe.mock.calls.length).toBeLessThan(16);
    expect(
      probe.mock.calls.every(([url]) => (url as URL).pathname === '/health'),
    ).toBe(true);
  });

  it('does not retry permanent health errors', async () => {
    const probe = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 404 }));
    await expect(client.request('analyze', {})).rejects.toThrow(
      'AI service unavailable',
    );
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it.each([200, 502])(
    'retries invalid analysis once, then handles %i',
    async (status) => {
      const calls = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(new Response('ok'))
        .mockResolvedValueOnce(new Response('invalid', { status: 502 }))
        .mockResolvedValueOnce(new Response('result', { status }));
      const pending = client.request('analyze', { log: 'example' });
      const outcome =
        status === 200
          ? expect(pending).resolves.toHaveProperty('status', 200)
          : expect(pending).rejects.toThrow(
              'AI provider returned an invalid response',
            );
      await jest.advanceTimersByTimeAsync(1000);
      await outcome;
      expect(calls).toHaveBeenCalledTimes(3);
      expect(calls.mock.calls[2][1]?.body).toEqual(
        calls.mock.calls[1][1]?.body,
      );
    },
  );

  it('does not retry a 502 when indexing a document', async () => {
    const calls = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response('ok'))
      .mockResolvedValueOnce(new Response(null, { status: 502 }));
    await expect(client.request('documents', {})).rejects.toThrow();
    expect(calls).toHaveBeenCalledTimes(2);
  });

  it.each([401, 429, 503, 504])(
    'never replays a POST after HTTP %i',
    async (status) => {
      const calls = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(new Response('ok'))
        .mockResolvedValueOnce(new Response(null, { status }));
      await expect(client.request('analyze', {})).rejects.toThrow();
      expect(calls).toHaveBeenCalledTimes(2);
    },
  );
});
