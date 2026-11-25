import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { StorageService } from '../storage/storage.service';
import { LibraryController } from './library.controller';
import { AssetsController } from './assets.controller';
import { LibraryService } from './library.service';
import { AssetsService } from './assets.service';

export const multerFactory = {
  useFactory: (storage: StorageService) => ({
    storage: storage.multerEngine(),
    limits: { fileSize: Number(process.env.MAX_UPLOAD_MB ?? 20480) * 1024 * 1024, files: 50 },
  }),
  inject: [StorageService],
};

@Module({
  imports: [MulterModule.registerAsync(multerFactory)],
  controllers: [LibraryController, AssetsController],
  providers: [LibraryService, AssetsService],
  exports: [AssetsService],
})
export class LibraryModule {}
