<template>
  <ion-header>
    <ion-toolbar>
      <ion-title>{{ $t("pages.warehouses.add_items_title") }}</ion-title>
      <ion-buttons slot="end">
        <ion-button @click="cancel">
          {{ $t("ui.buttons.cancel") }}
        </ion-button>
      </ion-buttons>
    </ion-toolbar>
  </ion-header>

  <ion-content>
    <!--
      Три раздела и их шапки — те же, что в заявке: материалы, ручной, электро.
      Вместо расхода на объём — количество, которое кладут на склад.
    -->
    <template v-for="section in SECTIONS" :key="section.kind">
      <MaterialHeader v-if="section.kind === 'material'" readonly />
      <HandToolListHeader v-else-if="section.kind === 'hand_tool'" readonly />
      <PowerToolListHeader v-else readonly />

      <ion-item v-for="(row, num) in rowsOf(section.kind)" :key="row.key">
        <ion-grid>
          <!-- Числа — по центру высоты строки: название бывает в две-три строки. -->
          <ion-row class="ion-align-items-center">
            <ion-col size="1" class="cell-center">
              {{ num + 1 }}
            </ion-col>
            <ion-col size="7" class="ion-text-start cell-name">
              {{ row.title }}
              <span v-if="row.details" class="param">
                {{ row.details }}
              </span>
            </ion-col>
            <ion-col size="2" class="cell-center">
              <ion-input
                v-model="row.quantity"
                class="quantity"
                type="text"
                inputmode="decimal"
                :class="{ invalid: parseQuantity(row.quantity) === null }"
                :aria-label="$t('pages.warehouses.action.quantity')"
              />
            </ion-col>
            <ion-col size="2" class="cell-center">
              {{ row.measure || $t("measure.pcs") }}
            </ion-col>
          </ion-row>
        </ion-grid>
        <ion-button
          slot="end"
          fill="clear"
          color="danger"
          size="small"
          :aria-label="$t('ui.buttons.remove')"
          @click="drop(row.key)"
        >
          <ion-icon slot="icon-only" :icon="trashOutline" />
        </ion-button>
      </ion-item>

      <!-- Подбор по словарю разворачивается в своём разделе — как у норм этапа. -->
      <div v-if="picker.kind === section.kind" class="picker">
        <template v-if="!picker.owner">
          <ion-searchbar
            v-model="picker.q"
            :debounce="300"
            :placeholder="$t('pages.catalog.search')"
            @ionInput="search"
          />
          <ion-spinner v-if="picker.loading" name="dots" />
          <ion-list v-else>
            <ion-item
              v-for="item in picker.results"
              :key="item.id"
              button
              :disabled="
                section.kind === 'power_tool' &&
                has(section.kind, String(item.id))
              "
              @click="pickOwner(item)"
            >
              <ion-label class="ion-text-wrap">
                <h3>{{ item.name }}</h3>
                <p v-if="ownerDetails(item)">{{ ownerDetails(item) }}</p>
              </ion-label>
            </ion-item>
            <ion-item v-if="!picker.results.length" lines="none">
              <ion-note>{{ $t("pages.catalog.empty") }}</ion-note>
            </ion-item>
          </ion-list>
        </template>

        <ion-list v-else>
          <ion-list-header>
            {{
              $t("pages.catalog.norms.choose_variant", {
                name: picker.owner.name,
              })
            }}
          </ion-list-header>
          <ion-spinner v-if="picker.loading" name="dots" />
          <ion-item
            v-for="variant in picker.variants"
            v-else
            :key="variant.id"
            button
            :disabled="has(section.kind, variant.code)"
            @click="pickVariant(variant)"
          >
            <ion-label class="ion-text-wrap">
              {{
                variantDetails(variant) || $t("pages.catalog.single_variant")
              }}
            </ion-label>
            <ion-note slot="end">{{ variant.code }}</ion-note>
          </ion-item>
        </ion-list>

        <ion-button fill="clear" size="small" @click="closePicker">
          {{ $t("pages.catalog.norms.cancel") }}
        </ion-button>
      </div>

      <ion-grid v-else>
        <ion-row class="ion-justify-content-end">
          <ion-col size="auto">
            <CutCornerBtn @click="openPicker(section.kind)">
              {{ $t("ui.buttons.add") }}
            </CutCornerBtn>
          </ion-col>
        </ion-row>
      </ion-grid>
    </template>
  </ion-content>

  <ion-footer>
    <ion-toolbar>
      <ion-button expand="block" :disabled="!ready" @click="confirm">
        {{ $t("pages.warehouses.action.done") }}
      </ion-button>
    </ion-toolbar>
  </ion-footer>
</template>

<script lang="ts" setup>
  /**
   * Подбор позиций словаря для склада. Разделы, шапки и столбцы — из заявки
   * (MaterialHeader, HandToolListHeader, PowerToolListHeader), сам подбор —
   * как у норм этапа (CatalogStagePage): поиск позиции, потом её сборка.
   * Наружу отдаёт готовые позиции — кладёт их на склад страница склада.
   */
  import {
    IonButtons,
    IonFooter,
    IonIcon,
    IonListHeader,
    IonNote,
    IonSearchbar,
    modalController,
  } from "@ionic/vue";
  import { trashOutline } from "ionicons/icons";
  import { computed, ref } from "vue";
  import HandToolListHeader from "@/components/pagesParts/handTools/HandToolListHeader.vue";
  import MaterialHeader from "@/components/pagesParts/materials/MaterialHeader.vue";
  import PowerToolListHeader from "@/components/pagesParts/powerTools/PowerToolListHeader.vue";
  import { useDictionaryPicker } from "@/mixins/useDictionaryPicker";
  import { useUnitLabel } from "@/components/pagesParts/catalog/unitLabel";
  import CutCornerBtn from "@/components/ui/CutCornerBtn.vue";

  import type { WarehouseItemInput, WarehouseItemKind } from "@/types/dto";
  import { ITEM_KINDS } from "./itemLabels";

  /** Выбранное до отправки: количество — строкой, его ещё правят. */
  type ChosenRow = {
    key: string;
    kind: WarehouseItemKind;
    ref: string;
    title: string;
    details: string;
    measure: string;
    quantity: string;
  };

  const SECTIONS = ITEM_KINDS.map((kind) => ({ kind }));

  const unitLabel = useUnitLabel();

  const chosen = ref<ChosenRow[]>([]);

  const {
    picker,
    openPicker,
    closePicker,
    search,
    pickOwner,
    pickVariant,
    variantDetails,
    ownerDetails,
  } = useDictionaryPicker<WarehouseItemKind>({
    sourceOf: (kind) => kind,
    has,
    addPowerTool: (kind, tool, details) => {
      add(kind, String(tool.id), tool.name, details, "");
    },
    addVariant: (kind, variant, owner, details) => {
      add(
        kind,
        variant.code,
        owner.name,
        details,
        "unit" in owner && owner.unit ? unitLabel(owner.unit) : "",
      );
    },
  });

  const ready = computed(
    () =>
      chosen.value.length > 0 &&
      chosen.value.every((row) => parseQuantity(row.quantity) !== null),
  );

  function rowsOf(kind: WarehouseItemKind): ChosenRow[] {
    return chosen.value.filter((row) => row.kind === kind);
  }

  /** Уже выбранную позицию второй строкой не заводим — её количество правят в строке. */
  function add(
    kind: WarehouseItemKind,
    ref: string,
    title: string,
    details: string,
    measure: string,
  ) {
    if (has(kind, ref)) return;
    chosen.value = [
      ...chosen.value,
      {
        key: `${kind}:${ref}`,
        kind,
        ref,
        title,
        details,
        measure,
        quantity: "1",
      },
    ];
  }

  function has(kind: WarehouseItemKind, ref: string | number): boolean {
    return chosen.value.some(
      (row) => row.kind === kind && row.ref === String(ref),
    );
  }

  function drop(key: string) {
    chosen.value = chosen.value.filter((row) => row.key !== key);
  }

  /** '1,05' с мобильной клавиатуры — тоже число; ноль на склад не кладут. */
  function parseQuantity(raw: string): number | null {
    const text = raw.trim().replace(",", ".");
    const value = Number(text);
    return text && Number.isFinite(value) && value > 0 ? value : null;
  }

  function confirm() {
    const items: WarehouseItemInput[] = [];
    for (const row of chosen.value) {
      const quantity = parseQuantity(row.quantity);
      if (quantity === null) return;
      items.push({ kind: row.kind, ref: row.ref, quantity });
    }
    modalController.dismiss(items, "confirm");
  }

  function cancel() {
    modalController.dismiss(null, "cancel");
  }
</script>

<style scoped>
  /* Параметры сборки — своей строкой под названием, как в заявке. */
  .param {
    display: block;
  }

  .quantity {
    text-align: center;
  }

  .quantity.invalid {
    --color: var(--ion-color-danger);
  }

  .picker {
    padding: 0 8px 8px;
  }
</style>
