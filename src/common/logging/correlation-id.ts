import { randomUUID } from 'node:crypto';
import { IncomingMessage, ServerResponse } from 'node:http';

const SAFE_ID = /^[A-Za-z0-9-]{8,64}$/;

export function correlationId(req: IncomingMessage, res: ServerResponse) {
  const incoming = req.headers['x-correlation-id'];
  const id =
    typeof incoming === 'string' && SAFE_ID.test(incoming)
      ? incoming
      : randomUUID();
  res.setHeader('x-correlation-id', id);
  return id;
}
