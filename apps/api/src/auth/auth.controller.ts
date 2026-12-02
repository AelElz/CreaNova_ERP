import { Body, Controller, Get, Header, HttpCode, Post, Req, Res } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { GoogleLoginService, googleEnabled } from './google-login.service';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { csrfConfig, csrfCookieOptions, issueCsrfToken } from '../security/csrf';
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
/** Session cookie: HttpOnly (JavaScript — and so any XSS — can't read it), Secure over HTTPS, SameSite. */
const cookieOpts = () => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 7 * 24 * 3600 * 1000,
});
const csrf = csrfConfig();

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private prisma: PrismaService, private googleLogin: GoogleLoginService, private jwt: JwtService) {}

  /**
   * CSRF token for this browser. The secret half sits in an HttpOnly cookie; the token returned
   * here goes back in the X-CSRF-Token header on every POST/PUT/PATCH/DELETE.
   */
  @Public()
  @Get('csrf')
  @Header('Cache-Control', 'no-store')
  csrfToken(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return { csrfToken: issueCsrfToken(req, res, csrf) };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.login(dto.identifier, dto.password);
    res.cookie(cookieName(), token, cookieOpts());
    // New session → new CSRF secret, so a token planted before sign-in is worthless afterwards.
    return { user, csrfToken: issueCsrfToken(req, res, csrf, true) };
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    const { maxAge: _s, ...session } = cookieOpts();
    const { maxAge: _c, ...csrfCookie } = csrfCookieOptions(csrf);
    res.clearCookie(cookieName(), session);
    res.clearCookie(csrf.cookieName, csrfCookie);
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
    return { password: true, google: googleEnabled() };
  }

  @Public()
  @Get('google')
  async google(@Res() res: Response) {
    const { binding, url } = await this.googleLogin.start();
    res.cookie('cnh_google_flow', binding, { ...cookieOpts(), maxAge: 600000 });
    res.set('Cache-Control', 'no-store').redirect(url);
  }

  @Public()
  @Get('google/callback')
  async googleCallback(@Req() req: Request, @Res() res: Response) {
    const home = (process.env.WEB_ORIGIN || 'http://localhost:3000').split(',')[0];
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    res.clearCookie('cnh_google_flow', { path: '/' });
    const user = await this.googleLogin.finish(req.cookies?.cnh_google_flow, req.query.state, req.query.code);
    if (!user) return res.redirect(home + '/login?access=pending');
    const token = await this.jwt.signAsync({ sub: user.id, role: user.role });
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    res.cookie(cookieName(), token, cookieOpts());
    issueCsrfToken(req, res, csrf, true);
    return res.redirect(home + (user.role === 'ADMIN' ? '/admin' : '/'));
  }
}
