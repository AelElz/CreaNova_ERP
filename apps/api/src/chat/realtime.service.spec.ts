import type { Server } from 'socket.io';
import { RealtimeService } from './realtime.service';

type Fake = { data: { user?: { id: string } }; rooms: string[] };
const tab = (id?: string): Fake => ({ data: id ? { user: { id } } : {}, rooms: id ? [`user:${id}`] : [] });

function serviceWith(open: Fake[], othersDown = false) {
  const scope = (list: Fake[], down: boolean) => ({
    fetchSockets: () => (down ? Promise.reject(new Error('timeout')) : Promise.resolve(list)),
    in: (room: string) => ({
      fetchSockets: () => (down ? Promise.reject(new Error('timeout')) : Promise.resolve(list.filter((s) => s.rooms.includes(room)))),
    }),
  });
  const rt = new RealtimeService();
  rt.server = { ...scope(open, othersDown), local: scope(open, false) } as unknown as Server;
  return rt;
}

describe('presence', () => {
  it('counts a person once, whatever the number of tabs, and skips unknown sockets', async () => {
    expect(await serviceWith([tab('a'), tab('a'), tab('b'), tab()]).onlineIds()).toEqual(['a', 'b']);
  });

  it('keeps someone online until their last tab closes', async () => {
    const open = [tab('a'), tab('a'), tab('b')];
    const rt = serviceWith(open);
    open.shift();
    expect(await rt.isOnline('a')).toBe(true);
    open.shift();
    expect(await rt.isOnline('a')).toBe(false);
    expect(await rt.isOnline('b')).toBe(true);
  });

  it('still answers when another API process does not', async () => {
    const rt = serviceWith([tab('a')], true);
    expect(await rt.onlineIds()).toEqual(['a']);
    expect(await rt.isOnline('a')).toBe(true);
  });

  it('is empty before the socket server starts', async () => {
    expect(await new RealtimeService().onlineIds()).toEqual([]);
  });
});
