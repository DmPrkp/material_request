<template>
  <ion-page>
    <div class="assistant_layout">
      <button
        v-if="topicsOpen && !isDesktop"
        class="topics_backdrop"
        type="button"
        :aria-label="$t('pages.assistant.hide_topics')"
        @click="topicsOpen = false"
      />
      <aside v-if="topicsOpen || isDesktop" class="topics_panel">
        <AssistantTopics
          :conversations="store.conversations"
          :active-id="store.activeId"
          :loading-id="store.loadingId"
          :deleting-id="store.deletingId"
          :closable="!isDesktop"
          @create="createConversation"
          @select="selectConversation"
          @delete="deleteConversation"
          @close="closeTopics"
        />
      </aside>

      <section class="chat_panel">
        <header class="chat_header">
          <ion-button
            v-if="!topicsOpen && !isDesktop"
            fill="clear"
            shape="round"
            :aria-label="$t('pages.assistant.show_topics')"
            :title="$t('pages.assistant.show_topics')"
            @click="topicsOpen = true"
          >
            <ion-icon slot="icon-only" :icon="listOutline" />
          </ion-button>
          <div class="chat_heading">
            <h1>{{ $t("pages.assistant.title") }}</h1>
            <p v-if="store.activeConversation?.title">
              {{ store.activeConversation.title }}
            </p>
          </div>
        </header>

        <ion-content
          ref="content"
          :style="{ '--padding-bottom': `${composerHeight}px` }"
          :scroll-events="true"
          @ionScroll="onScroll"
        >
          <div class="messages">
            <!-- Ассистент действует от имени пользователя, гостю действовать не от кого. -->
            <ion-item
              v-if="!authStore.isAuthenticated"
              class="auth-warning"
              lines="none"
              button
              @click="goToAuth"
            >
              <ion-icon slot="start" :icon="alertCircle" />
              <ion-label class="ion-text-wrap">
                {{ $t("pages.assistant.auth_required") }}
              </ion-label>
            </ion-item>

            <template v-else>
              <div v-if="store.loadingList" class="empty_state">
                <ion-spinner name="dots" />
              </div>
              <div
                v-else-if="!store.visibleMessages.length"
                class="empty_state"
              >
                <ion-icon
                  :icon="chatbubbleEllipsesOutline"
                  aria-hidden="true"
                />
                <h2>{{ $t("pages.assistant.empty_title") }}</h2>
                <p>{{ $t("pages.assistant.empty") }}</p>
              </div>

              <!-- Текст ответа — как есть, через {{ }}: разметку от модели не рендерим. -->
              <div
                v-for="(message, index) in store.visibleMessages"
                :key="index"
                class="bubble"
                :class="message.role"
              >
                <template
                  v-for="(part, partIndex) in assistantContentParts(
                    message.content ?? '',
                  )"
                  :key="`${index}-${partIndex}`"
                >
                  <a v-if="part.kind === 'link'" :href="part.href">{{
                    part.text
                  }}</a>
                  <span v-else>{{ part.text }}</span>
                </template>
              </div>

              <ion-card v-if="store.pending.length" class="confirm">
                <ion-card-content>
                  <h3>{{ $t("pages.assistant.confirm_title") }}</h3>
                  <div
                    v-for="action in store.pending"
                    :key="action.id"
                    class="action"
                  >
                    <p>{{ action.summary }}</p>
                    <details>
                      <summary>{{ $t("pages.assistant.details") }}</summary>
                      <pre>{{ formatArgs(action.args) }}</pre>
                    </details>
                  </div>
                  <div class="confirm_buttons">
                    <ion-button
                      :disabled="store.busy"
                      @click="store.resolve(store.pending.map((a) => a.id))"
                    >
                      {{ $t("pages.assistant.confirm") }}
                    </ion-button>
                    <ion-button
                      class="reject_button"
                      fill="outline"
                      :disabled="store.busy"
                      @click="store.resolve([])"
                    >
                      {{ $t("pages.assistant.reject") }}
                    </ion-button>
                  </div>
                </ion-card-content>
              </ion-card>

              <div v-if="store.loading" class="bubble assistant muted">
                <ion-spinner name="dots" />
                {{ $t("pages.assistant.thinking") }}
              </div>

              <ion-text v-if="voice.error.value" color="danger">
                <p class="hint">
                  {{ $t(`pages.assistant.errors.${voice.error.value}`) }}
                </p>
              </ion-text>

              <ion-text v-if="store.error" color="danger">
                <p class="hint">
                  {{ $t(`pages.assistant.errors.${store.error}`) }}
                </p>
              </ion-text>
            </template>
          </div>

          <form
            v-if="authStore.isAuthenticated"
            ref="composer"
            slot="fixed"
            class="composer"
            @submit.prevent="submit"
          >
            <div class="composer_inner">
              <!-- Пока ждём подтверждения, писать нельзя: сначала решение по действию. -->
              <ion-textarea
                :value="draft"
                :rows="1"
                :auto-grow="true"
                :disabled="Boolean(store.pending.length)"
                :placeholder="
                  voice.transcribing.value
                    ? $t('pages.assistant.recognizing')
                    : $t('pages.assistant.placeholder')
                "
                @input="onComposerInput"
                @ionFocus="onFocus"
                @keydown.enter.exact.prevent="submit"
              />
              <ion-button
                v-if="voice.supported"
                type="button"
                shape="round"
                fill="clear"
                :color="voice.recording.value ? 'danger' : undefined"
                :aria-label="
                  voice.recording.value
                    ? $t('pages.assistant.stop')
                    : $t('pages.assistant.mic')
                "
                :title="
                  voice.recording.value
                    ? $t('pages.assistant.stop')
                    : $t('pages.assistant.mic')
                "
                :disabled="
                  voice.transcribing.value ||
                  Boolean(store.pending.length) ||
                  store.busy
                "
                @click="voice.toggle"
              >
                <ion-icon
                  slot="icon-only"
                  :icon="voice.recording.value ? stopCircleOutline : micOutline"
                />
              </ion-button>
              <ion-button
                class="send_button"
                type="submit"
                shape="round"
                :aria-label="$t('pages.assistant.send')"
                :title="$t('pages.assistant.send')"
                :disabled="!canSend"
              >
                <ion-icon slot="icon-only" :icon="arrowUpOutline" />
              </ion-button>
            </div>
          </form>
        </ion-content>
      </section>
    </div>
  </ion-page>
</template>

<script lang="ts" setup>
  /**
   * Чат занимает всю рабочую область. Полная переписка живёт на сервере, а store держит
   * только загруженные страницы; выход из аккаунта очищает данные на экране.
   */
  import {
    alertCircle,
    arrowUpOutline,
    chatbubbleEllipsesOutline,
    listOutline,
    micOutline,
    stopCircleOutline,
  } from "ionicons/icons";
  import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
  import { useI18n } from "vue-i18n";
  import { useRoute, useRouter } from "vue-router";
  import AssistantTopics from "@/components/pagesParts/assistant/AssistantTopics.vue";
  import { assistantContentParts } from "@/components/pagesParts/assistant/assistantContent";
  import { useAssistantStore } from "@/store/assistant";
  import { useAuthStore } from "@/store/auth";
  import { useVoiceInput } from "@/mixins/useVoiceInput";
  import { useDesktopViewport } from "@/mixins/useDesktopViewport";
  import { showErrorPopup, showSuccessPopup } from "@/plugins/popup";

  const store = useAssistantStore();
  const authStore = useAuthStore();
  const router = useRouter();
  const route = useRoute();

  const isDesktop = useDesktopViewport();
  const topicsOpen = ref(isDesktop.value);
  watch(isDesktop, (desktop) => {
    topicsOpen.value = desktop;
  });

  function closeTopics() {
    if (!isDesktop.value) topicsOpen.value = false;
  }

  async function createConversation() {
    await store.createConversation();
    if (!isDesktop.value) topicsOpen.value = false;
  }

  async function selectConversation(id: string) {
    await store.selectConversation(id);
    if (!isDesktop.value) topicsOpen.value = false;
  }

  async function deleteConversation(id: string) {
    const deleted = await store.deleteConversation(id);
    if (!deleted) {
      await showErrorPopup(t("pages.assistant.delete_error"));
      return;
    }
    if (!isDesktop.value) topicsOpen.value = false;
    await showSuccessPopup(t("pages.assistant.deleted"));
  }

  const draft = ref("");

  function onComposerInput(event: Event) {
    draft.value = (event.target as HTMLTextAreaElement | null)?.value ?? "";
  }

  const composer = ref<HTMLFormElement | null>(null);
  // Отступ следует за высотой многострочного поля, чтобы последняя реплика не ушла под него.
  const composerHeight = ref(0);
  let composerObserver: ResizeObserver | undefined;
  watch(composer, (form) => {
    composerObserver?.disconnect();
    composerHeight.value = 0;
    if (!form || typeof ResizeObserver === "undefined") return;
    composerObserver = new ResizeObserver(() => {
      composerHeight.value = form.offsetHeight + 8;
    });
    composerObserver.observe(form);
  });
  onBeforeUnmount(() => composerObserver?.disconnect());
  const content = ref<{
    $el: {
      scrollToBottom: (duration?: number) => Promise<void>;
      getScrollElement: () => Promise<HTMLElement>;
    };
  } | null>(null);

  const canSend = computed(
    () =>
      Boolean(draft.value.trim()) &&
      !store.busy &&
      !store.pending.length &&
      !voice.busy.value,
  );

  const { locale, t } = useI18n();
  // Распознанное дописываем к набранному: человек мог начать печатать и продолжить голосом.
  const voice = useVoiceInput(
    () => (locale.value === "en" ? "en" : "ru"),
    (text) => {
      draft.value = draft.value ? `${draft.value} ${text}` : text;
    },
  );

  async function submit() {
    if (!canSend.value) return;
    const text = draft.value;
    draft.value = "";
    // Не дошло до сервера — вернём набранное, чтобы не писать заново.
    if (!(await store.send(text))) draft.value = text;
  }

  /**
   * Клавиатура на телефоне отъедает пол-экрана: после того как вьюпорт сжался,
   * прокручиваем историю к последней реплике.
   */
  function onFocus() {
    setTimeout(() => void content.value?.$el.scrollToBottom(150), 350);
  }

  async function onScroll(event: CustomEvent) {
    const conversation = store.activeConversation;
    if (
      event.detail.scrollTop > 80 ||
      !conversation?.nextBefore ||
      conversation.messagesLoading
    ) {
      return;
    }

    const element = await content.value?.$el.getScrollElement();
    if (!element) return;
    const previousHeight = element.scrollHeight;
    const previousTop = element.scrollTop;
    const loaded = await store.loadOlder();
    if (!loaded) return;

    await nextTick();
    element.scrollTop = previousTop + (element.scrollHeight - previousHeight);
  }

  function goToAuth() {
    router.push({ name: "auth", query: { redirect: route.fullPath } });
  }

  function formatArgs(args: unknown) {
    return JSON.stringify(args, null, 2);
  }

  watch(
    () => [
      store.activeId,
      store.visibleMessages.at(-1),
      store.pending.length,
      store.loading,
    ],
    async () => {
      await nextTick();
      void content.value?.$el.scrollToBottom(150);
    },
  );

  // Вышли (или токен протух) — чужие данные убираем с экрана, на сервере они остаются.
  watch(
    () => authStore.isAuthenticated,
    (authenticated) => {
      if (authenticated) void store.load();
      else store.reset();
    },
    { immediate: true },
  );
</script>

<style scoped>
  .assistant_layout {
    position: relative;
    display: flex;
    height: 100%;
    overflow: hidden;
  }

  .topics_panel {
    z-index: 20;
    display: flex;
    flex: 0 0 280px;
    flex-direction: column;
    width: 280px;
    height: 100%;
    border-right: 1px solid var(--ion-color-step-150, rgba(127, 127, 127, 0.3));
    background: var(--ion-background-color);
  }

  .topics_panel :deep(.topics_list) {
    flex: 1;
    min-height: 0;
  }

  .chat_panel {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    height: 100%;
  }

  .chat_header {
    display: flex;
    flex: 0 0 auto;
    gap: 8px;
    align-items: center;
    min-height: 60px;
    padding: 8px 16px;
    border-bottom: 1px solid var(--ion-color-step-150, rgba(127, 127, 127, 0.3));
  }

  .chat_header ion-button {
    margin-left: -8px;
  }

  .chat_heading {
    min-width: 0;
  }

  .chat_heading h1 {
    margin: 0;
    font-size: 1.05rem;
  }

  .chat_heading p {
    margin: 4px 0 0;
    overflow: hidden;
    font-size: 0.75rem;
    opacity: 0.65;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  ion-content {
    flex: 1;
  }

  .messages {
    width: 100%;
    max-width: 900px;
    min-height: 100%;
    margin: 0 auto;
    padding: 16px;
  }

  .empty_state {
    max-width: 560px;
    margin: 12vh auto 0;
    text-align: center;
  }

  .empty_state > ion-icon {
    font-size: 48px;
    color: var(--ion-color-secondary);
  }

  .empty_state h2 {
    margin: 16px 0 8px;
    font-size: 1.2rem;
  }

  .empty_state p,
  .hint {
    font-size: 0.9rem;
    line-height: 1.55;
  }

  /* pre-wrap: модель отвечает абзацами и списками, а разметку мы не рендерим. */
  .bubble {
    max-width: 85%;
    margin: 0 0 8px;
    padding: 10px 14px;
    border-radius: 14px;
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .bubble.user {
    margin-left: auto;
    background: var(--ion-color-primary);
    color: var(--ion-color-primary-contrast);
  }

  .bubble.assistant {
    margin-right: auto;
    background: var(--ion-color-step-100, rgba(127, 127, 127, 0.15));
  }

  .bubble a {
    color: inherit;
    text-decoration: underline;
  }

  .bubble.muted {
    opacity: 0.7;
  }

  .confirm {
    margin: 8px 0;
    border: 1px solid var(--orange-01);
  }

  .confirm ion-card-content {
    color: var(--ion-text-color);
  }

  .confirm h3 {
    margin: 0 0 8px;
  }

  .action p {
    margin: 0 0 4px;
  }

  .action pre {
    max-height: 160px;
    overflow: auto;
    font-size: 0.75rem;
  }

  .confirm_buttons {
    display: flex;
    gap: 8px;
    margin-top: 8px;
  }

  .confirm_buttons ion-button {
    flex: 1;
    margin: 0;
  }

  .confirm_buttons .reject_button {
    --color: var(--ion-text-color);
    --border-color: var(--ion-text-color);
  }

  .composer {
    right: 0;
    bottom: 0;
    left: 0;
    display: flex;
    justify-content: center;
    padding: 12px 16px calc(12px + var(--ion-safe-area-bottom, 0px));
    background: var(--ion-background-color);
  }

  .composer_inner {
    display: flex;
    gap: 6px;
    align-items: flex-end;
    width: 100%;
    max-width: 900px;
    padding: 6px 6px 6px 16px;
    border: 1px solid var(--ion-color-step-250, rgba(127, 127, 127, 0.35));
    border-radius: 26px;
    background: var(--ion-color-step-50, rgba(127, 127, 127, 0.08));
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.18);
    transition:
      border-color 0.2s ease,
      box-shadow 0.2s ease;
  }

  .composer_inner:focus-within {
    border-color: var(--ion-color-primary);
    box-shadow: 0 10px 32px rgba(0, 0, 0, 0.24);
  }

  .composer ion-button {
    flex: 0 0 40px;
    width: 40px;
    height: 40px;
    min-height: 40px;
    margin: 0;
    --padding-start: 0;
    --padding-end: 0;
    --border-radius: 50%;
  }

  .composer .send_button {
    --background: var(--ion-color-primary);
    --color: var(--ion-color-primary-contrast);
    --background-hover: var(--ion-color-primary-shade);
  }

  .composer ion-textarea {
    flex: 1;
    min-height: 40px;
    max-height: 140px;
    margin: 0;
    overflow-y: auto;
    font-size: 1rem;
    line-height: 1.45;
    --padding-start: 0;
    --padding-end: 4px;
    --padding-top: 8px;
    --padding-bottom: 8px;
    --border-width: 0;
    --highlight-height: 0;
  }

  @media (max-width: 1023px) {
    .topics_panel {
      position: absolute;
      top: 0;
      bottom: 0;
      left: 0;
      width: min(86vw, 320px);
    }

    .topics_backdrop {
      position: absolute;
      z-index: 10;
      inset: 0;
      width: 100%;
      height: 100%;
      padding: 0;
      border: 0;
      background: rgba(0, 0, 0, 0.45);
    }

    .chat_header {
      padding-left: 12px;
    }

    .composer {
      padding: 8px 8px calc(8px + var(--ion-safe-area-bottom, 0px));
    }

    .composer_inner {
      padding-left: 12px;
      border-radius: 23px;
    }

    .composer ion-textarea {
      font-size: 16px;
    }

    .empty_state {
      margin-top: 6vh;
    }
  }
</style>
