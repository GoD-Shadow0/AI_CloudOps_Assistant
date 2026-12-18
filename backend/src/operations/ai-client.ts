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
  async request(path: string, payload: unknown) {
    const token = process.env.AI_INTERNAL_TOKEN;
    if (!token)
      throw new ServiceUnavailableException('AI service token is missing');
    let response: Response;
    try {
      response = await fetch(
        new URL(
          '/internal/' + path,
          process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000',
        ),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Internal-Token': token,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(40000),
        },
      );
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
