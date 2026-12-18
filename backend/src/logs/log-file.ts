import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { extname } from 'node:path';
export const MAX_LOG_BYTES = 10 * 1024 * 1024;
export function logMime(file: Express.Multer.File): string {
  if (file.size > MAX_LOG_BYTES) throw new PayloadTooLargeException();
  const extension = extname(file.originalname).toLowerCase();
  const json = extension === '.json';
  const allowed = [
    'text/plain',
    'application/octet-stream',
    json ? 'application/json' : 'text/x-log',
  ];
  if (
    !['.log', '.txt', '.json'].includes(extension) ||
    !allowed.includes(file.mimetype)
  ) {
    throw new BadRequestException('Choose a UTF-8 .log, .txt or .json file');
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(file.buffer);
    if (!text.trim()) throw new Error();
    // Control bytes other than terminal escapes and whitespace indicate binary content.
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u0008\u000e-\u001a\u001c-\u001f]/u.test(text))
      throw new Error();
    if (json) JSON.parse(text);
  } catch {
    throw new BadRequestException(
      json ? 'Expected valid UTF-8 JSON' : 'Expected a nonempty UTF-8 text log',
    );
  }
  return json ? 'application/json' : 'text/plain';
}
