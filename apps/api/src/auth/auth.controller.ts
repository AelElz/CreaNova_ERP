import { Body, Controller, Get, HttpCode, NotImplementedException, Post, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { IsEmail, IsString, MinLength } from 'class-validator';
import { AuthService } from './auth.service';
import { CurrentUser, Public, type AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { userPublicSelect } from '../common/selects';

class LoginDto {
  @IsString() identifier: string; // e-mail or username
  @IsString() password: string;
}
class ForgotDto {
  @IsEmail() email: string;
}
class ResetDto {
  @IsString() token: string;
  @IsString() @MinLength(8) password: string;
}
class ChangePasswordDto {
  @IsString() current: string;
  @IsString() @MinLength(8) next: string;
}

const cookieName = () => process.env.COOKIE_NAME ?? 'cnh_session';
const cookieOpts = () => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 7 * 24 * 3600 * 1000,
});

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private prisma: PrismaService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.login(dto.identifier, dto.password);
    res.cookie(cookieName(), token, cookieOpts());
    return { user };
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(cookieName(), { path: '/' });
    return { ok: true };
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: userPublicSelect });
  }

  @Post('change-password')
  @HttpCode(200)
  async changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    await this.auth.changePassword(user.id, dto.current, dto.next);
    return { ok: true };
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('forgot')
  @HttpCode(200)
  async forgot(@Body() dto: ForgotDto) {
    await this.auth.forgot(dto.email);
    return { ok: true };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('reset')
  @HttpCode(200)
  async reset(@Body() dto: ResetDto) {
    await this.auth.reset(dto.token, dto.password);
    return { ok: true };
  }

  /** Tells the login page whether to show the "Continue with Google" button. */
  @Public()
  @Get('providers')
  providers() {
    return { password: true, google: process.env.GOOGLE_AUTH_ENABLED === 'true' && !!process.env.GOOGLE_CLIENT_ID };
  }

  // ── Google sign-in: placeholder, wired later (GOOGLE_* variables in .env) ──
  @Public()
  @Get('google')
  google() {
    throw new NotImplementedException('Google sign-in is not enabled yet. Fill GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in .env.');
  }

  @Public()
  @Get('google/callback')
  googleCallback() {
    throw new NotImplementedException('Google sign-in is not enabled yet.');
  }
}
