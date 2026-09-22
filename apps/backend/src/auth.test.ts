import { describe, expect, it } from 'vitest';
import { createPasswordHash, verifyPassword } from './auth';

describe('password security', () => {
  it('stores Argon2 hashes and rejects a wrong password', async () => {
    const hash = await createPasswordHash('A-strong-demo-password-2026');
    expect(hash).not.toContain('A-strong-demo-password-2026');
    await expect(verifyPassword(hash, 'A-strong-demo-password-2026')).resolves.toBe(true);
    await expect(verifyPassword(hash, 'wrong-password')).resolves.toBe(false);
  });
});
