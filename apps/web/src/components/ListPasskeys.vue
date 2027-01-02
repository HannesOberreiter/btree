<script setup lang="ts">
import type { RegistrationResponseJSON } from '@simplewebauthn/browser';
import { startRegistration } from '@simplewebauthn/browser';
import { useQuasar } from 'quasar';
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import BtnBase from '@/components/BtnBase.vue';
import GlobalLoading from '@/components/GlobalLoading.vue';
import { useApiFetch } from '@/composables/useApi';
import { useDateFormat } from '@/composables/useDate';
import { useNotification } from '@/composables/useNotification';
import { passkeyErrorKey } from '@/helpers/passkey';
import type { PasskeyRegistrationOptions, PasskeyResponse } from '@/api/types';

const api = useApiFetch();
const $q = useQuasar();
const { t } = useI18n();
const notification = useNotification();
const useDate = useDateFormat();

const items = ref<PasskeyResponse[]>([]);
const loading = ref(true);
const name = ref('');
const registrationOptions = ref<PasskeyRegistrationOptions | null>(null);
const optionsLoading = ref(false);
const adding = ref(false);
const loginRequired = ref(false);
const supported =
  typeof window !== 'undefined' &&
  typeof window.PublicKeyCredential !== 'undefined';

function notifyError(error: unknown) {
  const key = passkeyErrorKey(error, 'registration');
  if (key) {
    if (key === 'profile.passkeyLoginRequired') {
      loginRequired.value = true;
    }
    notification.open('negative', t(key), true);
    return;
  }
  notification.open('negative', error);
}

async function fetchPasskeys() {
  loading.value = true;
  try {
    items.value = await api.get('/v1/user/passkeys');
  } catch (error) {
    notifyError(error);
  } finally {
    loading.value = false;
  }
}

async function prefetchRegistrationOptions() {
  if (!supported || loginRequired.value) {
    return;
  }
  optionsLoading.value = true;
  try {
    registrationOptions.value = (await api.post(
      '/v1/user/passkeys/options',
      {}
    )) as PasskeyRegistrationOptions;
  } catch (error) {
    registrationOptions.value = null;
    notifyError(error);
  } finally {
    optionsLoading.value = false;
  }
}

async function addPasskey() {
  const options = registrationOptions.value;
  if (!supported || !options || adding.value) {
    return;
  }

  const { loginExpiresAt, ...optionsJSON } = options;
  const expiresAt = Date.parse(loginExpiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    registrationOptions.value = null;
    loginRequired.value = true;
    notification.open('negative', t('profile.passkeyLoginRequired'), true);
    return;
  }

  adding.value = true;
  try {
    // Call WebAuthn before the first await so the user gesture is preserved.
    const response: RegistrationResponseJSON = await startRegistration({
      optionsJSON
    });
    await api.post('/v1/user/passkeys', {
      response,
      name: name.value.trim() || undefined
    });
    name.value = '';
    notification.open('positive', t('profile.passkeyAdded'), true);
    await fetchPasskeys();
  } catch (error) {
    notifyError(error);
  } finally {
    adding.value = false;
    if (!loginRequired.value) {
      await prefetchRegistrationOptions();
    }
  }
}

function confirmDelete(item: PasskeyResponse) {
  $q.dialog({
    title: t('delete'),
    message: t('profile.passkeyDeleteConfirm', { name: item.name }),
    ok: {
      label: t('delete'),
      color: 'negative',
      class: 'btn-confirm',
      'data-cy': 'btn-confirm-delete-passkey'
    },
    cancel: {
      label: t('cancel'),
      flat: true
    },
    focus: 'cancel',
    persistent: true
  }).onOk(async () => {
    try {
      await api.remove(`/v1/user/passkeys/${item.id}`);
      notification.open('positive', t('profile.passkeyDeleted'), true);
      await fetchPasskeys();
      await prefetchRegistrationOptions();
    } catch (error) {
      notifyError(error);
    }
  });
}

onMounted(() => {
  void fetchPasskeys();
  void prefetchRegistrationOptions();
});
</script>

<template>
  <q-banner
    v-if="loginRequired"
    class="bg-warning text-white q-mb-md"
    rounded
    data-cy="passkey-login-required"
  >
    {{ $t('profile.passkeyLoginRequired') }}
  </q-banner>
  <q-banner
    v-else-if="!supported"
    class="bg-warning text-white q-mb-md"
    rounded
  >
    {{ $t('profile.passkeyNotSupported') }}
  </q-banner>

  <GlobalLoading v-if="loading" />
  <q-list v-else-if="items.length > 0" separator>
    <q-item v-for="item in items" :key="item.id">
      <q-item-section>
        <q-item-label class="text-body2">{{ item.name }}</q-item-label>
        <q-item-label caption>
          <template v-if="item.created_at">
            {{ $t('created') }}:
            {{ useDate.displayFormat(item.created_at, 'date-time') }}
          </template>
          <template v-if="item.last_used_at">
            <br />
            {{ $t('lastVisit') }}:
            {{ useDate.displayFormat(item.last_used_at, 'date-time') }}
          </template>
        </q-item-label>
      </q-item-section>
      <q-item-section side>
        <BtnBase
          color="negative"
          icon="fas fa-trash"
          size="sm"
          data-cy="btn-delete-passkey"
          :aria-label="`${$t('delete')} ${item.name}`"
          :label="$t('delete')"
          @click="confirmDelete(item)"
        />
      </q-item-section>
    </q-item>
  </q-list>
  <div v-else class="text-grey-7 text-center q-pa-md" data-cy="no-passkeys">
    {{ $t('profile.passkeyEmpty') }}
  </div>

  <div v-if="supported" class="q-mt-lg">
    <q-input
      v-model="name"
      :label="$t('profile.passkeyName')"
      :hint="$t('profile.passkeyNameHint')"
      maxlength="64"
      counter
      dense
      data-cy="input-passkey-name"
      :disable="adding"
    />
    <BtnBase
      class="full-width q-mt-md"
      color="primary"
      icon="fas fa-plus"
      data-cy="btn-add-passkey"
      :label="$t('profile.passkeyAdd')"
      :loading="adding"
      :disable="adding || optionsLoading || !registrationOptions"
      @click="addPasskey"
    />
  </div>
</template>
