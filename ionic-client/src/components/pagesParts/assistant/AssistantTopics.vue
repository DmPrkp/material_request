<template>
  <div class="topics_head">
    <h2>{{ $t("pages.assistant.topics") }}</h2>
    <ion-button
      v-if="closable"
      fill="clear"
      shape="round"
      :aria-label="$t('pages.assistant.hide_topics')"
      :title="$t('pages.assistant.hide_topics')"
      @click="emit('close')"
    >
      <ion-icon slot="icon-only" :icon="chevronBackOutline" />
    </ion-button>
  </div>

  <ion-button expand="block" class="new_topic" @click="emit('create')">
    <ion-icon slot="start" :icon="addOutline" />
    {{ $t("pages.assistant.clear") }}
  </ion-button>

  <ion-list class="topics_list" lines="none">
    <ion-item
      v-for="conversation in conversations"
      :key="conversation.id"
      button
      :detail="false"
      :class="{ active: conversation.id === activeId }"
      :aria-current="conversation.id === activeId ? 'page' : undefined"
      @click="emit('select', conversation.id)"
    >
      <ion-icon slot="start" :icon="chatbubbleEllipsesOutline" />
      <ion-label>
        {{ conversation.title || $t("pages.assistant.new_topic") }}
      </ion-label>
      <ion-spinner
        v-if="conversation.id === loadingId"
        slot="end"
        name="dots"
      />
      <ion-icon
        v-else-if="conversation.pending.length"
        slot="end"
        color="warning"
        :icon="alertCircleOutline"
        :aria-label="$t('pages.assistant.confirm_title')"
      />
      <ion-button
        class="delete_topic"
        slot="end"
        fill="clear"
        size="small"
        color="danger"
        :disabled="
          deletingId === conversation.id || loadingId === conversation.id
        "
        :aria-label="$t('pages.assistant.delete_topic')"
        :title="$t('pages.assistant.delete_topic')"
        @click.stop="emit('delete', conversation.id)"
      >
        <ion-spinner v-if="deletingId === conversation.id" name="dots" />
        <ion-icon v-else slot="icon-only" :icon="trashOutline" />
      </ion-button>
    </ion-item>
  </ion-list>
</template>

<script setup lang="ts">
  import {
    addOutline,
    alertCircleOutline,
    chatbubbleEllipsesOutline,
    chevronBackOutline,
    trashOutline,
  } from "ionicons/icons";
  import type { AssistantConversation } from "@/store/assistant";

  withDefaults(
    defineProps<{
      conversations: AssistantConversation[];
      activeId: string | null;
      loadingId: string | null;
      deletingId: string | null;
      closable?: boolean;
    }>(),
    { closable: true },
  );

  const emit = defineEmits<{
    create: [];
    select: [id: string];
    delete: [id: string];
    close: [];
  }>();
</script>

<style scoped>
  .topics_head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 56px;
    padding: 8px 8px 0 16px;
  }

  .topics_head h2 {
    margin: 0;
    font-size: 1rem;
  }

  .new_topic {
    margin: 8px 12px 12px;
  }

  .topics_list {
    padding: 0 8px;
    overflow-y: auto;
    background: transparent;
  }

  ion-item {
    --background: transparent;
    --border-radius: 10px;
    --min-height: 48px;
    margin-bottom: 4px;
  }

  ion-item.active {
    --background: var(--ion-color-step-100, rgba(127, 127, 127, 0.15));
  }

  ion-item ion-label {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  ion-item ion-spinner {
    width: 24px;
  }

  .delete_topic {
    margin: 0;
    --padding-start: 4px;
    --padding-end: 4px;
  }
</style>
