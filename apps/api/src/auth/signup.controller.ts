import { Body, Controller, Get, HttpCode, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators';
import { SignupDto, SignupService } from './signup.service';

@Public()
@Controller('auth/signup')
export class SignupController {
  constructor(private signup: SignupService) {}

  /** Studio roles for the form's list. "Admin" is never offered. */
  @Get('roles')
  roles() {
    return this.signup.roles();
  }

  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  @Post()
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 10, fieldSize: 4096 } }))
  request(@Body() dto: SignupDto, @UploadedFile() photo?: Express.Multer.File) {
    return this.signup.request(dto, photo);
  }
}
