/* eslint-disable no-console */
/**
 * One-off: seal every stored password hash with the current field-encryption key.
 * Safe to run many times — rows already on the current key are skipped. Also used after a
 * key rotation (put the new key first in FIELD_ENCRYPTION_KEYS, keep the old one after it).
 *
 *   npm run security:encrypt-passwords -w apps/api
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { FieldCrypto } from '../src/security/field-crypto';

const CONTEXT = 'user.passwordHash';

async function main() {
  const prisma = new PrismaClient();
  const crypto = FieldCrypto.fromEnv();
  const users = await prisma.user.findMany({ where: { passwordHash: { not: null } }, select: { id: true, passwordHash: true } });
  let done = 0;
  for (const u of users) {
    const stored = u.passwordHash!;
    if (!crypto.needsReencrypt(stored)) continue;
    const hash = crypto.isEncrypted(stored) ? crypto.decrypt(stored, CONTEXT) : stored;
    await prisma.user.update({ where: { id: u.id }, data: { passwordHash: crypto.encrypt(hash, CONTEXT) } });
    done++;
  }
  console.log(`Sealed ${done} of ${users.length} password hashes with key "${crypto.currentKeyId}".`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
