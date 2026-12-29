import { AccessController } from './access.controller';
import { GoogleLoginService } from './google-login.service';
import { SignupController } from './signup.controller';
import { SignupService } from './signup.service';
import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { SESSION_LIFETIME } from './session';

@Global()
@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: SESSION_LIFETIME as any },
    }),
  ],
  controllers: [AuthController, SignupController, AccessController],
  providers: [GoogleLoginService, SignupService, AuthService, PasswordService],
  exports: [AuthService, PasswordService],
})
export class AuthModule {}
