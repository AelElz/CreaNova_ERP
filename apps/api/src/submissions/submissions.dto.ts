import { ReviewStatus, SubmissionType } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUrl, MaxLength, MinLength } from 'class-validator';

export class CreateSubmissionDto {
  @IsString() projectId: string;
  @IsString() @MinLength(2) @MaxLength(160) title: string;
  @IsOptional() @IsString() @MaxLength(4000) note?: string;
  @IsOptional() @IsEnum(SubmissionType) type?: SubmissionType;
  @IsOptional() @IsUrl({ require_protocol: true }) externalUrl?: string;
}

export class ReviewDto {
  @IsEnum(ReviewStatus) status: ReviewStatus;
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class CommentDto {
  @IsString() @MinLength(1) @MaxLength(2000) body: string;
}
