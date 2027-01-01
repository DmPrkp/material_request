import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import CompanyModel from "@/models/CompanyModel";
import NotificationModel, {
  type AppNotification,
} from "@/models/NotificationModel";
import ru from "@/plugins/i18n/locales/ru.json";
import { useAuthStore } from "@/store/auth";
import NotificationsPage from "@/pages/NotificationsPage.vue";

const { routerPush, toastCreate, toastPresent } = vi.hoisted(() => ({
  routerPush: vi.fn(),
  toastCreate: vi.fn(),
  toastPresent: vi.fn(),
}));

vi.mock("@ionic/vue", () => ({
  IonButton: {
    name: "IonButton",
    props: ["disabled"],
    emits: ["click"],
    template:
      '<button type="button" class="action-btn" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
  },
  IonNote: { name: "IonNote", template: "<span><slot /></span>" },
  toastController: { create: toastCreate },
}));

vi.mock("vue-router", () => ({
  useRouter: () => ({ push: routerPush }),
}));

vi.mock("vue-i18n", async () => {
  const { ref } = await import("vue");
  return {
    useI18n: () => ({
      locale: ref("ru"),
      t: (key: string) => key,
    }),
  };
});

vi.mock("@/models/CompanyModel", () => ({
  default: {
    approveJoinRequest: vi.fn(),
    rejectJoinRequest: vi.fn(),
  },
}));

vi.mock("@/plugins/pushNotifications", () => ({
  getPushStatus: vi.fn().mockResolvedValue("disabled"),
  enablePushNotifications: vi.fn().mockResolvedValue("enabled"),
  disablePushNotifications: vi.fn().mockResolvedValue(undefined),
}));

const approveJoinRequest = vi.mocked(CompanyModel.approveJoinRequest);
const rejectJoinRequest = vi.mocked(CompanyModel.rejectJoinRequest);
const mountedWrappers: VueWrapper[] = [];

function translate(key: string): string {
  const value = key
    .split(".")
    .reduce<unknown>(
      (acc, part) =>
        acc && typeof acc === "object"
          ? (acc as Record<string, unknown>)[part]
          : undefined,
      ru,
    );
  return typeof value === "string" ? value : key;
}

function makeNotification(
  overrides: Partial<AppNotification> = {},
): AppNotification {
  return {
    id: 1,
    title: "Заявка",
    message: "Иван хочет вступить",
    createdAt: "2027-01-01T12:00:00Z",
    actions: ["dismiss"],
    ...overrides,
  };
}

async function mountPage(items: AppNotification[]) {
  const pinia = createPinia();
  setActivePinia(pinia);
  const authStore = useAuthStore(pinia);
  authStore.token = "test-token";

  vi.spyOn(NotificationModel, "list").mockResolvedValue(items);
  vi.spyOn(NotificationModel, "remove").mockResolvedValue(undefined);

  const wrapper = mount(NotificationsPage, {
    global: {
      plugins: [pinia],
      mocks: { $t: translate },
      stubs: {
        "ion-page": { template: "<div><slot /></div>" },
        "ion-content": { template: "<div><slot /></div>" },
        "ion-item-divider": { template: "<div><slot /></div>" },
        "ion-title": { template: "<div><slot /></div>" },
        "ion-card": { template: "<div><slot /></div>" },
        "ion-card-content": { template: "<div><slot /></div>" },
        "ion-list": { template: "<div><slot /></div>" },
        "ion-item": {
          template: '<div class="notification-card"><slot /></div>',
        },
        "ion-label": { template: "<div><slot /></div>" },
        "ion-text": { template: "<div><slot /></div>" },
        "ion-spinner": { template: "<div />" },
        CutCornerBtn: { template: "<button type='button'><slot /></button>" },
      },
    },
  });
  mountedWrappers.push(wrapper);
  await flushPromises();
  return wrapper;
}

async function openActions(wrapper: VueWrapper) {
  await wrapper.get(".notification-card").trigger("click");
}

function actionLabels(wrapper: VueWrapper): string[] {
  return wrapper
    .findAll(".notification-actions button")
    .map((button) => button.text());
}

async function clickAction(wrapper: VueWrapper, label: string) {
  const button = wrapper
    .findAll(".notification-actions button")
    .find((item) => item.text() === label);
  expect(button, `кнопка «${label}» должна быть видна`).toBeDefined();
  await button!.trigger("click");
  await flushPromises();
}

describe("NotificationsPage", () => {
  beforeEach(() => {
    toastPresent.mockReset().mockResolvedValue(undefined);
    toastCreate.mockReset().mockResolvedValue({ present: toastPresent });
    approveJoinRequest.mockReset().mockResolvedValue({} as never);
    rejectJoinRequest.mockReset().mockResolvedValue({} as never);
  });

  afterEach(() => {
    while (mountedWrappers.length) mountedWrappers.pop()?.unmount();
    vi.restoreAllMocks();
    routerPush.mockReset();
  });

  test("actions ['dismiss'] показывает после клика только «Скрыть» и удаляет карточку", async () => {
    const wrapper = await mountPage([
      makeNotification({ id: 7, actions: ["dismiss"] }),
    ]);

    expect(wrapper.find(".notification-actions").exists()).toBe(false);
    await openActions(wrapper);
    expect(actionLabels(wrapper)).toEqual(["Скрыть"]);

    await clickAction(wrapper, "Скрыть");

    expect(NotificationModel.remove).toHaveBeenCalledWith(7);
    expect(wrapper.find(".notification-entry").exists()).toBe(false);
  });

  test("все 4 actions видны, approve вызывает approveJoinRequest и скрывает уведомление", async () => {
    const wrapper = await mountPage([
      makeNotification({
        id: 11,
        actions: ["approve", "reject", "open", "dismiss"],
        actionType: "company_join_request",
        actionId: 42,
        url: "/ru/companies",
      }),
    ]);

    await openActions(wrapper);
    expect(actionLabels(wrapper)).toEqual([
      "Принять",
      "Отклонить",
      "Перейти",
      "Скрыть",
    ]);

    await clickAction(wrapper, "Принять");

    expect(approveJoinRequest).toHaveBeenCalledWith(42);
    expect(rejectJoinRequest).not.toHaveBeenCalled();
    expect(NotificationModel.remove).toHaveBeenCalledWith(11);
    expect(wrapper.find(".notification-entry").exists()).toBe(false);
  });

  test("reject вызывает rejectJoinRequest с actionId и скрывает уведомление", async () => {
    const wrapper = await mountPage([
      makeNotification({
        id: 12,
        actions: ["approve", "reject", "open", "dismiss"],
        actionType: "company_join_request",
        actionId: 43,
      }),
    ]);

    await openActions(wrapper);
    await clickAction(wrapper, "Отклонить");

    expect(rejectJoinRequest).toHaveBeenCalledWith(43);
    expect(approveJoinRequest).not.toHaveBeenCalled();
    expect(NotificationModel.remove).toHaveBeenCalledWith(12);
    expect(wrapper.find(".notification-entry").exists()).toBe(false);
  });

  test("open с внутренним url вызывает router.push", async () => {
    const wrapper = await mountPage([
      makeNotification({
        id: 13,
        actions: ["open"],
        url: "/ru/companies",
      }),
    ]);

    await openActions(wrapper);
    expect(actionLabels(wrapper)).toEqual(["Перейти"]);

    await clickAction(wrapper, "Перейти");

    expect(routerPush).toHaveBeenCalledWith("/ru/companies");
    expect(NotificationModel.remove).not.toHaveBeenCalled();
  });

  test("open без внутреннего url не показывает кнопку «Перейти»", async () => {
    const wrapper = await mountPage([
      makeNotification({ id: 14, actions: ["open"], url: null }),
      makeNotification({
        id: 15,
        actions: ["open"],
        url: "//evil.example",
      }),
    ]);

    const cards = wrapper.findAll(".notification-card");
    await cards[0].trigger("click");
    expect(actionLabels(wrapper)).toEqual([]);

    await cards[1].trigger("click");
    expect(actionLabels(wrapper)).toEqual([]);
  });

  test("approve/reject без company_join_request или числового actionId не исполняются", async () => {
    const wrapper = await mountPage([
      makeNotification({
        id: 18,
        actions: ["approve", "reject"],
        actionType: "system_notice",
        actionId: 99,
      }),
      makeNotification({
        id: 19,
        actions: ["approve", "reject"],
        actionType: "company_join_request",
        actionId: null,
      }),
    ]);

    const cards = wrapper.findAll(".notification-card");
    await cards[0].trigger("click");
    await clickAction(wrapper, "Принять");
    await clickAction(wrapper, "Отклонить");

    await cards[1].trigger("click");
    await clickAction(wrapper, "Принять");
    await clickAction(wrapper, "Отклонить");

    expect(approveJoinRequest).not.toHaveBeenCalled();
    expect(rejectJoinRequest).not.toHaveBeenCalled();
    expect(NotificationModel.remove).not.toHaveBeenCalled();
  });
});
