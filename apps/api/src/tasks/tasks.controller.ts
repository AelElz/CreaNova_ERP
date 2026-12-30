import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { TaskPriority, TaskStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { TasksService } from './tasks.service';

class CreateTaskDto {
  @IsString() projectId: string;
  @IsString() @MinLength(1) @MaxLength(200) title: string;
  @IsOptional() @IsString() @MaxLength(10000) description?: string;
  @IsOptional() @IsIn(Object.values(TaskStatus)) status?: TaskStatus;
  @IsOptional() @IsIn(Object.values(TaskPriority)) priority?: TaskPriority;
  @IsOptional() @IsString() assigneeId?: string | null;
  @IsOptional() @IsString() dueDate?: string | null;
}
class UpdateTaskDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(10000) description?: string | null;
  @IsOptional() @IsIn(Object.values(TaskStatus)) status?: TaskStatus;
  @IsOptional() @IsIn(Object.values(TaskPriority)) priority?: TaskPriority;
  @IsOptional() @IsString() assigneeId?: string | null;
  @IsOptional() @IsString() dueDate?: string | null;
  @IsOptional() @Type(() => Number) @IsNumber() sortOrder?: number;
  @IsOptional() @IsString() submissionId?: string | null;
}
class CommentDto {
  @IsString() @MinLength(1) @MaxLength(4000) body: string;
}

@Controller()
export class TasksController {
  constructor(private tasks: TasksService) {}

  @Get('tasks')
  list(@CurrentUser() me: AuthUser, @Query('assignee') assignee?: string, @Query('projectId') projectId?: string, @Query('status') status?: string, @Query('q') q?: string, @Query('open') open?: string) {
    return this.tasks.list(me, { assignee, projectId, status, q, open });
  }
  @Get('tasks/:id') get(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.tasks.get(me, id); }
  @Post('tasks') create(@CurrentUser() me: AuthUser, @Body() dto: CreateTaskDto) { return this.tasks.create(me, dto); }
  @Patch('tasks/:id') update(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: UpdateTaskDto) { return this.tasks.update(me, id, dto); }
  @Delete('tasks/:id') remove(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.tasks.remove(me, id); }
  @Post('tasks/:id/comments') comment(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: CommentDto) { return this.tasks.comment(me, id, dto.body); }

  @Get('calendar')
  calendar(@CurrentUser() me: AuthUser, @Query('from') from: string, @Query('to') to: string, @Query('mine') mine?: string) {
    return this.tasks.calendar(me, from, to, mine === '1');
  }
}
