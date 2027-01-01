<template>
  <ion-grid>
    <ion-row>
      <ion-col
        class="ion-text-center menu-card-col"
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
            :image="item.img ?? fallbackImage"
            :text="item.disable ? 'disable' : undefined"
          />
          <ion-card-header color="medium">
            <ion-card-title
              style="
                transform: skewX(-10deg);
                color: var(--ion-color-secondary);
                font-size: 1.25rem;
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
  import { IonGrid, IonRow, IonCol } from "@ionic/vue";

  import ImageText from "@/components/ui/ImageText.vue";
  import { MainMenuItem } from "@/types/controller/main-menu";

  const fallbackImage = { src: "/main-menu/no-image.jpg", alt: "" };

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
  .menu-card-col {
    padding-top: 4px;
    padding-bottom: 4px;
  }

  ion-card {
    margin-top: 4px;
    margin-bottom: 4px;
  }
</style>
