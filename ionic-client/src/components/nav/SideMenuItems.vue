<template>
  <ion-list :class="{ icon_only: iconOnly }">
    <ion-item
      v-for="item in items"
      :key="item.name"
      button
      :detail="false"
      :aria-label="$t(`footer.${item.name}`)"
      :title="$t(`footer.${item.name}`)"
      @click="emit('select', item.link)"
    >
      <ion-icon
        :slot="iconOnly ? undefined : 'start'"
        :color="
          item.name === NOTIFICATIONS.name && notificationStore.hasNotifications
            ? 'warning'
            : 'dark'
        "
        :icon="item.icon"
      />
      <ion-label v-if="!iconOnly">{{ $t(`footer.${item.name}`) }}</ion-label>
    </ion-item>
  </ion-list>
</template>

<script lang="ts" setup>
  import { IonIcon, IonItem, IonLabel, IonList } from "@ionic/vue";
  import { NOTIFICATIONS, type NavItem } from "@/constants/nav";
  import { useNotificationStore } from "@/store/notifications";

  withDefaults(defineProps<{ items: NavItem[]; iconOnly?: boolean }>(), {
    iconOnly: false,
  });
  const emit = defineEmits<{ select: [link: string] }>();
  const notificationStore = useNotificationStore();
</script>

<style scoped>
  .icon_only {
    padding: 8px 0;
    background: transparent;
  }

  .icon_only ion-item {
    --padding-start: 0;
    --inner-padding-end: 0;
  }

  .icon_only ion-icon {
    margin: 0 auto;
    font-size: 24px;
  }
</style>
