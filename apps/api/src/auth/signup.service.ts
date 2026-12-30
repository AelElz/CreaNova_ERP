import { BadRequestException, ConflictException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { Equals, IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { brandImages, signupReceivedEmail, type MailLang } from '../mail/brand-email';
import { MailService } from '../mail/mail.service';
import { acceptedTerms } from '../common/terms';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { PasswordService } from './password.service';

/** International number (+212624123456) in its standard form, or '' (refused) when it isn't a real one. */
export function internationalPhone(input: unknown) {
  const p = typeof input === 'string' ? parsePhoneNumberFromString(input) : undefined;
  return p?.isValid() ? p.number : '';
}

/** Sent as multipart/form-data (there can be a photo), so every value arrives as text. */
export class SignupDto {
  @IsString() @MaxLength(40) @Matches(/\S/, { message: 'Enter your first name' }) firstName: string;
  @IsString() @MaxLength(38) @Matches(/\S/, { message: 'Enter your last name' }) lastName: string;
  @IsEmail({}, { message: 'Enter a valid e-mail' }) @MaxLength(254) email: string;
  @IsString() @MinLength(8, { message: 'Use at least 8 characters for the password' }) @MaxLength(128) password: string;
  @IsString() @MaxLength(60) role: string;
  /** The form adds the chosen country's code, so it always arrives as +… */
  @Transform(({ value }) => internationalPhone(value)) @IsString() @Matches(/^\+[1-9]\d{5,14}$/, { message: 'This phone number is not valid for the chosen country' }) phone: string;
  @Equals('true', { message: 'Accept the terms and conditions to continue' }) terms: string;
  /** Language of the form, for the confirmation e-mail. */
  @IsOptional() @IsIn(['en', 'fr']) lang?: MailLang;
}

const PHOTO_FORMATS = ['jpeg', 'png', 'webp'];
/** The form is open to the internet: stop collecting when nobody is reviewing. */
const MAX_WAITING = 200;

/**
 * Public sign-up. It never creates an account by itself: it files a request that an admin approves
 * under "Signup approvals", because members can see the studio's projects, files and chat.
 */
@Injectable()
export class SignupService {
  private log = new Logger('Signup');
  constructor(private db: PrismaService, private passwords: PasswordService, private storage: StorageService, private mail: MailService, private notifications: NotificationsService) {}

  roles() {
    return this.db.studioRole.findMany({ orderBy: { label: 'asc' }, select: { key: true, label: true } });
  }

  async request(dto: SignupDto, photo?: Pick<Express.Multer.File, 'buffer'>) {
    // Trust the bytes, not the file name or the type the browser claims.
    if (photo) {
      const format = (await sharp(photo.buffer).metadata().catch(() => undefined))?.format;
      if (!format || !PHOTO_FORMATS.includes(format)) throw new BadRequestException('The photo must be JPG, PNG or WebP');
    }

    const email = dto.email.trim().toLowerCase();
    if (!(await this.db.studioRole.findUnique({ where: { key: dto.role } }))) throw new BadRequestException('Choose a role from the list');
    if (await this.db.user.findUnique({ where: { email } })) throw new ConflictException('An account with this e-mail already exists. Sign in instead.');
    if (await this.db.accessRequest.findFirst({ where: { email } })) throw new ConflictException('There is already a request for this e-mail. Ask your studio admin.');
    if (await this.db.accessRequest.count({ where: { rejected: false } }) >= MAX_WAITING) throw new ServiceUnavailableException('Sign-up is paused. Try again later.');

    const subject = `signup-${randomUUID()}`;
    const photoKey = photo
      ? await this.storage.saveAvatar(subject, photo.buffer).catch(() => {
          throw new BadRequestException('This photo could not be read. Try another one.');
        })
      : null;
    try {
      await this.db.accessRequest.create({
        data: {
          subject, email, photoKey,
          name: `${dto.firstName.trim()} ${dto.lastName.trim()}`,
          phone: dto.phone,
          roleKey: dto.role,
          passwordHash: await this.passwords.hash(dto.password),
          ...acceptedTerms(),
        },
      });
    } catch (e) {
      await this.storage.removeLocal(photoKey);
      throw e;
    }
    await this.notifications.notifyAdmins({ type: 'ACCESS_REQUEST', title: `${dto.firstName.trim()} ${dto.lastName.trim()} asks to join the hub`, body: email, link: '/admin/access' });
    void this.confirm(email, dto); // the request is saved: a slow or broken mail server must not fail the form
    return { ok: true };
  }

  private async confirm(to: string, dto: SignupDto) {
    try {
      const origin = (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',')[0];
      const m = signupReceivedEmail(dto.firstName, dto.lang ?? 'en', origin);
      await this.mail.send(to, m.subject, m.text, m.html, await brandImages());
    } catch (e) {
      this.log.error(`Sign-up e-mail failed: ${(e as Error).message}`);
    }
  }
}
