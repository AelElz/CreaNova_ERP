import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

/**
 * Passwords are hashed with argon2id (memory-hard, salted, one-way).
 * Nobody — admins included — can read a password back; admins can only set a new one.
 */
@Injectable()
export class PasswordService {
  hash(plain: string) {
    return argon2.hash(plain, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  }
  verify(hash: string, plain: string) {
    return argon2.verify(hash, plain).catch(() => false);
  }
}
