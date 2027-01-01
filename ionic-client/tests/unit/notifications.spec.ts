import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test, vi } from "vitest";
import NotificationModel from "@/models/NotificationModel";
import { useNotificationStore } from "@/store/notifications";

describe("notifications store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  test("uses the notification-server api prefix", () => {
    expect(NotificationModel.apiVersion).toBe("/notification/api/v1");
  });

  test("reports when notifications appear", () => {
    const store = useNotificationStore();

    expect(store.hasNotifications).toBe(false);

    store.items.push({
      id: 1,
      title: "Test",
      message: "New notification",
      createdAt: "2026-12-28T12:00:00Z",
      actions: ["dismiss"],
    });

    expect(store.hasNotifications).toBe(true);
  });

  test("loads server history", async () => {
    const items = [
      {
        id: 1,
        title: "Enabled",
        message: "Push is ready",
        createdAt: "2026-12-28T12:00:00Z",
        url: "/en/notifications",
        actions: ["open", "dismiss"],
      },
    ];
    vi.spyOn(NotificationModel, "list").mockResolvedValue(items);
    const store = useNotificationStore();

    await store.load();

    expect(store.items).toEqual(items);
    expect(store.hasNotifications).toBe(true);
  });

  test("does not restore a previous account history after reset", async () => {
    let resolveList!: (items: []) => void;
    vi.spyOn(NotificationModel, "list").mockReturnValue(
      new Promise((resolve) => {
        resolveList = resolve;
      }),
    );
    const store = useNotificationStore();

    const loading = store.load();
    store.reset();
    resolveList([]);
    await loading;

    expect(store.items).toEqual([]);
    expect(store.loading).toBe(false);
  });

  test("remove soft-deletes on server and drops only that item locally", async () => {
    const remove = vi
      .spyOn(NotificationModel, "remove")
      .mockResolvedValue(undefined);
    const store = useNotificationStore();
    store.items.push(
      {
        id: 1,
        title: "Join request",
        message: "Иван хочет вступить",
        createdAt: "2027-01-01T12:00:00Z",
        actions: ["approve", "reject", "dismiss"],
        actionType: "company_join_request",
        actionId: 42,
      },
      {
        id: 2,
        title: "Welcome",
        message: "Hi",
        createdAt: "2027-01-01T12:01:00Z",
        actions: ["dismiss"],
      },
    );

    await store.remove(1);

    expect(remove).toHaveBeenCalledWith(1);
    expect(store.items.map((item) => item.id)).toEqual([2]);
  });
});
