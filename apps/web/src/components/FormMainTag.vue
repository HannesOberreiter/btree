<script setup lang="ts">
import type { TagEntityType, TagResponse } from '@/api/types';
import type { FormTag } from '@/types';
import useVuelidate from '@vuelidate/core';
import { flatten, map } from 'lodash-es';
import { computed, ref, unref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useApiFetch } from '@/composables/useApi';
import { useNotification } from '@/composables/useNotification';
import { validationErrors } from '@/helpers';
import { requiredField } from '@/helpers/i18n-validators';
import { TAG_ENTITY_TYPES, tagChipStyle } from '@/helpers/tag';
import FormButtons from '@/components/FormButtons.vue';
import FormDropdownEdit from '@/components/FormDropdownEdit.vue';
import FormInputCheckbox from '@/components/FormInputCheckbox.vue';
import FormInputText from '@/components/FormInputText.vue';

const props = defineProps({
  ids: {
    type: Array,
    default: null
  }
});
const emit = defineEmits<{
  (e: 'success', value: boolean): void;
}>();

const { t } = useI18n();
const notification = useNotification();
const api = useApiFetch();
const values = ref<TagResponse[]>([]);
const reset = ref(0);

const ids = ref(props.ids);
const isEdit = computed(() => (ids.value ?? []).length > 0);

const editOptions = ref([]) as any;
const editOptionsCopy = ref([]) as any;

function stateDefault(): FormTag {
  return {
    name: '',
    // A multi-edit keeps the colour and the types unless the user sets them.
    color: isEdit.value ? null : '',
    types: isEdit.value ? null : [...TAG_ENTITY_TYPES],
    modus: true
  };
}
const state = ref<FormTag>(stateDefault());

const typeOptions = TAG_ENTITY_TYPES.map(value => ({
  value,
  label: t(value, 2)
}));

// Different colours or types of the edited tags.
const multipleColors = computed(
  () => new Set(values.value.map(tag => tag.color ?? '')).size > 1
);
const multipleTypes = computed(
  () =>
    new Set(values.value.map(tag => [...tag.types].sort().join(','))).size > 1
);

// null: the edited tags have different types, which the update keeps.
const rules = computed(() => ({
  types:
    state.value.types === null
      ? {}
      : { required: requiredField(t('appliesTo')) }
}));
const v = useVuelidate(rules, state);

if (isEdit.value) {
  getEdit(unref(ids.value));
}

function setEditValues() {
  const [first] = values.value;
  if (!first) {
    return;
  }
  state.value.color = multipleColors.value ? null : (first.color ?? '');
  state.value.types = multipleTypes.value ? null : [...first.types];
}

async function getEdit(id: unknown[] | null) {
  return await api.post('/v1/tag/batchGet', { ids: id }).then(
    (response: TagResponse[]) => {
      const editIds = map(response, row => [
        { value: row.id, label: `ID: ${row.id} / (${row.name})` }
      ]);
      editOptions.value = flatten(editIds);
      editOptionsCopy.value = flatten(editIds);
      values.value = response;
      setEditValues();
    },
    error => {
      notification.open('negative', error);
    }
  );
}

function onReset() {
  if (isEdit.value) {
    setEditValues();
  } else {
    state.value = stateDefault();
  }
  notification.open('positive', 'successReset');
  reset.value++;
}

// A type that an edited tag loses also removes the tag from these records.
const removedTypes = computed<TagEntityType[]>(() => {
  const types = state.value.types;
  if (!isEdit.value || !types) {
    return [];
  }
  const before = new Set(values.value.flatMap(tag => tag.types));
  return [...before].filter(type => !types.includes(type));
});

function onColor(value: string | null) {
  state.value.color = value || '';
}
</script>

<template>
  <q-form class="full-width" data-cy="form-tag" @submit.prevent.stop="">
    <FormDropdownEdit
      v-if="isEdit"
      v-model="editOptions"
      :options="editOptionsCopy"
      off-label="name"
    />
    <FormInputText
      v-model="state.name"
      label="name"
      name="tag"
      icon="fas fa-tag"
      :values="values"
      :reset="reset"
      :required="!isEdit"
      :max-valid="45"
    />
    <q-input
      :model-value="state.color ?? ''"
      :label="
        state.color === null
          ? `${$t('colour')} - ${$t('multipleValues')}`
          : $t('colour')
      "
      filled
      clearable
      class="q-pb-md"
      data-cy="input-tag-color"
      @update:model-value="value => onColor(value as string | null)"
    >
      <template #before>
        <q-icon name="fas fa-palette" />
      </template>
      <template #append>
        <q-icon
          name="fas fa-eye-dropper"
          class="cursor-pointer"
          data-cy="btn-tag-color"
        >
          <q-popup-proxy cover transition-show="scale" transition-hide="scale">
            <q-color
              :model-value="state.color ?? ''"
              format-model="hex"
              no-header-tabs
              default-view="palette"
              @update:model-value="value => onColor(value)"
            />
          </q-popup-proxy>
        </q-icon>
      </template>
    </q-input>
    <q-select
      v-model="state.types"
      :options="typeOptions"
      emit-value
      map-options
      multiple
      use-chips
      filled
      :label="
        state.types === null
          ? `${$t('appliesTo')} - ${$t('multipleValues')}`
          : $t('appliesTo')
      "
      :error="v.types.$error"
      :error-message="validationErrors(v.types)"
      :no-error-icon="true"
      class="q-pb-md"
      data-cy="input-tag-types"
    >
      <template #before>
        <q-icon name="fas fa-layer-group" />
      </template>
    </q-select>
    <q-banner
      v-if="removedTypes.length > 0"
      dense
      class="bg-warning q-mb-md"
      data-cy="tag-types-removed"
    >
      {{
        $t('tagTypesRemoved', {
          types: removedTypes.map(type => $t(type, 2)).join(', ')
        })
      }}
    </q-banner>
    <div v-if="state.name || values.length === 1" class="q-pb-md">
      <q-chip dense square :style="tagChipStyle(state.color)">
        {{ state.name || values[0]?.name }}
      </q-chip>
    </div>
    <FormInputCheckbox
      v-model="state.modus"
      label="active"
      table-id="modus"
      :values="values"
      :reset="reset"
      status-active="yes"
      status-inactive="no"
    />
  </q-form>
  <FormButtons
    class="q-pt-md"
    :state="state"
    :is-edit="isEdit"
    :edit-ids="editOptions"
    :v="v"
    form="tag"
    @reset="onReset"
    @change="emit('success', true)"
  />
</template>
