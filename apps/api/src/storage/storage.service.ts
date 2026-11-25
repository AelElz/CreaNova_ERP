import { Injectable, NotFoundException } from '@nestjs/common';
import { Asset } from '@prisma/client';
import type { Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { randomBytes } from 'crypto';
import sharp from 'sharp';
import { diskStorage, type StorageEngine } from 'multer';
import { DriveService } from './drive.service';
import { safeFileName } from '../common/util';

@Injectable()
export class StorageService {
  readonly root = path.resolve(process.env.STORAGE_ROOT ?? './storage');

  constructor(private drive: DriveService) {
    for (const d of ['uploads', 'thumbs', 'avatars']) fs.mkdirSync(path.join(this.root, d), { recursive: true });
  }

  abs(key: string) {
    const p = path.resolve(this.root, key);
    if (!p.startsWith(this.root)) throw new NotFoundException();
    return p;
  }

  rel(absPath: string) {
    return path.relative(this.root, absPath);
  }

  /** Multer engine: files land in storage/uploads/<userId>/<YYYY-MM>/ */
  multerEngine(): StorageEngine {
    return diskStorage({
      destination: (req, _file, cb) => {
        const userId = (req as unknown as { user: { id: string } }).user.id;
        const month = new Date().toISOString().slice(0, 7);
        const dir = path.join(this.root, 'uploads', userId, month);
        fs.mkdir(dir, { recursive: true }, (err) => cb(err, dir));
      },
      filename: (_req, file, cb) => {
        // browsers send latin1-encoded names; restore UTF-8 (accents, arabic...)
        file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
        cb(null, `${Date.now()}-${randomBytes(4).toString('hex')}-${safeFileName(file.originalname)}`);
      },
    });
  }

  async saveAvatar(userId: string, buffer: Buffer) {
    const key = path.join('avatars', `${userId}-${Date.now()}.jpg`);
    await sharp(buffer).rotate().resize(320, 320, { fit: 'cover' }).jpeg({ quality: 85 }).toFile(this.abs(key));
    return key;
  }

  thumbKey(assetId: string) {
    return path.join('thumbs', `${assetId}.jpg`);
  }

  async removeLocal(key?: string | null) {
    if (!key) return;
    await fs.promises.unlink(this.abs(key)).catch(() => undefined);
  }

  /** Serve an asset's bytes — local file (with Range for video seeking) or proxied from Google Drive. */
  async send(asset: Asset, req: Request, res: Response, download = false) {
    const disposition = `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(asset.name)}`;
    res.setHeader('Content-Disposition', disposition);
    res.setHeader('Content-Type', asset.mimeType || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=3600');

    if (asset.storageKey && fs.existsSync(this.abs(asset.storageKey))) {
      const file = this.abs(asset.storageKey);
      const { size } = await fs.promises.stat(file);
      const range = req.headers.range;
      if (range) {
        const m = /bytes=(\d*)-(\d*)/.exec(range);
        let start = m?.[1] ? parseInt(m[1], 10) : 0;
        let end = m?.[2] ? parseInt(m[2], 10) : size - 1;
        if (!m?.[1] && m?.[2]) {
          start = Math.max(0, size - parseInt(m[2], 10));
          end = size - 1;
        }
        if (start >= size || end >= size || start > end) {
          res.status(416).setHeader('Content-Range', `bytes */${size}`).end();
          return;
        }
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
        res.setHeader('Content-Length', String(end - start + 1));
        fs.createReadStream(file, { start, end }).pipe(res);
        return;
      }
      res.setHeader('Content-Length', String(size));
      fs.createReadStream(file).pipe(res);
      return;
    }

    if (asset.driveFileId) {
      const { stream, status, headers } = await this.drive.stream(asset.driveFileId, req.headers.range);
      res.status(status);
      for (const h of ['content-length', 'content-range']) if (headers[h]) res.setHeader(h, headers[h]);
      stream.pipe(res);
      return;
    }
    throw new NotFoundException('File is not available');
  }
}
