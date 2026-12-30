import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma, Role, Share } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { ActivityService } from '../activity/activity.service';
import type { AuthUser } from '../common/decorators';
import { hiddenFrom } from '../common/project-access';
import { brandEmail, brandImages } from '../mail/brand-email';
import { MailService } from '../mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { FieldCrypto } from '../security/field-crypto';

const CONTEXT = 'share.token';
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
export type ShareTarget = { folderId?: string; assetId?: string; projectId?: string };
const entity = (s: { folderId?: string | null; assetId?: string | null; projectId?: string | null }): [string, string] =>
  s.folderId ? ['folder', s.folderId] : s.projectId ? ['project', s.projectId] : ['asset', s.assetId!];

/** What a visitor may see of a file: no owner, no storage path, no Drive link. */
const visitorAsset = { id: true, name: true, mimeType: true, size: true, kind: true, status: true, thumbnailKey: true, durationSec: true, width: true, height: true, createdAt: true } satisfies Prisma.AssetSelect;
/** A folder link shows library files only: never chat files or deliveries that share the folder. */
const libraryFile = { submissionId: null, messageId: null, origin: 'library' } satisfies Prisma.AssetWhereInput;
/** A project link shows what was delivered to it: never its chat. */
const deliveredFile = { submissionId: { not: null }, messageId: null, origin: 'delivery' } satisfies Prisma.AssetWhereInput;
/** What can have a link of its own: anything but chat files. */
const singleFile = { messageId: null, origin: { not: 'chat' } } satisfies Prisma.AssetWhereInput;

/**
 * Sharing outside the studio. One row = one link: with an e-mail it belongs to that person,
 * without one it is the "anyone with the link" link. Deleting the row ends that access at once.
 * The link holds a random 192-bit token; the database keeps its hash (to find it) and an encrypted
 * copy (to show the link again), so a stolen backup opens nothing.
 */
@Injectable()
export class SharesService {
  private crypto = FieldCrypto.fromEnv();
  private log = new Logger('Shares');

  constructor(
    private prisma: PrismaService,
    private activity: ActivityService,
    private notifications: NotificationsService,
    private mail: MailService,
  ) {}

  private url(s: Pick<Share, 'token'>) {
    return `${(process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',')[0].trim()}/s/${this.crypto.decrypt(s.token, CONTEXT)}`;
  }

  /** The owner (or an admin) decides who gets in. For a project and the files delivered to it: whoever created the project, too. */
  private async target(user: AuthUser, t: ShareTarget) {
    if ([t.folderId, t.assetId, t.projectId].filter(Boolean).length !== 1) throw new BadRequestException('Choose one file, folder or project');
    let item: { name: string; owners: (string | undefined)[]; isPrivate?: boolean } | null | false = null;
    if (t.folderId) {
      const f = await this.prisma.folder.findUnique({ where: { id: t.folderId }, select: { name: true, ownerId: true } });
      item = f && { name: f.name, owners: [f.ownerId] };
    } else if (t.projectId) {
      const p = await this.prisma.project.findUnique({ where: { id: t.projectId }, select: { name: true, createdById: true, isPrivate: true } });
      item = p && !hiddenFrom(user.id, p) && { name: p.name, owners: [p.createdById], isPrivate: p.isPrivate };
    } else {
      const a = await this.prisma.asset.findFirst({ where: { id: t.assetId, ...singleFile }, select: { name: true, ownerId: true, submissionId: true, project: { select: { createdById: true, isPrivate: true } } } });
      item = a && !hiddenFrom(user.id, a.project) && { name: a.name, owners: [a.ownerId, a.submissionId ? a.project?.createdById : undefined], isPrivate: a.project?.isPrivate };
    }
    if (!item) throw new NotFoundException('Nothing to share here: it may have been deleted');
    if (!item.owners.includes(user.id) && user.role !== Role.ADMIN) throw new ForbiddenException();
    return { name: item.name, isPrivate: !!item.isPrivate, where: t.folderId ? { folderId: t.folderId } : t.projectId ? { projectId: t.projectId } : { assetId: t.assetId! } };
  }

  async list(user: AuthUser, t: ShareTarget) {
    const { where } = await this.target(user, t);
    const rows = await this.prisma.share.findMany({ where, orderBy: { createdAt: 'asc' } });
    const members = await this.prisma.user.findMany({ where: { isActive: true, email: { in: rows.flatMap((r) => r.email ?? []), mode: 'insensitive' } }, select: { email: true, name: true } });
    const nameOf = new Map(members.map((m) => [m.email.toLowerCase(), m.name]));
    const link = rows.find((r) => !r.email);
    return {
      emailReady: this.mail.configured,
      link: link ? { id: link.id, url: this.url(link) } : null,
      people: rows.filter((r) => r.email).map((r) => ({ id: r.id, email: r.email!, member: nameOf.get(r.email!) ?? null, url: this.url(r) })),
    };
  }

  async create(user: AuthUser, t: ShareTarget, rawEmail?: string) {
    const { name, where, isPrivate } = await this.target(user, t);
    const email = rawEmail?.trim().toLowerCase() || null;
    if (await this.prisma.share.findFirst({ where: { ...where, email }, select: { id: true } }))
      throw new ConflictException(email ? 'This person already has access' : 'This link already exists');
    const token = randomBytes(24).toString('base64url');
    const share = await this.prisma.share.create({ data: { ...where, email, tokenHash: hash(token), token: this.crypto.encrypt(token, CONTEXT), createdById: user.id } });
    if (!isPrivate) await this.activity.record(user.id, 'share.created', ...entity(where), { name });
    if (email) await this.tell(user, email, name, this.url(share));
    return { id: share.id };
  }

  /** Team members get a notification; e-mail goes out only once SMTP is set up (otherwise the link would land in the logs). */
  private async tell(user: AuthUser, email: string, name: string, url: string) {
    const member = await this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, isActive: true }, select: { id: true } });
    if (member) await this.notifications.notify([member.id], { type: NotificationType.FILE_SHARED, actorId: user.id, title: `${user.name} shared “${name}” with you`, link: '/library' });
    if (!this.mail.configured) return;
    const m = brandEmail({
      lang: 'en', subject: `${user.name} shared “${name}” with you`, preview: 'Open it with your personal link.', title: `${user.name} shared “${name}” with you`,
      paragraphs: ['You can view and download it. You don’t need an account.'], button: { label: 'Open', url }, note: 'This link is personal. Please don’t forward it.',
    });
    brandImages().then((images) => this.mail.send(email, m.subject, m.text, m.html, images)).catch((e) => this.log.warn(`share e-mail failed: ${(e as Error).message}`));
  }

  async remove(user: AuthUser, id: string) {
    const share = await this.prisma.share.findUnique({ where: { id } });
    if (!share) return { ok: true }; // already gone
    const { name, isPrivate } = await this.target(user, { folderId: share.folderId ?? undefined, assetId: share.assetId ?? undefined, projectId: share.projectId ?? undefined });
    await this.prisma.share.deleteMany({ where: { id } });
    if (!isPrivate) await this.activity.record(user.id, 'share.removed', ...entity(share), { name });
    return { ok: true };
  }

  /** For the Files page: what others shared with me, and which of my own items are shared. */
  async overview(user: AuthUser) {
    const [withMe, mine] = await Promise.all([
      this.prisma.share.findMany({
        where: { email: user.email.toLowerCase() }, orderBy: { createdAt: 'desc' }, take: 200,
        include: { createdBy: { select: { name: true } }, folder: { select: { name: true, ownerId: true } }, asset: { select: { name: true, kind: true, ownerId: true } }, project: { select: { name: true, createdById: true } } },
      }),
      this.prisma.share.findMany({ where: { OR: [{ folder: { ownerId: user.id } }, { asset: { ownerId: user.id } }] }, select: { folderId: true, assetId: true } }),
    ]);
    return {
      withMe: withMe.filter((s) => (s.project?.createdById ?? (s.folder ?? s.asset)?.ownerId) !== user.id).map((s) => ({
        id: s.id, url: `/s/${this.crypto.decrypt(s.token, CONTEXT)}`, name: (s.folder ?? s.project ?? s.asset)!.name, kind: s.asset?.kind ?? null, by: s.createdBy.name,
      })),
      mine: [...new Set(mine.map((s) => (s.folderId ?? s.assetId)!))],
    };
  }

  // ── visitors: everything below runs without an account, only with a link ──

  private async byToken(token: string) {
    const share = /^[\w-]{32}$/.test(token) ? await this.prisma.share.findUnique({ where: { tokenHash: hash(token) }, include: { createdBy: { select: { name: true } } } }) : null;
    if (!share) throw new NotFoundException('This link doesn’t work any more');
    return share;
  }

  /** The folders from the shared one down to `folderId`; refuses anything that is not inside it. */
  private async pathInside(rootId: string, folderId: string) {
    const path: { id: string; name: string }[] = [];
    let id: string | null = folderId;
    for (let depth = 0; id && depth < 100; depth++) {
      const f: { id: string; name: string; parentId: string | null } | null = await this.prisma.folder.findUnique({ where: { id }, select: { id: true, name: true, parentId: true } });
      if (!f) break;
      path.unshift({ id: f.id, name: f.name });
      if (f.id === rootId) return path;
      id = f.parentId;
    }
    throw new NotFoundException('This folder isn’t part of the link');
  }

  async open(token: string, folderId?: string) {
    const share = await this.byToken(token);
    const by = share.createdBy.name;
    // The visitor only learns whether a preview exists, not where it is stored.
    const clean = <T extends { thumbnailKey: string | null }>(a: T) => ({ ...a, thumbnailKey: a.thumbnailKey ? 'yes' : null });
    if (share.assetId) {
      const asset = await this.prisma.asset.findFirst({ where: { id: share.assetId, ...singleFile }, select: visitorAsset });
      if (!asset) throw new NotFoundException();
      return { by, name: asset.name, path: [], folders: [], assets: [clean(asset)] };
    }
    if (share.projectId) {
      const project = await this.prisma.project.findUniqueOrThrow({ where: { id: share.projectId }, select: { id: true, name: true } });
      const assets = await this.prisma.asset.findMany({ where: { projectId: project.id, ...deliveredFile }, orderBy: { createdAt: 'desc' }, take: 500, select: visitorAsset });
      return { by, name: project.name, path: [project], folders: [], assets: assets.map(clean) };
    }
    const path = await this.pathInside(share.folderId!, folderId || share.folderId!);
    const here = path[path.length - 1].id;
    const [folders, assets] = await Promise.all([
      this.prisma.folder.findMany({ where: { parentId: here }, orderBy: { name: 'asc' }, select: { id: true, name: true, _count: { select: { assets: { where: libraryFile }, children: true } } } }),
      this.prisma.asset.findMany({ where: { folderId: here, ...libraryFile }, orderBy: { createdAt: 'desc' }, take: 500, select: visitorAsset }),
    ]);
    return { by, name: path[path.length - 1].name, path, folders, assets: assets.map(clean) };
  }

  /** A file, only if this link covers it right now (checked on every request). */
  async file(token: string, assetId: string) {
    const share = await this.byToken(token);
    if (share.assetId && share.assetId !== assetId) throw new NotFoundException();
    const allowed = share.assetId ? singleFile : share.projectId ? { projectId: share.projectId, ...deliveredFile } : libraryFile;
    const asset = await this.prisma.asset.findFirst({ where: { id: assetId, ...allowed } });
    if (!asset) throw new NotFoundException();
    if (share.folderId) {
      if (!asset.folderId) throw new NotFoundException();
      await this.pathInside(share.folderId, asset.folderId);
    }
    return asset;
  }
}
