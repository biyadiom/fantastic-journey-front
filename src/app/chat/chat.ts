import {
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
  effect,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChatService } from './chat.service';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  pending?: boolean;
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

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text,
    };
    const pendingId = crypto.randomUUID();
    const pending: ChatMessage = {
      id: pendingId,
      role: 'assistant',
      text: '',
      pending: true,
    };

    this.messages.update((m) => [...m, userMsg, pending]);
    this.sending.set(true);

    this.chatService.sendMessage(text).subscribe({
      next: (res) => {
        this.messages.update((list) =>
          list.map((msg) =>
            msg.id === pendingId
              ? { ...msg, text: res.reply, pending: false }
              : msg
          )
        );
        this.sending.set(false);
      },
      error: () => {
        this.messages.update((list) => list.filter((m) => m.id !== pendingId));
        this.sending.set(false);
        this.error.set(
          'Impossible de joindre le serveur. Vérifiez que Spring Boot tourne sur le port 8080 et que le proxy est actif (`ng serve`).'
        );
      },
    });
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
}
