import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { Observable, Subject, filter, map } from 'rxjs';

export type HubEvent =
  | { type: 'feed'; submissionId?: string } // something changed in the feed
  | { type: 'notification'; id: string; title: string } // a new notification for this user
  | { type: 'message'; title: string; link: string } // a chat message or call for this user
  | { type: 'asset'; assetId: string; status: string } // a file finished processing
  | { type: 'tasks' } // tasks changed
  | { type: 'ping' };

interface Envelope {
  to: string | 'all';
  event: HubEvent;
}

const CHANNEL = 'hub:events';

/**
 * Real-time push (Server-Sent Events) backed by Redis pub/sub, so it keeps working
 * when the API runs as several processes on the VPS.
 */
@Injectable()
export class EventsService implements OnModuleInit, OnModuleDestroy {
  private log = new Logger('Events');
  private pub = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
  // No ready check on a listening connection: its INFO can land after SUBSCRIBE, which Redis refuses, and live updates stay dead until a restart.
  private sub = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', { enableReadyCheck: false });
  private bus = new Subject<Envelope>();

  async onModuleInit() {
    for (const c of [this.pub, this.sub]) c.on('error', (e) => this.log.warn(`Redis: ${e.message}`));
    await this.sub.subscribe(CHANNEL);
    this.sub.on('message', (_ch, raw) => {
      try {
        this.bus.next(JSON.parse(raw));
      } catch {}
    });
  }

  async onModuleDestroy() {
    await Promise.all([this.pub.quit(), this.sub.quit()]).catch(() => undefined);
  }

  emit(to: string | 'all', event: HubEvent) {
    this.pub.publish(CHANNEL, JSON.stringify({ to, event })).catch((e) => this.log.warn(e.message));
  }

  broadcast(event: HubEvent) {
    this.emit('all', event);
  }

  streamFor(userId: string): Observable<HubEvent> {
    return this.bus.pipe(
      filter((e) => e.to === 'all' || e.to === userId),
      map((e) => e.event),
    );
  }
}
