<template>
  <ion-page>
    <ion-content class="ion-padding">
      <ion-item-divider>
        <ion-title>
          <h1>{{ $t("pages.notifications.title") }}</h1>
        </ion-title>
      </ion-item-divider>

      <ion-card class="push-settings">
        <ion-card-content>
          <template v-if="!signedIn">
            <p>{{ $t("pages.notifications.push.sign_in") }}</p>
            <CutCornerBtn fullWidth @click="signIn">
              {{ $t("pages.notifications.push.sign_in_action") }}
            </CutCornerBtn>
          </template>

          <template v-else>
            <ion-spinner v-if="status === 'loading'" name="dots" />
            <template v-else>
              <p>{{ statusText }}</p>
              <CutCornerBtn
                v-if="status === 'enabled'"
                fullWidth
                :disabled="busy"
                @click="disable"
              >
                {{ $t("pages.notifications.push.disable") }}
              </CutCornerBtn>
              <CutCornerBtn
                v-else-if="status === 'disabled'"
                fullWidth
                :disabled="busy"
                @click="enable"
              >
                {{ $t("pages.notifications.push.enable") }}
              </CutCornerBtn>
            </template>
            <ion-text v-if="errorMessage" color="danger">
              <p class="error">{{ errorMessage }}</p>
            </ion-text>
          </template>
        </ion-card-content>
      </ion-card>

      <ion-list v-if="notificationStore.hasNotifications">
        <div
          v-for="notification in notificationStore.items"
          :key="notification.id"
          class="notification-entry"
        >
          <ion-item
            button
            :detail="false"
            @click="toggleSelected(notification.id)"
          >
            <ion-label class="ion-text-wrap">
              <h2>{{ notification.title }}</h2>
              <p>{{ notification.message }}</p>
            </ion-label>
            <ion-note slot="end">
              {{ formatDate(notification.createdAt) }}
            </ion-note>
          </ion-item>

          <div
            v-if="selectedId === notification.id"
            class="notification-actions"
          >
            <ion-button
              v-if="hasAction(notification, 'approve')"
              size="small"
              :disabled="busyId !== null"
              @click="decide(notification, 'approve')"
            >
              {{ $t("pages.notifications.approve") }}
            </ion-button>
            <ion-button
              v-if="hasAction(notification, 'reject')"
              size="small"
              color="medium"
              :disabled="busyId !== null"
              @click="decide(notification, 'reject')"
            >
              {{ $t("pages.notifications.reject") }}
            </ion-button>
            <ion-button
              v-if="
                hasAction(notification, 'open') &&
                isInternalUrl(notification.url)
              "
              size="small"
              fill="outline"
              :disabled="busyId !== null"
              @click="openLink(notification.url)"
            >
              {{ $t("pages.notifications.open") }}
            </ion-button>
            <ion-button
              v-if="hasAction(notification, 'dismiss')"
              size="small"
              fill="clear"
              color="medium"
              :disabled="busyId !== null"
              @click="dismiss(notification.id)"
            >
              {{ $t("pages.notifications.dismiss") }}
            </ion-button>
          </div>
        </div>
      </ion-list>

      <ion-text v-else-if="signedIn">
        <p class="empty">{{ $t("pages.notifications.empty") }}</p>
      </ion-text>
    </ion-content>
  </ion-page>
</template>

<script lang="ts" setup>
  import { IonButton, IonNote, toastController } from "@ionic/vue";
  import { computed, onMounted, ref } from "vue";
  import { useI18n } from "vue-i18n";
  import { useRouter } from "vue-router";
  import CutCornerBtn from "@/components/ui/CutCornerBtn.vue";
  import { HttpError } from "@/models/BaseModel";
  import CompanyModel from "@/models/CompanyModel";
  import type {
    AppNotification,
    NotificationAction,
  } from "@/models/NotificationModel";
  import {
    disablePushNotifications,
    enablePushNotifications,
    getPushStatus,
    type PushStatus,
  } from "@/plugins/pushNotifications";
  import { useAuthStore } from "@/store/auth";
  import { useNotificationStore } from "@/store/notifications";

  const { locale, t } = useI18n();
  const router = useRouter();
  const notificationStore = useNotificationStore();

  const status = ref<PushStatus | "loading">("loading");
  const busy = ref(false);
  const errorMessage = ref("");
  const selectedId = ref<number | string | null>(null);
  const busyId = ref<number | string | null>(null);

  const authStore = useAuthStore();

  const signedIn = computed(() => authStore.isAuthenticated);
  const notificationLocale = computed<"ru" | "en">(() =>
    locale.value === "en" ? "en" : "ru",
  );

  const statusText = computed(() =>
    status.value === "loading"
      ? ""
      : t(`pages.notifications.push.${status.value}`),
  );

  onMounted(() => {
    if (!signedIn.value) return;
    void notificationStore.load();
    void refreshStatus();
  });

  async function refreshStatus() {
    try {
      status.value = await getPushStatus();
    } catch {
      status.value = "disabled";
      errorMessage.value = t("pages.notifications.push.error");
    }
  }

  async function enable() {
    busy.value = true;
    errorMessage.value = "";
    try {
      status.value = await enablePushNotifications(notificationLocale.value);
      if (status.value === "enabled") await notificationStore.load();
    } catch {
      errorMessage.value = t("pages.notifications.push.error");
    } finally {
      busy.value = false;
    }
  }

  async function disable() {
    busy.value = true;
    errorMessage.value = "";
    try {
      await disablePushNotifications();
      status.value = "disabled";
    } catch {
      errorMessage.value = t("pages.notifications.push.error");
      await refreshStatus();
    } finally {
      busy.value = false;
    }
  }

  function signIn() {
    const path = `/${notificationLocale.value}/notifications`;
    void router.push({
      name: "auth",
      params: { locale: notificationLocale.value },
      query: { redirect: path },
    });
  }

  function formatDate(value: string) {
    return new Date(value).toLocaleString(locale.value);
  }

  function toggleSelected(id: number | string) {
    selectedId.value = selectedId.value === id ? null : id;
  }

  function hasAction(
    notification: AppNotification,
    action: NotificationAction,
  ): boolean {
    return notification.actions?.includes(action) ?? false;
  }

  function isInternalUrl(url?: string | null): url is string {
    return Boolean(url && url.startsWith("/") && !url.startsWith("//"));
  }

  async function showToast(message: string) {
    const toast = await toastController.create({ message, duration: 2500 });
    await toast.present();
  }

  /**
   * Решение принимается в company-server, а уведомление после любого решения уходит
   * в мягкое удаление (DELETE /notifications/:id -> deleted_at). 409 означает, что
   * заявку уже обработали (например, второй принимающий) — такую заявку тоже скрываем.
   */
  async function decide(
    notification: AppNotification,
    action: "approve" | "reject",
  ) {
    if (!hasAction(notification, action)) return;
    if (
      notification.actionType !== "company_join_request" ||
      typeof notification.actionId !== "number"
    ) {
      return;
    }
    busyId.value = notification.id;
    try {
      if (action === "approve") {
        await CompanyModel.approveJoinRequest(notification.actionId);
      } else {
        await CompanyModel.rejectJoinRequest(notification.actionId);
      }
      await notificationStore.remove(notification.id);
      if (selectedId.value === notification.id) selectedId.value = null;
      await showToast(
        t(
          action === "approve"
            ? "pages.notifications.approved"
            : "pages.notifications.rejected",
        ),
      );
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) {
        await dismiss(notification.id, true);
        await showToast(t("pages.notifications.already_decided"));
      } else {
        await showToast(t("pages.notifications.action_error"));
      }
    } finally {
      busyId.value = null;
    }
  }

  async function dismiss(id: number | string, silent = false) {
    if (!silent) busyId.value = id;
    try {
      await notificationStore.remove(id);
      if (selectedId.value === id) selectedId.value = null;
    } catch {
      if (!silent) await showToast(t("pages.notifications.action_error"));
    } finally {
      if (!silent) busyId.value = null;
    }
  }

  function openLink(url?: string | null) {
    if (!isInternalUrl(url)) return;
    void router.push(url);
  }
</script>

<style scoped>
  .push-settings {
    max-width: 560px;
    margin: 16px auto 24px;
  }

  .error {
    margin: 12px 0 0;
  }

  .empty {
    margin: 24px 0;
    text-align: center;
    color: var(--ion-color-medium);
  }

  .notification-entry {
    margin-bottom: 4px;
  }

  .notification-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 4px 16px 12px;
  }
</style>
