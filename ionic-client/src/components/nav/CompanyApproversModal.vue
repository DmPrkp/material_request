<template>
  <ion-modal :is-open="isOpen" @didDismiss="emit('close')">
    <ion-header>
      <ion-toolbar>
        <ion-title>
          {{
            $t("pages.settings.companies.approvers_title", {
              name: company?.name ?? "",
            })
          }}
        </ion-title>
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
      <ion-text color="medium">
        <p class="hint">{{ $t("pages.settings.companies.approvers_hint") }}</p>
      </ion-text>

      <ion-spinner v-if="loading" class="spinner" name="dots" />

      <template v-else>
        <ion-text color="medium">
          <p v-if="isDefault" class="state">
            {{ $t("pages.settings.companies.approvers_default") }}
          </p>
          <p v-else-if="!selected.length" class="state">
            {{ $t("pages.settings.companies.approvers_empty") }}
          </p>
        </ion-text>

        <ion-list>
          <ion-item
            v-for="member in members"
            :key="member.userId"
            button
            :detail="false"
            @click="toggle(member.userId)"
          >
            <ion-icon
              slot="start"
              :icon="
                selected.includes(member.userId)
                  ? checkboxOutline
                  : squareOutline
              "
            />
            <ion-label class="ion-text-wrap">
              {{ userLabel(names[member.userId], member.userId) }}
            </ion-label>
          </ion-item>
        </ion-list>

        <CutCornerBtn full-width :disabled="saving" @click="save">
          {{ $t("ui.buttons.save") }}
        </CutCornerBtn>
      </template>

      <ion-text v-if="error" color="danger">
        <p class="hint">
          {{ $t("pages.settings.companies.approvers_save_error") }}
        </p>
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
    IonSpinner,
  } from "@ionic/vue";
  import { checkboxOutline, closeOutline, squareOutline } from "ionicons/icons";
  import { ref, watch } from "vue";
  import CutCornerBtn from "@/components/ui/CutCornerBtn.vue";
  import CompanyModel from "@/models/CompanyModel";
  import UserModel, { userLabel } from "@/models/UserModel";
  import type { Company, CompanyMember, UserName } from "@/types/dto";

  const props = defineProps<{ isOpen: boolean; company: Company | null }>();
  const emit = defineEmits<{ close: []; saved: [] }>();

  const members = ref<CompanyMember[]>([]);
  const names = ref<Record<number, UserName>>({});
  const selected = ref<number[]>([]);
  const isDefault = ref(true);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref(false);

  watch(
    () => [props.isOpen, props.company?.id],
    ([open]) => {
      if (open && props.company) void load(props.company.id);
    },
    { immediate: true },
  );

  async function load(companyId: number) {
    loading.value = true;
    error.value = false;
    members.value = [];
    try {
      const [items, approvers] = await Promise.all([
        CompanyModel.members(companyId),
        CompanyModel.joinApprovers(companyId),
      ]);
      if (!items || !approvers) {
        error.value = true;
        return;
      }
      members.value = items;
      selected.value = [...approvers.userIds];
      isDefault.value = approvers.isDefault;
      const users = (await UserModel.names(items.map((m) => m.userId))) ?? [];
      const byId: Record<number, UserName> = {};
      for (const user of users) byId[user.id] = user;
      names.value = byId;
    } finally {
      loading.value = false;
    }
  }

  function toggle(userId: number) {
    selected.value = selected.value.includes(userId)
      ? selected.value.filter((id) => id !== userId)
      : [...selected.value, userId];
  }

  async function save() {
    if (!props.company) return;
    saving.value = true;
    error.value = false;
    try {
      await CompanyModel.setJoinApprovers(props.company.id, selected.value);
      emit("saved");
      emit("close");
    } catch {
      error.value = true;
    } finally {
      saving.value = false;
    }
  }
</script>

<style scoped>
  .hint,
  .state {
    margin: 0 0 12px;
  }

  .spinner {
    display: block;
    margin: 24px auto;
  }

  ion-list {
    margin-bottom: 16px;
  }
</style>
