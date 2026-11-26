import { Global, Module } from '@nestjs/common';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { ChatController } from './chat.controller';
import { RealtimeService } from './realtime.service';

@Global()
@Module({ providers: [ChatGateway, ChatService, RealtimeService], controllers: [ChatController], exports: [ChatService, RealtimeService] })
export class ChatModule {}
