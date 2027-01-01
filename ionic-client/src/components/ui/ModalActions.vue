<template>
  <ion-footer>
    <ion-toolbar>
      <div class="modal-actions">
        <ion-button
          v-if="showDelete"
          class="action-button"
          fill="outline"
          color="danger"
          @click="emit('remove')"
        >
          <ion-icon slot="start" :icon="trashBin" />
          {{ $t("ui.buttons.remove") }}
        </ion-button>

        <ion-button
          v-if="showSave"
          class="action-button"
          color="primary"
          @click="emit('save')"
        >
          {{ $t("ui.buttons.save") }}
        </ion-button>

        <ion-button class="action-button" fill="clear" @click="emit('cancel')">
          {{ $t("ui.buttons.cancel") }}
        </ion-button>
      </div>
    </ion-toolbar>
  </ion-footer>
</template>

<script lang="ts" setup>
  import { IonButton, IonFooter, IonIcon, IonToolbar } from "@ionic/vue";
  import { trashBin } from "ionicons/icons";

  withDefaults(defineProps<{ showSave?: boolean; showDelete?: boolean }>(), {
    showSave: true,
    showDelete: false,
  });
  const emit = defineEmits<{
    save: [];
    cancel: [];
    remove: [];
  }>();
</script>

<style scoped>
  .modal-actions {
    display: flex;
    gap: 8px;
    width: 100%;
    padding: 8px;
  }

  .action-button {
    --padding-start: 4px;
    --padding-end: 4px;
    flex: 1 1 0;
    min-width: 0;
    min-height: 40px;
    margin: 0;
    font-size: 0.75rem;
  }
</style>
