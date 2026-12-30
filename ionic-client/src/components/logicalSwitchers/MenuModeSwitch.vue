<template>
  <ion-item lines="none">
    <ion-toggle :checked="icons" @ionChange="onToggle">
      <div>{{ $t("pages.settings.menu_icons") }}</div>
      <p class="hint">{{ $t("pages.settings.menu_icons_hint") }}</p>
    </ion-toggle>
  </ion-item>
</template>

<script setup lang="ts">
  import { ref } from "vue";
  import { closedMenuMode, setClosedMenuMode } from "@/plugins/menuMode";

  const icons = ref(closedMenuMode.value === "icons");

  function onToggle(event: CustomEvent) {
    const checked = (event.detail as { checked: boolean }).checked;
    icons.value = checked;
    setClosedMenuMode(checked ? "icons" : "hidden");
  }
</script>

<style scoped>
  .hint {
    margin-top: 6px;
    color: var(--ion-color-medium);
    font-size: 0.8rem;
    line-height: 1.4;
  }
</style>
