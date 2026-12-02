import { randomBytes } from 'node:crypto';
import { FieldCrypto } from './field-crypto';

const key = () => randomBytes(32).toString('base64');

describe('FieldCrypto (AES-256-GCM column encryption)', () => {
  const k1 = key();
  const c = new FieldCrypto(`v1:${k1}`);

  it('round-trips text, including unicode', () => {
    for (const s of ['', 'hello', 'mot de passe é ✓ 🔐', 'x'.repeat(10_000)]) {
      expect(c.decrypt(c.encrypt(s, 'ctx'), 'ctx')).toBe(s);
    }
  });

  it('never stores the plain text and uses a fresh IV every time', () => {
    const a = c.encrypt('secret value', 'ctx');
    const b = c.encrypt('secret value', 'ctx');
    expect(a).not.toContain('secret');
    expect(a).not.toBe(b);
    expect(a.startsWith('enc:v1:')).toBe(true);
  });

  it('detects any tampering (authenticated encryption)', () => {
    const v = c.encrypt('balance=100', 'ctx');
    const parts = v.split(':');
    const ct = Buffer.from(parts[4], 'base64url');
    ct[0] ^= 1;
    parts[4] = ct.toString('base64url');
    expect(() => c.decrypt(parts.join(':'), 'ctx')).toThrow();
  });

  it('binds a value to its column: copying it elsewhere makes it undecryptable', () => {
    const v = c.encrypt('x', 'user.passwordHash');
    expect(() => c.decrypt(v, 'user.bio')).toThrow();
  });

  it('cannot be read with a different key', () => {
    const other = new FieldCrypto(`v1:${key()}`);
    expect(() => other.decrypt(c.encrypt('x'))).toThrow();
  });

  it('supports key rotation: new key encrypts, old key still decrypts', () => {
    const old = c.encrypt('legacy', 'ctx');
    const rotated = new FieldCrypto(`v2:${key()},v1:${k1}`);
    expect(rotated.decrypt(old, 'ctx')).toBe('legacy');
    expect(rotated.needsReencrypt(old)).toBe(true);
    const fresh = rotated.encrypt('legacy', 'ctx');
    expect(fresh.startsWith('enc:v2:')).toBe(true);
    expect(rotated.needsReencrypt(fresh)).toBe(false);
  });

  it('flags plain (not yet encrypted) values', () => {
    expect(c.isEncrypted('$argon2id$v=19$...')).toBe(false);
    expect(c.needsReencrypt('$argon2id$v=19$...')).toBe(true);
    expect(() => c.decrypt('plain')).toThrow(/not encrypted/);
  });

  it('rejects weak or malformed keys', () => {
    expect(() => new FieldCrypto(`v1:${randomBytes(16).toString('base64')}`)).toThrow(/32 bytes/);
    expect(() => new FieldCrypto('nokey')).toThrow();
    expect(() => new FieldCrypto('')).toThrow();
  });

  it('refuses to start in production without a configured key', () => {
    expect(() => FieldCrypto.fromEnv({ NODE_ENV: 'production' } as NodeJS.ProcessEnv)).toThrow(/FIELD_ENCRYPTION_KEYS/);
    expect(FieldCrypto.fromEnv({ NODE_ENV: 'test', JWT_SECRET: 's' } as NodeJS.ProcessEnv).currentKeyId).toBe('dev');
  });
});
