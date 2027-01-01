<template>
  <ion-list>
    <ion-item
      v-for="(tool, num) in modelValue"
      :key="tool.uniqKey"
      class="tool-item"
      :class="{ unfilled: isUnfilled(tool) }"
    >
      <ion-grid>
        <ion-row color="secondary" class="tool-row">
          <ion-col class="cell-center tool-num">
            <UnfilledMark v-if="isUnfilled(tool)" />
            <template v-else>{{ num + 1 }}</template>
          </ion-col>
          <ion-col class="ion-text-start cell-name tool-name">
            <div><slot name="title" :tool="tool" /></div>
          </ion-col>

          <QtyButton
            class="cell-center"
            v-if="canEdit()"
            :icon="remove"
            @click="action(--tool.adjusted_consumption, tool)"
          />

          <ion-col class="cell-center tool-quantity">
            {{ tool.adjusted_consumption }}
          </ion-col>

          <QtyButton
            class="cell-center"
            v-if="canEdit()"
            :icon="add"
            @click="action(++tool.adjusted_consumption, tool)"
          />
          <ion-col class="cell-center tool-unit">
            {{ $t("measure.pcs") }}
          </ion-col>
        </ion-row>
      </ion-grid>
    </ion-item>
  </ion-list>
</template>

<script
  setup
  lang="ts"
  generic="T extends { uniqKey: string; adjusted_consumption: number }"
>
  import { ref } from "vue";
  import { add, remove } from "ionicons/icons";
  import UnfilledMark from "@/components/ui/UnfilledMark.vue";
  import QtyButton from "@/components/ui/QtyButton.vue";
  import { MATERIAL_LIST_STATUS } from "@/constants";
  import type { MaterialListStatus } from "@/types/ui";

  const props = defineProps<{
    modelValue: T[];
    status?: MaterialListStatus;
  }>();
  const emit = defineEmits<{
    "update:modelValue": [value: T[]];
    delete: [uniqKey: string];
  }>();

  const touched = ref(new Set<string>());

  function isUnfilled(tool: T) {
    return (
      canEdit() &&
      !tool.adjusted_consumption &&
      !touched.value.has(tool.uniqKey)
    );
  }

  function action(val: number, tool: T) {
    touched.value.add(tool.uniqKey);
    if (val < 1) {
      emit("delete", tool.uniqKey);
      val = 0;
    }

    tool.adjusted_consumption = val;
    emit("update:modelValue", props.modelValue);
  }

  function canEdit() {
    return props.status !== MATERIAL_LIST_STATUS.DISABLED;
  }
</script>

<style scoped>
  .tool-item {
    --padding-start: 4px;
    --inner-padding-end: 4px;
  }

  .tool-item ion-grid {
    padding: 0;
  }

  .tool-row {
    flex-wrap: nowrap;
    align-items: center;
  }

  ion-col.tool-num {
    flex: 0 0 24px;
    width: 24px;
    min-width: 24px;
    max-width: 24px;
    padding: 0;
  }

  ion-col.tool-name {
    flex: 1 1 0;
    min-width: 0;
    max-width: none;
  }

  ion-col.tool-quantity {
    flex: 0 0 28px;
    width: 28px;
    min-width: 28px;
    max-width: 28px;
    padding: 0;
    white-space: nowrap;
  }

  ion-col.tool-unit {
    flex: 0 0 28px;
    width: 28px;
    min-width: 28px;
    max-width: 28px;
    padding: 0;
    white-space: nowrap;
  }

  ion-item.unfilled {
    --color: var(--orange-01);
  }
</style>
