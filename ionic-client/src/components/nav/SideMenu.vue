<template>
  <aside v-if="isDesktop" class="desktop_menu">
    <div class="desktop_menu_title">{{ $t("pages.settings.menu") }}</div>
    <div class="menu_scroll">
      <SideMenuItems :items="menuItems" @select="go" />
    </div>
  </aside>

  <template v-else>
    <ion-menu
      :menu-id="MAIN_MENU_ID"
      content-id="main-content"
      side="end"
      @ionDidOpen="menuOpen = true"
      @ionDidClose="menuOpen = false"
    >
      <ion-header>
        <ion-toolbar>
          <ion-title>{{ $t("pages.settings.menu") }}</ion-title>
          <ion-buttons slot="end">
            <ion-button :aria-label="$t('ui.buttons.close')" @click="closeMenu">
              <ion-icon slot="icon-only" :icon="closeOutline" />
            </ion-button>
          </ion-buttons>
        </ion-toolbar>
      </ion-header>

      <ion-content>
        <SideMenuItems :items="menuItems" @select="go" />
      </ion-content>
    </ion-menu>

    <aside
      v-if="closedMenuMode === 'icons' && !menuOpen"
      class="icon_rail"
      :aria-label="$t('pages.settings.menu')"
    >
      <SideMenuItems :items="menuItems" icon-only @select="go" />
    </aside>
  </template>
</template>

<script lang="ts" setup>
  /**
   * На десктопе меню закреплено справа. На телефоне и планшете после закрытия
   * оно либо исчезает, либо оставляет панель иконок — по настройке пользователя.
   */
  import {
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonMenu,
    IonTitle,
    IonToolbar,
    menuController,
  } from "@ionic/vue";
  import { closeOutline } from "ionicons/icons";
  import { computed, ref, watch } from "vue";
  import { useRoute, useRouter } from "vue-router";
  import injectI18nToRoute from "@/mixins/injectI18nToRoute";
  import { useDesktopViewport } from "@/mixins/useDesktopViewport";
  import { AUTH_ENABLED } from "@/constants/auth";
  import {
    CALCULATOR,
    CATALOG,
    COMPANIES,
    FEEDBACK,
    MAIN_MENU_ID,
    NOTIFICATIONS,
    SETTINGS,
    WAREHOUSES,
    ZAYAVKA,
  } from "@/constants/nav";
  import { closedMenuMode } from "@/plugins/menuMode";
  import { useAuthStore } from "@/store/auth";
  import SideMenuItems from "./SideMenuItems.vue";

  const authStore = useAuthStore();
  const route = useRoute();
  const router = useRouter();
  const isDesktop = useDesktopViewport();
  const menuOpen = ref(false);

  watch(isDesktop, () => {
    menuOpen.value = false;
  });

  // Компании и склады — только вошедшим: без входа им отвечать нечем. Гостю
  // «Настройки» остаются доступны.
  const menuItems = computed(() => {
    const signedIn = !AUTH_ENABLED || authStore.isAuthenticated;
    return [
      ...(signedIn ? [COMPANIES, NOTIFICATIONS] : []),
      SETTINGS,
      ...(signedIn ? [WAREHOUSES] : []),
      CALCULATOR,
      ZAYAVKA,
      CATALOG,
      // Последним и всем, включая гостя: ему страница покажет почту вместо формы.
      FEEDBACK,
    ];
  });

  function closeMenu() {
    void menuController.close(MAIN_MENU_ID);
  }

  // Локаль берём из текущего адреса; route живёт в setup, не в клике.
  function go(link: string) {
    if (!isDesktop.value) closeMenu();
    const locale =
      typeof route.params.locale === "string"
        ? route.params.locale
        : import.meta.env.VITE_DEFAULT_LOCALE;
    void router.push(injectI18nToRoute(link, locale, route));
  }
</script>

<style scoped>
  .desktop_menu,
  .icon_rail {
    position: fixed;
    top: calc(var(--app-header-height) + var(--ion-safe-area-top, 0px));
    right: 0;
    bottom: 0;
    z-index: 15;
    border-left: 1px solid var(--ion-color-step-150, rgba(127, 127, 127, 0.3));
    background: var(--ion-background-color);
  }

  .desktop_menu {
    display: flex;
    flex-direction: column;
    width: var(--desktop-menu-width);
  }

  .desktop_menu_title {
    padding: 20px 16px;
    border-bottom: 1px solid var(--ion-color-step-150, rgba(127, 127, 127, 0.3));
    font-size: 1.25rem;
  }

  .menu_scroll,
  .icon_rail {
    overflow-y: auto;
  }

  .icon_rail {
    width: var(--icon-menu-width);
  }
</style>
