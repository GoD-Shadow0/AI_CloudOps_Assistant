import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { z } from 'zod';
const phrase = z.string().min(1).max(1800);
const entries = phrase.array().max(12);
export const findings = z.object({
  mode: z.enum(['demo', 'openrouter']),
  model: z.string().min(1),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'UNKNOWN']),
  summary: phrase,
  rootCause: phrase,
  possibleCauses: entries,
  fixes: entries,
  evidence: entries,
  errors: z.number().int().nonnegative(),
  warnings: z.number().int().nonnegative(),
});
@Injectable()
export class AiClient {
  // Wake a sleeping private service without replaying a POST or an AI call.
  private async waitUntilReady(url: URL, budgetMs: number) {
    const health = new URL('/health', url);
    const deadline = Date.now() + budgetMs;
    let delay = 500;
    while (Date.now() < deadline) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      const probe = await fetch(health, {
        signal: AbortSignal.timeout(Math.min(3000, remaining)),
        redirect: 'error',
      }).catch(() => null);
      if (probe) {
        await probe.body?.cancel();
        if (probe.ok) return;
        if (![502, 503, 504].includes(probe.status)) break;
      }
      if (Date.now() + delay >= deadline) break;
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay = Math.min(2000, delay * 2);
    }
    throw new ServiceUnavailableException('AI service unavailable');
  }

  async request(path: string, payload: unknown) {
    const token = process.env.AI_INTERNAL_TOKEN;
    if (!token)
      throw new ServiceUnavailableException('AI service token is missing');
    const url = new URL(
      '/internal/' + path,
      process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000',
    );
    // The queued analysis has a 120s lease. Interactive calls have a 50s gateway.
    await this.waitUntilReady(url, path === 'analyze' ? 25000 : 8000);
    // The analysis endpoint returns 502 for unusable provider output, including
    // unverifiable evidence. Retry once within the job lease, never on timeout.
    const options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': token,
      },
      body: JSON.stringify(payload),
    };
    const send = () =>
      fetch(url, { ...options, signal: AbortSignal.timeout(40000) });
    let response: Response;
    try {
      response = await send();
      if (path === 'analyze' && response.status === 502) {
        await response.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, 1000));
        response = await send();
      }
    } catch (error) {
      if ((error as Error).name === 'TimeoutError')
        throw new GatewayTimeoutException('AI service timed out');
      throw new ServiceUnavailableException('AI service unavailable');
    }
    if (!response.ok) {
      const messages: Record<number, string> = {
        401: 'Internal service authentication failed',
        429: 'AI rate limit reached',
        502: 'AI provider returned an invalid response',
        503: 'AI provider unavailable or unconfigured',
        504: 'AI provider timed out',
      };
      throw new HttpException(
        messages[response.status] || 'AI request failed',
        response.status === 401 || response.status === 422
          ? 502
          : response.status,
      );
    }
    return response;
  }
  async json<S extends z.ZodType>(
    path: string,
    payload: unknown,
    schema: S,
  ): Promise<z.output<S>> {
    const response = await this.request(path, payload);
    const data = schema.safeParse(await response.json().catch(() => undefined));
    if (!data.success)
      throw new BadGatewayException('AI service response failed validation');
    return data.data;
  }
}
