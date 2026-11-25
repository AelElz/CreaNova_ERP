import { Controller, Get, NotFoundException, Param, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import * as fs from 'fs';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { AssetsService } from './assets.service';
import { StorageService } from '../storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';

@Controller('assets')
export class AssetsController {
  constructor(private assets: AssetsService, private storage: StorageService, private prisma: PrismaService) {}

  @Get(':id/content')
  async content(@CurrentUser() me: AuthUser, @Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    await this.storage.send(await this.assets.getReadable(me, id), req, res, false);
  }

  @Get(':id/download')
  async download(@CurrentUser() me: AuthUser, @Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    await this.storage.send(await this.assets.getReadable(me, id), req, res, true);
  }

  @Get(':id/thumbnail')
  async thumbnail(@CurrentUser() me: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const asset = await this.assets.getReadable(me, id);
    if (!asset.thumbnailKey || !fs.existsSync(this.storage.abs(asset.thumbnailKey))) throw new NotFoundException();
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.sendFile(this.storage.abs(asset.thumbnailKey));
  }

  /** Avatars are visible to every signed-in member. */
  @Get('avatar/:userId')
  async avatar(@Param('userId') userId: string, @Res() res: Response) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { avatarKey: true } });
    if (!u?.avatarKey || !fs.existsSync(this.storage.abs(u.avatarKey))) throw new NotFoundException();
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.sendFile(this.storage.abs(u.avatarKey));
  }
}
