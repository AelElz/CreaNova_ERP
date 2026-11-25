import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { google, drive_v3 } from 'googleapis';
import * as fs from 'fs';
import * as path from 'path';
import { RedisService } from '../redis/redis.service';

const FOLDER_MIME = 'application/vnd.google-apps.folder';

/**
 * Google Drive storage (Shared Drive + service account).
 * Service accounts have no personal Drive quota, so the root folder MUST live in a
 * Shared Drive where the service account is a "Content manager".
 */
@Injectable()
export class DriveService {
  private log = new Logger('Drive');
  private _drive?: drive_v3.Drive;

  constructor(private redis: RedisService) {}

  get enabled() {
    return (process.env.STORAGE_DRIVER ?? 'local') === 'gdrive';
  }

  get rootId() {
    const id = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID;
    if (!id) throw new ServiceUnavailableException('GOOGLE_DRIVE_ROOT_FOLDER_ID is not set');
    return id;
  }

  private get drive(): drive_v3.Drive {
    if (this._drive) return this._drive;
    const keyFile = path.resolve(process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE ?? './secrets/google-service-account.json');
    if (!fs.existsSync(keyFile)) throw new ServiceUnavailableException(`Google service account key not found at ${keyFile}`);
    const auth = new google.auth.GoogleAuth({ keyFile, scopes: ['https://www.googleapis.com/auth/drive'] });
    this._drive = google.drive({ version: 'v3', auth });
    return this._drive;
  }

  folderUrl(id: string) {
    return `https://drive.google.com/drive/folders/${id}`;
  }

  /** Find-or-create a folder by name under a parent (cached in Redis). */
  async ensureFolder(name: string, parentId: string): Promise<string> {
    const clean = name.replace(/'/g, '’').trim() || 'Untitled';
    const cacheKey = `drive:folder:${parentId}:${clean}`;
    const cached = await this.redis.client.get(cacheKey).catch(() => null);
    if (cached) return cached;

    const found = await this.drive.files.list({
      q: `'${parentId}' in parents and name = '${clean}' and mimeType = '${FOLDER_MIME}' and trashed = false`,
      fields: 'files(id)',
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      pageSize: 1,
    });
    let id = found.data.files?.[0]?.id;
    if (!id) {
      const created = await this.drive.files.create({
        requestBody: { name: clean, mimeType: FOLDER_MIME, parents: [parentId] },
        fields: 'id',
        supportsAllDrives: true,
      });
      id = created.data.id!;
      this.log.log(`Created Drive folder "${clean}"`);
    }
    await this.redis.client.set(cacheKey, id, 'EX', 7 * 24 * 3600).catch(() => undefined);
    return id;
  }

  async uploadFile(localPath: string, name: string, mimeType: string, parentId: string) {
    const res = await this.drive.files.create({
      requestBody: { name, parents: [parentId] },
      media: { mimeType, body: fs.createReadStream(localPath) },
      fields: 'id, webViewLink',
      supportsAllDrives: true,
    });
    return { id: res.data.id!, webViewLink: res.data.webViewLink ?? `https://drive.google.com/file/d/${res.data.id}/view` };
  }

  async trash(fileId: string) {
    await this.drive.files.update({ fileId, requestBody: { trashed: true }, supportsAllDrives: true });
  }

  async rename(fileId: string, name: string) {
    await this.drive.files.update({ fileId, requestBody: { name }, supportsAllDrives: true });
  }

  /** Stream a Drive file (with optional HTTP Range) — used to play videos inside the hub. */
  async stream(fileId: string, range?: string) {
    const res = await this.drive.files.get(
      { fileId, alt: 'media', supportsAllDrives: true },
      { responseType: 'stream', headers: range ? { Range: range } : {} },
    );
    return { stream: res.data as NodeJS.ReadableStream, status: res.status, headers: res.headers as Record<string, string> };
  }
}
