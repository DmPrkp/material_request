<template>
  <ion-button
    class="assistant-button"
    shape="round"
    :aria-label="$t('footer.assistant')"
    :title="$t('footer.assistant')"
    :router-link="getLocalizedRoute('ai_halper')"
  >
    <ion-icon slot="icon-only" :icon="robotOutline" />
  </ion-button>
</template>

<script setup lang="ts">
  import { IonButton, IonIcon } from "@ionic/vue";
  import { useRoute } from "vue-router";
  import injectI18nToRoute from "@/mixins/injectI18nToRoute";
  import { robotOutline } from "@/constants/icons";

  const route = useRoute();

  const getLocalizedRoute = (routeName: string) => {
    const routeLocale =
      typeof route.params.locale === "string" ? route.params.locale : null;
    const locale = routeLocale || import.meta.env.VITE_DEFAULT_LOCALE;
    return injectI18nToRoute(routeName, locale, route);
  };
</script>

<style scoped>
  ion-button {
    --padding-start: 0;
    --padding-end: 0;
    --box-shadow: 0 4px 10px rgba(0, 0, 0, 0.45);
    position: fixed;
    bottom: calc(16px + var(--ion-safe-area-bottom, 0px));
    left: 50%;
    z-index: 20;
    width: 60px;
    height: 60px;
    margin: 0;
    transform: translateX(-50%);
    border-radius: 50%;
    box-shadow: 0 0 0 4px var(--ion-background-color);
  }

  ion-icon {
    font-size: 36px;
  }
</style>
