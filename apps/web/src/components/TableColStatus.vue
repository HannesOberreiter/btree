<script setup lang="ts">
import dayjs from 'dayjs';
import { useApiFetch } from '@/composables/useApi';
import { useNotification } from '@/composables/useNotification';
import { clearCache } from '@/composables/useQuery';
import { useAuthUserStore } from '@/stores/auth';

const props = defineProps({
  id: {
    type: Number,
    required: true
  },
  value: {
    type: Boolean,
    required: true
  },
  table: {
    type: String,
    required: true
  },
  tableOption: {
    type: String,
    default: ''
  },
  type: {
    type: String,
    default: 'status'
  }
});
const emit = defineEmits(['change']);
const notification = useNotification();
const api = useApiFetch();
const storeUser = useAuthUserStore();
async function changeStatus() {
  // Read-only members see the status, but cannot change it.
  if (storeUser.isReadOnly) {
    return;
  }
  const data = JSON.stringify({
    status: !props.value,
    ids: [props.id],
    // The local day, the server day can be the day before after midnight.
    ...(props.table === 'queen'
      ? { modus_date: dayjs().format('YYYY-MM-DD') }
      : {})
  });
  const url =
    props.table === 'option'
      ? `/v1/${props.table}/${props.tableOption}/${props.type}`
      : `/v1/${props.table}/${props.type}`;
  await api.patch(url, data).then(
    (_response: any) => {
      notification.open('positive', '');
      // A queen status change also ends or opens her placement.
      if (props.table === 'queen') {
        clearCache('queen');
      }
      // Forms list only the active tags.
      if (props.table === 'tag') {
        clearCache('tag');
      }
      emit('change', true);
    },
    error => {
      notification.open('negative', error);
    }
  );
}
</script>

<template>
  <q-td class="text-center">
    <q-icon
      :name="value ? 'fas fa-circle-check' : 'fas fa-circle-xmark'"
      :style="{ cursor: storeUser.isReadOnly ? 'default' : 'pointer' }"
      :color="value ? 'positive' : 'negative'"
      size="sm"
      class="print-hide"
      @click="changeStatus"
    />
    <span class="print-only">
      <span v-if="value"> ✔ </span>
      <span v-else> ✘ </span>
    </span>
  </q-td>
</template>
