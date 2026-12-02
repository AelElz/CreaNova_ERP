import { ReviewStatus, SubmissionType } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUrl, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateSubmissionDto {
  @IsString() projectId: string;
  @IsOptional() @IsString() @MinLength(1) taskId?: string;
  @IsOptional() @IsString() @MinLength(1) previousDeliveryId?: string;
  @IsString() @MinLength(2) @MaxLength(160) title: string;
  @IsOptional() @IsString() @MaxLength(4000) note?: string;
  @IsOptional() @IsIn(Object.values(SubmissionType)) type?: SubmissionType;
  @IsOptional() @IsUrl({ require_protocol: true }) externalUrl?: string;
  /** Number of files the browser will upload next (resumable uploads). */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(50) fileCount?: number;
}

export class ReviewDto {
  @IsIn(Object.values(ReviewStatus)) status: ReviewStatus;
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class CommentDto {
  @IsString() @MinLength(1) @MaxLength(2000) body: string;
  @IsOptional() @IsString() assetId?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) timecodeSec?: number;
}

export class ResolveCommentDto {
  @IsBoolean() resolved: boolean;
}

export const EMOJIS = ['fire', 'heart', 'clap', 'eyes'] as const;
export class ReactionDto {
  @IsIn(EMOJIS as unknown as string[]) emoji: (typeof EMOJIS)[number];
}
