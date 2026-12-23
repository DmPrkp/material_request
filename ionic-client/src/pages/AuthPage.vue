<template>
  <ion-page>
    <ion-content class="ion-padding">
      <ion-card>
        <ion-card-header>
          <ion-card-title>{{ title }}</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <div v-if="yandexCallback" class="yandex-callback">
            <template v-if="yandexLoading">
              <ion-spinner name="dots" />
              <p>{{ $t("pages.auth.yandex_wait") }}</p>
            </template>
            <template v-else>
              <ion-text color="danger">
                <p>{{ yandexError }}</p>
              </ion-text>
              <CutCornerBtn fullWidth @click="backToLogin">
                {{ $t("pages.auth.back_to_login") }}
              </CutCornerBtn>
            </template>
          </div>
          <AuthForm
            v-else
            v-model:mode="mode"
            @success="handleSuccess"
            @forgot="goToForgot"
          />
        </ion-card-content>
      </ion-card>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
  /**
   * Отдельный адрес входа: сюда ведут прямые ссылки и редирект гварда с ?redirect=.
   * Сама форма общая с модалкой из шапки (AuthForm) — здесь только обёртка и то,
   * куда уйти после успеха.
   */
  import { computed, onMounted, ref, watch } from "vue";
  import { useRoute, useRouter } from "vue-router";
  import { useI18n } from "vue-i18n";
  import AuthForm from "@/components/pagesParts/auth/AuthForm.vue";
  import CutCornerBtn from "@/components/ui/CutCornerBtn.vue";
  import { useAuthStore } from "@/store/auth";
  import { clearYandexLogin, consumeYandexLogin } from "@/store/yandexOAuth";

  const route = useRoute();
  const router = useRouter();
  const authStore = useAuthStore();
  const { t } = useI18n();

  const mode = ref<"login" | "register">("login");
  const yandexCallback = ref(Boolean(route.query.code || route.query.error));
  const yandexLoading = ref(false);
  const yandexError = ref("");

  onMounted(async () => {
    if (!yandexCallback.value) return;

    const code = queryValue(route.query.code);
    const state = queryValue(route.query.state);
    if (route.query.error) {
      clearYandexLogin();
      yandexError.value = t("pages.auth.yandex_denied");
      return;
    }
    if (!code || !state) {
      clearYandexLogin();
      yandexError.value = t("pages.auth.yandex_state_error");
      return;
    }

    const saved = consumeYandexLogin(state);
    if (!saved) {
      yandexError.value = t("pages.auth.yandex_state_error");
      return;
    }

    yandexLoading.value = true;
    try {
      await authStore.loginYandex(code, state);
      await router.replace(saved.returnTo);
    } catch {
      clearYandexLogin();
      yandexError.value = t("pages.auth.yandex_error");
    } finally {
      yandexLoading.value = false;
    }
  });

  const title = computed(() =>
    mode.value === "login"
      ? t("pages.auth.title_login")
      : t("pages.auth.title_register"),
  );

  watch(
    () => route.query.mode,
    (newMode) => {
      if (newMode === "register" || newMode === "login") {
        mode.value = newMode;
      }
    },
    { immediate: true },
  );

  function goToForgot() {
    router.push(
      `/${route.params.locale || import.meta.env.VITE_DEFAULT_LOCALE}/auth/forgot`,
    );
  }

  function backToLogin() {
    clearYandexLogin();
    yandexCallback.value = false;
    yandexError.value = "";
    router.replace({
      name: "auth",
      params: { locale: route.params.locale || "ru" },
    });
  }

  function handleSuccess() {
    const redirect =
      typeof route.query.redirect === "string"
        ? route.query.redirect
        : `/${route.params.locale || import.meta.env.VITE_DEFAULT_LOCALE}/zayavka`;

    router.replace(redirect);
  }

  function queryValue(value: unknown): string | undefined {
    return typeof value === "string" && value ? value : undefined;
  }
</script>

<style scoped>
  ion-card {
    max-width: 480px;
    margin: 40px auto;
  }

  .yandex-callback {
    text-align: center;
  }

  .yandex-callback ion-spinner {
    width: 36px;
    height: 36px;
  }
</style>
