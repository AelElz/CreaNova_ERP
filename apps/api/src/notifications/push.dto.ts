import { Type } from 'class-transformer';
import { IsBoolean, IsDefined, IsOptional, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';

export class PushEndpointDto {
  @IsString() @MaxLength(1000) endpoint: string;
}

class PushKeys {
  @IsString() @Matches(/^[A-Za-z0-9_-]{87}=?$/) p256dh: string;
  @IsString() @Matches(/^[A-Za-z0-9_-]{22}(==)?$/) auth: string;
}

/** What the browser's PushSubscription.toJSON() gives. */
export class PushDeviceDto extends PushEndpointDto {
  @IsDefined() @ValidateNested() @Type(() => PushKeys) keys: PushKeys;
  /** True only when the person just pressed "Accept". Without it the app is checking in on a device that is already on. */
  @IsOptional() @IsBoolean() accept?: boolean;
}
