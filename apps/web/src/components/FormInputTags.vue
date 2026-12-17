<script setup lang="ts">
import type { PropType } from 'vue';
import type { TagEntityType, TagSummary } from '@/api/types';
import { useVModels } from '@vueuse/core';
import { computed, ref, toRefs, watch } from 'vue';
import { useTagsQuery } from '@/composables/useQuery';
import { tagChipStyle } from '@/helpers/tag';
import { useFieldsettingStore } from '@/stores/fieldsetting';
import BtnMultipleValues from '@/components/BtnMultipleValues.vue';

/**
 * Tags of a record. The model is the list of tag ids, or null when the
 * edited records have different tags and the user did not change them.
 * The form cleanup leaves out null, so the update keeps the tags.
 *
 * The field setting general.tags only hides the field. It still loads the
 * tags of the edited records, so an update sends them back unchanged.
 */
const props = defineProps({
  modelValue: {
    type: Array as PropType<number[] | null>,
    default: () => []
  },
  type: {
    type: String as PropType<TagEntityType>,
    required: true
  },
  values: {
    type: [Array, Object],
    default: null
  },
  reset: {
    type: Number,
    default: 0
  }
});
const emit = defineEmits(['update:modelValue']);
const { modelValue } = useVModels(props, emit);
const { values, reset } = toRefs(props);
const fields = useFieldsettingStore();

const { data, isLoading } = useTagsQuery({ type: props.type, modus: null });

type TaggedRow = { tags?: TagSummary[] | null };

function rowTagIds(row: TaggedRow) {
  return (row.tags ?? []).map(tag => tag.id).sort((a, b) => a - b);
}

const rows = computed<TaggedRow[]>(() =>
  Array.isArray(values.value) ? values.value : []
);
const multipleValues = computed(
  () => new Set(rows.value.map(row => rowTagIds(row).join(','))).size > 1
);
const disable = ref(false);

// Active tags, and the inactive tags that the record has already.
const options = computed(() =>
  (data.value ?? []).filter(
    tag => tag.modus || (modelValue.value ?? []).includes(tag.id)
  )
);

function setValues() {
  disable.value = multipleValues.value;
  if (disable.value) {
    modelValue.value = null;
  } else {
    const [first] = rows.value;
    modelValue.value = first ? rowTagIds(first) : [];
  }
}

function onMultipleValues() {
  disable.value = !disable.value;
  modelValue.value = disable.value ? null : [];
}

watch(values, setValues);
watch(reset, setValues);
</script>

<template>
  <q-select
    v-show="fields.settings.general.tags"
    v-model="modelValue"
    :options="options"
    option-value="id"
    option-label="name"
    emit-value
    map-options
    multiple
    :label="
      disable ? `${$t('tag', 2)} - ${$t('multipleValues')}` : $t('tag', 2)
    "
    :loading="isLoading"
    :disable="disable"
    name="tags"
    filled
    class="q-pb-sm"
    data-cy="input-tags"
  >
    <template #before>
      <BtnMultipleValues
        v-if="multipleValues"
        :disable="disable"
        @click="onMultipleValues"
      />
      <q-icon v-else name="fas fa-tags" />
    </template>
    <template #selected-item="scope">
      <q-chip
        removable
        dense
        square
        :tabindex="scope.tabindex"
        :style="tagChipStyle(scope.opt.color)"
        class="q-ml-none q-mr-xs"
        @remove="scope.removeAtIndex(scope.index)"
      >
        {{ scope.opt.name }}
      </q-chip>
    </template>
    <template #option="scope">
      <q-item v-bind="scope.itemProps" :data-cy="`tag-option-${scope.opt.id}`">
        <q-item-section>
          <q-item-label>
            <q-chip dense square :style="tagChipStyle(scope.opt.color)">
              {{ scope.opt.name }}
            </q-chip>
          </q-item-label>
        </q-item-section>
      </q-item>
    </template>
    <template #no-option>
      <q-item>
        <q-item-section class="text-grey">
          {{ $t('tagNoOption') }}
        </q-item-section>
      </q-item>
    </template>
  </q-select>
</template>
