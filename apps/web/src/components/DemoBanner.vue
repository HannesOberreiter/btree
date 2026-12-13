<script setup lang="ts">
import { ref } from 'vue';
import { useAuthUserStore } from '@/stores/auth';

const storeUser = useAuthUserStore();
const loading = ref(false);

// A demo session blocks the registration, so the visitor logs out first.
async function onRegister() {
  loading.value = true;
  try {
    await storeUser.logout('demo-register');
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <q-banner dense class="bg-info text-white print-hide" data-cy="demo-banner">
    <template #avatar>
      <q-icon name="fas fa-eye" />
    </template>
    {{ $t('demo.bannerText') }}
    <template #action>
      <q-btn
        flat
        no-caps
        color="white"
        :label="$t('demo.bannerRegister')"
        :loading="loading"
        data-cy="btn-demo-register"
        @click="onRegister"
      />
    </template>
  </q-banner>
</template>
