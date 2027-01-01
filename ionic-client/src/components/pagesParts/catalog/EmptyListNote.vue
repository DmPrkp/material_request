<template>
  <ion-note class="empty-note ion-padding"><slot /></ion-note>
</template>

<script setup lang="ts">
  import { IonNote } from "@ionic/vue";
</script>

<style scoped>
  .empty-note {
    display: block;
    text-align: center;
  }
</style>
