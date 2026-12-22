import { hashPassword, verifyPassword } from './password';

describe('password hashing', () => {
  it('verifies the right password only', async () => {
    const stored = await hashPassword('secret-123');

    expect(stored).not.toContain('secret-123');
    await expect(verifyPassword('secret-123', stored)).resolves.toBe(true);
    await expect(verifyPassword('wrong-password', stored)).resolves.toBe(false);
  });

  it('uses a different salt each time', async () => {
    expect(await hashPassword('secret-123')).not.toBe(
      await hashPassword('secret-123'),
    );
  });
});
