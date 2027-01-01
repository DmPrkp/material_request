<template>
  <CutCornerBtn
    class="save-button"
    full-width
    :disabled="disabled"
    @click="emit('save')"
  >
    {{ $t("ui.buttons.save") }}
  </CutCornerBtn>
  <ion-button
    v-if="canDelete"
    class="delete-button"
    expand="block"
    fill="clear"
    color="danger"
    :disabled="deleteDisabled"
    @click="emit('delete')"
  >
    <ion-icon slot="start" :icon="trashOutline" />
    {{ $t("pages.catalog.delete") }}
  </ion-button>
</template>

<script setup lang="ts">
  import { IonButton, IonIcon } from "@ionic/vue";
  import { trashOutline } from "ionicons/icons";
  import CutCornerBtn from "@/components/ui/CutCornerBtn.vue";

  withDefaults(
    defineProps<{
      disabled?: boolean;
      deleteDisabled?: boolean;
      canDelete?: boolean;
    }>(),
    { disabled: false, deleteDisabled: false, canDelete: false },
  );
  const emit = defineEmits<{
    save: [];
    delete: [];
  }>();
</script>

<style scoped>
  .save-button {
    margin-top: 16px;
  }

  .delete-button {
    margin-top: 8px;
  }
</style>
