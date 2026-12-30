import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Brand, ProjectStatus } from '@prisma/client';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { ProjectsService } from './projects.service';
import { CreateProjectDto, UpdateProjectDto } from './projects.dto';

@Controller('projects')
export class ProjectsController {
  constructor(private projects: ProjectsService) {}

  @Get()
  list(@CurrentUser() me: AuthUser, @Query('q') q?: string, @Query('status') status?: ProjectStatus, @Query('brand') brand?: Brand) {
    return this.projects.list(me, q, status, brand);
  }

  @Get(':slug')
  bySlug(@CurrentUser() me: AuthUser, @Param('slug') slug: string) {
    return this.projects.bySlug(me, slug);
  }

  @Get(':id/assets')
  assets(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.projects.assets(me, id);
  }

  @Post()
  create(@CurrentUser() me: AuthUser, @Body() dto: CreateProjectDto) {
    return this.projects.create(me, dto);
  }

  @Patch(':id')
  update(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: UpdateProjectDto) {
    return this.projects.update(me, id, dto);
  }
}
