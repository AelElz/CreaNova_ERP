import { Global, Module } from '@nestjs/common';
import { StorageService } from './storage.service';
import { DriveService } from './drive.service';

@Global()
@Module({ providers: [StorageService, DriveService], exports: [StorageService, DriveService] })
export class StorageModule {}
