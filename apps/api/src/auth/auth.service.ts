import { BadRequestException, ForbiddenException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from './password.service';
import { ActivityService } from '../activity/activity.service';
import { userPublicSelect } from '../common/selects';
import { MailService } from '../mail/mail.service';
import { escapeHtml } from '../security/html';

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private passwords: PasswordService,
    private activity: ActivityService,
    private mail: MailService,
  ) {}

  private log = new Logger('Auth');

  async login(identifier: string, password: string) {
    const id = identifier.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({ where: { OR: [{ email: id }, { username: id }] } });
    if (!user) {
      // Signed up but not approved yet: say so, but only to someone who knows the password.
      const waiting = await this.prisma.accessRequest.findFirst({ where: { email: id, rejected: false, passwordHash: { not: null } } });
      if (waiting?.passwordHash && (await this.passwords.verify(waiting.passwordHash, password))) {
        throw new ForbiddenException('Your account is waiting for approval by a studio admin.');
      }
    }
    // Same error for unknown user / wrong password / disabled account
    if (!user || !user.passwordHash || !user.isActive || !(await this.passwords.verify(user.passwordHash, password))) {
      throw new UnauthorizedException('Wrong e-mail or password');
    }
    // Rows written before field encryption (or with an older key) are re-sealed now that we have the password.
    const upgrade = this.passwords.needsUpgrade(user.passwordHash) ? { passwordHash: await this.passwords.hash(password) } : {};
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), ...upgrade } });
    await this.activity.record(user.id, 'auth.login');
    const token = await this.jwt.signAsync({ sub: user.id, role: user.role });
    const publicUser = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: userPublicSelect });
    return { token, user: publicUser, first: !user.lastLoginAt };
  }

  /** The app is open. Answers how many days this person was away, on every device. */
  async seen(userId: string) {
    const { lastSeenAt } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { lastSeenAt: true } });
    await this.prisma.user.update({ where: { id: userId }, data: { lastSeenAt: new Date() } });
    return { awayDays: lastSeenAt ? Math.floor((Date.now() - lastSeenAt.getTime()) / 86_400_000) : 0 };
  }

  async changePassword(userId: string, current: string, next: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.passwordHash) throw new BadRequestException('You sign in with Google — there is no password to change');
    if (!(await this.passwords.verify(user.passwordHash, current))) {
      throw new UnauthorizedException('Current password is wrong');
    }
    if (current === next) throw new BadRequestException('Choose a password different from the current one');
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await this.passwords.hash(next), mustChangePassword: false } });
    await this.activity.record(userId, 'auth.password_changed');
  }

  /** Always answers the same way, so nobody can probe which e-mails have an account. */
  async forgot(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user || !user.passwordHash || !user.isActive) return; // Google-only accounts have no password to reset
    const token = randomBytes(32).toString('hex');
    await this.prisma.passwordResetToken.create({
      data: { tokenHash: sha256(token), userId: user.id, expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
    });
    const link = `${(process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',')[0]}/reset-password?token=${token}`;
    await this.mail.send(
      user.email,
      'Reset your CreaNova Hub password',
      `Hi ${user.name},\n\nSomeone (hopefully you) asked to reset your CreaNova Hub password.\nOpen this link within 1 hour to choose a new one:\n\n${link}\n\nIf it wasn't you, ignore this e-mail — your password stays the same.`,
      `<p>Hi ${escapeHtml(user.name)},</p><p>Someone (hopefully you) asked to reset your CreaNova Hub password.</p><p><a href="${escapeHtml(link)}" style="background:#1f8f97;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;display:inline-block">Choose a new password</a></p><p style="color:#6e6e73">The link works for 1 hour. If it wasn't you, ignore this e-mail.</p>`,
    ).catch((e) => this.log.error(`Reset e-mail failed: ${(e as Error).message}`));
    await this.activity.record(user.id, 'auth.reset_requested');
  }

  async reset(token: string, password: string) {
    const row = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: { select: { passwordHash: true, isActive: true } } } });
    if (!row || !row.user.passwordHash || !row.user.isActive || row.usedAt || row.expiresAt < new Date()) throw new BadRequestException('This link is invalid or has expired. Ask for a new one.');
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: row.userId }, data: { passwordHash: await this.passwords.hash(password), mustChangePassword: false } }),
      this.prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    ]);
    await this.activity.record(row.userId, 'auth.password_reset_done');
  }
}
