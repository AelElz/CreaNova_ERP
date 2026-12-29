import { Module } from '@nestjs/common';
import { SharedController, SharesController } from './shares.controller';
import { SharesService } from './shares.service';

@Module({ controllers: [SharesController, SharedController], providers: [SharesService] })
export class SharesModule {}
