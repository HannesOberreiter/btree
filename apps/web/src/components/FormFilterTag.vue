<script setup lang="ts">
import type { PropType } from 'vue';
import type { TagEntityType, TagResponse } from '@/api/types';
import { computed } from 'vue';
import { useTagsQuery } from '@/composables/useQuery';
import { tagChipStyle } from '@/helpers/tag';

/**
 * Tag filter of a table. The filter store keeps the tag id; a new choice
 * is the tag row, which the store turns into its id.
 */
const props = defineProps({
  modelValue: {
    type: [Number, Object] as PropType<number | TagResponse | null>,
    default: null
  },
  type: {
    type: String as PropType<TagEntityType>,
    required: true
  }
});
const emit = defineEmits(['update:modelValue']);

const { data, isLoading } = useTagsQuery({ type: props.type, modus: null });
const options = computed(() => data.value ?? []);

const selected = computed({
  get: () => {
    const id =
      typeof props.modelValue === 'number'
        ? props.modelValue
        : props.modelValue?.id;
    return options.value.find(tag => tag.id === id) ?? null;
  },
  set: value => emit('update:modelValue', value)
});
</script>

<template>
  <q-select
    v-model="selected"
    :options="options"
    option-value="id"
    option-label="name"
    :label="$t('tag')"
    :loading="isLoading"
    clearable
    filled
    bottom-slots
    class="q-pb-sm"
    data-cy="filter-tag"
  >
    <template #before>
      <q-icon name="fas fa-tags" />
    </template>
    <template #option="scope">
      <q-item v-bind="scope.itemProps">
        <q-item-section>
          <q-item-label>
            <q-chip dense square :style="tagChipStyle(scope.opt.color)">
              {{ scope.opt.name }}
            </q-chip>
          </q-item-label>
        </q-item-section>
      </q-item>
    </template>
  </q-select>
</template>
