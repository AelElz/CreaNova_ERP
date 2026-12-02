import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * Application-level (column-level) encryption for high-sensitivity fields: AES-256-GCM,
 * authenticated, random 96-bit IV per value, versioned keys so they can be rotated.
 *
 * Stored format:  enc:<keyId>:<iv>:<tag>:<ciphertext>   (base64url parts)
 *
 * Keys come from FIELD_ENCRYPTION_KEYS="v2:<base64 32 bytes>,v1:<base64 32 bytes>" — the first
 * one encrypts, all of them can decrypt. Generate one with:  openssl rand -base64 32
 * The key never lives in the database, so a stolen dump or backup is useless without it.
 */
const PREFIX = 'enc:';
type Key = { id: string; key: Buffer };

export class FieldCrypto {
  private readonly keys: Key[];

  constructor(spec: string) {
    this.keys = spec
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((entry) => {
        const i = entry.indexOf(':');
        const id = entry.slice(0, i);
        const key = Buffer.from(entry.slice(i + 1), 'base64');
        if (i < 1 || !/^[a-z0-9]+$/i.test(id)) throw new Error('FIELD_ENCRYPTION_KEYS entries look like "v1:<base64 key>"');
        if (key.length !== 32) throw new Error(`Encryption key "${id}" must be 32 bytes (openssl rand -base64 32)`);
        return { id, key };
      });
    if (!this.keys.length) throw new Error('No field encryption key configured');
  }

  static fromEnv(env: NodeJS.ProcessEnv = process.env): FieldCrypto {
    const prod = env.NODE_ENV === 'production';
    if (prod && !env.FIELD_ENCRYPTION_KEYS) throw new Error('FIELD_ENCRYPTION_KEYS must be set in production');
    if (prod) return new FieldCrypto(env.FIELD_ENCRYPTION_KEYS!);
    // Development: a stable key derived from the JWT secret, so local data keeps working. It stays
    // available for decryption after a real key is configured, so nobody gets locked out.
    const dev = `dev:${createHash('sha256').update(`dev-field-key:${env.JWT_SECRET ?? 'local'}`).digest('base64')}`;
    return new FieldCrypto(env.FIELD_ENCRYPTION_KEYS ? `${env.FIELD_ENCRYPTION_KEYS},${dev}` : dev);
  }

  get currentKeyId() {
    return this.keys[0].id;
  }

  isEncrypted(value: string) {
    return value.startsWith(PREFIX);
  }

  /** True when the value is plain text or was sealed with an older key (re-encrypt on next write). */
  needsReencrypt(value: string) {
    return !this.isEncrypted(value) || value.split(':')[1] !== this.currentKeyId;
  }

  /** `context` binds the ciphertext to its column, so a value copied into another column won't decrypt. */
  encrypt(plain: string, context = ''): string {
    const { id, key } = this.keys[0];
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(`${id}|${context}`));
    const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return [PREFIX + id, iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ct.toString('base64url')].join(':');
  }

  decrypt(value: string, context = ''): string {
    if (!this.isEncrypted(value)) throw new Error('Value is not encrypted');
    const [, id, iv, tag, ct] = value.split(':');
    const k = this.keys.find((x) => x.id === id);
    if (!k) throw new Error(`Unknown encryption key "${id}"`);
    const decipher = createDecipheriv('aes-256-gcm', k.key, Buffer.from(iv, 'base64url'));
    decipher.setAAD(Buffer.from(`${id}|${context}`));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(ct, 'base64url')), decipher.final()]).toString('utf8');
  }
}
