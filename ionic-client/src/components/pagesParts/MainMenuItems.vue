<template>
  <ion-grid>
    <ion-row>
      <ion-col
        class="ion-text-center"
        size-xs="12"
        size-md="6"
        size-lg="4"
        v-for="(item, index) in props.items"
        :key="index"
        :item="item"
        @click="!item.disable && $emit('item', item)"
      >
        <ion-card>
          <ImageText
            v-if="item.img"
            :image="item.img"
            :text="item.disable ? 'disable' : undefined"
          ></ImageText>
          <!-- Разделы без фотографии: та же карточка с общей заглушкой. -->
          <div v-else class="image_cover">
            <div v-if="item.disable" class="inscription">
              {{ $t('ui.labels["disable"]') }}
            </div>
            <img
              src="/main-menu/no-image.jpg"
              alt=""
              :class="item.disable ? 'grayscale-image' : ''"
            />
          </div>
          <ion-card-header color="medium">
            <ion-card-title
              style="
                transform: skewX(-10deg);
                color: var(--ion-color-secondary);
              "
            >
              {{ item.label ?? $t(`${props.i18nPrefix}.${item.title}`) }}
            </ion-card-title>
          </ion-card-header>
        </ion-card>
      </ion-col>
    </ion-row>
  </ion-grid>
</template>

<script setup lang="ts">
  import {
    IonGrid,
    IonRow,
    IonCol,
    IonCard,
    IonCardHeader,
    IonCardTitle,
  } from "@ionic/vue";

  import ImageText from "@/components/ui/ImageText.vue";
  import { MainMenuItem } from "@/types/controller/main-menu";

  const props = withDefaults(
    defineProps<{
      items: MainMenuItem[];
      /** Откуда брать подпись карточки: у сборников свой раздел словаря. */
      i18nPrefix?: string;
    }>(),
    { i18nPrefix: "pages.main.types" },
  );
</script>

<style scoped>
  .inscription {
    position: absolute;
    top: 40%;
    left: 49%;
    transform: translate(-50%, -50%);
    background-color: rgba(0, 0, 0, 0.7);
    color: white;
    padding: 15px 20px;
    border-radius: 5px;
    font-size: 1.25rem;
    z-index: 1;
    pointer-events: none;
  }
</style>
