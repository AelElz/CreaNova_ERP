import { randomBytes } from 'crypto';
import { SharesService } from './shares.service';

/** root ─ sub ─ (inner.mp4)   other ─ (secret.mp4)   loose.mp4 (no folder) */
const folders: Record<string, { id: string; name: string; parentId: string | null; ownerId: string }> = {
  root: { id: 'root', name: 'Client', parentId: 'parent', ownerId: 'sara' },
  sub: { id: 'sub', name: 'Cuts', parentId: 'root', ownerId: 'sara' },
  parent: { id: 'parent', name: 'Private', parentId: null, ownerId: 'sara' },
  other: { id: 'other', name: 'Other client', parentId: null, ownerId: 'sara' },
};
const assets: Record<string, { id: string; name: string; folderId: string | null; ownerId: string; thumbnailKey: string | null }> = {
  inner: { id: 'inner', name: 'inner.mp4', folderId: 'sub', ownerId: 'sara', thumbnailKey: 'thumbs/inner.jpg' },
  secret: { id: 'secret', name: 'secret.mp4', folderId: 'other', ownerId: 'sara', thumbnailKey: null },
  loose: { id: 'loose', name: 'loose.mp4', folderId: null, ownerId: 'sara', thumbnailKey: null },
};
const sara = { id: 'sara', role: 'MEMBER', email: 'sara@studio.test', username: 'sara', name: 'Sara' } as never;
const omar = { id: 'omar', role: 'MEMBER', email: 'omar@studio.test', username: 'omar', name: 'Omar' } as never;

function setup(configured = false) {
  process.env.FIELD_ENCRYPTION_KEYS = `v1:${randomBytes(32).toString('base64')}`;
  process.env.WEB_ORIGIN = 'https://hub.test';
  let rows: any[] = [];
  const db = {
    folder: { findUnique: async ({ where }: any) => folders[where.id] ?? null, findMany: async () => [] },
    asset: {
      findFirst: async ({ where }: any) => assets[where.id] ?? null,
      findUniqueOrThrow: async ({ where }: any) => assets[where.id],
      findMany: async ({ where }: any) => Object.values(assets).filter((a) => a.folderId === where.folderId),
    },
    user: { findMany: async () => [], findFirst: async () => null },
    share: {
      findFirst: async ({ where }: any) => rows.find((r) => r.email === where.email && r.folderId === where.folderId && r.assetId === where.assetId) ?? null,
      findUnique: async ({ where }: any) => rows.find((r) => (where.id ? r.id === where.id : r.tokenHash === where.tokenHash)) ?? null,
      findMany: async () => rows,
      create: async ({ data }: any) => { const r = { id: `s${rows.length}`, createdBy: { name: 'Sara' }, ...data }; rows.push(r); return r; },
      deleteMany: async ({ where }: any) => { rows = rows.filter((r) => r.id !== where.id); },
    },
  };
  const mail = { configured, send: jest.fn() };
  const service = new SharesService(db as never, { record: jest.fn() } as never, { notify: jest.fn() } as never, mail as never);
  const tokenOf = (url: string) => url.replace('https://hub.test/s/', '');
  return { service, mail, rows: () => rows, tokenOf };
}

describe('sharing links', () => {
  it('opens the shared folder and what is inside it, nothing above or beside it', async () => {
    const { service, tokenOf } = setup();
    await service.create(sara, { folderId: 'root' });
    const token = tokenOf((await service.list(sara, { folderId: 'root' })).link!.url);

    expect((await service.open(token)).path.map((p) => p.id)).toEqual(['root']);
    const inside = await service.open(token, 'sub');
    expect(inside.path.map((p) => p.id)).toEqual(['root', 'sub']);
    expect(inside.assets.map((a) => [a.id, a.thumbnailKey])).toEqual([['inner', 'yes']]); // storage path stays private
    await expect(service.open(token, 'parent')).rejects.toThrow();
    await expect(service.open(token, 'other')).rejects.toThrow();

    expect((await service.file(token, 'inner')).id).toBe('inner');
    await expect(service.file(token, 'secret')).rejects.toThrow();
    await expect(service.file(token, 'loose')).rejects.toThrow();
  });

  it('a file link opens that file only', async () => {
    const { service, tokenOf } = setup();
    await service.create(sara, { assetId: 'inner' });
    const token = tokenOf((await service.list(sara, { assetId: 'inner' })).link!.url);
    expect((await service.file(token, 'inner')).id).toBe('inner');
    await expect(service.file(token, 'secret')).rejects.toThrow();
  });

  it('removing one person ends their link and leaves the others', async () => {
    const { service, tokenOf } = setup();
    await service.create(sara, { folderId: 'root' }, ' Client@One.test ');
    await service.create(sara, { folderId: 'root' }, 'two@client.test');
    const { people, link } = await service.list(sara, { folderId: 'root' });
    expect(link).toBeNull();
    expect(people.map((p) => p.email)).toEqual(['client@one.test', 'two@client.test']);
    await service.remove(sara, people[0].id);
    await expect(service.open(tokenOf(people[0].url))).rejects.toThrow();
    expect((await service.open(tokenOf(people[1].url))).name).toBe('Client');
  });

  it('only the owner can share or remove, and never twice for the same person', async () => {
    const { service, rows } = setup();
    await expect(service.create(omar, { folderId: 'root' })).rejects.toThrow();
    await service.create(sara, { folderId: 'root' }, 'a@b.test');
    await expect(service.create(sara, { folderId: 'root' }, 'A@b.test')).rejects.toThrow('already has access');
    await expect(service.remove(omar, rows()[0].id)).rejects.toThrow();
    await expect(service.create(sara, {})).rejects.toThrow();
  });

  it('never stores the link itself, and does not send it to the logs without SMTP', async () => {
    const { service, rows, mail, tokenOf } = setup();
    await service.create(sara, { folderId: 'root' }, 'a@b.test');
    const token = tokenOf((await service.list(sara, { folderId: 'root' })).people[0].url);
    expect(token).toMatch(/^[\w-]{32}$/);
    expect(JSON.stringify(rows())).not.toContain(token);
    expect(mail.send).not.toHaveBeenCalled();
    for (const bad of ['', 'x', token.slice(1), `${token}a`, token.toLowerCase() + '!']) await expect(service.open(bad)).rejects.toThrow();
  });
});
