<template>
  <ion-note class="copy-hint"><slot /></ion-note>
</template>

<script setup lang="ts">
  import { IonNote } from "@ionic/vue";
</script>

<style scoped>
  .copy-hint {
    display: block;
    margin-bottom: 8px;
  }
</style>
