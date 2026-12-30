import { ProjectsService } from './projects.service';

const sara = { id: 'sara', role: 'MEMBER', name: 'Sara' } as never;

function setup(row: Record<string, unknown> = {}) {
  let project: any = { id: 'p1', slug: 'film', name: 'Film', createdById: 'sara', isPrivate: true, driveFolderId: null, ...row };
  const db = {
    project: {
      findUnique: async () => null,
      findFirst: async ({ where }: any) => (!where.OR || !project.isPrivate || project.createdById === where.OR[1].createdById ? project : null),
      create: async ({ data }: any) => (project = { ...project, name: data.name, isPrivate: data.isPrivate }),
      update: async ({ data }: any) => (project = { ...project, ...data }),
      updateMany: async ({ data }: any) => { if (!project.isPrivate) return { count: 0 }; project = { ...project, ...data }; return { count: 1 }; },
    },
    projectMember: { findMany: async () => [{ userId: 'sara' }], createMany: async () => ({}) },
    user: { findMany: async ({ where }: any) => ['sara', 'omar', 'ada'].filter((id) => !where.id.notIn.includes(id)).map((id) => ({ id })) },
  };
  const calls = { notify: jest.fn(), room: jest.fn(), record: jest.fn() };
  // By name, so the order of the constructor does not matter here.
  const service = Object.assign(Object.create(ProjectsService.prototype), {
    prisma: db, notifications: { notify: calls.notify }, chat: { syncProjectChannel: calls.room }, activity: { record: calls.record },
    events: { broadcast: jest.fn() }, drive: { enabled: false }, jobs: { ensureProjectFolder: jest.fn() },
  }) as ProjectsService;
  const told = () => calls.notify.mock.calls.filter(([, n]) => n.type === 'PROJECT_NEW');
  return { service, told, calls };
}

describe('private and published projects', () => {
  it('a private project leaves no trace for others', async () => {
    const { service, calls } = setup();
    await service.create(sara, { name: 'Film', brand: 'CREANOVA', isPrivate: true } as never);
    for (const call of Object.values(calls)) expect(call).not.toHaveBeenCalled();
  });

  it('a published project is announced to everyone but its members', async () => {
    const { service, told } = setup();
    await service.create(sara, { name: 'Film', brand: 'CREANOVA' } as never);
    expect(told()).toHaveLength(1);
    expect(told()[0][0]).toEqual(['omar', 'ada']);
  });

  it('publishing later announces it once, even when pressed twice', async () => {
    const { service, told, calls } = setup();
    await service.update(sara, 'p1', { isPrivate: false } as never);
    await service.update(sara, 'p1', { isPrivate: false } as never);
    expect(told()).toHaveLength(1);
    expect(calls.room).toHaveBeenCalled();
  });

  it('does not exist for an admin', async () => {
    const { service } = setup();
    await expect(service.update({ id: 'ada', role: 'ADMIN', name: 'Ada' } as never, 'p1', { isPrivate: false } as never)).rejects.toThrow('Project not found');
  });
});
