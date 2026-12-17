<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import BtnBase from '@/components/BtnBase.vue';
import { useBackend } from '@/composables/useBackend';
import { useNotification } from '@/composables/useNotification';
import { useTrackEvent } from '@/composables/useTrackEvent';
import { useAuthUserStore } from '@/stores/auth';
// The external build of the widget has no blob workers, which the CSP
// blocks. The worker comes from the app bundle instead.
import 'altcha/external';
import 'altcha/altcha.css';
import 'altcha/i18n/de';
import 'altcha/i18n/fr-fr';
import 'altcha/i18n/it';
import Pbkdf2Worker from 'altcha/workers/pbkdf2?worker';

// The server creates PBKDF2/SHA-256 challenges, see captcha.module.ts.
$altcha.algorithms.set('PBKDF2/SHA-256', () => new Pbkdf2Worker());

const router = useRouter();
const notification = useNotification();
const store = useAuthUserStore();
const backend = useBackend();
const { locale } = useI18n();
const { track } = useTrackEvent();

const widget = useTemplateRef('widget');
const payload = ref('');
const isSubmitting = ref(false);

const challengeUrl = computed(
  () => `${backend.url.value}/v1/auth/demo/challenge`
);
const widgetLanguage = computed(() =>
  locale.value === 'fr' ? 'fr-fr' : locale.value
);

function onVerified(event: Event) {
  payload.value = (event as CustomEvent<{ payload: string }>).detail.payload;
}

async function onStart() {
  isSubmitting.value = true;
  try {
    await store.demo(payload.value);
    await router.push({ name: 'calendar' });
    // After the navigation, so that the router hook has removed the user ID.
    track('Demo', 'start');
  } catch (error) {
    console.error(error);
    track('Demo', 'error');
    notification.open('negative', 'demo.error');
    // A challenge is valid only once.
    payload.value = '';
    widget.value?.reset();
    isSubmitting.value = false;
  }
}
</script>

<template>
  <q-card-section>
    <div class="text-h6 text-center">
      {{ $t('demo.title') }}
    </div>
    <p class="q-mt-md">
      {{ $t('demo.text') }}
    </p>
    <div class="row justify-center q-my-md">
      <altcha-widget
        ref="widget"
        :challenge="challengeUrl"
        :language="widgetLanguage"
        auto="onload"
        data-cy="demo-captcha"
        @verified="onVerified"
      />
    </div>
    <BtnBase
      size="lg"
      color="secondary"
      class="full-width text-white"
      data-cy="btn-demo-start"
      :label="$t('demo.start')"
      :disable="!payload || isSubmitting"
      :loading="isSubmitting"
      @click="onStart"
    />
  </q-card-section>
</template>
