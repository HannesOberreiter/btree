<script setup lang="ts">
import { useDialogPluginComponent } from 'quasar';
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import BtnCloseDialog from '@/components/BtnCloseDialog.vue';
import { useApiFetch } from '@/composables/useApi';
import { useNotification } from '@/composables/useNotification';
import type { FeedbackMessage } from '@/composables/useWizBee';

const props = defineProps<{
  topic: string;
  /** Exactly these messages are shown and sent. */
  messages: FeedbackMessage[];
}>();
defineEmits([...useDialogPluginComponent.emits]);
const { dialogRef, onDialogHide, onDialogOK } = useDialogPluginComponent();

const api = useApiFetch();
const notify = useNotification();
const { t } = useI18n();
const comment = ref('');
const isSending = ref(false);

async function onSend() {
  isSending.value = true;
  try {
    await api.post('/v1/wizbee/feedback/chat', {
      topic: props.topic,
      comment: comment.value,
      messages: props.messages
    });
    notify.open('positive', t('wizbeeFeedback.thanks'));
    onDialogOK();
  } catch (e: any) {
    notify.open('negative', e);
  } finally {
    isSending.value = false;
  }
}

const roleLabel = {
  user: () => t('wizbeeFeedback.you'),
  model: () => 'WizBee',
  tool: () => t('wizbeeFeedback.step')
};
</script>

<template>
  <q-dialog
    ref="dialogRef"
    :maximized="$q.screen.lt.sm"
    data-cy="wizbee-feedback-dialog"
    @hide="onDialogHide"
  >
    <q-card class="wizbee-feedback column no-wrap">
      <q-card-section class="row items-center no-wrap q-pb-none">
        <div class="text-h6">{{ $t('wizbeeFeedback.send') }}</div>
        <q-space />
        <BtnCloseDialog />
      </q-card-section>
      <q-card-section class="q-pb-none">
        {{ $t('wizbeeFeedback.hint') }}
      </q-card-section>
      <q-card-section class="col scroll">
        <div
          v-for="(message, idx) in messages"
          :key="idx"
          class="q-mb-sm wizbee-feedback__message"
          data-cy="wizbee-feedback-message"
        >
          <b>{{ roleLabel[message.role]() }}:</b> {{ message.content }}
        </div>
      </q-card-section>
      <q-card-section class="q-pt-none">
        <q-input
          v-model="comment"
          type="textarea"
          rows="2"
          outlined
          dense
          :maxlength="2000"
          :label="$t('wizbeeFeedback.comment')"
          data-cy="wizbee-feedback-comment"
        />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn v-close-popup flat no-caps :label="$t('cancel')" />
        <q-btn
          color="primary"
          no-caps
          :label="$t('wizbeeFeedback.submit')"
          :loading="isSending"
          data-cy="wizbee-feedback-send"
          @click="onSend"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.wizbee-feedback {
  width: 600px;
}

.wizbee-feedback__message {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
