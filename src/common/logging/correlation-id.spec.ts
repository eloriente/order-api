import { IncomingMessage, ServerResponse } from 'node:http';
import { correlationId } from './correlation-id';

describe('correlationId', () => {
  const setHeader = jest.fn();
  const res = { setHeader } as unknown as ServerResponse;
  const run = (header?: string) =>
    correlationId(
      { headers: { 'x-correlation-id': header } } as unknown as IncomingMessage,
      res,
    );

  it('keeps a safe incoming id and returns it in the response', () => {
    expect(run('request-12345')).toBe('request-12345');
    expect(setHeader).toHaveBeenCalledWith('x-correlation-id', 'request-12345');
  });

  it.each([
    ['is missing', undefined],
    ['has spaces', 'a b c d e f g h'],
    ['is too short', 'abc'],
    ['is too long', 'a'.repeat(65)],
    ['carries a line break', 'request-12345\nfake'],
  ])('generates a UUID when the id %s', (_, header) => {
    expect(run(header)).toMatch(/^[0-9a-f-]{36}$/);
  });
});
