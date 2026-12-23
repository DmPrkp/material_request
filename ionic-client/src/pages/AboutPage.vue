<template>
  <ion-page>
    <ion-content class="ion-padding">
      <ion-item-divider>
        <ion-title>
          <h1>{{ $t("footer.about") }}</h1>
        </ion-title>
      </ion-item-divider>
      <ion-accordion-group expand="inset">
        <ion-accordion
          v-for="item in aboutContent"
          :key="item.title"
          :toggle-icon="caretDownCircle"
          :value="item.title"
        >
          <ion-item slot="header" color="medium">
            <ion-label>{{ item.title }}</ion-label>
          </ion-item>
          <div v-if="item.body.paragraphs" class="ion-padding" slot="content">
            <p v-for="(p, index) in item.body.paragraphs" :key="index">
              {{ p }}
            </p>
          </div>
          <div v-if="item.body.items" class="ion-padding" slot="content">
            <ion-item v-for="i in item.body.items" :key="i.desc">
              <ion-thumbnail slot="start">
                <img :src="`about/${i.img}`" :alt="i.img" />
              </ion-thumbnail>

              <ion-label>
                <a v-if="i.link" :href="`https://${i.link}`">
                  {{ i.linkDesc || i.link }}</a
                >
                {{ i.desc }}
              </ion-label>
            </ion-item>
          </div>
        </ion-accordion>
      </ion-accordion-group>
    </ion-content>
  </ion-page>
</template>

<script lang="ts" setup>
  import {
    IonAccordion,
    IonAccordionGroup,
    IonItem,
    IonLabel,
  } from "@ionic/vue";
  import { caretDownCircle } from "ionicons/icons";
  import { AboutAccordionItem } from "./types/about";

  const aboutContent: AboutAccordionItem[] = [
    {
      title: "Задачи проекта",
      body: {
        paragraphs: [
          "Zayávka — ИИ-помощник по строительству. Агент работает с заявками, складами, компаниями, материалами и технологиями через обычный диалог; создание и изменение заявок выполняется после вашего подтверждения.",
          "Для расчёта материалов и инструмента выберите технологию и укажите объём работ. Нормы расхода заданы по этапам; позиции без нормы остаются в заявке для самостоятельного заполнения.",
          "Удачных вам строительных работ!",
        ],
      },
    },
    {
      title: "Спасибо от проекта",
      body: {
        items: [
          {
            img: "shedevrum.webp",
            desc: "Генерация картинок от Yandex",
            link: "shedevrum.ai",
            linkDesc: "Shedevrum",
          },
          {
            img: "vue.webp",
            desc: "Opensource веб фрэмворк",
            link: "vuejs.org",
            linkDesc: "Vue.js",
          },
          {
            img: "nginx.webp",
            desc: "Opensource веб сервер",
            link: "nginx.org",
            linkDesc: "Nginx",
          },
          {
            img: "node.webp",
            desc: "Opensource runtime для исполнения языка Java Script",
            link: "nodejs.org",
            linkDesc: "Node.js",
          },
          {
            img: "docker.webp",
            desc: "Контейнеризация сервисов",
            link: "docker.com",
            linkDesc: "Docker",
          },
        ],
      },
    },
  ];
</script>
