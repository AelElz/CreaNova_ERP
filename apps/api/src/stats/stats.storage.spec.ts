import { ServiceUnavailableException } from '@nestjs/common';
import { tmpdir } from 'os';
import { ROLES } from '../common/decorators';
import { StatsController } from './stats.controller';
import { StatsService, storageLevel } from './stats.service';

const GB = 1024 ** 3;
const setup = (root: string) => new StatsService(
  { asset: { aggregate: async () => ({ _sum: { size: 5n } }) } } as never,
  { cached: (_key: string, _ttl: number, compute: () => unknown) => compute() } as never,
  { root } as never,
);

describe('storage space', () => {
  it('is for admins only', () => {
    expect(Reflect.getMetadata(ROLES, StatsController.prototype.storage)).toEqual(['ADMIN']);
  });

  it('reads the drive the files are on', async () => {
    const s = await setup(tmpdir()).storage();
    expect(s.total).toBeGreaterThan(0);
    expect(s.free).toBeLessThanOrEqual(s.total);
    expect(s.hub).toBe(5);
  });

  it('says so when the drive is gone, instead of showing a wrong number', async () => {
    await expect(setup('/no/such/drive').storage()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('warns before the drive is full', () => {
    expect(storageLevel(900 * GB, 1000 * GB, 20 * GB)).toBe('ok');
    expect(storageLevel(149 * GB, 1000 * GB, 20 * GB)).toBe('low');
    expect(storageLevel(49 * GB, 1000 * GB, 20 * GB)).toBe('full');
    expect(storageLevel(19 * GB, 100 * GB, 20 * GB)).toBe('full'); // 19% left, but a 20 GB video no longer fits
  });
});
