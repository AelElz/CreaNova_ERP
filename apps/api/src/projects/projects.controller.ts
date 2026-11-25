import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Brand, ProjectStatus } from '@prisma/client';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { ProjectsService } from './projects.service';
import { CreateProjectDto, UpdateProjectDto } from './projects.dto';

@Controller('projects')
export class ProjectsController {
  constructor(private projects: ProjectsService) {}

  @Get()
  list(@Query('q') q?: string, @Query('status') status?: ProjectStatus, @Query('brand') brand?: Brand) {
    return this.projects.list(q, status, brand);
  }

  @Get(':slug')
  bySlug(@Param('slug') slug: string) {
    return this.projects.bySlug(slug);
  }

  @Get(':id/assets')
  assets(@Param('id') id: string) {
    return this.projects.assets(id);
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
