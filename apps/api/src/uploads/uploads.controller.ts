import {
  BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Post, Put, Query, Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import * as fs from 'fs';
import * as path from 'path';
import { randomBytes } from 'crypto';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { AssetsService } from '../library/assets.service';
import { kindFromMime, safeFileName } from '../common/util';

export const CHUNK_SIZE = 8 * 1024 * 1024;

class InitDto {
  @IsString() @MaxLength(200) name: string;
  @Type(() => Number) @IsInt() @Min(1) size: number;
  @IsOptional() @IsString() mimeType?: string;
  @IsOptional() @IsString() folderId?: string;
  @IsOptional() @IsString() submissionId?: string;
  @IsOptional() @IsIn(['chat', 'portfolio']) origin?: 'chat' | 'portfolio';
}

/**
 * Resumable chunked uploads:
 *   POST /uploads            → start, returns { id, received, chunkSize }
 *   PUT  /uploads/:id?offset → send the next chunk (application/octet-stream)
 *   GET  /uploads/:id        → how many bytes the server already has (resume)
 *   DELETE /uploads/:id      → cancel
 * When the last byte arrives the file becomes a normal Asset (thumbnail + Drive sync jobs run).
 */
@Controller('uploads')
export class UploadsController {
  constructor(private prisma: PrismaService, private storage: StorageService, private assets: AssetsService) {}

  private maxBytes() {
    return Number(process.env.MAX_UPLOAD_MB ?? 20480) * 1024 * 1024;
  }

  @Post()
  async init(@CurrentUser() me: AuthUser, @Body() dto: InitDto) {
    if (dto.size > this.maxBytes()) throw new BadRequestException(`File is larger than ${process.env.MAX_UPLOAD_MB ?? 20480} MB`);
    if (dto.origin === 'portfolio') {
      if (dto.folderId || dto.submissionId) throw new BadRequestException('Choose one upload destination');
      const mime = dto.mimeType || 'application/octet-stream';
      const kind = kindFromMime(mime, dto.name);
      const mediaMime = /^(image|video)\/[a-z0-9.+-]+$/i.test(mime) && !/svg|xml/i.test(mime);
      if ((!mediaMime && mime !== 'application/octet-stream') || (kind !== 'IMAGE' && kind !== 'VIDEO')) {
        throw new BadRequestException('Choose a photo or video for your portfolio');
      }
    }
    let projectId: string | null = null;
    if (dto.folderId) {
      const f = await this.prisma.folder.findUnique({ where: { id: dto.folderId } });
      if (!f || f.ownerId !== me.id) throw new NotFoundException('Folder not found');
    }
    if (dto.submissionId) {
      const s = await this.prisma.submission.findUnique({ where: { id: dto.submissionId } });
      if (!s || s.authorId !== me.id) throw new ForbiddenException('You can only add files to your own delivery');
      projectId = s.projectId;
    }
    const tmpKey = path.join('tmp', `${Date.now()}-${randomBytes(6).toString('hex')}.part`);
    fs.mkdirSync(path.dirname(this.storage.abs(tmpKey)), { recursive: true });
    fs.writeFileSync(this.storage.abs(tmpKey), '');
    const session = await this.prisma.uploadSession.create({
      data: {
        userId: me.id,
        name: dto.name,
        mimeType: dto.mimeType || 'application/octet-stream',
        size: BigInt(dto.size),
        tmpKey,
        folderId: dto.folderId ?? null,
        submissionId: dto.submissionId ?? null,
        projectId,
        origin: dto.origin ?? (dto.submissionId ? 'delivery' : 'library'),
      },
    });
    return { id: session.id, received: 0, chunkSize: CHUNK_SIZE };
  }

  private async own(me: AuthUser, id: string) {
    const s = await this.prisma.uploadSession.findUnique({ where: { id } });
    if (!s || s.userId !== me.id) throw new NotFoundException('Upload not found');
    return s;
  }

  @Get(':id')
  async status(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    const s = await this.own(me, id);
    return { id: s.id, received: Number(s.received), size: Number(s.size) };
  }

  @Put(':id')
  async chunk(@CurrentUser() me: AuthUser, @Param('id') id: string, @Query('offset') offsetRaw: string, @Req() req: Request) {
    const s = await this.own(me, id);
    const offset = Number(offsetRaw);
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || !body.length) throw new BadRequestException('Send the chunk as application/octet-stream');
    if (offset !== Number(s.received)) throw new ConflictException({ message: 'Offset mismatch', received: Number(s.received) });
    if (offset + body.length > Number(s.size)) throw new BadRequestException('Chunk goes past the end of the file');

    await fs.promises.appendFile(this.storage.abs(s.tmpKey), body);
    const received = offset + body.length;
    await this.prisma.uploadSession.update({ where: { id }, data: { received: BigInt(received) } });
    if (received < Number(s.size)) return { received, done: false };

    // Complete → move into the normal uploads area and register the asset
    const month = new Date().toISOString().slice(0, 7);
    const dir = path.join(this.storage.root, 'uploads', me.id, month);
    fs.mkdirSync(dir, { recursive: true });
    const finalPath = path.join(dir, `${Date.now()}-${randomBytes(4).toString('hex')}-${safeFileName(s.name)}`);
    await fs.promises.rename(this.storage.abs(s.tmpKey), finalPath);
    await this.prisma.uploadSession.delete({ where: { id } });
    const [asset] = await this.assets.createFromUploads(
      me,
      [{ originalname: s.name, mimetype: s.mimeType, size: Number(s.size), path: finalPath } as Express.Multer.File],
      { folderId: s.folderId, projectId: s.projectId, submissionId: s.submissionId, origin: s.origin },
    );
    return { received, done: true, asset };
  }

  @Delete(':id')
  async cancel(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    const s = await this.own(me, id);
    await this.storage.removeLocal(s.tmpKey);
    await this.prisma.uploadSession.delete({ where: { id } });
    return { ok: true };
  }
}
