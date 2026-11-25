import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query, UploadedFiles, UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ReviewStatus, Role, SubmissionType } from '@prisma/client';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { SubmissionsService } from './submissions.service';
import { CommentDto, CreateSubmissionDto, ReviewDto } from './submissions.dto';

@Controller('submissions')
export class SubmissionsController {
  constructor(private submissions: SubmissionsService) {}

  /** The team feed — newest deliveries first (cursor pagination). */
  @Get()
  feed(
    @Query('cursor') cursor?: string,
    @Query('take') take?: string,
    @Query('projectId') projectId?: string,
    @Query('authorId') authorId?: string,
    @Query('type') type?: SubmissionType,
    @Query('review') review?: ReviewStatus,
  ) {
    return this.submissions.feed({ cursor, take: take ? parseInt(take, 10) : undefined, projectId, authorId, type, review });
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.submissions.get(id);
  }

  /** Post a delivery: project + title + note + files (multipart "files"). */
  @Post()
  @UseInterceptors(FilesInterceptor('files', 50))
  create(@CurrentUser() me: AuthUser, @Body() dto: CreateSubmissionDto, @UploadedFiles() files: Express.Multer.File[]) {
    return this.submissions.create(me, dto, files);
  }

  @Roles(Role.ADMIN)
  @Patch(':id/review')
  review(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: ReviewDto) {
    return this.submissions.review(me, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.submissions.remove(me, id);
  }

  @Get(':id/comments')
  comments(@Param('id') id: string) {
    return this.submissions.comments(id);
  }

  @Post(':id/comments')
  comment(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: CommentDto) {
    return this.submissions.addComment(me, id, dto.body);
  }
}
