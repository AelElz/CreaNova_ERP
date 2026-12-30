import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import sharp from 'sharp';
import { signupReceivedEmail } from '../mail/brand-email';
import { SignupDto, SignupService } from './signup.service';

const valid = { firstName: 'Sara', lastName: 'Alami', email: 'Sara@Example.com', password: 'a-long-password', role: 'editor', phone: '+212 6 12 34 56 78', terms: 'true' };
const dto = (over = {}) => plainToInstance(SignupDto, { ...valid, ...over });
const fails = async (over: object) => (await validate(dto(over))).map((e) => e.property);

function setup({ user = null as unknown, request = null as unknown, role = { key: 'editor' } as unknown, waiting = 0 } = {}) {
  const create = jest.fn().mockResolvedValue({});
  const db = {
    studioRole: { findUnique: jest.fn().mockResolvedValue(role) },
    user: { findUnique: jest.fn().mockResolvedValue(user) },
    accessRequest: { findFirst: jest.fn().mockResolvedValue(request), count: jest.fn().mockResolvedValue(waiting), create },
  };
  const storage = { saveAvatar: jest.fn().mockResolvedValue('avatars/x.jpg'), removeLocal: jest.fn().mockResolvedValue(undefined) };
  const passwords = { hash: jest.fn().mockResolvedValue('sealed') };
  const mail = { send: jest.fn().mockResolvedValue(undefined) };
  const notifications = { notifyAdmins: jest.fn().mockResolvedValue(undefined) };
  return { service: new SignupService(db as never, passwords as never, storage as never, mail as never, notifications as never), create, storage, mail };
}

describe('sign-up form', () => {
  let photo: { buffer: Buffer };
  beforeAll(async () => {
    photo = { buffer: await sharp({ create: { width: 20, height: 20, channels: 3, background: '#088' } }).png().toBuffer() };
  });

  it('accepts a complete form and refuses each bad field', async () => {
    expect(await fails({})).toEqual([]);
    expect(await fails({ firstName: '  ' })).toEqual(['firstName']);
    expect(await fails({ lastName: '' })).toEqual(['lastName']);
    expect(await fails({ email: 'nope' })).toEqual(['email']);
    expect(await fails({ password: 'short' })).toEqual(['password']);
    expect(await fails({ phone: 'call me' })).toEqual(['phone']);
    expect(await fails({ terms: 'false' })).toEqual(['terms']);
    expect(await fails({ terms: undefined })).toEqual(['terms']);
  });

  it('files a request, not an account, with the password hashed', async () => {
    const { service, create } = setup();
    await service.request(dto(), photo);
    const { data } = create.mock.calls[0][0];
    expect(data).toMatchObject({ email: 'sara@example.com', name: 'Sara Alami', roleKey: 'editor', passwordHash: 'sealed', photoKey: 'avatars/x.jpg' });
    expect(data.subject).toMatch(/^signup-/);
    expect(JSON.stringify(data)).not.toContain(valid.password);
  });

  it('accepts valid numbers from any country and refuses the rest', async () => {
    for (const [typed, saved] of [['+212 6 24 12 34 56', '+212624123456'], ['+33 6 12 34 56 78', '+33612345678'], ['+1 213 373 4253', '+12133734253']]) expect(dto({ phone: typed }).phone).toBe(saved);
    for (const bad of ['0624123456', '+212 6 24', '+999123456789', '', 'abc', undefined]) expect(await fails({ phone: bad })).toEqual(['phone']);
  });

  it('accepts a request without a photo', async () => {
    const { service, create, storage } = setup();
    await expect(service.request(dto())).resolves.toEqual({ ok: true });
    expect(create.mock.calls[0][0].data.photoKey).toBeNull();
    expect(storage.saveAvatar).not.toHaveBeenCalled();
  });

  it('refuses a non-image and an SVG', async () => {
    const { service, create } = setup();
    await expect(service.request(dto(), { buffer: Buffer.from('hello') })).rejects.toThrow('The photo must be');
    await expect(service.request(dto(), { buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>') })).rejects.toThrow('The photo must be');
    expect(create).not.toHaveBeenCalled();
  });

  it('refuses unknown roles (including admin), used e-mails and a full queue', async () => {
    await expect(setup({ role: null }).service.request(dto({ role: 'admin' }), photo)).rejects.toThrow('Choose a role');
    await expect(setup({ user: { id: '1' } }).service.request(dto(), photo)).rejects.toThrow('already exists');
    await expect(setup({ request: { subject: 'x' } }).service.request(dto(), photo)).rejects.toThrow('already a request');
    await expect(setup({ waiting: 200 }).service.request(dto(), photo)).rejects.toThrow('paused');
  });

  it('sends the branded e-mail in the language of the form', async () => {
    const { service, mail } = setup();
    await service.request(dto({ lang: 'fr' }), photo);
    await new Promise((r) => setTimeout(r, 200));
    const [to, subject, text, html, images] = mail.send.mock.calls[0];
    expect(to).toBe('sara@example.com');
    expect(subject).toContain('demande');
    expect(text).toContain('Merci, Sara');
    expect(html).toContain(`cid:${images[0].cid}`);
    expect(text + html).not.toContain(valid.password);
  });

  it('never puts links or markup typed as a name in the e-mail', () => {
    for (const name of ['win.example.com', '<b>Sara</b>', 'http://x', 'Call 0612']) {
      const m = signupReceivedEmail(name, 'en', 'https://hub.test');
      expect(m.text).toContain('Thank you!');
      expect(m.html + m.text).not.toContain(name);
    }
    expect(signupReceivedEmail('Élodie', 'en', 'https://hub.test').text).toContain('Élodie');
    expect(signupReceivedEmail('سارة', 'en', 'https://hub.test').text).toContain('سارة');
  });

  it('still accepts the request when the mail server is down', async () => {
    const { service, mail } = setup();
    mail.send.mockRejectedValue(new Error('mail down'));
    await expect(service.request(dto(), photo)).resolves.toEqual({ ok: true });
  });

  it('removes the photo when the request cannot be saved', async () => {
    const { service, create, storage } = setup();
    create.mockRejectedValue(new Error('db down'));
    await expect(service.request(dto(), photo)).rejects.toThrow('db down');
    expect(storage.removeLocal).toHaveBeenCalledWith('avatars/x.jpg');
  });
});
