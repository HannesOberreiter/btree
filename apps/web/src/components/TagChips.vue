<script setup lang="ts">
import type { PropType } from 'vue';
import type { TagSummary } from '@/api/types';
import { tagChipStyle } from '@/helpers/tag';

defineProps({
  tags: {
    type: Array as PropType<TagSummary[] | null | undefined>,
    default: () => []
  }
});
</script>

<template>
  <div class="row" data-cy="tag-chips">
    <q-chip
      v-for="tag in tags ?? []"
      :key="tag.id"
      dense
      square
      class="q-ml-none q-mr-xs"
      :style="tagChipStyle(tag.color)"
      :data-cy="`tag-chip-${tag.id}`"
    >
      {{ tag.name }}
    </q-chip>
  </div>
</template>
