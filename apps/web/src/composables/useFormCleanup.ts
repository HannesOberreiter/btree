import type { MaybeRef, Ref } from 'vue';
import type {
  FormCharge,
  FormHive,
  FormOption,
  FormQueen,
  FormQuicktool,
  FormRearing,
  FormRearingDetail,
  FormRearingType,
  FormScale,
  FormScaleData,
  FormTag,
  FormTodo
} from '@/types';
import dayjs from 'dayjs';
import { includes, isNil, isUndefined, omitBy } from 'lodash-es';
import { unref } from 'vue';

export function useFormCleanup(
  table: MaybeRef<string>,
  state: Ref,
  isEdit: boolean
) {
  function cleanup() {
    if (unref(table) === 'hive') {
      return cleanupHive(state.value, isEdit);
    } else if (unref(table) === 'todo') {
      return cleanupTodo(state.value, isEdit);
    } else if (
      ['feed', 'checkup', 'treatment', 'harvest'].includes(unref(table))
    ) {
      return cleanupQuicktool(state.value, isEdit, unref(table));
    } else if (unref(table) === 'movedate') {
      return cleanupMovement(state.value, isEdit);
    } else if (unref(table) === 'queen_placement') {
      return cleanupQueenPlacement(state.value);
    } else if (unref(table) === 'queen') {
      return cleanupQueen(state.value, isEdit);
    } else if (unref(table) === 'apiary') {
      return cleanupApiary(state.value);
    } else if (unref(table) === 'charge') {
      return cleanupCharge(state.value);
    } else if (unref(table) === 'scale_data') {
      return cleanupScaleData(state.value);
    } else if (unref(table) === 'scale') {
      return cleanupScale(state.value);
    } else if (unref(table) === 'option') {
      return cleanupOption(state.value);
    } else if (unref(table) === 'tag') {
      return cleanupTag(state.value);
    } else if (unref(table) === 'rearing_detail') {
      return cleanupRearingDetail(state.value);
    } else if (unref(table) === 'rearing_type') {
      return cleanupRearingType(state.value);
    } else if (unref(table) === 'rearing') {
      return cleanupRearing(state.value);
    }
  }

  return {
    cleanup
  };
}

function cleanupHive(state: FormHive, isEdit: boolean) {
  const result = {
    name: state.name,
    position: state.position,
    grouphive: state.grouphive,
    note: state.note,
    modus: state.modus,
    modus_date: state.modusDate,
    type_id: state.type ? state.type.id : null,
    source_id: state.source ? state.source.id : null,
    tag_ids: state.tag_ids
  } as any;
  if (!isEdit) {
    result.start = state.start;
    result.repeat = state.repeat;
    result.apiary_id = state.apiary ? state.apiary.id : null;
    result.date = state.date;
  }
  return omitBy(result, isNil);
}

function cleanupQuicktool(state: FormQuicktool, isEdit: boolean, task: string) {
  const result = {
    date: state.date,
    enddate: state.enddate,
    type_id: state.type ? state.type.id : null,
    url: state.url,
    note: state.note,
    done: state.done,
    charges: state.charges,
    // Harvests have no tags.
    tag_ids: task === 'harvest' ? null : state.tag_ids
  } as any;

  if (!isEdit) {
    result.hive_ids = state.hive.map((obj: any) => obj.id);
    result.interval = state.interval ? state.interval : 0;
    result.repeat = state.repeat ? state.repeat : 0;
  }

  if (task === 'checkup') {
    result.strong = state.checkup_strong;
    result.varroa = state.checkup_varroa;
    result.weight = state.checkup_weight_amount;
    result.time = state.checkup_weight_time
      ? dayjs(state.checkup_weight_time, 'HH:mm').format('HH:mm:ss')
      : null;
    result.temperature = state.checkup_temperature;
    result.broodframes = state.checkup_frames.broodframes;
    result.emptyframes = state.checkup_frames.emptyframes;
    result.foundation = state.checkup_frames.foundation;
    result.honeyframes = state.checkup_frames.honeyframes;

    result.brood = state.checkup_rating.brood;
    result.calm_comb = state.checkup_rating.calm_comb;
    result.comb = state.checkup_rating.comb;
    result.pollen = state.checkup_rating.pollen;
    result.swarm = state.checkup_rating.swarm;
    result.temper = state.checkup_rating.temper;
    result.colony_strength = state.checkup_rating.colony_strength;
    result.spring_development = state.checkup_rating.spring_development;
    if (state.checkup_queen[0]) {
      result.queen = includes(state.checkup_queen, 'queen');
      result.queencells = includes(state.checkup_queen, 'queencells');
      result.eggs = includes(state.checkup_queen, 'eggs');
      result.capped_brood = includes(state.checkup_queen, 'capped_brood');
    }
  } else {
    result.amount = state.amount_calc;

    if (task === 'treatment') {
      result.disease_id = state.treatment_disease
        ? state.treatment_disease.id
        : null;

      result.vet_id = state.treatment_vet ? state.treatment_vet.id : null;
      result.wait = state.treatment_wait;
      result.temperature = state.treatment_temperature;
    } else if (task === 'harvest') {
      result.frames = state.harvest_amount_calc;
      result.water = state.harvest_water;
      result.charge = state.harvest_charge;
    }
  }
  return omitBy(result, isNil);
}

function cleanupMovement(originalState: any, isEdit: boolean) {
  /* We need a copy as we modify the state */
  const state = { ...originalState };
  if (state.date) {
    /* Parse in local time, new Date('YYYY-MM-DD') parses as UTC midnight */
    const now = dayjs();
    state.date = dayjs(state.date, 'YYYY-MM-DD')
      .hour(now.hour())
      .minute(now.minute())
      .second(now.second())
      .toISOString();
  }
  const result = {
    date: state.date,
    apiary_id: state.apiary ? state.apiary.id : null
  } as any;
  if (!isEdit) {
    result.hive_ids = state.hive.map((obj: any) => obj.id);
  }
  return omitBy(result, isNil);
}

function cleanupQueenPlacement(state: {
  from_date?: string | null;
  to_date?: string | null;
}) {
  /* DATE columns, send plain YYYY-MM-DD. An empty value does not change. */
  return omitBy({ from_date: state.from_date, to_date: state.to_date }, isNil);
}

function cleanupQueen(state: FormQueen, isEdit: boolean) {
  /* move_date is a DATE column, send it as plain YYYY-MM-DD */
  const result = {
    name: state.name,
    mark_colour: state.mark_colour,
    date: state.date,
    move_date: state.move_date,
    mother: state.mother,

    hive_id: state.hive
      ? state.hive.length !== undefined
        ? state.hive.map((o: any) => o.id)
        : state.hive.id
      : null,
    mother_id: !state.mother_id
      ? null
      : 'id' in state.mother_id
        ? state.mother_id.id
        : 'label' in state.mother_id
          ? 'undefined' // Workaround if no mother is given
          : null,
    race_id: state.race ? state.race.id : null,
    mating_id: state.mating ? state.mating.id : null,
    url: state.url,
    note: state.note,
    tag_ids: state.tag_ids,
    modus: state.modus,
    modus_date: state.modusDate
  } as any;
  if (!isEdit) {
    result.start = state.start;
    result.repeat = state.repeat;
  }
  const res = omitBy(result, isNil);
  // workaround if "no mother" is given
  if ('mother_id' in res) {
    if (res.mother_id === 'undefined') {
      res.mother_id = null;
    }
  }
  return res;
}

function cleanupApiary(state: any) {
  const result = {
    ...state
  } as any;
  return omitBy(result, isNil);
}

function cleanupTodo(state: FormTodo, isEdit: boolean) {
  const result = {
    date: state.date,
    done: state.done,
    name: state.name,
    note: state.note,
    url: state.url,
    apiary_id: state.apiary ? state.apiary.id : null
  } as any;

  if (!isEdit) {
    result.interval = state.interval;
    result.repeat = state.repeat;
  }
  return omitBy(result, isNil);
}

function cleanupCharge(state: FormCharge) {
  const result = {
    name: state.name,
    price: state.price,
    amount: state.amount,
    charge: state.charge,
    url: state.url,
    note: state.note,
    date: state.date,
    bestbefore: state.bestbefore,
    kind: state.kind,
    type_id: state.type ? state.type.id : null
  } as any;
  return omitBy(result, isNil);
}

function cleanupScaleData(state: Partial<FormScaleData>) {
  // A sensor value that is null removes the stored value. The form leaves
  // out a sensor value that must stay unchanged.
  const sensors = omitBy(
    {
      weight: state.weight,
      temp1: state.temp1,
      temp2: state.temp2,
      humidity: state.humidity,
      humidity2: state.humidity2,
      rain: state.rain
    },
    isUndefined
  );
  const result = {
    note: state.note,
    // The datetime is empty when the selected rows have different values.
    datetime: state.datetime ? new Date(state.datetime).toISOString() : null,
    scale_id: state.scale ? state.scale.id : null
  } as any;
  return { ...sensors, ...omitBy(result, isNil) };
}

function cleanupScale(state: FormScale) {
  const result = {
    name: state.name,
    dev_eui: state.dev_eui,
    hive_id: state.hive ? state.hive.id : null
  } as any;
  return omitBy(result, isNil);
}

function cleanupOption(state: FormOption) {
  const result = {
    name: state.name,
    note: state.note,
    unit: state.unit,
    favorite: state.favorite,
    modus: state.modus
  } as any;
  return omitBy(result, isNil);
}

function cleanupTag(state: FormTag) {
  const result = omitBy(
    {
      name: state.name || null,
      types: state.types,
      modus: state.modus
    },
    isNil
  ) as Record<string, unknown>;
  // null keeps the colour; an empty colour removes it.
  if (state.color !== null) {
    result.color = state.color || null;
  }
  return result;
}

function cleanupRearingDetail(state: FormRearingDetail) {
  return omitBy(state, isNil);
}

function cleanupRearing(state: FormRearing) {
  const result = {
    name: state.name,
    symbol: state.symbol,
    date: state.date ? new Date(`${state.date}:00`).toISOString() : null,
    hatch: state.hatch,
    larvae: state.larvae,
    mated: state.mated,
    note: state.note,
    type_id: state.type ? state.type.id : null,
    detail_id: state.detail ? state.detail.value : null
  } as any;
  return omitBy(result, isNil);
}

function cleanupRearingType(state: FormRearingType) {
  return omitBy(state, isNil);
}
