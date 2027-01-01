<template>
  <ion-page v-if="route.name === 'zayavka'">
    <ion-content>
      <ion-refresher slot="fixed" @ionRefresh="handleRefresh($event)">
        <ion-refresher-content />
      </ion-refresher>
      <div class="ion-padding">
        <ion-item-divider>
          <ion-title>
            <h1>{{ $t("pages.materials.title") }}</h1>
          </ion-title>
        </ion-item-divider>
      </div>
      <MaterialList
        :status="listStatus"
        :components="inputMaterials"
        @update="onMaterialsUpdate"
      />
      <HandToolListHeader :readonly="!canEdit" />
      <HandToolListItems
        :status="listStatus"
        v-model="handTools"
        @delete="openHandToolModal"
      />
      <ion-grid v-if="canEdit" class="ion-justify-content-end">
        <ion-row class="ion-justify-content-end">
          <ion-col size="auto">
            <CutCornerBtn @click="openHandToolModal">
              {{ $t("ui.buttons.add") }}
            </CutCornerBtn>
          </ion-col>
        </ion-row>
      </ion-grid>

      <PowerToolListHeader :readonly="!canEdit" />
      <PowerToolListItems
        :status="listStatus"
        v-model="powerTools"
        @delete="openPowerToolModal"
      />
      <ion-grid v-if="canEdit" class="ion-justify-content-end">
        <ion-row class="ion-justify-content-end">
          <ion-col size="auto">
            <CutCornerBtn @click="openPowerToolModal">
              {{ $t("ui.buttons.add") }}
            </CutCornerBtn>
          </ion-col>
        </ion-row>
      </ion-grid>

      <MaterialActionPanel
        :id="Number(route.params.zayavka)"
        :system="system"
        :materials="resultMatList"
        :ensure-saved="canEdit ? ensureSaved : undefined"
      >
        <!-- Пока заявка не пришла, класть на склад нечего — кнопки нет. -->
        <AddToWarehouseButton v-if="loaded" :zayavka="resultMatList" />
      </MaterialActionPanel>
    </ion-content>
  </ion-page>
  <router-view v-else />
</template>

<script setup lang="ts">
  import { computed, nextTick, onMounted, ref, watch } from "vue";
  import { useRoute } from "vue-router";
  import { modalController, RefresherCustomEvent } from "@ionic/vue";
  import { useAuthStore } from "@/store/auth";
  import { useZayavkaStore } from "@/store/zayavka";
  import { findKey } from "@/models/zayavka/anonymousKeys";
  import { canEditZayavka } from "@/models/zayavka/permissions";
  import Zayavka from "@/models/zayavka";
  import { MATERIAL_LIST_STATUS } from "@/constants";
  import type {
    MaterialListDTO,
    MergedHandTool,
    PowerTool,
    ResultMaterialsDTO,
  } from "@/types/dto";
  import type { ZayavkaType } from "@/types/entity/zayavka";
  import HandToolListItems from "@/components/pagesParts/handTools/HandToolListItems.vue";
  import HandToolListHeader from "@/components/pagesParts/handTools/HandToolListHeader.vue";
  import HandToolModal from "@/components/pagesParts/handTools/HandToolModal.vue";
  import PowerToolListItems from "@/components/pagesParts/powerTools/PowerToolListItems.vue";
  import PowerToolListHeader from "@/components/pagesParts/powerTools/PowerToolListHeader.vue";
  import PowerToolModal from "@/components/pagesParts/powerTools/PowerToolModal.vue";
  import MaterialActionPanel from "@/components/pagesParts/MaterialActionPanel.vue";
  import MaterialList from "@/components/pagesParts/materials/MaterialList.vue";
  import { useZayavkaAutosave } from "@/components/pagesParts/materials/useZayavkaAutosave";
  import AddToWarehouseButton from "@/components/pagesParts/warehouses/AddToWarehouseButton.vue";
  import CutCornerBtn from "@/components/ui/CutCornerBtn.vue";

  const store = useZayavkaStore();
  const authStore = useAuthStore();
  const route = useRoute();

  // Входные для MaterialList отдельно от уже отредактированных: иначе update -> props -> update зациклится.
  const inputMaterials = ref<MaterialListDTO[]>([]);
  const editedMaterials = ref<MaterialListDTO[]>([]);
  const handTools = ref<MergedHandTool[]>([]);
  const powerTools = ref<PowerTool[]>([]);
  const system = ref<string>();
  const zayavkaName = ref<string | undefined>();
  const authorId = ref<number | null>(null);
  const hasEditKey = ref(false);
  /** Пока заявка не пришла, ни сохранять, ни класть на склад нечего. */
  const loaded = ref(false);

  const canEdit = computed(() =>
    canEditZayavka(authorId.value, authStore.user?.id, hasEditKey.value),
  );
  const listStatus = computed(() =>
    canEdit.value ? MATERIAL_LIST_STATUS.EDITED : MATERIAL_LIST_STATUS.DISABLED,
  );
  const resultMatList = computed<ResultMaterialsDTO>(() => ({
    materials: editedMaterials.value,
    hand_tools: handTools.value,
    power_tools: powerTools.value,
  }));

  const { ensureSaved, markSaved } = useZayavkaAutosave(
    (): ZayavkaType | undefined => {
      if (!loaded.value || !system.value) return undefined;
      return {
        ...resultMatList.value,
        system: system.value,
        ...(zayavkaName.value ? { name: zayavkaName.value } : {}),
      };
    },
    {
      id: Number(route.params.zayavka),
      enabled: canEdit,
    },
  );

  function onMaterialsUpdate(event: Event) {
    editedMaterials.value = event as unknown as MaterialListDTO[];
  }

  // ionic functions
  async function handleRefresh(event: RefresherCustomEvent) {
    await loadZayavka();
    event.target.complete();
  }

  let loadSeq = 0;

  async function loadZayavka() {
    const seq = ++loadSeq;
    const id = Number(route.params.zayavka);
    loaded.value = false;

    // Берём свежую с сервера, а не кэш списка: править будем именно этот состав.
    const fresh = await Zayavka.find(id);
    if (seq !== loadSeq) return;

    const cached = fresh ? undefined : store.getMaterialRequest(id);
    if (fresh) store.setMaterialRequest(fresh);
    const mr = fresh ? store.getMaterialRequest(id) : cached;
    if (!mr) return;

    applyData(mr.data, mr.user ?? null, id);
  }

  function applyData(zayavka: ZayavkaType, user: number | null, id: number) {
    system.value = zayavka.system;
    zayavkaName.value = zayavka.name;
    authorId.value = user;
    hasEditKey.value = Boolean(findKey(id));
    inputMaterials.value = zayavka.materials ?? [];
    editedMaterials.value = zayavka.materials ?? [];
    handTools.value = zayavka.hand_tools ?? [];
    powerTools.value = zayavka.power_tools ?? [];
    loaded.value = true;

    // Дожидаемся первичного update от MaterialList — его снимок считаем сохранённым.
    void nextTick(() => markSaved());
  }

  const openHandToolModal = async (
    handToolKey: MergedHandTool["uniqKey"] | Event,
  ) => {
    if (!canEdit.value) return;
    const handTool =
      typeof handToolKey === "string"
        ? handTools.value.find((item) => item.uniqKey === handToolKey)
        : undefined;

    const modal = await modalController.create({
      component: HandToolModal,
      componentProps: { handTool: handTool ? { ...handTool } : {} },
    });
    await modal.present();

    const { data, role } = await modal.onWillDismiss<{
      handTool: MergedHandTool;
    }>();
    if (!data?.handTool || !role) return;

    const updated = { ...data.handTool };
    if (!updated.uniqKey) {
      updated.id = Date.now();
      updated.uniqKey = String(updated.id);
    }

    if (role === "confirm") {
      const index = handTools.value.findIndex(
        (item) => item.uniqKey === updated.uniqKey,
      );
      handTools.value =
        index >= 0
          ? handTools.value.map((item, i) => (i === index ? updated : item))
          : [...handTools.value, updated];
    } else if (role === "remove") {
      handTools.value = handTools.value.filter(
        (item) => item.uniqKey !== updated.uniqKey,
      );
    }
  };

  const openPowerToolModal = async (
    powerToolKey: PowerTool["uniqKey"] | Event,
  ) => {
    if (!canEdit.value) return;
    const powerTool =
      typeof powerToolKey === "string"
        ? powerTools.value.find((item) => item.uniqKey === powerToolKey)
        : undefined;

    const modal = await modalController.create({
      component: PowerToolModal,
      componentProps: {
        powerTool: powerTool ? { ...powerTool } : { corded: true },
      },
    });
    await modal.present();

    const { data, role } = await modal.onWillDismiss<{
      powerTool: PowerTool;
    }>();
    if (!data?.powerTool || !role) return;

    const updated = { ...data.powerTool };
    if (!updated.uniqKey) {
      updated.id = Date.now();
      updated.uniqKey = String(updated.id);
    }

    if (role === "confirm") {
      const index = powerTools.value.findIndex(
        (item) => item.uniqKey === updated.uniqKey,
      );
      powerTools.value =
        index >= 0
          ? powerTools.value.map((item, i) => (i === index ? updated : item))
          : [...powerTools.value, updated];
    } else if (role === "remove") {
      powerTools.value = powerTools.value.filter(
        (item) => item.uniqKey !== updated.uniqKey,
      );
    }
  };

  onMounted(loadZayavka);

  watch(
    () => route.params.zayavka,
    (id, prev) => {
      if (route.name === "zayavka" && id && id !== prev) void loadZayavka();
    },
  );
</script>
