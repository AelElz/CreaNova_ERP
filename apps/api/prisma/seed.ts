/* eslint-disable no-console */
import 'dotenv/config';
import { PrismaClient, Role, Brand } from '@prisma/client';
import * as argon2 from 'argon2';
import { FieldCrypto } from '../src/security/field-crypto';

const prisma = new PrismaClient();
const fieldCrypto = FieldCrypto.fromEnv();
// Same as PasswordService: argon2id hash, then sealed with AES-256-GCM.
const hash = async (p: string) => fieldCrypto.encrypt(await argon2.hash(p, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }), 'user.passwordHash');

async function upsertUser(data: { email: string; username: string; name: string; role: Role; jobTitle: string; brand: Brand; password: string }) {
  const existing = await prisma.user.findUnique({ where: { email: data.email } });
  if (existing) {
    console.log(`• ${data.email} already exists — left unchanged`);
    return existing;
  }
  const { password, ...rest } = data;
  const user = await prisma.user.create({ data: { ...rest, passwordHash: await hash(password), mustChangePassword: true } });
  console.log(`✓ created ${data.role.toLowerCase()} ${data.email}`);
  return user;
}

async function main() {
  const admin = await upsertUser({
    email: process.env.SEED_ADMIN_EMAIL ?? 'admin@creanova.ma',
    username: 'admin',
    name: 'CreaNova Admin',
    role: Role.ADMIN,
    jobTitle: 'Studio manager',
    brand: Brand.CREANOVA,
    password: process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe-Admin-2026!',
  });
  const member = await upsertUser({
    email: process.env.SEED_MEMBER_EMAIL ?? 'editor@creanova.ma',
    username: 'editor',
    name: 'Demo Editor',
    role: Role.MEMBER,
    jobTitle: 'Video editor',
    brand: Brand.ROLL_STUDIO,
    password: process.env.SEED_MEMBER_PASSWORD ?? 'ChangeMe-Member-2026!',
  });

  if ((await prisma.project.count()) === 0) {
    await prisma.project.create({
      data: {
        name: 'Welcome project',
        slug: 'welcome-project',
        client: 'CreaNova',
        description: 'A first project to try the hub — post a delivery here.',
        brand: Brand.CREANOVA,
        createdById: admin.id,
        members: { create: [{ userId: admin.id }, { userId: member.id }] },
      },
    });
    console.log('✓ created "Welcome project"');
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
