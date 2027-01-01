<template>
  <MaterialHeader :readonly="readonly" />
  <ion-item-group v-for="component in clearedComponents" :key="component.id">
    <ion-item-divider v-if="component.materials.length">
      <ion-label color="secondary">
        <h2>{{ component.title }}</h2>
      </ion-label>
    </ion-item-divider>
    <MaterialListItems
      @modal="(e) => setOpen(component.id, e)"
      :materials="component.materials"
      :unfilled="unfilled.get(component.id)"
      :readonly="readonly"
    />
    <ion-grid v-if="component.materials.length">
      <ion-row
        class="ion-justify-content-end"
        v-if="status !== MATERIAL_LIST_STATUS.DISABLED"
      >
        <ion-col size="auto">
          <!-- <ion-button
            size="small"
            @click="
              () =>
                setOpen(component.id, { volume: component.materials[0].volume })
            "
          >
            {{ $t("ui.buttons.add") }}
          </ion-button> -->
          <CutCornerBtn
            @click="
              () =>
                setOpen(component.id, { volume: component.materials[0].volume })
            "
            >{{ $t("ui.buttons.add") }}</CutCornerBtn
          >
        </ion-col>
      </ion-row>
    </ion-grid>
  </ion-item-group>
</template>

<script lang="ts" setup>
  import { computed, ref, watch } from "vue";
  import { modalController } from "@ionic/vue";
  import { Material, MaterialListDTO } from "@/types/dto";
  import { MaterialListStatus } from "@/types/ui";
  import { MATERIAL_LIST_STATUS } from "@/constants";
  import MaterialListItems from "./MateriaListItems.vue";
  import { materialKey } from "./materialKey";
  import MaterialModal from "./MaterialModal.vue";
  import MaterialHeader from "./MaterialHeader.vue";
  import CutCornerBtn from "@/components/ui/CutCornerBtn.vue";
  import { useI18n } from "vue-i18n";

  type ClearedComponent = { id: number; materials: Material[]; title: string };

  const { t, te } = useI18n({ useScope: "global" });

  const props = defineProps<{
    components: MaterialListDTO[];
    status: MaterialListStatus;
  }>();

  const emit = defineEmits(["update"]);

  /** DISABLED — чужая заявка: только чтение, и модалку правки не открываем. */
  const readonly = computed(
    () => props.status === MATERIAL_LIST_STATUS.DISABLED,
  );

  const clearedComponents = ref<ClearedComponent[]>([]);

  /**
   * Нули из расчёта (норма есть, а расход не посчитался) — materialKey строк по этапам.
   * Держим отдельно от самих строк: они уходят в заявку, служебный флаг там не нужен.
   * Строку, которую пользователь сохранил из модалки, считаем заполненной им самим.
   */
  const unfilled = ref(new Map<number, Set<string>>());

  watch(
    () => clearedComponents.value,
    (newVal) => {
      emit("update", newVal);
    },
    { deep: true },
  );

  watch(
    () => props.components,
    (components) => {
      clearedComponents.value = components
        .filter((m) => m.materials?.length)
        .map((m) => ({
          id: m.id,
          // Название этапа уже на языке запроса — его отдаёт расчёт из словаря.
          title: m.title,
          materials: m.materials.map((m) => {
            // В сохранённой заявке единица уже переведена («шт»), в расчёте — код (pcs).
            const key = `measure.${m.measure}`;
            return {
              ...m,
              measure: te(key) ? t(key) : m.measure,
            };
          }),
        }));
      unfilled.value =
        props.status === MATERIAL_LIST_STATUS.DISABLED
          ? new Map()
          : new Map(
              components.map((c) => [
                c.id,
                new Set(
                  (c.materials ?? [])
                    .filter((m) => !m.consumption)
                    .map(materialKey),
                ),
              ]),
            );
    },
    { immediate: true },
  );

  const setOpen = async (componentId: number, material: Partial<Material>) => {
    if (readonly.value) return;
    const modal = await modalController.create({
      component: MaterialModal,
      componentProps: { id: componentId, material },
    });

    await modal.present();

    const { data, role } = await modal.onWillDismiss<{
      componentId: number;
      material: Material;
    }>();

    if (!role || role === "cancel" || !data?.material) return;

    clearedComponents.value.forEach((component) => {
      if (component.id !== componentId) return;

      const { material } = data;

      handleMaterialUpdate(material, component, role);
    });
    emit("update", props.components);
  };

  function handleMaterialUpdate(
    material: Material,
    component: MaterialListDTO,
    role: string,
  ) {
    const key = materialKey(material);
    const i = component.materials.findIndex((mat) => materialKey(mat) === key);
    if (role === "edit" || role === "remove") {
      unfilled.value.get(component.id)?.delete(key);
    }

    switch (role) {
      case "add":
        component.materials.push(material);
        break;
      case "edit":
        component.materials[i] = { ...material };
        break;
      case "remove":
        component.materials.splice(i, 1);
        break;
      default:
        break;
    }
  }
</script>
