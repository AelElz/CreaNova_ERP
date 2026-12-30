import { Brand, ProjectStatus } from '@prisma/client';
import { Equals, IsArray, IsBoolean, IsDateString, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateProjectDto {
  @IsString() @MinLength(2) @MaxLength(120) name: string;
  @IsOptional() @IsString() @MaxLength(120) client?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsEnum(Brand) brand?: Brand;
  @IsOptional() @IsDateString() dueDate?: string;
  /** Paste an existing Google Drive folder link to link the project to it. */
  @IsOptional() @IsString() driveFolderUrl?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) memberIds?: string[];
  /** Only for me: nobody else sees it or hears about it. */
  @IsOptional() @IsBoolean() isPrivate?: boolean;
}

export class UpdateProjectDto {
  /** Publishing goes one way: once the team can work in it, it stays theirs. */
  @IsOptional() @Equals(false, { message: 'A published project cannot become private again' }) isPrivate?: false;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(120) client?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsEnum(Brand) brand?: Brand;
  @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsString() driveFolderUrl?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) memberIds?: string[];
}
