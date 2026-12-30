import { Brand, Role } from '@prisma/client';
import { Equals, IsBoolean, IsEmail, IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateUserDto {
  @IsEmail() email: string;
  @IsString() @Matches(/^[a-z0-9._-]{3,30}$/, { message: 'username: 3-30 chars, lowercase letters, numbers, . _ -' }) username: string;
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsString() @MinLength(8) password: string;
  @IsOptional() @IsEnum(Role) role?: Role;
  @IsOptional() @IsEnum(Brand) brand?: Brand;
  @IsOptional() @IsString() @MaxLength(80) jobTitle?: string;
}

export class AdminUpdateUserDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsEnum(Role) role?: Role;
  @IsOptional() @IsEnum(Brand) brand?: Brand;
  @IsOptional() @IsString() @MaxLength(80) jobTitle?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateProfileDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @IsOptional() @IsString() @MaxLength(80) jobTitle?: string;
  @IsOptional() @IsString() @MaxLength(500) bio?: string;
}

/** The form a new Google member fills in once. The last name may stay empty. */
export class CompleteProfileDto {
  @IsString() @Matches(/\S/) @MaxLength(40) firstName: string;
  @IsOptional() @IsString() @MaxLength(39) lastName?: string;
  @IsString() @Matches(/^[a-z0-9._-]{3,30}$/, { message: 'username: 3-30 chars, lowercase letters, numbers, . _ -' }) username: string;
  @IsOptional() @IsString() @MaxLength(80) jobTitle?: string;
  @Equals(true, { message: 'Accept the terms and conditions to continue' }) terms: boolean;
}

export class AcceptTermsDto {
  @Equals(true, { message: 'Accept the terms and conditions to continue' }) terms: boolean;
}

export class ResetPasswordDto {
  @IsString() @MinLength(8) password: string;
}
