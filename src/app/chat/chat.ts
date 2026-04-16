import {
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
  effect,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ChatMode, ChatService } from './chat.service';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  pending?: boolean;
  /** Mode utilisé pour ce message (pour le libellé des bulles). */
  mode: ChatMode;
}

@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './chat.html',
  styleUrl: './chat.scss',
})
export class Chat {
  private readonly chatService = inject(ChatService);
  protected readonly messages = signal<ChatMessage[]>([]);
  protected readonly input = signal('');
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Mode courant : conversation libre ou interrogation base de données. */
  protected readonly mode = signal<ChatMode>('chat');

  private readonly scrollAnchor = viewChild<ElementRef<HTMLElement>>('scrollAnchor');

  constructor() {
    effect(() => {
      this.messages();
      queueMicrotask(() => this.scrollToBottom());
    });
  }

  protected send(): void {
    const text = this.input().trim();
    if (!text || this.sending()) return;

    this.error.set(null);
    this.input.set('');

    const currentMode = this.mode();
    const priorForApi = this.messages();
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text,
      mode: currentMode,
    };
    const pendingId = crypto.randomUUID();
    const pending: ChatMessage = {
      id: pendingId,
      role: 'assistant',
      text: '',
      pending: true,
      mode: currentMode,
    };

    this.messages.update((m) => [...m, userMsg, pending]);
    this.sending.set(true);

    this.chatService.sendMessage(text, currentMode, priorForApi).subscribe({
      next: (res) => {
        if (res.error) {
          this.messages.update((list) => list.filter((m) => m.id !== pendingId));
          this.sending.set(false);
          this.error.set(res.error);
          return;
        }
        const answer = res.answer ?? '';
        this.messages.update((list) =>
          list.map((msg) =>
            msg.id === pendingId
              ? { ...msg, text: answer, pending: false }
              : msg
          )
        );
        this.sending.set(false);
      },
      error: (err: unknown) => {
        this.messages.update((list) => list.filter((m) => m.id !== pendingId));
        this.sending.set(false);
        this.error.set(this.formatChatHttpError(err));
      },
    });
  }

  protected setMode(next: ChatMode): void {
    if (next === this.mode()) return;
    this.mode.set(next);
    this.messages.set([]);
    this.error.set(null);
  }

  protected bubbleLabel(m: ChatMessage): string {
    if (m.role === 'user') return 'Vous';
    return m.mode === 'db' ? 'Assistant · données' : 'Assistant';
  }

  protected onKeydown(ev: KeyboardEvent): void {
    if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault();
      this.send();
    }
  }

  private scrollToBottom(): void {
    const el = this.scrollAnchor()?.nativeElement;
    el?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }

  /** Message lisible selon la réponse HTTP (voir proxy.conf.json → cible du backend). */
  private formatChatHttpError(err: unknown): string {
    if (!(err instanceof HttpErrorResponse)) {
      return 'Erreur inattendue lors de l’appel au chat.';
    }
    // status 0 : pas de réponse TCP (CORS, hors ligne, ou rien n’écoute sur le port du proxy)
    if (err.status === 0) {
      return (
        'Connexion impossible vers le backend (le proxy `ng serve` envoie `/api` vers localhost:8081). ' +
        'Démarrez Spring Boot sur ce port, ou adaptez le port dans `proxy.conf.json` si votre API tourne ailleurs.'
      );
    }
    if (err.status === 404) {
      const path =
        this.mode() === 'db' ? '/api/chat/ask' : '/api/chat/conversation';
      return (
        `Endpoint introuvable (404) pour POST ${path}. Vérifiez le chemin et le préfixe d’API côté Spring.`
      );
    }
    return `Erreur HTTP ${err.status}. ${err.message}`;
  }
}
