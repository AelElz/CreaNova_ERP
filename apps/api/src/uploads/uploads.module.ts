import { Module } from '@nestjs/common';
import { UploadsController } from './uploads.controller';
import { LibraryModule } from '../library/library.module';

@Module({ imports: [LibraryModule], controllers: [UploadsController] })
export class UploadsModule {}
