import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ChannelType } from '@prisma/client';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { ChatService } from './chat.service';

class CreateChannelDto {
  @IsString() @MinLength(1) @MaxLength(60) name: string;
  @IsOptional() @IsString() @MaxLength(250) topic?: string;
  @IsOptional() @IsIn([ChannelType.PUBLIC, ChannelType.PRIVATE]) type?: ChannelType;
  @IsOptional() @IsArray() @IsString({ each: true }) memberIds?: string[];
}
class DirectDto {
  @IsArray() @ArrayMaxSize(8) @IsString({ each: true }) userIds: string[];
}
class UpdateChannelDto {
  @IsOptional() @IsString() @MaxLength(60) name?: string;
  @IsOptional() @IsString() @MaxLength(250) topic?: string;
  @IsOptional() @IsBoolean() archived?: boolean;
}
class MembersDto {
  @IsArray() @IsString({ each: true }) userIds: string[];
}
class PrefsDto {
  @IsOptional() @IsBoolean() muted?: boolean;
  @IsOptional() @IsBoolean() starred?: boolean;
}
class SendDto {
  @IsOptional() @IsString() @MaxLength(8000) body?: string;
  @IsOptional() @IsString() parentId?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) attachmentIds?: string[];
  @IsOptional() @IsObject() meta?: Record<string, unknown>;
}
class EditDto {
  @IsString() @MinLength(1) @MaxLength(8000) body: string;
}
class ReactDto {
  @IsString() @MinLength(1) @MaxLength(16) emoji: string;
}

@Controller('chat')
export class ChatController {
  constructor(private chat: ChatService) {}

  @Get('channels') list(@CurrentUser() me: AuthUser) { return this.chat.myChannels(me); }
  @Post('channels') create(@CurrentUser() me: AuthUser, @Body() dto: CreateChannelDto) { return this.chat.createChannel(me, dto); }
  @Post('direct') direct(@CurrentUser() me: AuthUser, @Body() dto: DirectDto) { return this.chat.openDirect(me, dto.userIds); }
  @Get('unread') unread(@CurrentUser() me: AuthUser) { return this.chat.unreadTotal(me); }
  @Get('search') search(@CurrentUser() me: AuthUser, @Query('q') q = '') { return this.chat.search(me, q); }

  @Get('channels/:id') detail(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.chat.channelDetail(me, id); }
  @Patch('channels/:id') update(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: UpdateChannelDto) { return this.chat.updateChannel(me, id, dto); }
  @Post('channels/:id/join') @HttpCode(200) join(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.chat.join(me, id); }
  @Post('channels/:id/leave') @HttpCode(200) leave(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.chat.leave(me, id); }
  @Post('channels/:id/members') @HttpCode(200) add(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: MembersDto) { return this.chat.addMembers(me, id, dto.userIds); }
  @Patch('channels/:id/prefs') prefs(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: PrefsDto) { return this.chat.setMemberPrefs(me, id, dto); }
  @Post('channels/:id/read') @HttpCode(200) read(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.chat.markRead(me, id); }
  @Get('channels/:id/messages') messages(@CurrentUser() me: AuthUser, @Param('id') id: string, @Query('before') before?: string) { return this.chat.messages(me, id, before); }
  @Post('channels/:id/messages') send(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: SendDto) { return this.chat.send(me, id, dto as never); }
  @Get('channels/:id/pins') pins(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.chat.pins(me, id); }
  @Get('channels/:id/files') files(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.chat.files(me, id); }

  @Get('messages/:id/thread') thread(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.chat.thread(me, id); }
  @Patch('messages/:id') edit(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: EditDto) { return this.chat.edit(me, id, dto.body); }
  @Delete('messages/:id') remove(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.chat.remove(me, id); }
  @Post('messages/:id/reactions') react(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() dto: ReactDto) { return this.chat.react(me, id, dto.emoji); }
  @Post('messages/:id/pin') @HttpCode(200) pin(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.chat.pin(me, id); }
}
