<template>
  <ToolList
    :model-value="modelValue"
    :status="status"
    @update:model-value="emit('update:modelValue', $event)"
    @delete="emit('delete', $event)"
  >
    <template #title="{ tool }">
      {{ tool.title }}
      {{ $t(`current.${tool.corded ? "ac" : "dc"}`) }}
      <span v-for="param in tool.params" :key="param.id">
        {{ calcParamLabel(param) }} {{ " " }}
      </span>
    </template>
  </ToolList>
</template>

<script setup lang="ts">
  import type { PowerTool } from "@/types/dto";
  import type { MaterialListStatus } from "@/types/ui";
  import { useParamLabel } from "@/components/pagesParts/catalog/paramLabel";
  import ToolList from "@/components/pagesParts/tools/ToolList.vue";

  defineProps<{
    modelValue: PowerTool[];
    status?: MaterialListStatus;
  }>();
  const emit = defineEmits<{
    "update:modelValue": [value: PowerTool[]];
    delete: [uniqKey: string];
  }>();

  const { calcParamLabel } = useParamLabel();
</script>
