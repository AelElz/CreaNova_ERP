import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { SubmissionsController } from './submissions.controller';
import { SubmissionsService } from './submissions.service';
import { LibraryModule, multerFactory } from '../library/library.module';

@Module({
  imports: [LibraryModule, MulterModule.registerAsync(multerFactory)],
  controllers: [SubmissionsController],
  providers: [SubmissionsService],
})
export class SubmissionsModule {}
