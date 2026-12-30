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
        <ion-item
          v-for="notification in notificationStore.items"
          :key="notification.id"
        >
          <ion-label class="ion-text-wrap">
            <h2>{{ notification.title }}</h2>
            <p>{{ notification.message }}</p>
          </ion-label>
          <ion-note slot="end">
            {{ formatDate(notification.createdAt) }}
          </ion-note>
        </ion-item>
      </ion-list>

      <ion-text v-else-if="signedIn">
        <p class="empty">{{ $t("pages.notifications.empty") }}</p>
      </ion-text>
    </ion-content>
  </ion-page>
</template>

<script lang="ts" setup>
  import {
    IonCard,
    IonCardContent,
    IonContent,
    IonItem,
    IonItemDivider,
    IonLabel,
    IonList,
    IonNote,
    IonPage,
    IonSpinner,
    IonText,
    IonTitle,
  } from "@ionic/vue";
  import { computed, onMounted, ref } from "vue";
  import { useI18n } from "vue-i18n";
  import { useRouter } from "vue-router";
  import CutCornerBtn from "@/components/ui/CutCornerBtn.vue";
  import {
    disablePushNotifications,
    enablePushNotifications,
    getPushStatus,
    type PushStatus,
  } from "@/plugins/pushNotifications";
  import { useAuthStore } from "@/store/auth";
  import { useNotificationStore } from "@/store/notifications";

  const authStore = useAuthStore();
  const notificationStore = useNotificationStore();
  const router = useRouter();
  const { locale, t } = useI18n();

  const signedIn = computed(() => authStore.isAuthenticated);
  const notificationLocale = computed<"ru" | "en">(() =>
    locale.value === "en" ? "en" : "ru",
  );
  const status = ref<PushStatus | "loading">("loading");
  const busy = ref(false);
  const errorMessage = ref("");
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
</style>
