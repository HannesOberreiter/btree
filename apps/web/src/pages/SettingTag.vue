<script setup lang="ts">
import type { QTableProps } from 'quasar';
import type { TagResponse } from '@/api/types';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import TableButtons from '@/components/TableButtons.vue';
import TableColStatus from '@/components/TableColStatus.vue';
import TableFilter from '@/components/TableFilter.vue';
import TagChips from '@/components/TagChips.vue';
import { useDateFormat } from '@/composables/useDate';
import { useTagsQuery } from '@/composables/useQuery';
import { tableCheckSelected, tableMeta } from '@/helpers';

const { t } = useI18n();
const useDate = useDateFormat();
const selected = ref<TagResponse[]>([]);
const filter = ref('');
const visibleColumns = ref(['name', 'types', 'modus']);
const modus = ref<boolean | null>(null);
const deleted = ref(false);
const pagination = ref({
  sortBy: 'name',
  descending: false,
  page: 1,
  rowsPerPage: 50
});

const columns = [
  {
    name: 'id',
    label: t('id'),
    align: 'right',
    field: (row: TagResponse) => row.id,
    sortable: true
  },
  {
    name: 'name',
    required: true,
    label: t('tag'),
    align: 'left',
    field: (row: TagResponse) => row.name,
    sortable: true
  },
  {
    name: 'types',
    label: t('appliesTo'),
    align: 'left',
    field: (row: TagResponse) => row.types.map(type => t(type, 2)).join(', '),
    sortable: false
  },
  {
    name: 'modus',
    label: t('active'),
    align: 'center',
    field: (row: TagResponse) => row.modus,
    sortable: true
  },
  {
    name: 'created_at',
    label: t('created'),
    align: 'center',
    field: (row: TagResponse) => row.created_at,
    format: (val: string) =>
      tableMeta(val, null, useDate.formats.value['date-time']),
    sortable: true
  },
  {
    name: 'updated_at',
    label: t('updated'),
    align: 'center',
    field: (row: TagResponse) => row.updated_at,
    format: (val: string) =>
      tableMeta(val, null, useDate.formats.value['date-time']),
    sortable: true
  }
] as QTableProps['columns'];

const { isLoading, data, refetch } = useTagsQuery({ modus });
const rows = computed(() => data.value ?? []);

watch(rows, cur => {
  selected.value = tableCheckSelected(selected.value, cur);
});
</script>

<template>
  <div class="row q-pa-sm justify-center">
    <div class="col-12">
      <q-table
        v-model:pagination="pagination"
        v-model:selected="selected"
        :rows="rows"
        :columns="columns"
        :visible-columns="visibleColumns"
        :filter="filter"
        :loading="isLoading"
        :dense="true"
        :rows-per-page-options="[50, 100, 500]"
        separator="vertical"
        row-key="id"
        selection="multiple"
        binary-state-sort
        flat
        bordered
        data-cy="table-tag"
      >
        <template #top-left>
          <TableButtons
            v-model:deleted="deleted"
            v-model:modus="modus"
            :selected="selected"
            table="tag"
            @change="refetch"
          />
        </template>
        <template #top-right>
          <TableFilter
            v-model:model-filter="filter"
            v-model:model-visible="visibleColumns"
            :columns="columns"
          />
        </template>
        <template #body-cell-name="props">
          <q-td :props="props">
            <TagChips :tags="[props.row]" />
          </q-td>
        </template>
        <template #body-cell-modus="props">
          <TableColStatus
            :id="props.row.id"
            :value="props.value"
            table="tag"
            @change="refetch"
          />
        </template>
      </q-table>
    </div>
  </div>
</template>
