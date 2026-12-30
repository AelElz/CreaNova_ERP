import { Body, ConflictException, Controller, ForbiddenException, Get, Header, HttpCode, Logger, Post, Req, Res } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { GoogleLoginService, googleEnabled } from './google-login.service';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { csrfConfig, csrfCookieOptions, issueCsrfToken } from '../security/csrf';
import { IsEmail, IsString, MinLength } from 'class-validator';
import { AuthService } from './auth.service';
import { renewSession, sessionCookieName, sessionCookieOptions, setSessionCookie } from './session';
import { CurrentUser, Public, type AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { userPublicSelect } from '../common/selects';
import { TERMS_VERSION } from '../common/terms';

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

const csrf = csrfConfig();

@Controller('auth')
export class AuthController {
  private log = new Logger('GoogleLogin');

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
    const { token, user, first } = await this.auth.login(dto.identifier, dto.password);
    setSessionCookie(res, this.jwt, token);
    // New session → new CSRF secret, so a token planted before sign-in is worthless afterwards.
    return { user, first, csrfToken: issueCsrfToken(req, res, csrf, true) };
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    const { maxAge: _c, ...csrfCookie } = csrfCookieOptions(csrf);
    res.clearCookie(sessionCookieName(), sessionCookieOptions());
    res.clearCookie(csrf.cookieName, csrfCookie);
    return { ok: true };
  }

  /** Who is signed in. The app asks this every time it opens, so this is also where the session is renewed. */
  @Get('me')
  @Header('Cache-Control', 'no-store')
  async me(@CurrentUser() user: AuthUser, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await renewSession(req, res, this.jwt, user);
    const { termsVersion, ...me } = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { ...userPublicSelect, termsVersion: true } });
    return { ...me, needsTerms: termsVersion < TERMS_VERSION };
  }

  @Post('seen')
  @HttpCode(200)
  seen(@CurrentUser() user: AuthUser) {
    return this.auth.seen(user.id);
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
    res.cookie('cnh_google_flow', binding, { ...sessionCookieOptions(), maxAge: 600000 });
    res.set('Cache-Control', 'no-store').redirect(url);
  }

  @Public()
  @Get('google/callback')
  async googleCallback(@Req() req: Request, @Res() res: Response) {
    const home = (process.env.WEB_ORIGIN || 'http://localhost:3000').split(',')[0];
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    res.clearCookie('cnh_google_flow', { path: '/' });
    let user: Awaited<ReturnType<GoogleLoginService['finish']>>;
    try {
      user = await this.googleLogin.finish(req.cookies?.cnh_google_flow, req.query.state, req.query.code);
    } catch (e) {
      // This is a page load, not an API call: go back to the sign-in page, which explains what happened.
      const reason = e instanceof ConflictException ? 'exists' : e instanceof ForbiddenException ? 'blocked' : 'google';
      if (reason === 'google') this.log.warn(`Google sign-in failed: ${(e as Error).message}`);
      return res.redirect(home + '/login?error=' + reason);
    }
    if (!user) return res.redirect(home + '/login?access=pending');
    const token = await this.jwt.signAsync({ sub: user.id, role: user.role });
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    setSessionCookie(res, this.jwt, token);
    issueCsrfToken(req, res, csrf, true);
    return res.redirect(home + (user.role === 'ADMIN' ? '/admin' : '/'));
  }
}
