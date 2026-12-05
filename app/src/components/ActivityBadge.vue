<template><ion-badge v-if="unread">{{ unread > 99 ? '99+' : unread }}</ion-badge></template>
<script setup lang="ts">
import { IonBadge } from '@ionic/vue';
import { useActivity } from '../composables/useActivity';
const { unread } = useActivity();
</script>
