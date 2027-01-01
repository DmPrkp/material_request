<template>
  <div>
    <!-- Сверху — текущая: по ней показываются склады, выдачи и выбор склада в заявке. -->
    <ion-list>
      <ion-list-header>{{
        $t("pages.settings.companies.current")
      }}</ion-list-header>
      <ion-item lines="none">
        <ion-label class="ion-text-wrap">
          <h2>{{ currentName }}</h2>
          <p>{{ currentRoles }}</p>
        </ion-label>
      </ion-item>
      <ion-item v-if="state === 'error'" lines="none">
        <ion-label class="ion-text-wrap" color="danger">
          {{ $t("pages.settings.companies.load_error") }}
        </ion-label>
      </ion-item>
    </ion-list>

    <!-- Все свои компании; выбор переключает текущую сразу, без подтверждения. -->
    <ion-list v-if="store.companies.length">
      <ion-list-header>{{
        $t("pages.settings.companies.all")
      }}</ion-list-header>
      <ion-radio-group
        :value="store.currentId"
        @ion-change="pick($event.detail.value)"
      >
        <ion-item
          v-for="company in store.companies"
          :key="company.id"
          button
          :detail="false"
          @click="pick(company.id)"
        >
          <ion-radio slot="start" :value="company.id" />
          <ion-label class="ion-text-wrap">
            <h2>{{ company.name }}</h2>
            <p>{{ rolesLabel(company) }}</p>
          </ion-label>
          <ion-button
            v-if="company.roles.includes('own')"
            slot="end"
            size="small"
            fill="clear"
            @click.stop="approversCompany = company"
          >
            {{ $t("pages.settings.companies.approvers_action") }}
          </ion-button>
        </ion-item>
      </ion-radio-group>
    </ion-list>

    <div class="buttons">
      <CutCornerBtn full-width @click="createCompany">
        {{ $t("pages.settings.companies.create") }}
      </CutCornerBtn>
      <CutCornerBtn full-width @click="joinOpen = true">
        {{ $t("pages.settings.companies.join") }}
      </CutCornerBtn>
    </div>

    <ion-list v-if="incoming.length">
      <ion-list-header>{{
        $t("pages.settings.companies.incoming_title")
      }}</ion-list-header>
      <ion-item v-for="request in incoming" :key="request.id">
        <ion-label class="ion-text-wrap">
          <h2>{{ nameOf(request.userId) }}</h2>
          <p>{{ request.companyName }}</p>
        </ion-label>
        <div slot="end" class="request-actions">
          <ion-button
            size="small"
            :disabled="busyRequestId !== null"
            @click="decide(request.id, 'approve')"
          >
            {{ $t("pages.settings.companies.approve") }}
          </ion-button>
          <ion-button
            size="small"
            color="medium"
            :disabled="busyRequestId !== null"
            @click="decide(request.id, 'reject')"
          >
            {{ $t("pages.settings.companies.reject") }}
          </ion-button>
        </div>
      </ion-item>
    </ion-list>

    <ion-list v-if="myPending.length">
      <ion-list-header>{{
        $t("pages.settings.companies.mine_pending_title")
      }}</ion-list-header>
      <ion-item v-for="request in myPending" :key="request.id">
        <ion-label class="ion-text-wrap">
          <h2>{{ request.companyName }}</h2>
          <p v-if="request.approverId">
            {{
              $t("pages.settings.companies.to_approver", {
                name: nameOf(request.approverId),
              })
            }}
          </p>
        </ion-label>
        <ion-button
          slot="end"
          size="small"
          fill="clear"
          :disabled="busyRequestId !== null"
          @click="cancelRequest(request.id)"
        >
          {{ $t("pages.settings.companies.cancel_request") }}
        </ion-button>
      </ion-item>
    </ion-list>

    <ion-text v-if="requestError" color="danger">
      <p class="error">{{ requestError }}</p>
    </ion-text>

    <CompanyJoinModal
      :is-open="joinOpen"
      @close="joinOpen = false"
      @requested="loadRequests"
    />
    <CompanyApproversModal
      :is-open="approversCompany !== null"
      :company="approversCompany"
      @close="approversCompany = null"
      @saved="load"
    />
  </div>
</template>

<script lang="ts" setup>
  /**
   * Компании: текущая сверху, ниже — все свои списком, выбор переключает текущую.
   * Одна на всё приложение (store/company.ts). Показывается только вошедшему:
   * без токена company-server отвечает 401. Тут же заявки на вступление и список
   * принимающих для владельца.
   */
  import {
    IonButton,
    IonListHeader,
    IonRadio,
    IonRadioGroup,
    alertController,
    toastController,
  } from "@ionic/vue";
  import { computed, onMounted, onUnmounted, ref } from "vue";
  import { useI18n } from "vue-i18n";
  import CutCornerBtn from "@/components/ui/CutCornerBtn.vue";
  import CompanyApproversModal from "@/components/nav/CompanyApproversModal.vue";
  import CompanyJoinModal from "@/components/nav/CompanyJoinModal.vue";
  import CompanyModel from "@/models/CompanyModel";
  import UserModel, { userLabel } from "@/models/UserModel";
  import { useAuthStore } from "@/store/auth";
  import { useCompanyStore } from "@/store/company";
  import { tokenUser } from "@/store/authToken";
  import type { Company, CompanyJoinRequestView, UserName } from "@/types/dto";

  const { t } = useI18n();
  const authStore = useAuthStore();
  const store = useCompanyStore();
  const joinOpen = ref(false);
  const approversCompany = ref<Company | null>(null);

  const loaded = ref<"loading" | "done" | "error">("loading");
  const incoming = ref<CompanyJoinRequestView[]>([]);
  const myRequests = ref<CompanyJoinRequestView[]>([]);
  const names = ref<Record<number, UserName>>({});
  const busyRequestId = ref<number | null>(null);
  const requestError = ref("");

  const state = computed(() => (loaded.value === "error" ? "error" : "list"));
  const myPending = computed(() =>
    myRequests.value.filter((request) => request.status === "pending"),
  );

  /** Компаний нет — так и пишем: работа идёт с личными складами. */
  const currentName = computed(
    () => store.current?.name ?? t("pages.settings.companies.empty"),
  );
  const currentRoles = computed(() =>
    store.current ? rolesLabel(store.current) : "",
  );

  async function load() {
    const me = authStore.token ? tokenUser(authStore.token) : undefined;
    await store.load(me?.id);
    loaded.value = store.loaded ? "done" : "error";
  }

  onMounted(() => {
    void load();
    void loadRequests();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", onWorkerMessage);
    }
  });

  onUnmounted(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.removeEventListener("message", onWorkerMessage);
    }
  });

  function onWorkerMessage(event: MessageEvent) {
    if (event.data?.type === "notification-received") void loadRequests();
  }

  async function loadRequests() {
    const [inc, mine] = await Promise.all([
      CompanyModel.incomingJoinRequests(),
      CompanyModel.myJoinRequests(),
    ]);
    if (inc) incoming.value = inc;
    if (mine) myRequests.value = mine;

    const ids = new Set<number>();
    for (const item of incoming.value) {
      ids.add(item.userId);
      if (item.approverId) ids.add(item.approverId);
    }
    for (const item of myPending.value) {
      if (item.approverId) ids.add(item.approverId);
    }
    const list = [...ids];
    if (!list.length) return;
    const users = (await UserModel.names(list)) ?? [];
    const byId: Record<number, UserName> = { ...names.value };
    for (const user of users) byId[user.id] = user;
    names.value = byId;
  }

  function nameOf(id: number) {
    return userLabel(names.value[id], id);
  }

  async function decide(id: number, action: "approve" | "reject") {
    busyRequestId.value = id;
    requestError.value = "";
    try {
      if (action === "approve") await CompanyModel.approveJoinRequest(id);
      else await CompanyModel.rejectJoinRequest(id);

      const toast = await toastController.create({
        message: t(
          action === "approve"
            ? "pages.settings.companies.approved_done"
            : "pages.settings.companies.rejected_done",
        ),
        duration: 2500,
      });
      await toast.present();
      await Promise.all([loadRequests(), load()]);
    } catch {
      requestError.value = t("pages.settings.companies.request_action_error");
    } finally {
      busyRequestId.value = null;
    }
  }

  async function cancelRequest(id: number) {
    busyRequestId.value = id;
    requestError.value = "";
    try {
      await CompanyModel.cancelJoinRequest(id);
      await loadRequests();
    } catch {
      requestError.value = t("pages.settings.companies.request_action_error");
    } finally {
      busyRequestId.value = null;
    }
  }

  /** Владелец, управление… — в порядке ролей из ответа, через запятую. */
  function rolesLabel(company: Company) {
    return company.roles
      .map((role) => t(`pages.settings.companies.roles.${role}`))
      .join(", ");
  }

  /** Радиокнопка отдаёт id числом; «Личного» в списке нет, поэтому null сюда не приходит. */
  function pick(value: unknown) {
    if (typeof value === "number") store.setCurrent(value);
  }

  /**
   * Название — единственное поле, поэтому alert, а не отдельная форма.
   */
  async function createCompany() {
    const alert = await alertController.create({
      header: t("pages.settings.companies.create"),
      inputs: [
        {
          name: "name",
          type: "text",
          placeholder: t("pages.settings.companies.name"),
          attributes: { maxlength: 200 },
        },
      ],
      buttons: [
        { text: t("ui.buttons.cancel"), role: "cancel" },
        {
          text: t("ui.buttons.save"),
          // false — алерт остаётся открытым: пустое название сервис отвергнет (400).
          handler: (values: { name?: string }) => {
            const name = values.name?.trim();
            if (!name) return false;
            void save(name);
          },
        },
      ],
    });
    await alert.present();
  }

  async function save(name: string) {
    try {
      const created = await CompanyModel.create(name);
      // Новая сразу становится текущей: её заводят, чтобы в ней работать.
      store.add(created);
      loaded.value = "done";
    } catch (error) {
      console.error("Не удалось создать компанию", error);
      const alert = await alertController.create({
        message: t("pages.settings.companies.create_error"),
        buttons: [t("ui.buttons.close")],
      });
      await alert.present();
    }
  }
</script>

<style scoped>
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 12px 16px 0;
  }

  .request-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .error {
    margin: 12px 16px;
  }
</style>
