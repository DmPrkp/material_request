<template>
  <ion-page>
    <ion-content class="ion-padding">
      <ion-item-divider>
        <ion-title>
          <h1>{{ $t("footer.settings") }}</h1>
        </ion-title>
      </ion-item-divider>
      <ion-list>
        <LocaleSwitch />
        <ThemeSwitch />
        <MenuModeSwitch />
      </ion-list>
    </ion-content>
  </ion-page>
</template>

<script lang="ts" setup>
  /** Раздел настроек: язык, тема и поведение меню на телефоне и планшете. */
  import {
    IonContent,
    IonItemDivider,
    IonList,
    IonPage,
    IonTitle,
  } from "@ionic/vue";
  import LocaleSwitch from "@/components/logicalSwitchers/LocaleSwitch.vue";
  import ThemeSwitch from "@/components/logicalSwitchers/ThemeSwitch.vue";
  import MenuModeSwitch from "@/components/logicalSwitchers/MenuModeSwitch.vue";
</script>
