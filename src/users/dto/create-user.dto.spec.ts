import { ValidationPipe } from '@nestjs/common';
import { CreateUserDto } from './create-user.dto';

describe('CreateUserDto', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });
  const valid = {
    name: 'Ada',
    email: 'ada@example.com',
    password: 'secret-123',
  };
  const validate = (body: object) =>
    pipe.transform(body, { type: 'body', metatype: CreateUserDto });

  it('accepts a valid body', async () => {
    await expect(validate(valid)).resolves.toEqual(valid);
  });

  it.each([
    ['an empty name', { name: '' }],
    ['an invalid email', { email: 'not-an-email' }],
    ['a short password', { password: '1234567' }],
    ['a long password', { password: 'x'.repeat(65) }],
    ['a role sent by the client', { role: 'admin' }],
    ['a status sent by the client', { status: 'active' }],
  ])('rejects %s', async (_case, override) => {
    await expect(validate({ ...valid, ...override })).rejects.toThrow();
  });
});
