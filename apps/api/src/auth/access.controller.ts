import { BadRequestException, Body, ConflictException, Controller, Get, NotFoundException, Param, Post, Put, Res } from '@nestjs/common';
import type { Response } from 'express';
import * as fs from 'node:fs';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { Prisma, Role } from '@prisma/client';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { usernameFromEmail } from './google-login.service';
import { StorageService } from '../storage/storage.service';

/** What admins see of a request — never the password hash. */
const requestSelect = {
  subject: true, email: true, name: true, createdAt: true, phone: true, roleKey: true, photoKey: true,
} satisfies Prisma.AccessRequestSelect;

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
  constructor(private db: PrismaService, private storage: StorageService) {}

  @Get('pending-count')
  async pendingCount() {
    return { count: await this.db.accessRequest.count({ where: { rejected: false } }) };
  }

  @Get('pending')
  async pending() {
    const [requests, roles] = await Promise.all([
      this.db.accessRequest.findMany({ select: requestSelect, where: { rejected: false }, orderBy: { createdAt: 'asc' } }),
      this.db.studioRole.findMany({ orderBy: { label: 'asc' } }),
    ]);
    return { requests, roles: [...roles, { key: 'admin', label: 'Admin' }] };
  }

  @Get()
  async list() {
    const [roles, requests, members] = await Promise.all([
      this.db.studioRole.findMany({ orderBy: { label: 'asc' } }),
      this.db.accessRequest.findMany({ select: requestSelect, where: { rejected: false }, orderBy: { createdAt: 'asc' } }),
      this.db.user.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, email: true, phone: true, role: true, studioRoles: { select: { key: true } } } }),
    ]);
    return { roles: [...roles, { key: 'admin', label: 'Admin' }], requests, members };
  }

  private async assignment(tx: Prisma.TransactionClient, roles: string[]) {
    const keys = roles.filter(k => k !== 'admin');
    if (await tx.studioRole.count({ where: { key: { in: keys } } }) !== keys.length) throw new BadRequestException('Unknown role');
    return { role: roles.includes('admin') ? Role.ADMIN : Role.MEMBER, keys: keys.map(key => ({ key })) };
  }

  @Get('requests/:subject/photo')
  async photo(@Param('subject') subject: string, @Res() res: Response) {
    const request = await this.db.accessRequest.findUnique({ where: { subject }, select: { photoKey: true } });
    if (!request?.photoKey || !fs.existsSync(this.storage.abs(request.photoKey))) throw new NotFoundException();
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(this.storage.abs(request.photoKey));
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
      // Sign-up form: they sign in with the password they chose. Otherwise the subject is their Google id.
      const login = request.passwordHash
        ? { passwordHash: request.passwordHash, phone: request.phone, avatarKey: request.photoKey, termsAcceptedAt: request.termsAcceptedAt, termsVersion: request.termsVersion }
        : { googleId: subject, needsProfile: true }; // they complete their profile at the next sign-in
      let username = dto.username;
      if (!username && !request.passwordHash) {
        username = usernameFromEmail(request.email);
        if (await tx.user.findUnique({ where: { username } })) username = usernameFromEmail(request.email, '-' + randomUUID().slice(0, 6));
      }
      const user = await tx.user.create({ data: { email: request.email, ...login, name: dto.name?.trim() || request.name, jobTitle: dto.jobTitle?.trim() || null,
        username: username ?? 'studio-' + randomUUID().slice(0, 18), role, studioRoles: { connect: keys } }, select: { id: true, username: true } });
      const general = await tx.channel.findFirst({ where: { type: 'PUBLIC', name: 'general' } });
      if (general) await tx.channelMember.create({ data: { channelId: general.id, userId: user.id } });
      await tx.activity.create({ data: { userId: actor.id, action: 'access.approved', entityId: user.id, meta: { roles: dto.roles } } });
      return user;
    });
  }

  @Post('requests/:subject/reject')
  async reject(@Param('subject') subject: string, @CurrentUser() actor: AuthUser) {
    const form = await this.db.accessRequest.findFirst({ where: { subject, passwordHash: { not: null } }, select: { photoKey: true } });
    if (form) {
      // Sign-up form: keep none of the person's details once refused.
      await this.db.$transaction(async tx => {
        if (!(await tx.accessRequest.deleteMany({ where: { subject } })).count) throw new ConflictException();
        await tx.activity.create({ data: { userId: actor.id, action: 'access.rejected', entityId: subject } });
      });
      await this.storage.removeLocal(form.photoKey);
      return { ok: true };
    }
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
