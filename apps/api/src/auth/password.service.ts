import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { FieldCrypto } from '../security/field-crypto';

const CONTEXT = 'user.passwordHash';

/**
 * Passwords: hashed with argon2id (memory-hard, salted, one-way), then the hash itself is
 * encrypted with AES-256-GCM using a key that lives outside the database (FIELD_ENCRYPTION_KEYS).
 * A leaked database or backup therefore holds neither passwords nor crackable hashes.
 * Nobody — admins included — can read a password back; admins can only set a new one.
 */
@Injectable()
export class PasswordService {
  private crypto = FieldCrypto.fromEnv();

  async hash(plain: string) {
    const h = await argon2.hash(plain, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
    return this.crypto.encrypt(h, CONTEXT);
  }

  async verify(stored: string, plain: string) {
    try {
      const h = this.crypto.isEncrypted(stored) ? this.crypto.decrypt(stored, CONTEXT) : stored; // older rows: plain argon2 hash
      return await argon2.verify(h, plain);
    } catch {
      return false;
    }
  }

  /** Older rows (plain hash or an old key) are upgraded at the next successful sign-in. */
  needsUpgrade(stored: string) {
    return this.crypto.needsReencrypt(stored);
  }
}
