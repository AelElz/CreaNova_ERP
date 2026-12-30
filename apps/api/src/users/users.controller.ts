import {
  BadRequestException, Body, Controller, Get, Param, Patch, Post, Query, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { UsersService } from './users.service';
import { AdminUpdateUserDto, AcceptTermsDto, CompleteProfileDto, CreateUserDto, ResetPasswordDto, UpdateProfileDto } from './users.dto';
import { ActivityService } from '../activity/activity.service';
import { StorageService } from '../storage/storage.service';
import { ChatService } from '../chat/chat.service';

@Controller('users')
export class UsersController {
  constructor(private users: UsersService, private activity: ActivityService, private storage: StorageService, private chat: ChatService) {}

  /** Team directory (everyone can see who is in the team). */
  @Get()
  list(@CurrentUser() me: AuthUser, @Query('all') all?: string) {
    return this.users.list(me.role === Role.ADMIN && all === '1');
  }

  @Get('by-username/:username')
  byUsername(@Param('username') username: string) {
    return this.users.byUsername(username.toLowerCase());
  }

  @Get(':id/portfolio')
  portfolio(@CurrentUser() me: AuthUser, @Param('id') id: string, @Query('cursor') cursor?: string) {
    return this.users.portfolio(me.id, id, cursor);
  }

  @Patch('me')
  updateMe(@CurrentUser() me: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.users.update(me.id, dto);
  }

  @Post('me/profile')
  completeProfile(@CurrentUser() me: AuthUser, @Body() dto: CompleteProfileDto) {
    return this.users.completeProfile(me.id, dto);
  }

  /** Existing members, when the terms changed. The DTO only lets a real "yes" through. */
  @Post('me/terms')
  async acceptTerms(@CurrentUser() me: AuthUser, @Body() _dto: AcceptTermsDto) {
    await this.users.acceptTerms(me.id);
    return { ok: true };
  }

  @Post('me/avatar')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 } }))
  async avatar(@CurrentUser() me: AuthUser, @UploadedFile() file?: Express.Multer.File) {
    if (!file || !file.mimetype.startsWith('image/')) throw new BadRequestException('Send an image');
    const key = await this.storage.saveAvatar(me.id, file.buffer);
    return this.users.setAvatar(me.id, key);
  }

  // ── Admin ───────────────────────────────────────────────────────────
  @Roles(Role.ADMIN)
  @Post()
  async create(@CurrentUser() me: AuthUser, @Body() dto: CreateUserDto) {
    const user = await this.users.create(dto);
    await this.chat.joinGeneral(user.id);
    await this.activity.record(me.id, 'user.created', 'user', user.id, { username: user.username });
    return user;
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  async update(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: AdminUpdateUserDto) {
    const user = await this.users.update(id, dto);
    await this.activity.record(me.id, 'user.updated', 'user', id, { ...dto });
    return user;
  }

  /** Admin sets a new password. The old one is never visible (only its argon2 hash exists). */
  @Roles(Role.ADMIN)
  @Post(':id/reset-password')
  async resetPassword(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: ResetPasswordDto) {
    await this.users.resetPassword(id, dto.password);
    await this.activity.record(me.id, 'user.password_reset', 'user', id);
    return { ok: true };
  }
}
