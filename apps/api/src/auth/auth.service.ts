import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from './password.service';
import { ActivityService } from '../activity/activity.service';
import { userPublicSelect } from '../common/selects';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private passwords: PasswordService,
    private activity: ActivityService,
  ) {}

  async login(identifier: string, password: string) {
    const id = identifier.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({ where: { OR: [{ email: id }, { username: id }] } });
    // Same error for unknown user / wrong password / disabled account
    if (!user || !user.passwordHash || !user.isActive || !(await this.passwords.verify(user.passwordHash, password))) {
      throw new UnauthorizedException('Wrong e-mail or password');
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.activity.record(user.id, 'auth.login');
    const token = await this.jwt.signAsync({ sub: user.id, role: user.role });
    const publicUser = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: userPublicSelect });
    return { token, user: publicUser };
  }

  async changePassword(userId: string, current: string, next: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.passwordHash && !(await this.passwords.verify(user.passwordHash, current))) {
      throw new UnauthorizedException('Current password is wrong');
    }
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await this.passwords.hash(next) } });
    await this.activity.record(userId, 'auth.password_changed');
  }
}
