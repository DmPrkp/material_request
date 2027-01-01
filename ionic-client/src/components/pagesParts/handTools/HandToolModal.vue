<template>
  <ion-header>
    <ion-toolbar>
      <ion-title>
        {{ $t(`pages.materials.modal.titles.${getI18Title()}`) }}
        {{ $t("pages.materials.subTitles.handTools") }}
      </ion-title>
    </ion-toolbar>
  </ion-header>
  <ion-content class="ion-padding">
    <ion-item-divider v-if="localHandTool.id">
      <ion-label>
        {{ localHandTool.title }}
      </ion-label>
    </ion-item-divider>
    <ion-item v-else>
      <ion-input
        :label="$t('pages.materials.table.title') + ':'"
        v-model="localHandTool.title"
      ></ion-input>
    </ion-item>

    <ion-item v-if="!isDelete()">
      <ion-row class="ion-align-items-center">
        <ion-col size="10">
          <ion-input
            type="number"
            :label="
              $t(`pages.materials.table.consumption`) +
              ' ' +
              $t(`pages.materials.table.totalVolume`) +
              ': '
            "
            :value="localHandTool.adjusted_consumption"
            @ionInput="calcByConsumption"
          ></ion-input>
        </ion-col>
        <ion-col size="2" class="ion-text-center">
          {{ $t("measure.pcs") }}
        </ion-col>
      </ion-row>
    </ion-item>

    <ion-item v-for="(desc, i) in localHandTool.descriptions" :key="i">
      <ion-row>
        <ion-col size="12">
          <span>
            {{ desc }}
          </span>
        </ion-col>
      </ion-row>
    </ion-item>
  </ion-content>
  <ModalActions
    :show-save="!isDelete()"
    :show-delete="isDelete()"
    @remove="remove"
    @save="confirm"
    @cancel="cancel"
  />
</template>

<script lang="ts" setup>
  import { MergedHandTool } from "@/types/dto";
  import { IonInputCustomEvent } from "@ionic/core";
  import { modalController } from "@ionic/vue";
  import { ref } from "vue";
  import ModalActions from "@/components/ui/ModalActions.vue";

  const props = defineProps<{
    handTool: MergedHandTool;
  }>();

  const localHandTool = ref<MergedHandTool>({ ...props.handTool });

  function calcByConsumption(
    event: IonInputCustomEvent<{ value: string | number }>,
  ) {
    const consum = Number(event.detail.value);

    if (isNaN(consum)) return;

    localHandTool.value.adjusted_consumption = Number(consum.toFixed(2));
  }

  const cancel = () => modalController.dismiss(null, "cancel");
  const confirm = () =>
    modalController.dismiss({ handTool: localHandTool.value }, "confirm");
  const remove = () =>
    modalController.dismiss({ handTool: localHandTool.value }, "remove");

  function getI18Title() {
    return props.handTool.id ? "delete" : "add";
  }

  function isDelete() {
    return Boolean(props.handTool.id);
  }
</script>
