<template>
  <ToolList
    :model-value="modelValue"
    :status="status"
    @update:model-value="emit('update:modelValue', $event)"
    @delete="emit('delete', $event)"
  >
    <template #title="{ tool }">
      {{ tool.title }}
      <span v-for="param in tool.params" :key="param.id">
        {{ calcParamLabel(param) }} {{ " " }}
      </span>
    </template>
  </ToolList>
</template>

<script setup lang="ts">
  import type { MergedHandTool } from "@/types/dto";
  import type { MaterialListStatus } from "@/types/ui";
  import { useParamLabel } from "@/components/pagesParts/catalog/paramLabel";
  import ToolList from "@/components/pagesParts/tools/ToolList.vue";

  defineProps<{
    modelValue: MergedHandTool[];
    status?: MaterialListStatus;
  }>();
  const emit = defineEmits<{
    "update:modelValue": [value: MergedHandTool[]];
    delete: [uniqKey: string];
  }>();

  const { calcParamLabel } = useParamLabel();
</script>
