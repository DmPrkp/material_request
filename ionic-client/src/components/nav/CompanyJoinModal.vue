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
              :disabled="
                joiningId !== null || pendingCompanyIds.includes(company.id)
              "
              @click="requestJoin(company)"
            >
              {{
                joiningId === company.id
                  ? $t("pages.settings.companies.joining")
                  : pendingCompanyIds.includes(company.id)
                    ? $t("pages.settings.companies.request_pending")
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
    IonButtons,
    IonHeader,
    IonIcon,
    IonModal,
    IonSearchbar,
    IonToolbar,
    alertController,
    toastController,
  } from "@ionic/vue";
  import { closeOutline } from "ionicons/icons";
  import { ref, watch } from "vue";
  import { useI18n } from "vue-i18n";
  import CompanyModel from "@/models/CompanyModel";
  import UserModel, { userLabel } from "@/models/UserModel";
  import type { Company, CompanyJoinRequest } from "@/types/dto";

  const props = defineProps<{ isOpen: boolean }>();
  const emit = defineEmits<{
    close: [];
    requested: [request: CompanyJoinRequest];
  }>();

  const { t } = useI18n();
  const query = ref("");
  const companies = ref<Company[]>([]);
  const loading = ref(false);
  const searchError = ref(false);
  const joinError = ref("");
  const joiningId = ref<number | null>(null);
  const pendingCompanyIds = ref<number[]>([]);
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
      void loadPending();
    },
    { immediate: true },
  );

  async function loadPending() {
    const mine = await CompanyModel.myJoinRequests();
    if (!mine || !props.isOpen) return;
    const ids = mine
      .filter((item) => item.status === "pending")
      .map((item) => item.companyId);
    pendingCompanyIds.value = [
      ...new Set([...pendingCompanyIds.value, ...ids]),
    ];
  }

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

  async function requestJoin(company: Company) {
    joiningId.value = company.id;
    joinError.value = "";
    try {
      const approvers = await CompanyModel.joinApprovers(company.id);
      if (!approvers || !approvers.userIds.length)
        throw new Error("no approvers");

      if (approvers.userIds.length === 1) {
        await submit(company.id, approvers.userIds[0]);
        return;
      }

      const names = (await UserModel.names(approvers.userIds)) ?? [];
      const alert = await alertController.create({
        header: t("pages.settings.companies.choose_approver", {
          name: company.name,
        }),
        inputs: [
          {
            name: "approver",
            type: "radio",
            label: t("pages.settings.companies.approver_all"),
            value: 0,
            checked: false,
          },
          ...approvers.userIds.map((id, index) => ({
            name: "approver",
            type: "radio" as const,
            label: userLabel(
              names.find((user) => user.id === id),
              id,
            ),
            value: id,
            checked: index === 0,
          })),
        ],
        buttons: [
          { text: t("ui.buttons.close"), role: "cancel" },
          {
            text: t("pages.settings.companies.join_action"),
            handler: (value) => {
              const chosen = Number(value);
              void submit(company.id, chosen > 0 ? chosen : undefined);
            },
          },
        ],
      });
      await alert.present();
    } catch {
      joinError.value = t("pages.settings.companies.join_error");
    } finally {
      joiningId.value = null;
    }
  }

  async function submit(companyId: number, approverId?: number) {
    joiningId.value = companyId;
    joinError.value = "";
    try {
      const created = await CompanyModel.join(companyId, approverId);
      if (!pendingCompanyIds.value.includes(companyId)) {
        pendingCompanyIds.value = [...pendingCompanyIds.value, companyId];
      }
      emit("requested", created);
      const toast = await toastController.create({
        message: t("pages.settings.companies.request_sent"),
        duration: 2500,
      });
      await toast.present();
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
