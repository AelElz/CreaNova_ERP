import { BadRequestException, Body, ConflictException, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { Prisma, Role } from '@prisma/client';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

class Assignment {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(40) @ArrayUnique() @IsString({ each: true }) roles: string[];
}

class ApproveProfile extends Assignment {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) @Matches(/\S/) name?: string;
  @IsOptional() @IsString() @Matches(/^[a-z0-9._-]{3,30}$/) username?: string;
  @IsOptional() @IsString() @MaxLength(80) jobTitle?: string;
}

@Controller('access')
@Roles(Role.ADMIN)
export class AccessController {
  constructor(private db: PrismaService) {}

  @Get('pending-count')
  async pendingCount() {
    return { count: await this.db.accessRequest.count({ where: { rejected: false } }) };
  }

  @Get('pending')
  async pending() {
    const [requests, roles] = await Promise.all([
      this.db.accessRequest.findMany({ where: { rejected: false }, orderBy: { createdAt: 'asc' } }),
      this.db.studioRole.findMany({ orderBy: { label: 'asc' } }),
    ]);
    return { requests, roles: [...roles, { key: 'admin', label: 'Admin' }] };
  }

  @Get()
  async list() {
    const [roles, requests, members] = await Promise.all([
      this.db.studioRole.findMany({ orderBy: { label: 'asc' } }),
      this.db.accessRequest.findMany({ where: { rejected: false }, orderBy: { createdAt: 'asc' } }),
      this.db.user.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, email: true, role: true, studioRoles: { select: { key: true } } } }),
    ]);
    return { roles: [...roles, { key: 'admin', label: 'Admin' }], requests, members };
  }

  private async assignment(tx: Prisma.TransactionClient, roles: string[]) {
    const keys = roles.filter(k => k !== 'admin');
    if (await tx.studioRole.count({ where: { key: { in: keys } } }) !== keys.length) throw new BadRequestException('Unknown role');
    return { role: roles.includes('admin') ? Role.ADMIN : Role.MEMBER, keys: keys.map(key => ({ key })) };
  }

  @Post('requests/:subject/approve')
  approve(@Param('subject') subject: string, @Body() dto: ApproveProfile, @CurrentUser() actor: AuthUser) {
    return this.db.$transaction(async tx => {
      const request = await tx.accessRequest.findUnique({ where: { subject } });
      if (!request || request.rejected) throw new ConflictException('Request is no longer pending');
      if (!(await tx.accessRequest.deleteMany({ where: { subject, rejected: false, email: request.email } })).count) throw new ConflictException();
      if (await tx.user.findFirst({ where: { OR: [{ email: request.email }, { googleId: subject }] } })) throw new ConflictException('Account already exists');
      const { role, keys } = await this.assignment(tx, dto.roles);
      if (dto.username && await tx.user.findUnique({ where: { username: dto.username } })) throw new ConflictException('That profile username is taken');
      const user = await tx.user.create({ data: { email: request.email, googleId: subject, name: dto.name?.trim() || request.name, jobTitle: dto.jobTitle?.trim() || null,
        username: dto.username ?? 'studio-' + randomUUID().slice(0, 18), role, studioRoles: { connect: keys } }, select: { id: true, username: true } });
      const general = await tx.channel.findFirst({ where: { type: 'PUBLIC', name: 'general' } });
      if (general) await tx.channelMember.create({ data: { channelId: general.id, userId: user.id } });
      await tx.activity.create({ data: { userId: actor.id, action: 'access.approved', entityId: user.id, meta: { roles: dto.roles } } });
      return user;
    });
  }

  @Post('requests/:subject/reject')
  reject(@Param('subject') subject: string, @CurrentUser() actor: AuthUser) {
    return this.db.$transaction(async tx => {
      if (!(await tx.accessRequest.updateMany({ where: { subject, rejected: false }, data: { rejected: true } })).count) throw new ConflictException();
      await tx.activity.create({ data: { userId: actor.id, action: 'access.rejected', entityId: subject } });
      return { ok: true };
    });
  }

  @Put('members/:id/roles')
  update(@Param('id') id: string, @Body() dto: Assignment, @CurrentUser() actor: AuthUser) {
    if (actor.id === id && !dto.roles.includes('admin')) throw new BadRequestException('Ask another admin to change your admin access');
    return this.db.$transaction(async tx => {
      const { role, keys } = await this.assignment(tx, dto.roles);
      await tx.user.update({ where: { id }, data: { role, studioRoles: { set: keys } } });
      await tx.activity.create({ data: { userId: actor.id, action: 'access.roles_updated', entityId: id, meta: { roles: dto.roles } } });
      return { ok: true };
    });
  }
}
