import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import AssistantModel, {
  type AssistantConversationMeta,
  type ChatResponse,
  type StoredChatMessage,
} from "@/models/AssistantModel";
import { HttpError } from "@/models/BaseModel";
import { useAssistantStore } from "./assistant";

// Настоящий плагин тянет vue-i18n, который в setup-файле тестов замокан; нужен только язык.
vi.mock("@/plugins/i18n", () => ({
  default: { global: { locale: { value: "en" } } },
}));

function meta(id: string, title = ""): AssistantConversationMeta {
  return {
    id,
    title,
    deleted: false,
    pending: [],
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
}

function message(id: number, content = `message ${id}`): StoredChatMessage {
  return { id, role: "user", content };
}

function response(
  messages: ChatResponse["messages"],
  pending: ChatResponse["pending"] = [],
): ChatResponse {
  return { messages, status: pending.length ? "confirm" : "done", pending };
}

async function loadedStore() {
  const store = useAssistantStore();
  await store.load();
  return store;
}

describe("assistant store", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setActivePinia(createPinia());
    vi.spyOn(AssistantModel, "listConversations").mockResolvedValue([
      meta("one"),
    ]);
    vi.spyOn(AssistantModel, "messages").mockResolvedValue({
      items: [],
      nextBefore: null,
    });
    vi.spyOn(AssistantModel, "createConversation").mockResolvedValue(
      meta("two"),
    );
    vi.spyOn(AssistantModel, "deleteConversation").mockImplementation(
      async (id) => ({ ...meta(id), deleted: true }),
    );
  });

  it("отправляет только новый текст и дописывает ответ", async () => {
    const chat = vi
      .spyOn(AssistantModel, "chat")
      .mockResolvedValue(response([{ role: "assistant", content: "Привет" }]));
    const store = await loadedStore();

    expect(await store.send(" привет ")).toBe(true);

    expect(chat).toHaveBeenCalledWith("one", {
      message: "привет",
      locale: "en",
    });
    expect(store.visibleMessages.map((item) => item.content)).toEqual([
      "привет",
      "Привет",
    ]);
  });

  it("служебные сообщения не показываются", async () => {
    vi.spyOn(AssistantModel, "chat").mockResolvedValue(
      response([
        { role: "assistant", content: null, tool_calls: [] },
        { role: "tool", tool_call_id: "a", content: "{}" },
        { role: "assistant", content: "Готово" },
      ]),
    );
    const store = await loadedStore();
    await store.send("x");

    expect(store.visibleMessages.map((item) => item.content)).toEqual([
      "x",
      "Готово",
    ]);
  });

  it("восстанавливает pending и отправляет approve без истории", async () => {
    const pending = {
      id: "d",
      name: "delete_zayavka",
      args: { id: 1 },
      summary: "Удалить заявку №1",
    };
    vi.spyOn(AssistantModel, "listConversations").mockResolvedValue([
      { ...meta("one", "Удалить"), pending: [pending] },
    ]);
    const chat = vi
      .spyOn(AssistantModel, "chat")
      .mockResolvedValue(response([{ role: "assistant", content: "Удалено" }]));
    const store = await loadedStore();

    expect(store.pending).toEqual([pending]);
    expect(await store.send("ещё")).toBe(false);
    await store.resolve(["d"]);

    expect(chat).toHaveBeenCalledWith("one", {
      approve: ["d"],
      locale: "en",
    });
    expect(store.pending).toEqual([]);
  });

  it("ошибка откатывает сообщение и классифицируется", async () => {
    vi.spyOn(AssistantModel, "chat").mockRejectedValue(new HttpError(503, ""));
    const store = await loadedStore();

    expect(await store.send("x")).toBe(false);
    expect(store.history).toEqual([]);
    expect(store.error).toBe("unconfigured");
  });

  it("создаёт темы с названием по первому сообщению и разделяет историю", async () => {
    vi.spyOn(AssistantModel, "chat").mockImplementation(async (_id, request) =>
      response([
        { role: "assistant", content: `Ответ: ${request.message ?? ""}` },
      ]),
    );
    const store = await loadedStore();
    const firstId = store.activeId;

    await store.send("Первая тема");
    const secondId = await store.createConversation();
    await store.send("Вторая тема");

    expect(
      store.conversations.map((conversation) => conversation.title),
    ).toEqual(["Вторая тема", "Первая тема"]);
    expect(store.visibleMessages.map((item) => item.content)).toEqual([
      "Вторая тема",
      "Ответ: Вторая тема",
    ]);

    await store.selectConversation(firstId!);
    expect(store.visibleMessages.map((item) => item.content)).toEqual([
      "Первая тема",
      "Ответ: Первая тема",
    ]);
    expect(secondId).not.toBe(firstId);
  });

  it("загружает историю только активной темы", async () => {
    vi.spyOn(AssistantModel, "listConversations").mockResolvedValue([
      meta("one", "Первая"),
      meta("two", "Вторая"),
    ]);
    const messages = vi.spyOn(AssistantModel, "messages");

    await loadedStore();

    expect(messages).toHaveBeenCalledTimes(1);
    expect(messages).toHaveBeenCalledWith("one");
    expect(useAssistantStore().conversations[1].messagesLoaded).toBe(false);
  });

  it("подгружает предыдущую страницу в начало без дублей и повторов", async () => {
    vi.spyOn(AssistantModel, "messages").mockImplementation(
      async (_id, before) => {
        if (before === undefined) {
          return { items: [message(41), message(42)], nextBefore: 40 };
        }
        return {
          items: [message(39), message(40), message(41)],
          nextBefore: null,
        };
      },
    );
    const store = await loadedStore();

    expect(await store.loadOlder()).toBe(true);
    expect(await store.loadOlder()).toBe(false);

    expect(store.history.map((item) => item.content)).toEqual([
      "message 39",
      "message 40",
      "message 41",
      "message 42",
    ]);
    expect(AssistantModel.messages).toHaveBeenCalledTimes(2);
    expect(AssistantModel.messages).toHaveBeenLastCalledWith("one", 40);
    expect(store.activeConversation?.nextBefore).toBeNull();
  });

  it("не создаёт копии пустой темы", async () => {
    const store = await loadedStore();

    expect(await store.createConversation()).toBe(store.activeId);
    expect(store.conversations).toHaveLength(1);
    expect(AssistantModel.createConversation).not.toHaveBeenCalled();
  });

  it("записывает ответ в исходную тему после переключения", async () => {
    let finish!: (value: ChatResponse) => void;
    vi.spyOn(AssistantModel, "chat").mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const store = await loadedStore();
    const firstId = store.activeId;

    const sending = store.send("Запрос");
    await Promise.resolve();
    const secondId = await store.createConversation();
    finish(response([{ role: "assistant", content: "Готово" }]));
    expect(await sending).toBe(true);

    expect(store.activeId).toBe(secondId);
    expect(store.history).toEqual([]);
    await store.selectConversation(firstId!);
    expect(store.visibleMessages.map((item) => item.content)).toEqual([
      "Запрос",
      "Готово",
    ]);
  });

  it("после deleted удаляет активную тему и выбирает следующую", async () => {
    vi.spyOn(AssistantModel, "listConversations").mockResolvedValue([
      meta("one", "Первая"),
      meta("two", "Вторая"),
    ]);
    const store = await loadedStore();

    expect(await store.deleteConversation("one")).toBe(true);

    expect(AssistantModel.deleteConversation).toHaveBeenCalledWith("one");
    expect(store.conversations.map((conversation) => conversation.id)).toEqual([
      "two",
    ]);
    expect(store.activeId).toBe("two");
    expect(AssistantModel.messages).toHaveBeenLastCalledWith("two");
  });

  it("после удаления единственной темы создаёт новую", async () => {
    const store = await loadedStore();

    expect(await store.deleteConversation("one")).toBe(true);

    expect(AssistantModel.createConversation).toHaveBeenCalled();
    expect(store.conversations.map((conversation) => conversation.id)).toEqual([
      "two",
    ]);
    expect(store.activeId).toBe("two");
  });

  it("при ошибке удаления оставляет тему в списке", async () => {
    vi.spyOn(AssistantModel, "deleteConversation").mockRejectedValue(
      new HttpError(500, ""),
    );
    const store = await loadedStore();

    expect(await store.deleteConversation("one")).toBe(false);

    expect(store.conversations).toHaveLength(1);
    expect(store.activeId).toBe("one");
    expect(store.error).toBe("failed");
  });

  it("reset очищает экран без запроса удаления на сервере", async () => {
    const store = await loadedStore();

    store.reset();

    expect(store.conversations).toEqual([]);
    expect(store.activeId).toBeNull();
    expect(AssistantModel.createConversation).not.toHaveBeenCalled();
  });

  it("игнорирует загрузку, завершившуюся после reset", async () => {
    let finish!: (value: AssistantConversationMeta[]) => void;
    vi.spyOn(AssistantModel, "listConversations").mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const store = useAssistantStore();

    const loading = store.load();
    store.reset();
    finish([meta("one")]);
    await loading;

    expect(store.conversations).toEqual([]);
    expect(store.activeId).toBeNull();
  });
});
