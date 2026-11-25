import { Controller, MessageEvent, Sse } from '@nestjs/common';
import { interval, map, merge, Observable } from 'rxjs';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { EventsService } from './events.service';

@Controller('events')
export class EventsController {
  constructor(private events: EventsService) {}

  /** One long-lived connection per open tab. Heartbeat every 25 s keeps proxies from closing it. */
  @Sse()
  stream(@CurrentUser() me: AuthUser): Observable<MessageEvent> {
    return merge(
      this.events.streamFor(me.id),
      interval(25_000).pipe(map(() => ({ type: 'ping' as const }))),
    ).pipe(map((event) => ({ data: event })));
  }
}
