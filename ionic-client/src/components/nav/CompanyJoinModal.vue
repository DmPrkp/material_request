<template>
  <ion-modal :is-open="isOpen" @didDismiss="emit('close')">
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ $t("pages.settings.companies.join") }}</ion-title>
        <ion-buttons slot="end">
          <ion-button
            :aria-label="$t('ui.buttons.close')"
            @click="emit('close')"
          >
            <ion-icon slot="icon-only" :icon="closeOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      <ion-searchbar
        v-model="query"
        :debounce="300"
        :placeholder="$t('pages.settings.companies.search_placeholder')"
        @ionInput="search"
      />

      <ion-spinner v-if="loading" class="spinner" name="dots" />

      <template v-else>
        <ion-text v-if="searchError" color="danger">
          <p class="message">
            {{ $t("pages.settings.companies.search_error") }}
          </p>
        </ion-text>

        <ion-list v-else>
          <ion-item v-for="company in companies" :key="company.id">
            <ion-label class="ion-text-wrap">{{ company.name }}</ion-label>
            <ion-button
              slot="end"
              :disabled="joiningId !== null"
              @click="join(company.id)"
            >
              {{
                joiningId === company.id
                  ? $t("pages.settings.companies.joining")
                  : $t("pages.settings.companies.join_action")
              }}
            </ion-button>
          </ion-item>
          <ion-item v-if="!companies.length" lines="none">
            <ion-label class="ion-text-wrap">
              {{ $t("pages.settings.companies.search_empty") }}
            </ion-label>
          </ion-item>
        </ion-list>
      </template>

      <ion-text v-if="joinError" color="danger">
        <p class="message">{{ joinError }}</p>
      </ion-text>
    </ion-content>
  </ion-modal>
</template>

<script lang="ts" setup>
  import {
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonModal,
    IonSearchbar,
    IonSpinner,
    IonText,
    IonTitle,
    IonToolbar,
  } from "@ionic/vue";
  import { closeOutline } from "ionicons/icons";
  import { ref, watch } from "vue";
  import { useI18n } from "vue-i18n";
  import CompanyModel from "@/models/CompanyModel";
  import type { Company } from "@/types/dto";

  const props = defineProps<{ isOpen: boolean }>();
  const emit = defineEmits<{ close: []; joined: [company: Company] }>();

  const { t } = useI18n();
  const query = ref("");
  const companies = ref<Company[]>([]);
  const loading = ref(false);
  const searchError = ref(false);
  const joinError = ref("");
  const joiningId = ref<number | null>(null);
  let searchVersion = 0;

  watch(
    () => props.isOpen,
    (open) => {
      searchVersion += 1;
      if (!open) {
        loading.value = false;
        return;
      }
      query.value = "";
      companies.value = [];
      searchError.value = false;
      joinError.value = "";
      joiningId.value = null;
      void search();
    },
    { immediate: true },
  );

  async function search() {
    const version = ++searchVersion;
    const name = query.value.trim();
    loading.value = true;
    searchError.value = false;
    joinError.value = "";

    const items = await CompanyModel.searchAvailable(name);
    if (version !== searchVersion) return;
    companies.value = items ?? [];
    searchError.value = !items;
    loading.value = false;
  }

  async function join(id: number) {
    joiningId.value = id;
    joinError.value = "";
    try {
      const company = await CompanyModel.join(id);
      emit("joined", company);
      emit("close");
    } catch {
      joinError.value = t("pages.settings.companies.join_error");
    } finally {
      joiningId.value = null;
    }
  }
</script>

<style scoped>
  .spinner {
    display: block;
    margin: 24px auto;
  }

  .message {
    margin: 16px;
  }
</style>
