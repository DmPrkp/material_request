import { defineStore } from "pinia";
import NotificationModel, {
  type AppNotification,
} from "@/models/NotificationModel";

let loadGeneration = 0;

export type { AppNotification };

export const useNotificationStore = defineStore("notifications", {
  state: () => ({
    items: [] as AppNotification[],
    loading: false,
  }),

  getters: {
    hasNotifications: (state) => state.items.length > 0,
  },

  actions: {
    async load() {
      const generation = ++loadGeneration;
      this.loading = true;
      try {
        const items = await NotificationModel.list();
        if (generation === loadGeneration && items) this.items = items;
      } finally {
        if (generation === loadGeneration) this.loading = false;
      }
    },

    async remove(id: number | string) {
      await NotificationModel.remove(id);
      this.items = this.items.filter((item) => item.id !== id);
    },

    reset() {
      loadGeneration++;
      this.items = [];
      this.loading = false;
    },
  },
});
