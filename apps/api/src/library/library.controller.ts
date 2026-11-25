import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query, UploadedFiles, UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { LibraryService } from './library.service';
import { AssetsService } from './assets.service';
import { PrismaService } from '../prisma/prisma.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';

class FolderDto {
  @IsString() @MinLength(1) @MaxLength(120) name: string;
  @IsOptional() @IsString() parentId?: string;
  @IsOptional() @IsString() projectId?: string;
}
class RenameDto {
  @IsString() @MinLength(1) @MaxLength(120) name: string;
}
class UpdateAssetDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) name?: string;
  @IsOptional() @IsString() folderId?: string | null;
}

@Controller('library')
export class LibraryController {
  constructor(private library: LibraryService, private assets: AssetsService, private prisma: PrismaService) {}

  @Get()
  browse(@CurrentUser() me: AuthUser, @Query('folderId') folderId?: string, @Query('ownerId') ownerId?: string, @Query('q') q?: string) {
    return this.library.browse(me, this.library.resolveOwner(me, ownerId), folderId || undefined, q);
  }

  @Get('recent')
  recent(@CurrentUser() me: AuthUser, @Query('ownerId') ownerId?: string, @Query('take') take?: string) {
    return this.library.recent(me, ownerId, take ? parseInt(take, 10) : 24);
  }

  @Post('folders')
  createFolder(@CurrentUser() me: AuthUser, @Body() dto: FolderDto) {
    return this.library.createFolder(me, dto.name, dto.parentId, dto.projectId);
  }

  @Patch('folders/:id')
  renameFolder(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: RenameDto) {
    return this.library.renameFolder(me, id, dto.name);
  }

  @Delete('folders/:id')
  deleteFolder(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.library.deleteFolder(me, id);
  }

  @Post('upload')
  @UseInterceptors(FilesInterceptor('files', 50))
  async upload(@CurrentUser() me: AuthUser, @UploadedFiles() files: Express.Multer.File[], @Body('folderId') folderId?: string) {
    if (!files?.length) throw new BadRequestException('No files received');
    if (folderId) {
      const f = await this.prisma.folder.findUnique({ where: { id: folderId } });
      if (!f || f.ownerId !== me.id) throw new NotFoundException('Folder not found');
    }
    return this.assets.createFromUploads(me, files, { folderId: folderId || null });
  }

  @Patch('assets/:id')
  updateAsset(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: UpdateAssetDto) {
    return this.library.updateAsset(me, id, dto);
  }

  @Delete('assets/:id')
  deleteAsset(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.library.deleteAsset(me, id);
  }
}
