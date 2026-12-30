import { defineStore } from "pinia";
import AssistantModel, {
  type AssistantConversationMeta,
  type ChatMessage,
  type ChatRequest,
  type PendingAction,
} from "@/models/AssistantModel";
import { HttpError } from "@/models/BaseModel";
import i18n from "@/plugins/i18n";

export type AssistantError = "failed" | "unconfigured" | "unauthorized";

export interface AssistantConversation {
  id: string;
  title: string;
  history: ChatMessage[];
  pending: PendingAction[];
  /** undefined — первая страница ещё не загружалась, null — старых сообщений нет. */
  nextBefore: number | null | undefined;
  messagesLoaded: boolean;
  messagesLoading: boolean;
  error: AssistantError | null;
}

interface AssistantState {
  conversations: AssistantConversation[];
  activeId: string | null;
  loadingId: string | null;
  deletingId: string | null;
  loadingList: boolean;
  loadError: AssistantError | null;
  generation: number;
}

function createConversation(
  meta: AssistantConversationMeta,
): AssistantConversation {
  return {
    ...meta,
    history: [],
    nextBefore: undefined,
    messagesLoaded: false,
    messagesLoading: false,
    error: null,
  };
}

function errorKind(error: unknown): AssistantError {
  if (error instanceof HttpError) {
    if (error.status === 503) return "unconfigured";
    if (error.status === 401) return "unauthorized";
  }
  return "failed";
}

/** Сервер хранит полную историю; браузер получает только нужные страницы. */
export const useAssistantStore = defineStore("assistant", {
  state: (): AssistantState => ({
    conversations: [],
    activeId: null,
    loadingId: null,
    deletingId: null,
    loadingList: false,
    loadError: null,
    generation: 0,
  }),
  getters: {
    activeConversation: (state) =>
      state.conversations.find(
        (conversation) => conversation.id === state.activeId,
      ),
    loading: (state) => state.loadingId === state.activeId,
    busy: (state) =>
      state.loadingId !== null ||
      state.deletingId !== null ||
      state.loadingList ||
      state.conversations.find(
        (conversation) => conversation.id === state.activeId,
      )?.messagesLoading === true,
    history: (state): ChatMessage[] =>
      state.conversations.find(
        (conversation) => conversation.id === state.activeId,
      )?.history ?? [],
    pending: (state): PendingAction[] =>
      state.conversations.find(
        (conversation) => conversation.id === state.activeId,
      )?.pending ?? [],
    error: (state): AssistantError | null =>
      state.conversations.find(
        (conversation) => conversation.id === state.activeId,
      )?.error ?? state.loadError,
    /** Только то, что человек читает: вызовы инструментов и их ответы — служебные. */
    visibleMessages: (state) =>
      (
        state.conversations.find(
          (conversation) => conversation.id === state.activeId,
        )?.history ?? []
      ).filter(
        (m): m is Extract<ChatMessage, { role: "user" | "assistant" }> =>
          (m.role === "user" || m.role === "assistant") && Boolean(m.content),
      ),
  },
  actions: {
    async load() {
      const generation = ++this.generation;
      this.loadingList = true;
      this.loadError = null;
      const items = await AssistantModel.listConversations();
      if (generation !== this.generation) return;

      this.loadingList = false;
      if (items === undefined) {
        this.loadError = "failed";
        return;
      }
      this.conversations = items.map(createConversation);
      this.activeId = items[0]?.id ?? null;
      if (this.activeId) await this.loadMessages(this.activeId);
      else await this.createConversation();
    },
    async loadMessages(id: string): Promise<boolean> {
      const conversation = this.conversations.find((item) => item.id === id);
      if (!conversation || conversation.messagesLoading) return false;
      if (conversation.messagesLoaded) return true;

      conversation.messagesLoading = true;
      conversation.error = null;
      const page = await AssistantModel.messages(id);
      const current = this.conversations.find((item) => item.id === id);
      if (!current) return false;

      current.messagesLoading = false;
      if (page === undefined) {
        current.error = "failed";
        return false;
      }
      current.history = page.items;
      current.nextBefore = page.nextBefore;
      current.messagesLoaded = true;
      return true;
    },
    async loadOlder(): Promise<boolean> {
      const id = this.activeId;
      const conversation = this.conversations.find((item) => item.id === id);
      if (
        !id ||
        !conversation ||
        conversation.messagesLoading ||
        conversation.nextBefore === undefined ||
        conversation.nextBefore === null
      ) {
        return false;
      }

      conversation.messagesLoading = true;
      conversation.error = null;
      const page = await AssistantModel.messages(id, conversation.nextBefore);
      const current = this.conversations.find((item) => item.id === id);
      if (!current) return false;

      current.messagesLoading = false;
      if (page === undefined) {
        current.error = "failed";
        return false;
      }
      const known = new Set(
        current.history.map((message) =>
          "id" in message && typeof message.id === "number"
            ? message.id
            : undefined,
        ),
      );
      const older = page.items.filter((message) => !known.has(message.id));
      current.history.unshift(...older);
      current.nextBefore = page.nextBefore;
      return older.length > 0;
    },
    async createConversation(): Promise<string | undefined> {
      const active = this.activeConversation;
      // Повторный клик по «Новая тема» не должен заполнять список пустыми копиями.
      if (active && !active.history.length && !active.pending.length) {
        active.error = null;
        return active.id;
      }

      const generation = this.generation;
      this.loadError = null;
      this.loadingList = true;
      try {
        const meta = await AssistantModel.createConversation();
        if (generation !== this.generation) return undefined;
        const conversation = createConversation(meta);
        this.conversations.unshift(conversation);
        this.activeId = conversation.id;
        return conversation.id;
      } catch (error) {
        if (generation === this.generation) {
          this.loadError = errorKind(error);
        }
        return undefined;
      } finally {
        if (generation === this.generation) this.loadingList = false;
      }
    },
    async selectConversation(id: string) {
      if (this.conversations.some((conversation) => conversation.id === id)) {
        this.activeId = id;
        await this.loadMessages(id);
      }
    },
    async deleteConversation(id: string): Promise<boolean> {
      if (this.deletingId || this.loadingId) return false;
      const generation = this.generation;
      const conversation = this.conversations.find((item) => item.id === id);
      if (!conversation) return false;

      this.deletingId = id;
      conversation.error = null;
      try {
        const deleted = await AssistantModel.deleteConversation(id);
        if (!deleted.deleted) throw new Error("Сервер не подтвердил удаление");
        if (generation !== this.generation) return true;

        const index = this.conversations.findIndex(
          (item) => item.id === deleted.id,
        );
        if (index >= 0) this.conversations.splice(index, 1);
        if (this.activeId === deleted.id) {
          this.activeId = this.conversations[0]?.id ?? null;
          if (this.activeId) await this.loadMessages(this.activeId);
          else await this.createConversation();
        }
        return true;
      } catch (error) {
        if (generation === this.generation) {
          conversation.error = errorKind(error);
        }
        return false;
      } finally {
        if (generation === this.generation) this.deletingId = null;
      }
    },
    /** false — не отправилось, текст вернуть в поле ввода. */
    async send(text: string): Promise<boolean> {
      const content = text.trim();
      if (!content || this.busy || this.pending.length) return false;

      const conversationId = this.activeId;
      const conversation = this.conversations.find(
        (item) => item.id === conversationId,
      );
      if (!conversationId || !conversation) return false;

      conversation.history.push({ role: "user", content });
      if (!conversation.title) conversation.title = content.slice(0, 60);
      const ok = await this.run(conversationId, { message: content });
      // Не дошло — убираем своё сообщение, иначе повтор отправил бы его дважды.
      if (!ok) conversation.history.pop();
      return ok;
    },
    /** Ответ на запрос подтверждения: approve — id разрешённых, остальное отклоняется. */
    async resolve(approve: string[]) {
      if (this.busy || !this.pending.length || !this.activeId) return;
      await this.run(this.activeId, { approve });
    },
    async run(conversationId: string, request: ChatRequest): Promise<boolean> {
      const conversation = this.conversations.find(
        (item) => item.id === conversationId,
      );
      if (!conversation || this.busy) return false;

      this.loadingId = conversationId;
      conversation.error = null;
      try {
        const response = await AssistantModel.chat(conversationId, {
          ...request,
          locale: i18n.global.locale.value === "en" ? "en" : "ru",
        });
        conversation.history.push(...response.messages);
        conversation.pending =
          response.status === "confirm" ? response.pending : [];
        return true;
      } catch (error) {
        conversation.error = errorKind(error);
        return false;
      } finally {
        this.loadingId = null;
      }
    },
    reset() {
      this.generation++;
      this.conversations = [];
      this.activeId = null;
      this.loadingId = null;
      this.deletingId = null;
      this.loadingList = false;
      this.loadError = null;
    },
  },
});
