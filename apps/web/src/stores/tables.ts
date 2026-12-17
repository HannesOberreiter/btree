import { useStorage } from '@vueuse/core';
import { acceptHMRUpdate, defineStore } from 'pinia';

export const useTablesStore = defineStore('tables', {
  state: () => ({
    hive: {
      visible: useStorage('table-visible-hive', ['apiary_name', 'tags']),
      length: useStorage('table-length-hive', 10),
      sort: useStorage('table-sort-col-hive', 'name'),
      direction: useStorage('table-sort-direction-hive', false)
    },
    queen: {
      visible: useStorage('table-visible-queen', [
        'name',
        'date',
        'hive.name',
        'tags'
      ]),
      length: useStorage('table-length-queen', 10),
      sort: useStorage('table-sort-col-queen', 'date'),
      direction: useStorage('table-sort-direction-queen', true)
    },
    virgin: {
      visible: useStorage('table-visible-virgin', [
        'name',
        'date',
        'hive.name'
      ]),
      length: useStorage('table-length-virgin', 10),
      sort: useStorage('table-sort-col-virgin', 'date'),
      direction: useStorage('table-sort-direction-virgin', true)
    },
    apiary: {
      visible: useStorage('table-visible-apiary', [
        'name',
        'description',
        'tags'
      ]),
      length: useStorage('table-length-apiary', 10),
      sort: useStorage('table-sort-col-apiary', 'name'),
      direction: useStorage('table-sort-direction-apiary', false)
    },
    movedate: {
      visible: useStorage('table-visible-movedate', [
        'date',
        'hive.name',
        'apiary.name'
      ]),
      length: useStorage('table-length-movedate', 10),
      sort: useStorage('table-sort-col-movedate', 'date'),
      direction: useStorage('table-sort-direction-movedate', true)
    },
    queen_placement: {
      visible: useStorage('table-visible-queen_placement', [
        'queen.name',
        'hive.name',
        'from_date',
        'to_date',
        'duration'
      ]),
      length: useStorage('table-length-queen_placement', 10),
      sort: useStorage('table-sort-col-queen_placement', 'from_date'),
      direction: useStorage('table-sort-direction-queen_placement', true)
    },
    todo: {
      visible: useStorage('table-visible-todo', [
        'date',
        'name',
        'note',
        'done'
      ]),
      length: useStorage('table-length-todo', 10),
      sort: useStorage('table-sort-col-todo', 'date'),
      direction: useStorage('table-sort-direction-todo', true)
    },
    feed: {
      visible: useStorage('table-visible-feed', [
        'date',
        'type.name',
        'hive.name',
        'done',
        'tags'
      ]),
      length: useStorage('table-length-feed', 10),
      sort: useStorage('table-sort-col-feed', 'date'),
      direction: useStorage('table-sort-direction-feed', true)
    },
    harvest: {
      visible: useStorage('table-visible-harvest', [
        'date',
        'type.name',
        'hive.name',
        'done'
      ]),
      length: useStorage('table-length-harvest', 10),
      sort: useStorage('table-sort-col-harvest', 'date'),
      direction: useStorage('table-sort-direction-harvest', true)
    },
    treatment: {
      visible: useStorage('table-visible-treatment', [
        'date',
        'type.name',
        'hive.name',
        'done',
        'tags'
      ]),
      length: useStorage('table-length-treatment', 10),
      sort: useStorage('table-sort-col-treatment', 'date'),
      direction: useStorage('table-sort-direction-treatment', true)
    },
    checkup: {
      visible: useStorage('table-visible-checkup', [
        'date',
        'type.name',
        'hive.name',
        'done',
        'tags'
      ]),
      length: useStorage('table-length-checkup', 10),
      sort: useStorage('table-sort-col-checkup', 'date'),
      direction: useStorage('table-sort-direction-checkup', true)
    },
    charge: {
      visible: useStorage('table-visible-charge', [
        'date',
        'name',
        'amount',
        'source'
      ]),
      length: useStorage('table-length-charge', 10),
      sort: useStorage('table-sort-col-charge', 'date'),
      direction: useStorage('table-sort-direction-charge', true)
    },
    chargeStock: {
      visible: useStorage('table-visible-charge-stock', [
        'name',
        'sum',
        'sum_in',
        'sum_out'
      ]),
      length: useStorage('table-length-charge-stock', 10),
      sort: useStorage('table-sort-col-charge-stock', 'name'),
      direction: useStorage('table-sort-direction-charge-stock', false)
    },
    waxSummary: {
      length: useStorage('table-length-wax-summary', 10),
      sort: useStorage('table-sort-col-wax-summary', 'product_name'),
      direction: useStorage('table-sort-direction-wax-summary', false)
    },
    waxLots: {
      length: useStorage('table-length-wax-lots', 10),
      sort: useStorage('table-sort-col-wax-lots', 'code'),
      direction: useStorage('table-sort-direction-wax-lots', true)
    },
    waxOperations: {
      length: useStorage('table-length-wax-operations', 10),
      sort: useStorage('table-sort-col-wax-operations', 'date'),
      direction: useStorage('table-sort-direction-wax-operations', true)
    },
    scale_data: {
      visible: useStorage('table-visible-scale_data', [
        'datetime',
        'weight',
        'scale.name'
      ]),
      length: useStorage('table-length-scale_data', 10),
      sort: useStorage('table-sort-col-scale_data', 'datetime'),
      direction: useStorage('table-sort-direction-scale_data', true)
    },
    rearing: {
      visible: useStorage('table-visible-rearing', [
        'date',
        'type.name',
        'note'
      ]),
      length: useStorage('table-length-rearing', 10),
      sort: useStorage('table-sort-col-rearing', 'date'),
      direction: useStorage('table-sort-direction-rearing', true)
    },
    rearing_detail: {
      visible: useStorage('table-visible-rearing_detail', ['job', 'note']),
      length: useStorage('table-length-rearing_detail', 10),
      sort: useStorage('table-sort-col-rearing_detail', 'job'),
      direction: useStorage('table-sort-direction-rearing_detail', false)
    }
  }),
  getters: {},
  actions: {}
});

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useTablesStore, import.meta.hot));
}
