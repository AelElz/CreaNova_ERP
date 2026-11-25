import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from '../auth/password.service';
import { userPublicSelect } from '../common/selects';
import { AdminUpdateUserDto, CreateUserDto, UpdateProfileDto } from './users.dto';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService, private passwords: PasswordService) {}

  list(includeInactive: boolean) {
    return this.prisma.user.findMany({
      where: includeInactive ? {} : { isActive: true },
      select: { ...userPublicSelect, _count: { select: { submissions: true, assets: true } } },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
    });
  }

  async byUsername(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: { ...userPublicSelect, _count: { select: { submissions: true, assets: true } } },
    });
    if (!user) throw new NotFoundException('Member not found');
    return user;
  }

  async create(dto: CreateUserDto) {
    try {
      return await this.prisma.user.create({
        data: {
          email: dto.email.toLowerCase(),
          username: dto.username.toLowerCase(),
          name: dto.name,
          role: dto.role,
          brand: dto.brand,
          jobTitle: dto.jobTitle,
          passwordHash: await this.passwords.hash(dto.password),
          mustChangePassword: true, // they choose their own password at first sign-in
        },
        select: userPublicSelect,
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('E-mail or username already used');
      }
      throw e;
    }
  }

  update(id: string, dto: AdminUpdateUserDto | UpdateProfileDto) {
    const data = { ...dto } as Prisma.UserUpdateInput;
    if ('email' in dto && dto.email) data.email = dto.email.toLowerCase();
    return this.prisma.user.update({ where: { id }, data, select: userPublicSelect });
  }

  async resetPassword(id: string, password: string) {
    await this.prisma.user.update({ where: { id }, data: { passwordHash: await this.passwords.hash(password), mustChangePassword: true } });
  }

  setAvatar(id: string, avatarKey: string) {
    return this.prisma.user.update({ where: { id }, data: { avatarKey }, select: userPublicSelect });
  }
}
