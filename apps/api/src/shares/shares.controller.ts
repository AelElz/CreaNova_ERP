import { Body, Controller, Delete, Get, Header, NotFoundException, Param, Post, Query, Req, Res } from '@nestjs/common';
import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import * as fs from 'fs';
import { CurrentUser, Public, type AuthUser } from '../common/decorators';
import { StorageService } from '../storage/storage.service';
import { SharesService } from './shares.service';

class ShareDto {
  @IsOptional() @IsString() folderId?: string;
  @IsOptional() @IsString() assetId?: string;
  @IsOptional() @IsString() projectId?: string;
  @IsOptional() @IsEmail() @MaxLength(254) email?: string;
}

@Controller('shares')
export class SharesController {
  constructor(private shares: SharesService) {}

  @Get('overview')
  overview(@CurrentUser() me: AuthUser) {
    return this.shares.overview(me);
  }

  @Get()
  list(@CurrentUser() me: AuthUser, @Query('folderId') folderId?: string, @Query('assetId') assetId?: string, @Query('projectId') projectId?: string) {
    return this.shares.list(me, { folderId, assetId, projectId });
  }

  @Post()
  create(@CurrentUser() me: AuthUser, @Body() dto: ShareDto) {
    return this.shares.create(me, dto, dto.email);
  }

  @Delete(':id')
  remove(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.shares.remove(me, id);
  }
}

/** What a client sees with a link: no account needed. The service checks the link on every request. */
@Public()
@Controller('shared/:token')
export class SharedController {
  constructor(private shares: SharesService, private storage: StorageService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  open(@Param('token') token: string, @Query('folder') folder?: string) {
    return this.shares.open(token, folder);
  }

  @Get('files/:id/content')
  async content(@Param('token') token: string, @Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    await this.storage.send(await this.shares.file(token, id), req, res, false);
  }

  @Get('files/:id/download')
  async download(@Param('token') token: string, @Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    await this.storage.send(await this.shares.file(token, id), req, res, true);
  }

  @Get('files/:id/thumbnail')
  async thumbnail(@Param('token') token: string, @Param('id') id: string, @Res() res: Response) {
    const asset = await this.shares.file(token, id);
    if (!asset.thumbnailKey || !fs.existsSync(this.storage.abs(asset.thumbnailKey))) throw new NotFoundException();
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(this.storage.abs(asset.thumbnailKey));
  }
}
