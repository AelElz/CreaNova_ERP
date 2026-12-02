import { randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const env = { ...process.env };
  beforeAll(() => {
    process.env.FIELD_ENCRYPTION_KEYS = `v1:${randomBytes(32).toString('base64')}`;
  });
  afterAll(() => {
    process.env = env;
  });

  it('stores an encrypted argon2id hash — never the password, never a bare hash', async () => {
    const s = new PasswordService();
    const stored = await s.hash('Correct-Horse-9');
    expect(stored.startsWith('enc:v1:')).toBe(true);
    expect(stored).not.toContain('Correct-Horse-9');
    expect(stored).not.toContain('$argon2');
  });

  it('verifies the right password and rejects a wrong one', async () => {
    const s = new PasswordService();
    const stored = await s.hash('Correct-Horse-9');
    await expect(s.verify(stored, 'Correct-Horse-9')).resolves.toBe(true);
    await expect(s.verify(stored, 'correct-horse-9')).resolves.toBe(false);
    await expect(s.verify('garbage', 'x')).resolves.toBe(false);
  });

  it('still accepts older rows (plain argon2 hash) and asks to upgrade them', async () => {
    const s = new PasswordService();
    const legacy = await argon2.hash('Old-Pass-123', { type: argon2.argon2id });
    await expect(s.verify(legacy, 'Old-Pass-123')).resolves.toBe(true);
    expect(s.needsUpgrade(legacy)).toBe(true);
    expect(s.needsUpgrade(await s.hash('x'))).toBe(false);
  });
});
