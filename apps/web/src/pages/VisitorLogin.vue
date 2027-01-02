<script setup lang="ts">
import type {
  AuthOauthUrlResponse,
  PasskeyAuthenticationOptions
} from '@/api/types';
import type { User } from '@/types';
import type { AuthenticationResponseJSON } from '@simplewebauthn/browser';
import { startAuthentication } from '@simplewebauthn/browser';
import useVuelidate from '@vuelidate/core';
import { truncate } from 'lodash-es';
import { storeToRefs } from 'pinia';
import { onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import BtnBase from '@/components/BtnBase.vue';
import FormDropdownServer from '@/components/FormDropdownServer.vue';
import FormErrorMax from '@/components/FormErrorMax.vue';
import FormInputEmail from '@/components/FormInputEmail.vue';
import FormUserPassword from '@/components/FormUserPassword.vue';
import { useApiFetch } from '@/composables/useApi';
import { useBackend } from '@/composables/useBackend';
import { useNotification } from '@/composables/useNotification';
import { passkeyErrorKey } from '@/helpers/passkey';
import AuthService from '@/services/auth.service';
import { useAuthUserStore } from '@/stores/auth';

const router = useRouter();
const notification = useNotification();

const isSubmitting = ref(true);
const submitCount = ref(0);
const forceDashboardRedirect = ref(false);

const store = useAuthUserStore();
const api = useApiFetch();
const backend = useBackend();

const passkeySupported =
  typeof window !== 'undefined' &&
  typeof window.PublicKeyCredential !== 'undefined';
const passkeyOptions = ref<PasskeyAuthenticationOptions | null>(null);
const passkeyOptionsLoading = ref(false);
const passkeySubmitting = ref(false);
const PASSKEY_OPTIONS_REFRESH_MS = 4 * 60 * 1000;
let passkeyOptionsRequest = 0;
let passkeyOptionsFetchedAt = 0;
let passkeyOptionsRefreshTimer: ReturnType<typeof setTimeout> | undefined;
let passkeyUnmounted = false;

const { activate } = storeToRefs(store);
const state = reactive({
  email: activate.value ? activate.value : '',
  password: '',
  confirmPassword: ''
});

function validLastUrl(): string | undefined {
  const lastUrl = router.currentRoute.value.query.next;
  if (!lastUrl) {
    return undefined;
  }
  if (typeof lastUrl !== 'string') {
    return undefined;
  }
  if (lastUrl === '/') {
    return undefined;
  }
  if (lastUrl.includes('visitor')) {
    return undefined;
  }

  try {
    const parsed = new URL(lastUrl, window.location.origin);
    const allowedOrigins = [
      window.location.origin,
      new URL(backend.urlIgnoreProxy.value).origin
    ];

    if (!allowedOrigins.includes(parsed.origin)) {
      return undefined;
    }

    const allowedBackendOAuthPaths = [
      '/api/v1/chatgpt/oauth/authorize',
      '/api/v1/mcp/oauth/authorize'
    ];
    if (
      parsed.origin !== window.location.origin &&
      !allowedBackendOAuthPaths.includes(parsed.pathname)
    ) {
      return undefined;
    }

    if (parsed.origin === window.location.origin) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }

    return parsed.toString();
  } catch {
    return undefined;
  }
}

const truncatedLastUrl = truncate(validLastUrl(), { length: 20 });

const oauthLogin = ref(router.currentRoute.value.query.oauth);

watch(
  activate,
  () => {
    if (activate.value) {
      notification.open('positive', 'accountActivated');
    }
  },
  { immediate: true }
);

const v = useVuelidate();

async function onSubmit() {
  isSubmitting.value = true;
  const isFormCorrect = await v.value.$validate();
  if (!isFormCorrect) {
    isSubmitting.value = false;
    return;
  }
  submitCount.value++;
  const form: any = {
    email: state.email,
    password: state.password
  };
  sendForm(form);
}

function sendForm(user: User) {
  store.login(user).then(
    () => {
      notification.open('positive', '');
      redirect();
    },
    (error: unknown) => {
      isSubmitting.value = false;
      const invalidCredentials =
        typeof error === 'object' &&
        error !== null &&
        'statusCode' in error &&
        error.statusCode === 403;
      notification.open(
        'negative',
        invalidCredentials ? 'error.invalidCredentials' : error
      );
    }
  );
}

async function onLoginGoogle() {
  (api.get('/v1/auth/google') as Promise<AuthOauthUrlResponse>).then(res => {
    window.location.href = res.url;
  });
}

async function onLoginApple() {
  (api.get('/v1/auth/apple') as Promise<AuthOauthUrlResponse>).then(res => {
    window.location.href = res.url;
  });
}

function schedulePasskeyOptionsRefresh() {
  if (passkeyUnmounted) {
    return;
  }
  if (passkeyOptionsRefreshTimer) {
    clearTimeout(passkeyOptionsRefreshTimer);
  }
  passkeyOptionsRefreshTimer = setTimeout(() => {
    if (document.visibilityState === 'visible') {
      void fetchPasskeyOptions();
    }
  }, PASSKEY_OPTIONS_REFRESH_MS);
}

function refreshPasskeyOptionsIfStale() {
  if (
    document.visibilityState === 'visible' &&
    !passkeyUnmounted &&
    !passkeyOptionsLoading.value &&
    Date.now() - passkeyOptionsFetchedAt >= PASSKEY_OPTIONS_REFRESH_MS
  ) {
    void fetchPasskeyOptions();
  }
}

async function fetchPasskeyOptions() {
  if (!passkeySupported || passkeyUnmounted) {
    return;
  }
  if (passkeyOptionsRefreshTimer) {
    clearTimeout(passkeyOptionsRefreshTimer);
    passkeyOptionsRefreshTimer = undefined;
  }
  const request = ++passkeyOptionsRequest;
  passkeyOptionsLoading.value = true;
  try {
    const options = await AuthService.passkeyOptions();
    if (request === passkeyOptionsRequest) {
      passkeyOptions.value = options;
      passkeyOptionsFetchedAt = Date.now();
    }
  } catch (error) {
    if (request === passkeyOptionsRequest) {
      passkeyOptions.value = null;
      console.error(error);
    }
  } finally {
    if (request === passkeyOptionsRequest) {
      passkeyOptionsLoading.value = false;
      schedulePasskeyOptionsRefresh();
    }
  }
}

function notifyPasskeyError(error: unknown) {
  const key = passkeyErrorKey(error);
  if (key) {
    notification.open('negative', key, false);
  } else {
    notification.open('negative', error);
  }
}

async function onLoginPasskey() {
  const current = passkeyOptions.value;
  if (!current || passkeySubmitting.value) {
    return;
  }

  passkeySubmitting.value = true;
  let authenticated = false;
  try {
    // Keep the authenticator call in the click gesture for WebKit.
    const response: AuthenticationResponseJSON = await startAuthentication({
      optionsJSON: current.options
    });
    await store.passkeyLogin(current.challengeId, response);
    authenticated = true;
    notification.open('positive', '');
    await redirect();
  } catch (error) {
    notifyPasskeyError(error);
  } finally {
    passkeySubmitting.value = false;
    if (!authenticated) {
      await fetchPasskeyOptions();
    }
  }
}

watch(
  () => backend.state.value,
  () => {
    passkeyOptions.value = null;
    void fetchPasskeyOptions();
  }
);

onMounted(() => {
  passkeyUnmounted = false;
  document.addEventListener('visibilitychange', refreshPasskeyOptionsIfStale);
  void fetchPasskeyOptions();
  store
    .checkLoginStatus()
    .then(status => {
      if (status) {
        redirect();
      } else {
        isSubmitting.value = false;
      }
    })
    .catch(err => {
      console.error(err);
      isSubmitting.value = false;
    });
});

onUnmounted(() => {
  passkeyUnmounted = true;
  isSubmitting.value = false;
  passkeyOptionsRequest++;
  document.removeEventListener(
    'visibilitychange',
    refreshPasskeyOptionsIfStale
  );
  if (passkeyOptionsRefreshTimer) {
    clearTimeout(passkeyOptionsRefreshTimer);
  }
});

async function redirect() {
  const lastUrl = validLastUrl();
  if (lastUrl && !forceDashboardRedirect.value) {
    if (lastUrl.startsWith('http://') || lastUrl.startsWith('https://')) {
      window.location.href = lastUrl;
      return;
    }
    await router.push(lastUrl);
    return;
  }
  await router.push({ name: 'calendar' });
}
</script>

<template>
  <q-card-section>
    <div class="text-h6 text-center">
      {{ $t('login') }}
    </div>
    <FormErrorMax v-if="submitCount >= 15" />
    <q-form v-else class="q-gutter-md" @submit.stop="onSubmit">
      <template v-if="!oauthLogin">
        <div data-cy="input-login-email">
          <FormInputEmail v-model="state.email" />
        </div>
        <div data-cy="input-login-password">
          <FormUserPassword v-model:model-password="state.password" />
        </div>
      </template>
      <FormDropdownServer />
      <q-card-actions class="">
        <BtnBase
          v-if="validLastUrl()"
          type="submit"
          size="md"
          color="orange-6"
          class="full-width text-white q-mb-xs"
          :label="`${$t('lastVisit')}: ${truncatedLastUrl}`"
          data-cy="btn-login-last-visit"
          :disable="isSubmitting"
          :loading="isSubmitting"
        />
        <BtnBase
          v-if="!oauthLogin"
          type="submit"
          size="lg"
          color="secondary"
          class="full-width text-white"
          :label="$t('login')"
          data-cy="btn-login-submit"
          :disable="isSubmitting"
          :loading="isSubmitting"
          @click="forceDashboardRedirect = true"
        />
        <q-btn
          v-if="passkeySupported && !oauthLogin"
          type="button"
          class="full-width q-mt-xs"
          color="primary"
          :label="$t('profile.passkeyLogin')"
          icon="fas fa-key"
          no-caps
          outline
          data-cy="btn-login-passkey"
          :disable="
            passkeyOptionsLoading || passkeySubmitting || !passkeyOptions
          "
          :loading="passkeySubmitting"
          @click="onLoginPasskey"
        />
        <div class="q-mt-md full-width">
          <q-btn
            class="full-width"
            color="primary"
            label="Sign in with Apple"
            icon="fab fa-apple"
            no-caps
            outline
            @click="onLoginApple()"
          />
          <q-btn
            class="full-width q-mt-xs"
            color="primary"
            label="Sign in with Google"
            icon="fab fa-google"
            no-caps
            outline
            @click="onLoginGoogle()"
          />
          <q-btn
            class="full-width q-mt-md"
            color="orange-6"
            :label="$t('demo.link')"
            icon="fas fa-eye"
            no-caps
            flat
            data-cy="btn-login-demo"
            :to="{ name: 'demo' }"
          />
        </div>
      </q-card-actions>
    </q-form>
  </q-card-section>
</template>
