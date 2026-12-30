<template>
  <ion-col class="qty-cell">
    <ion-button class="qty-btn" fill="outline" @click="$emit('click', $event)">
      <ion-icon slot="icon-only" :icon="icon" />
    </ion-button>
  </ion-col>
</template>

<script setup lang="ts">
  import { IonButton, IonCol, IonIcon } from "@ionic/vue";

  defineProps<{ icon: string }>();

  defineEmits<{
    click: [event: MouseEvent];
  }>();
</script>

<style scoped>
  /* Ячейка кнопки: без полей, шириной с высоту строки — квадратная, вплотную к
     краям строки. */
  .qty-cell {
    --ion-grid-column-padding: 0;
    padding: 0;
    align-self: stretch;
    flex: 0 0 var(--min-height, 32px);
    width: var(--min-height, 32px);
    max-width: var(--min-height, 32px);
    min-height: var(--min-height, 32px);
  }

  /* Обычный ion-button, но квадратный, без полей и скругления. color="medium"
     не ставим: с ним Ionic добавляет .ion-color и в outline-кнопке перебивает
     hover/active сплошной заливкой. */
  .qty-btn {
    --padding-start: 0;
    --padding-end: 0;
    --padding-top: 0;
    --padding-bottom: 0;
    --border-radius: 0;
    --border-color: var(--ion-color-medium);
    --background: transparent;
    /* В светлой теме --ion-text-color-rgb не задана — нужен запасной цвет. */
    --background-hover: rgba(var(--ion-text-color-rgb, 0, 0, 0), 0.08);
    --background-hover-opacity: 1;
    --background-activated: rgba(var(--ion-text-color-rgb, 0, 0, 0), 0.22);
    --background-activated-opacity: 1;
    --background-focused: rgba(var(--ion-text-color-rgb, 0, 0, 0), 0.12);
    --background-focused-opacity: 1;
    --color: var(--ion-color-dark-shade);
    --color-activated: var(--ion-text-color);
    --ripple-color: rgba(var(--ion-text-color-rgb, 0, 0, 0), 0.3);
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
    margin: 0;
    border-radius: 0;
    box-shadow: none;
  }

  .qty-btn ion-icon {
    transition: transform 80ms ease;
  }

  .qty-btn:active ion-icon,
  .qty-btn.ion-activated ion-icon {
    transform: scale(0.85);
  }
</style>
