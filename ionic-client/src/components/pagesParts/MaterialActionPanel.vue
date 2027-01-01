<template>
  <div>
    <ion-row class="action-row ion-justify-content-end ion-align-items-center">
      <!-- Слот для кнопок, которые страница хочет поставить в этот же ряд. -->
      <slot />

      <ion-col size="auto" class="action-col">
        <ion-button
          class="action-button whatsapp-button"
          fill="clear"
          aria-label="WhatsApp"
          @click="shareOnWhatsApp"
        >
          <ion-icon :icon="logoWhatsapp" slot="icon-only" />
        </ion-button>
      </ion-col>

      <ion-col size="auto" class="action-col">
        <ion-button
          class="action-button telegram-button"
          fill="clear"
          aria-label="Telegram"
          @click="shareOnTelegram"
        >
          <ion-icon :icon="paperPlaneOutline" slot="icon-only" />
        </ion-button>
      </ion-col>

      <ion-col size="auto" class="action-col">
        <ion-button
          class="action-button"
          fill="clear"
          :aria-label="$t('ui.buttons.download')"
          @click="downloadPage"
        >
          <ion-icon :icon="downloadOutline" slot="icon-only" />
        </ion-button>
      </ion-col>
    </ion-row>
  </div>
</template>

<script setup lang="ts">
  import Zayavka from "@/models/zayavka";
  import { ResultMaterialsDTO } from "@/types/dto";
  import {
    logoWhatsapp,
    paperPlaneOutline,
    downloadOutline,
  } from "ionicons/icons";
  import { useRoute, useRouter } from "vue-router";

  /**
   * Сохранять вручную больше нечего: страница заявки пишет её сама (useZayavkaAutosave).
   * Ссылке для мессенджера нужен id из props.id и запись свежих правок через ensureSaved.
   */
  const props = defineProps<{
    materials: ResultMaterialsDTO;
    id?: number;
    system?: string;
    ensureSaved?: () => Promise<number | undefined>;
  }>();
  const route = useRoute();
  const router = useRouter();

  async function shareableId(): Promise<number | undefined> {
    // Сначала дожидаемся записи правок: иначе по ссылке откроют заявку до правок.
    const savedId = await props.ensureSaved?.();
    return props.id ?? savedId;
  }

  function createFullPath(orderId: number): string {
    const origin = window.location.origin;
    const route = router.resolve({
      name: "zayavka",
      params: { zayavka: orderId },
    });
    return origin + route.fullPath;
  }

  async function downloadPage() {
    const data = {
      ...props.materials,
      system: props.system || route.params.system.toString(),
    };
    const zayavka = new Zayavka(data);
    await zayavka.generateSheetFile("ods");
  }

  async function shareOnWhatsApp() {
    const orderId = await shareableId();
    if (!orderId) return;

    const pageUrl = createFullPath(orderId);
    const message = `Materials to work: ${pageUrl}`;
    const encodedMessage = encodeURIComponent(message);
    const whatsappUrl = `https://wa.me/?text=${encodedMessage}`;

    window.open(whatsappUrl, "_blank");
  }

  async function shareOnTelegram() {
    const orderId = await shareableId();
    if (!orderId) return;

    const pageUrl = createFullPath(orderId);
    const message = "Materials to work:";
    const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(
      pageUrl,
    )}&text=${encodeURIComponent(message)}`;

    window.open(telegramUrl, "_blank");
  }
</script>

<style scoped>
  .action-row {
    flex-wrap: nowrap;
  }

  .action-col {
    padding: 2px;
  }

  .action-button {
    --padding-top: 0;
    --padding-bottom: 0;
    --padding-start: 0;
    --padding-end: 0;
    width: 40px;
    height: 40px;
    margin: 0;
  }

  .whatsapp-button {
    --color: #25d366;
  }

  .telegram-button {
    --color: #0088cc;
  }

  .action-button ion-icon {
    font-size: 26px;
  }
</style>
