import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

/** Aligné sur `ChatController` (réponse JSON : `answer`, `timestamp`, évent. `error`). */
export interface ChatResponse {
  answer?: string;
  error?: string;
  timestamp?: string;
}

export interface ConversationMessageDto {
  role: 'user' | 'assistant';
  content: string;
}

/** Mode dialogue : assistant général (historique) ou question ponctuelle (ex. données). */
export type ChatMode = 'chat' | 'db';

/** En dev, `ng serve` proxifie `/api` vers Spring (voir proxy.conf.json). */
@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly http = inject(HttpClient);

  /**
   * - `chat` → POST `/api/chat/conversation` avec `question` + `messages` (rôles user/assistant).
   * - `db` → POST `/api/chat/ask` avec `question` seul (pas d’endpoint `db` dans le contrôleur fourni).
   */
  sendMessage(
    question: string,
    mode: ChatMode,
    priorMessages: { role: 'user' | 'assistant'; text: string; pending?: boolean }[],
  ): Observable<ChatResponse> {
    if (mode === 'chat') {
      const messages: ConversationMessageDto[] = priorMessages
        .filter((m) => !m.pending && m.text.trim().length > 0)
        .map((m) => ({ role: m.role, content: m.text }));
      return this.http.post<ChatResponse>('/api/chat/conversation', {
        question,
        messages,
      });
    }
    return this.http.post<ChatResponse>('/api/chat/ask', { question });
  }
}
