import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface ChatResponse {
  reply: string;
}

/** Mode dialogue : assistant général ou questions sur la base. */
export type ChatMode = 'chat' | 'db';

/** En dev, `ng serve` proxifie `/api` vers Spring (voir proxy.conf.json). */
@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly http = inject(HttpClient);

  private readonly paths: Record<ChatMode, string> = {
    chat: '/api/chat',
    db: '/api/chat/db',
  };

  sendMessage(message: string, mode: ChatMode): Observable<ChatResponse> {
    return this.http.post<ChatResponse>(this.paths[mode], { message });
  }
}
