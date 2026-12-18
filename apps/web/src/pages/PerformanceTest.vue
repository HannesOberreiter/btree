<script setup lang="ts">
import type { QTableProps } from 'quasar';
import type { BreedingExportResponse, BreedingExportRow } from '@/api/types';
import { storeToRefs } from 'pinia';
import { exportFile } from 'quasar';
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useApiFetch } from '@/composables/useApi';
import { useNotification } from '@/composables/useNotification';
import {
  BEEBREED_COLUMNS,
  BEEBREED_URL,
  BREEDING_RATING_MAX,
  beebreedCsv,
  beebreedPartialColumns,
  beebreedTestYearNumber,
  checkBreedingCode,
  isBeebreedLaterTestYear
} from '@/helpers/breeding';
import { useAuthUserStore } from '@/stores/auth';
import { useRefreshStore } from '@/stores/refresh';

const api = useApiFetch();
const notification = useNotification();
const { t } = useI18n();
const storeUser = useAuthUserStore();
const storeRefresh = useRefreshStore();
const { company } = storeToRefs(storeUser);

const currentYear = new Date().getFullYear();
const year = ref(currentYear);
const years = Array.from({ length: 11 }, (_, index) => currentYear - index);
// Birth year filter, relative to the test year: 1 is the first test year
// (born in the year before), 2 the second, 0 all queens born before the
// test year. The server filters, so a large company does not load all its
// queens.
const testYearNumber = ref(1);
const birthYearOptions = computed(() => [
  ...[1, 2].map(number => ({
    value: number,
    label: t('breeding.export.birthYearOption', {
      year: year.value - number,
      number
    })
  })),
  { value: 0, label: t('breeding.export.birthYearAll') }
]);
const pagination = ref({ rowsPerPage: 50 });

const rows = ref<BreedingExportRow[]>([]);
const selected = ref<BreedingExportRow[]>([]);
const isLoading = ref(false);
const filter = ref('');

const isActive = computed(() => company.value.breeding_system === 'beebreed');

function hasData(row: BreedingExportRow) {
  return (
    Object.values(row.ratings).some(value => value !== null) ||
    row.harvest.total !== null
  );
}

function codeProblem(row: BreedingExportRow) {
  const system = company.value.breeding_system;
  return system ? checkBreedingCode(system, row.name ?? '', row.date) : null;
}

// Warnings of a row: a short label for the table and the full text for the
// tooltip.
function warnings(row: BreedingExportRow) {
  const list: { key: string; values?: Record<string, unknown> }[] = [];
  const code = codeProblem(row);
  if (code === 'format') {
    list.push({ key: 'format' });
  } else if (code === 'year') {
    list.push({ key: 'year' });
  }
  if (isBeebreedLaterTestYear(row, year.value)) {
    list.push({
      key: 'laterYear',
      values: { number: beebreedTestYearNumber(row.date, year.value) }
    });
  }
  if (Object.values(row.ratings).every(value => value === null)) {
    list.push({ key: 'noRatings' });
  }
  if (row.above_max) {
    list.push({ key: 'aboveMax', values: { max: BREEDING_RATING_MAX } });
  }
  if (!row.full_year) {
    list.push({ key: 'notFullYear', values: { days: row.days } });
  }
  if (row.harvest.unmapped !== null) {
    list.push({ key: 'unmapped', values: { amount: row.harvest.unmapped } });
  }
  return list.map(({ key, values = {} }) => ({
    key,
    label: t(`breeding.export.warningShort.${key}`, values),
    text: t(`breeding.export.warning.${key}`, values)
  }));
}

// A year change starts a new request. A response of an older request is
// ignored, so the table always shows the selected year.
let request = 0;

async function load() {
  if (!isActive.value) {
    return;
  }
  const current = ++request;
  isLoading.value = true;
  try {
    const response = (await api.get('/v1/breeding/export', {
      year: year.value,
      ...(testYearNumber.value > 0
        ? { birth_year: year.value - testYearNumber.value }
        : {})
    })) as BreedingExportResponse;
    if (current !== request) {
      return;
    }
    rows.value = response.results;
    // Rows of the first test year with a valid code and with data are
    // selected. The user can add the others.
    selected.value = response.results.filter(
      row =>
        codeProblem(row) === null &&
        hasData(row) &&
        !isBeebreedLaterTestYear(row, year.value)
    );
  } catch (error) {
    if (current === request) {
      notification.open('negative', error);
    }
  } finally {
    if (current === request) {
      isLoading.value = false;
    }
  }
}

// The breeding mode can change in another session. Load the current value.
onMounted(() => storeRefresh.refresh().finally(load));
watch([year, testYearNumber], load);

const columnLabels = computed<Record<string, string>>(() => ({
  GESAMT: `${t('total')} (GESAMT)`,
  TEIL1: t('breeding.section.early'),
  TEIL2: t('breeding.section.summer'),
  TEIL3: t('breeding.section.late'),
  VORRAT: t('breeding.section.stock'),
  SANFT: `${t('rating.temper')} (SANFT)`,
  WABEN: `${t('rating.calm_comb')} (WABEN)`,
  SCHWARM: `${t('rating.swarm')} (SCHWARM)`,
  ENTWICK: `${t('rating.spring_development')} (ENTWICK)`,
  VOLKSS: `${t('rating.colony_strength')} (VOLKSS)`
}));

const columns = computed<QTableProps['columns']>(() => [
  {
    name: 'name',
    label: t('queen'),
    align: 'left',
    field: (row: BreedingExportRow) => row.name,
    sortable: true
  },
  {
    name: 'hives',
    label: t('hive', 2),
    align: 'left',
    field: (row: BreedingExportRow) =>
      row.placements
        .map(placement =>
          placement.apiary_name
            ? `${placement.hive_name} (${placement.apiary_name})`
            : placement.hive_name
        )
        .join(', ')
  },
  {
    name: 'checkups',
    label: t('checkup', 2),
    align: 'right',
    field: (row: BreedingExportRow) => row.checkups,
    sortable: true
  },
  ...BEEBREED_COLUMNS.map(({ column, value }) => ({
    name: column,
    label: columnLabels.value[column] ?? column,
    align: 'right' as const,
    field: (row: BreedingExportRow) => value(row),
    sortable: true
  }))
]);

const partial = computed(() =>
  beebreedPartialColumns(selected.value).map(({ column, queens }) => ({
    column: columnLabels.value[column] ?? column,
    queens: queens.join(', ')
  }))
);

function onDownload() {
  const exported = exportFile(
    `beebreed_${year.value}.csv`,
    beebreedCsv(selected.value, year.value),
    'text/csv;charset=utf-8'
  );
  if (!exported) {
    notification.open('warning', t('breeding.export.failed'), true);
  }
}
</script>

<template>
  <q-card data-cy="page-performance-test" flat>
    <div class="row justify-center q-pa-sm">
      <div class="col-12">
        <div class="text-body2 q-pb-sm text-center">
          {{ $t('breeding.performanceTest') }}
        </div>
        <q-card-section
          v-if="!isActive"
          class="q-pa-xs"
          data-cy="performance-test-mode-off"
        >
          <p>{{ $t('breeding.export.modeOff') }}</p>
          <router-link
            class="link"
            :to="{ name: 'setting-breeding' }"
            data-cy="performance-test-setting-link"
          >
            {{ $t('breeding.name') }}
          </router-link>
        </q-card-section>
        <template v-else>
          <q-card-section class="q-pa-xs">
            <p>{{ $t('breeding.export.description') }}</p>
            <q-banner dense class="bg-info text-dark rounded-borders q-mb-sm">
              <div>{{ $t('breeding.export.queenMustExist') }}</div>
              <div>{{ $t('breeding.export.stockNote') }}</div>
            </q-banner>
            <div class="row items-center q-gutter-sm">
              <div data-cy="performance-test-year">
                <q-select
                  v-model="year"
                  :options="years"
                  :label="$t('breeding.export.testYear')"
                  outlined
                  dense
                  style="min-width: 140px"
                />
              </div>
              <div data-cy="performance-test-birth-year">
                <q-select
                  v-model="testYearNumber"
                  :options="birthYearOptions"
                  :label="$t('breeding.export.birthYear')"
                  emit-value
                  map-options
                  outlined
                  dense
                  style="min-width: 200px"
                />
              </div>
              <q-input
                v-model="filter"
                outlined
                dense
                clearable
                debounce="300"
                :label="$t('search')"
                style="min-width: 200px"
                data-cy="performance-test-search"
              >
                <template #prepend>
                  <q-icon name="fas fa-search" size="xs" />
                </template>
              </q-input>
              <router-link
                class="link"
                :to="{ name: 'setting-breeding' }"
                data-cy="performance-test-setting-link"
              >
                {{ $t('breeding.name') }}
              </router-link>
            </div>
          </q-card-section>
          <q-card-section class="q-pa-xs">
            <q-table
              v-model:selected="selected"
              :rows="rows"
              :columns="columns"
              :filter="filter"
              :loading="isLoading"
              :no-data-label="$t('breeding.export.empty', { year })"
              v-model:pagination="pagination"
              :rows-per-page-options="[50, 100, 0]"
              row-key="queen_id"
              selection="multiple"
              flat
              dense
              data-cy="performance-test-table"
            >
              <template #body-cell-name="props">
                <q-td :props="props">
                  <div>{{ props.row.name }}</div>
                  <div class="row q-gutter-xs">
                    <q-chip
                      v-for="warning in warnings(props.row)"
                      :key="warning.key"
                      dense
                      square
                      size="sm"
                      color="warning"
                      text-color="dark"
                      class="q-ml-none"
                      data-cy="performance-test-warning"
                    >
                      {{ warning.label }}
                      <q-tooltip max-width="320px">
                        {{ warning.text }}
                      </q-tooltip>
                    </q-chip>
                  </div>
                </q-td>
              </template>
            </q-table>
          </q-card-section>
          <q-card-section class="q-pa-xs">
            <q-banner
              v-for="item in partial"
              :key="item.column"
              dense
              class="bg-warning text-dark rounded-borders q-mb-sm"
              data-cy="performance-test-partial"
            >
              {{
                $t('breeding.export.partial', {
                  column: item.column,
                  queens: item.queens
                })
              }}
            </q-banner>
            <div class="row items-center q-gutter-sm">
              <q-btn
                color="primary"
                icon="fas fa-download"
                :label="$t('breeding.export.download')"
                :disable="selected.length === 0 || isLoading"
                data-cy="performance-test-download"
                @click="onDownload"
              />
              <a
                class="link"
                :href="BEEBREED_URL"
                target="_blank"
                rel="noopener noreferrer"
                data-cy="performance-test-beebreed-link"
              >
                {{ $t('breeding.export.upload') }}
                <q-icon name="fas fa-arrow-up-right-from-square" size="xs" />
              </a>
            </div>
          </q-card-section>
        </template>
      </div>
    </div>
  </q-card>
</template>
