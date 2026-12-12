import dayjs from 'dayjs';

import { rearingHoursAfterGraft } from './company_defaults.module.js';
import type { CsvRecord, TransferData } from './company_transfer.module.js';
import { emptyTransferData } from './company_transfer.module.js';

/**
 * Generator of the demo company data. The data is fake. Only the dates,
 * the seasonal timing and the methods follow a real beekeeping company at
 * about 1,000 m in Lower Austria. The generator uses a fixed seed, so each
 * run with the same date gives the same data.
 *
 * The data covers the current year and the two years before it, each year
 * from January to December, also the dates after today.
 */

export const DEMO_LANGUAGES = ['de', 'en'] as const;
export type DemoLanguage = (typeof DEMO_LANGUAGES)[number];

export interface DemoScaleReading {
  datetime: string;
  weight: number;
  temp1: number;
  humidity: number;
  rain: number;
}

/**
 * A queen rearing with the standard rearing method. `date` is the time of
 * the grafting step (`REARING_GRAFT_STEP`).
 */
export interface DemoRearing {
  name: string;
  date: string;
  larvae: number;
  hatch: number;
  mated: number;
}

export interface DemoData {
  companyName: string;
  data: TransferData;
  /** One rearing per year, not part of the company archive. */
  rearings: DemoRearing[];
  scale: {
    name: string;
    /** `id` of the hive row in `data.hives`. */
    hive_id: number;
    readings: DemoScaleReading[];
  };
}

const SEED = 20_260_101;
const START_HIVES_PER_APIARY = [10, 8, 8, 8, 8, 8];
/** Kalkalpen: the forest site for honeydew in June and July. */
const FOREST_APIARY = 6;
/** Rothwald: the colonies for the forest site come from here. */
const FOREST_HOME_APIARY = 0;
const FOREST_HIVES = 6;

/**
 * One apiary in the wilderness area Rothwald (Dürrenstein-Lassingtal) and
 * one in each of the six national parks of Austria.
 */
const APIARIES = [
  { lat: 47.7905, lon: 15.0921, elevation: 860 },
  { lat: 48.8445, lon: 15.879, elevation: 380 },
  { lat: 48.1365, lon: 16.699, elevation: 150 },
  { lat: 47.762, lon: 16.812, elevation: 117 },
  { lat: 47.5935, lon: 14.623, elevation: 580 },
  { lat: 46.9905, lon: 13.17, elevation: 1200 },
  { lat: 47.78, lon: 14.43, elevation: 750 },
] as const;

/** Mean air temperature per month at about 1,000 m. */
const MONTH_TEMPERATURE = [-3, -2, 1, 5, 10, 13, 15, 15, 11, 7, 2, -2];
/** Base weight change of the scale hive per day and month, in kg. */
const MONTH_WEIGHT = [
  -0.06, -0.08, -0.12, 0.05, 0.45, 0.35, 0.15, -0.05, -0.06, -0.05, -0.04,
  -0.04,
];
const MONTH_RAIN_CHANCE = [
  0.3, 0.3, 0.35, 0.4, 0.45, 0.5, 0.45, 0.45, 0.35, 0.3, 0.35, 0.35,
];

type Pair = readonly [name: string, unit: string];

interface DemoText {
  company: string;
  /** Name and description of each apiary, in the order of `APIARIES`. */
  apiaries: readonly (readonly [name: string, description: string])[];
  hiveTypes: { active: string; lostWinter: string; lostQueen: string };
  hiveSources: { start: string; split: string };
  checkupTypes: {
    check: string;
    pollen: string;
    super: string;
    split: string;
    requeen: string;
    swarmed: string;
    varroa: string;
    narrow: string;
  };
  feedTypes: { syrup: Pair; fondant: Pair };
  treatmentTypes: {
    oxalic: Pair;
    trapIn: Pair;
    trapOut: Pair;
    strips: Pair;
  };
  disease: string;
  vet: string;
  harvestTypes: { flower: Pair; forest: Pair };
  chargeTypes: {
    sugar: Pair;
    oxalic: Pair;
    jars: Pair;
    flower: Pair;
    forest: Pair;
  };
  chargeNames: {
    sugar: string;
    oxalic: string;
    jars: string;
    flower: string;
    forest: string;
    feeding: string;
    treating: string;
    sale: readonly string[];
  };
  races: { carnica: string; buckfast: string };
  matings: { station: string; home: string };
  scale: string;
  rearing: string;
  notes: {
    dead: string;
    queenless: string;
    weak: string;
    cells: string;
    swarmed: string;
    split: string;
    requeen: string;
    gentle: readonly string[];
  };
  todos: readonly (readonly [monthDay: string, name: string])[];
  forestTodo: string;
}

const TEXT: Record<DemoLanguage, DemoText> = {
  de: {
    company: 'Demo-Imkerei',
    apiaries: [
      ['Rothwald', 'Wildnisgebiet Dürrenstein-Lassingtal'],
      ['Thayatal', 'Nationalpark Thayatal'],
      ['Donau-Auen', 'Nationalpark Donau-Auen'],
      ['Seewinkel', 'Nationalpark Neusiedler See - Seewinkel'],
      ['Gesäuse', 'Nationalpark Gesäuse'],
      ['Hohe Tauern', 'Nationalpark Hohe Tauern'],
      [
        'Kalkalpen Waldstand',
        'Nationalpark Kalkalpen, Wanderstand für Waldhonig im Juni und Juli',
      ],
    ],
    hiveTypes: {
      active: 'Langstroth 2/3',
      lostWinter: 'Aufgelöst - Winterverlust',
      lostQueen: 'Aufgelöst - Weisellos',
    },
    hiveSources: { start: 'Kunstschwarm', split: 'Ableger' },
    checkupTypes: {
      check: 'Kontrolle',
      pollen: 'Erster Polleneintrag',
      super: 'Erweitern',
      split: 'Ableger bilden',
      requeen: 'Umweiseln',
      swarmed: 'Geschwärmt',
      varroa: 'Varroakontrolle',
      narrow: 'Schied - Einengen',
    },
    feedTypes: {
      syrup: ['3:2 Zuckerwasser', 'l'],
      fondant: ['Futterteig', 'kg'],
    },
    treatmentTypes: {
      oxalic: ['Oxalsäure (Sublimieren)', 'g'],
      trapIn: ['Bannwabe (+)', 'Wabe'],
      trapOut: ['Bannwabe (-)', 'Wabe'],
      strips: ['Oxalsäurestreifen', 'Stk.'],
    },
    disease: 'Varroa',
    vet: '-',
    harvestTypes: {
      flower: ['Wald-Blütenhonig', 'kg'],
      forest: ['Waldhonig', 'kg'],
    },
    chargeTypes: {
      sugar: ['Futter - Zucker', 'kg'],
      oxalic: ['Behandlung - Oxalsäure', 'g'],
      jars: ['Material - Gläser 500 g', 'Stk.'],
      flower: ['Produkt - Wald-Blütenhonig', 'kg'],
      forest: ['Produkt - Waldhonig', 'kg'],
    },
    chargeNames: {
      sugar: 'Kristallzucker',
      oxalic: 'Oxalsäure-Dihydrat',
      jars: 'Honigglas 500 g mit Deckel',
      flower: 'Wald-Blütenhonig',
      forest: 'Waldhonig',
      feeding: 'Einfütterung',
      treating: 'Winterbehandlung',
      sale: ['Ab-Hof-Verkauf', 'Bauernmarkt Lunz', 'Bestellung Gasthaus'],
    },
    races: { carnica: 'Carnica', buckfast: 'Buckfast' },
    matings: { station: 'Belegstelle', home: 'Standbegattung' },
    scale: 'Waage Rothwald',
    rearing: 'Zucht',
    notes: {
      dead: 'Volk tot, Futter war noch vorhanden.',
      queenless: 'Weisellos, keine Brut. Volk aufgelöst.',
      weak: 'Schwaches Volk, Futterteig gegeben.',
      cells: 'Schwarmzellen gebrochen.',
      swarmed: 'Volk ist geschwärmt, Weiselzellen vorhanden.',
      split: 'Ableger mit zwei Brutwaben gebildet.',
      requeen: 'Alte Königin entnommen, neue Königin zugesetzt.',
      gentle: ['Sehr sanftmütig.', 'Viel Pollen.', 'Schöne Brutnester.'],
    },
    todos: [
      ['01-15', 'Zargen und Rähmchen reinigen'],
      ['02-20', 'Mittelwände einlöten'],
      ['06-10', 'Honiggläser bestellen'],
      ['07-01', 'Zucker bestellen'],
      ['10-20', 'Varroa-Windeln einlegen'],
      ['12-15', 'Bestandsbuch prüfen'],
    ],
    forestTodo: 'Wanderplatz am Waldstand abklären',
  },
  en: {
    company: 'Demo Apiary',
    apiaries: [
      ['Rothwald', 'Dürrenstein-Lassingtal Wilderness Area'],
      ['Thaya Valley', 'Thayatal National Park'],
      ['Danube Floodplains', 'Donau-Auen National Park'],
      ['Seewinkel', 'Neusiedler See - Seewinkel National Park'],
      ['Gesäuse', 'Gesäuse National Park'],
      ['Hohe Tauern', 'Hohe Tauern National Park'],
      [
        'Kalkalpen Forest Site',
        'Kalkalpen National Park, migratory site for honeydew in June and July',
      ],
    ],
    hiveTypes: {
      active: 'Langstroth 2/3',
      lostWinter: 'Lost - Winter',
      lostQueen: 'Lost - Queenless',
    },
    hiveSources: { start: 'Package', split: 'Split' },
    checkupTypes: {
      check: 'Checkup',
      pollen: 'First pollen',
      super: 'Add super',
      split: 'Make split',
      requeen: 'Requeen',
      swarmed: 'Swarmed',
      varroa: 'Varroa control',
      narrow: 'Narrow for winter',
    },
    feedTypes: {
      syrup: ['3:2 Sugar water', 'l'],
      fondant: ['Fondant', 'kg'],
    },
    treatmentTypes: {
      oxalic: ['Oxalic acid (sublimation)', 'g'],
      trapIn: ['Comb trapping (+)', 'comb'],
      trapOut: ['Comb trapping (-)', 'comb'],
      strips: ['Oxalic acid strips', 'pcs'],
    },
    disease: 'Varroa',
    vet: '-',
    harvestTypes: {
      flower: ['Forest flower honey', 'kg'],
      forest: ['Honeydew honey', 'kg'],
    },
    chargeTypes: {
      sugar: ['Feed - Sugar', 'kg'],
      oxalic: ['Treatment - Oxalic acid', 'g'],
      jars: ['Material - Jars 500 g', 'pcs'],
      flower: ['Product - Forest flower honey', 'kg'],
      forest: ['Product - Honeydew honey', 'kg'],
    },
    chargeNames: {
      sugar: 'Granulated sugar',
      oxalic: 'Oxalic acid dihydrate',
      jars: 'Honey jar 500 g with lid',
      flower: 'Forest flower honey',
      forest: 'Honeydew honey',
      feeding: 'Autumn feeding',
      treating: 'Winter treatment',
      sale: ['Farm shop', 'Farmers market', 'Restaurant order'],
    },
    races: { carnica: 'Carnica', buckfast: 'Buckfast' },
    matings: { station: 'Mating station', home: 'Home apiary' },
    scale: 'Scale Rothwald',
    rearing: 'Rearing',
    notes: {
      dead: 'Colony dead, stores were still there.',
      queenless: 'Queenless, no brood. Colony dissolved.',
      weak: 'Weak colony, fed fondant.',
      cells: 'Swarm cells removed.',
      swarmed: 'Colony swarmed, queen cells present.',
      split: 'Split made with two brood frames.',
      requeen: 'Old queen removed, new queen introduced.',
      gentle: ['Very gentle.', 'Lots of pollen.', 'Nice brood pattern.'],
    },
    todos: [
      ['01-15', 'Clean boxes and frames'],
      ['02-20', 'Wire in foundation'],
      ['06-10', 'Order honey jars'],
      ['07-01', 'Order sugar'],
      ['10-20', 'Insert varroa boards'],
      ['12-15', 'Check the medicine record book'],
    ],
    forestTodo: 'Arrange the forest site',
  },
};

/** Small seeded random generator (mulberry32). */
function createRandom(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
  const int = (min: number, max: number) =>
    min + Math.floor(next() * (max - min + 1));
  return {
    next,
    int,
    float: (min: number, max: number, digits = 1) =>
      round(min + next() * (max - min), digits),
    chance: (probability: number) => next() < probability,
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)],
    /** Normal distribution, Box-Muller. */
    normal: (mean: number, deviation: number) =>
      mean +
      deviation *
        Math.sqrt(-2 * Math.log(1 - next())) *
        Math.cos(2 * Math.PI * next()),
    shuffle: <T>(list: readonly T[]): T[] => {
      const result = [...list];
      for (let index = result.length - 1; index > 0; index--) {
        const other = int(0, index);
        [result[index], result[other]] = [result[other], result[index]];
      }
      return result;
    },
  };
}
type Random = ReturnType<typeof createRandom>;

function round(value: number, digits = 1) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
function addDays(date: string, days: number) {
  return dayjs(date).add(days, 'day').format('YYYY-MM-DD');
}
function pad(value: number) {
  return String(value).padStart(2, '0');
}
/** Mark colour of a queen by the last digit of the birth year. */
function markColour(year: number) {
  return ['blue', 'white', 'yellow', 'red', 'green'][year % 5];
}

interface Queen {
  id: number;
  born: string;
  placementId?: number;
}
interface Hive {
  id: number;
  apiary: number;
  /** Apiary of the hive outside the forest season. */
  home: number;
  born: string;
  lost?: string;
  queen?: Queen;
  /** Colony strength factor of the current year, about 0.6 to 1.2. */
  strength: number;
  forest: boolean;
}
interface Visit {
  date: string;
  time: string;
  temperature: number;
}

class Generator {
  readonly data = emptyTransferData();
  readonly rearings: DemoRearing[] = [];
  readonly text: DemoText;
  readonly random: Random;
  readonly today: string;
  readonly hives: Hive[] = [];
  readonly types: Record<string, number> = {};
  private readonly nextIds: Partial<Record<keyof TransferData, number>> = {};
  private readonly visits = new Map<string, Visit>();
  private readonly queenNumbers = new Map<number, number>();
  private hiveNumber = 100;
  /** Events of the scale hive: date and weight change in kg. */
  readonly scaleEvents = new Map<string, number>();
  scaleHive!: Hive;

  /** Days from grafting until the queens emerge. */
  private readonly hatchDays: number;

  constructor(language: DemoLanguage, today: string) {
    this.text = TEXT[language];
    this.hatchDays = rearingHoursAfterGraft(language) / 24;
    this.random = createRandom(SEED);
    this.today = today;
  }

  add(table: keyof TransferData, row: CsvRecord) {
    const id = (this.nextIds[table] ?? 0) + 1;
    this.nextIds[table] = id;
    this.data[table].push({ id, ...row });
    return id;
  }

  /** Created and updated time: the record date, or today for later dates. */
  stamps(date: string, time = '19:00:00') {
    const value =
      date <= this.today ? `${date} ${time}` : `${this.today} 07:00:00`;
    return { created_at: value, updated_at: value };
  }

  option(table: keyof TransferData, key: string, name: string, unit?: string) {
    this.types[`${table}.${key}`] = this.add(table, {
      name,
      ...(unit !== undefined && { unit }),
      modus: true,
      favorite: false,
    });
  }

  type(table: keyof TransferData, key: string) {
    return this.types[`${table}.${key}`];
  }

  options() {
    const { text } = this;
    for (const [key, name] of Object.entries(text.hiveTypes))
      this.option('hive_types', key, name);
    for (const [key, name] of Object.entries(text.hiveSources))
      this.option('hive_sources', key, name);
    for (const [key, name] of Object.entries(text.checkupTypes))
      this.option('checkup_types', key, name);
    for (const [key, [name, unit]] of Object.entries(text.feedTypes))
      this.option('feed_types', key, name, unit);
    for (const [key, [name, unit]] of Object.entries(text.treatmentTypes))
      this.option('treatment_types', key, name, unit);
    this.option('treatment_diseases', 'varroa', text.disease);
    this.option('treatment_vets', 'none', text.vet);
    for (const [key, [name, unit]] of Object.entries(text.harvestTypes))
      this.option('harvest_types', key, name, unit);
    for (const [key, [name, unit]] of Object.entries(text.chargeTypes))
      this.option('charge_types', key, name, unit);
    for (const [key, name] of Object.entries(text.races))
      this.option('queen_races', key, name);
    for (const [key, name] of Object.entries(text.matings))
      this.option('queen_matings', key, name);
  }

  apiaries() {
    APIARIES.forEach((apiary, index) => {
      this.add('apiaries', {
        name: this.text.apiaries[index][0],
        description: this.text.apiaries[index][1],
        latitude: apiary.lat,
        longitude: apiary.lon,
        elevation: apiary.elevation,
        modus: true,
        deleted: false,
      });
    });
  }

  /** Apiary row ID of an apiary index. */
  apiaryId(index: number) {
    return index + 1;
  }

  queen(born: string, mating: 'station' | 'home', race = 'carnica') {
    const year = Number(born.slice(0, 4));
    const number = (this.queenNumbers.get(year) ?? 0) + 1;
    this.queenNumbers.set(year, number);
    const id = this.add('queens', {
      name: `${year}-${pad(number)}`,
      mark_colour: markColour(year),
      date: born,
      modus: true,
      deleted: false,
      race_id: this.type('queen_races', race),
      mating_id: this.type('queen_matings', mating),
      ...this.stamps(born),
    });
    return { id, born } satisfies Queen;
  }

  /** Places the queen in the hive from the date on, until further notice. */
  placeQueen(hive: Hive, queen: Queen, from: string) {
    queen.placementId = this.add('queen_placements', {
      queen_id: queen.id,
      hive_id: hive.id,
      from_date: from,
      ...this.stamps(from),
    });
    hive.queen = queen;
  }

  /** Ends the placement of the current queen, and ends the queen. */
  endQueen(hive: Hive, date: string) {
    const queen = hive.queen;
    if (!queen) return;
    const placement = this.data.queen_placements.find(
      (row) => row.id === queen.placementId,
    );
    if (placement) placement.to_date = date;
    const row = this.data.queens.find((entry) => entry.id === queen.id);
    if (row) Object.assign(row, { modus: false, modus_date: date });
    hive.queen = undefined;
  }

  move(hive: Hive, apiary: number, date: string) {
    hive.apiary = apiary;
    this.add('movedates', {
      date,
      apiary_id: this.apiaryId(apiary),
      hive_id: hive.id,
      ...this.stamps(date),
    });
  }

  hive(apiary: number, born: string, source: 'start' | 'split') {
    this.hiveNumber += 1;
    const id = this.add('hives', {
      name: String(this.hiveNumber),
      grouphive: false,
      position: this.hiveNumber - 100,
      modus: true,
      deleted: false,
      type_id: this.type('hive_types', 'active'),
      source_id: this.type('hive_sources', source),
      ...this.stamps(born),
    });
    const hive: Hive = {
      id,
      apiary,
      home: apiary,
      born,
      strength: 1,
      forest: false,
    };
    this.hives.push(hive);
    this.move(hive, apiary, born);
    return hive;
  }

  /** The colonies at the start of the first year. */
  startHives(firstYear: number) {
    START_HIVES_PER_APIARY.forEach((count, apiary) => {
      for (let index = 0; index < count; index++) {
        const born = `${firstYear - 1}-${pad(this.random.int(5, 6))}-${pad(this.random.int(1, 28))}`;
        const hive = this.hive(apiary, born, 'start');
        const queenYear = firstYear - this.random.int(1, 2);
        const queen = this.queen(
          `${queenYear}-${pad(this.random.int(5, 7))}-${pad(this.random.int(1, 28))}`,
          this.random.chance(0.7) ? 'station' : 'home',
          this.random.chance(0.85) ? 'carnica' : 'buckfast',
        );
        this.placeQueen(hive, queen, born);
      }
    });
    this.scaleHive = this.hives[0];
  }

  active(date: string) {
    return this.hives.filter(
      (hive) => hive.born <= date && (!hive.lost || date < hive.lost),
    );
  }

  /** One visit of an apiary in a date window, the same for all its hives. */
  visit(apiary: number, year: number, slot: string, from: string, to: string) {
    const key = `${apiary}.${year}.${slot}`;
    let visit = this.visits.get(key);
    if (!visit) {
      const start = `${year}-${from}`;
      const days = dayjs(`${year}-${to}`).diff(start, 'day');
      const date = addDays(start, this.random.int(0, Math.max(0, days)));
      const month = Number(date.slice(5, 7)) - 1;
      visit = {
        date,
        time: `${pad(this.random.int(9, 15))}:${pad(this.random.int(0, 59))}:00`,
        temperature: round(
          MONTH_TEMPERATURE[month] + 4 + this.random.normal(0, 3),
        ),
      };
      this.visits.set(key, visit);
    }
    return visit;
  }

  /** Visits every active hive once in the date window, grouped by apiary. */
  round(
    year: number,
    slot: string,
    from: string,
    to: string,
    action: (hive: Hive, visit: Visit) => void,
    hives = this.active(`${year}-${from}`),
  ) {
    for (const hive of hives) {
      const visit = this.visit(hive.apiary, year, slot, from, to);
      if (hive.lost && visit.date >= hive.lost) continue;
      action(hive, visit);
    }
  }

  checkup(
    hive: Hive,
    visit: Visit,
    type: keyof DemoText['checkupTypes'],
    values: CsvRecord = {},
  ) {
    return this.add('checkups', {
      date: visit.date,
      enddate: visit.date,
      time: visit.time,
      temperature: visit.temperature,
      done: visit.date <= this.today,
      deleted: false,
      hive_id: hive.id,
      type_id: this.type('checkup_types', type),
      ...values,
      ...this.stamps(visit.date, visit.time),
    });
  }

  /** Brood and frame values that fit the month and the colony. */
  frames(hive: Hive, month: number) {
    const { random } = this;
    const brood = [0, 0, 2, 4, 7, 8, 6, 5, 4, 2, 0, 0][month - 1];
    const honey = [0, 0, 3, 3, 4, 5, 3, 6, 7, 8, 0, 0][month - 1];
    const broodframes = clamp(
      Math.round(brood * hive.strength + random.int(-1, 1)),
      1,
      10,
    );
    return {
      broodframes,
      honeyframes: clamp(honey + random.int(-1, 1), 1, 10),
      emptyframes: random.int(0, 2),
      strong: clamp(broodframes + random.int(2, 4), 3, 20),
      queen: random.chance(0.7),
      eggs: random.chance(0.85),
      capped_brood: true,
    };
  }

  /** Ratings from 1 (worst) to 4 (best). */
  ratings(hive: Hive) {
    const { random } = this;
    const base = hive.strength > 1 ? 3 : 2;
    const rate = () => clamp(base + random.int(-1, 1), 1, 4);
    return {
      temper: rate(),
      calm_comb: rate(),
      swarm: rate(),
      colony_strength: rate(),
      brood: rate(),
      pollen: rate(),
      comb: rate(),
    };
  }

  feed(hive: Hive, visit: Visit, type: 'syrup' | 'fondant', amount: number) {
    if (hive === this.scaleHive)
      this.event(visit.date, amount * (type === 'syrup' ? 1.3 : 1));
    return this.add('feeds', {
      date: visit.date,
      enddate: visit.date,
      amount,
      done: visit.date <= this.today,
      deleted: false,
      hive_id: hive.id,
      type_id: this.type('feed_types', type),
      ...this.stamps(visit.date, visit.time),
    });
  }

  treatment(
    hive: Hive,
    visit: Visit,
    type: keyof DemoText['treatmentTypes'],
    amount?: number,
  ) {
    return this.add('treatments', {
      date: visit.date,
      enddate: visit.date,
      amount,
      wait: 0,
      temperature: visit.temperature,
      done: visit.date <= this.today,
      deleted: false,
      hive_id: hive.id,
      type_id: this.type('treatment_types', type),
      disease_id: this.type('treatment_diseases', 'varroa'),
      vet_id: this.type('treatment_vets', 'none'),
      ...this.stamps(visit.date, visit.time),
    });
  }

  /**
   * The rearing of the year for the requeening in July: grafting in May,
   * the queens emerge after `hatchDays` and are mated about three weeks
   * later. Numbers after today stay 0. Returns the day the queens emerge.
   */
  rearing(year: number, queens: number) {
    const { random } = this;
    const graft = `${year}-05-${pad(random.int(18, 22))}`;
    const hatchDate = addDays(graft, this.hatchDays);
    const larvae = random.int(24, 32);
    const hatch = Math.round(larvae * random.float(0.7, 0.85));
    const mated = Math.min(hatch, queens + random.int(1, 3));
    this.rearings.push({
      name: `${this.text.rearing} ${year}`,
      date: `${graft} 10:00:00`,
      larvae: this.happened(graft) ? larvae : 0,
      hatch: this.happened(hatchDate) ? hatch : 0,
      mated: this.happened(addDays(hatchDate, 21)) ? mated : 0,
    });
    return hatchDate;
  }

  /**
   * True when an event on the date is over today. Events that change a
   * hive, a queen or a location (loss, swarm, split, requeening, move)
   * happen only then, so the current state stays correct. Tasks are also
   * generated after today, as planned tasks.
   */
  happened(date: string) {
    return date <= this.today;
  }

  event(date: string, weight: number) {
    this.scaleEvents.set(date, (this.scaleEvents.get(date) ?? 0) + weight);
  }

  note(probability: number, notes: readonly string[]) {
    return this.random.chance(probability)
      ? { note: this.random.pick(notes) }
      : {};
  }

  year(year: number) {
    const { random, text } = this;
    for (const hive of this.hives)
      hive.strength = round(clamp(random.normal(0.95, 0.15), 0.6, 1.2), 2);

    // March: spring check. Some colonies did not survive the winter.
    const spring = this.active(`${year}-03-15`);
    const lost = new Set(
      random
        .shuffle(spring.filter((hive) => hive !== this.scaleHive))
        .slice(0, random.int(3, 6)),
    );
    this.round(year, 'spring', '03-15', '03-31', (hive, visit) => {
      if (lost.has(hive) && this.happened(visit.date)) {
        const queenless = random.chance(0.3);
        this.checkup(hive, visit, 'check', {
          note: queenless ? text.notes.queenless : text.notes.dead,
        });
        hive.lost = visit.date;
        const row = this.data.hives.find((entry) => entry.id === hive.id);
        if (row)
          Object.assign(row, {
            modus: false,
            modus_date: visit.date,
            type_id: this.type(
              'hive_types',
              queenless ? 'lostQueen' : 'lostWinter',
            ),
          });
        this.endQueen(hive, visit.date);
        return;
      }
      this.checkup(hive, visit, random.chance(0.3) ? 'pollen' : 'check', {
        ...this.frames(hive, 3),
      });
    });

    // April: development, weak colonies get fondant.
    this.round(year, 'april', '04-10', '04-25', (hive, visit) => {
      const weak = hive.strength < 0.8;
      this.checkup(hive, visit, 'check', {
        ...this.frames(hive, 4),
        spring_development: clamp(
          Math.round(hive.strength * 3 + random.int(-1, 1)),
          1,
          4,
        ),
        ...(weak && { note: text.notes.weak }),
      });
      if (weak) this.feed(hive, visit, 'fondant', 1);
    });

    // May: add supers, then the swarm check.
    this.round(year, 'super', '05-01', '05-10', (hive, visit) => {
      if (hive === this.scaleHive) this.event(visit.date, 6);
      this.checkup(hive, visit, 'super', {
        ...this.frames(hive, 5),
        foundation: random.int(1, 2),
      });
    });
    const swarmed = new Set(
      random
        .shuffle(
          this.active(`${year}-05-20`).filter(
            (hive) => hive !== this.scaleHive,
          ),
        )
        .slice(0, random.int(1, 2)),
    );
    this.round(year, 'swarm', '05-20', '05-31', (hive, visit) => {
      // The new queen lays eggs about 3 weeks after the swarm.
      if (swarmed.has(hive) && this.happened(addDays(visit.date, 21))) {
        this.checkup(hive, visit, 'swarmed', {
          queencells: true,
          note: text.notes.swarmed,
        });
        this.endQueen(hive, visit.date);
        const queen = this.queen(addDays(visit.date, 5), 'home');
        this.placeQueen(hive, queen, addDays(visit.date, 21));
        return;
      }
      const cells = random.chance(0.25);
      this.checkup(hive, visit, 'check', {
        ...this.frames(hive, 5),
        ...this.ratings(hive),
        queencells: cells,
        ...(cells
          ? { note: text.notes.cells }
          : this.note(0.15, text.notes.gentle)),
      });
    });

    // June: splits from strong colonies, as many as were lost.
    const donors = new Set(
      random
        .shuffle(
          this.active(`${year}-06-01`).filter(
            (hive) =>
              hive !== this.scaleHive &&
              !swarmed.has(hive) &&
              hive.born < `${year}-01-01`,
          ),
        )
        .slice(0, lost.size + random.int(0, 1)),
    );
    this.round(
      year,
      'split',
      '06-01',
      '06-12',
      (hive, visit) => {
        // The new queen of the split lays eggs about 30 days later.
        if (!this.happened(addDays(visit.date, 30))) return;
        this.checkup(hive, visit, 'split', { note: text.notes.split });
        const split = this.hive(hive.home, visit.date, 'split');
        split.strength = 0.7;
        const queen = this.queen(addDays(visit.date, 14), 'home');
        this.placeQueen(split, queen, addDays(visit.date, 30));
        this.treatment(
          split,
          { ...visit, date: addDays(visit.date, 21) },
          'strips',
          2,
        );
      },
      [...donors],
    );

    // June: move the strongest colonies of Rothwald to the forest site for
    // honeydew.
    const forest = this.active(`${year}-06-15`)
      .filter(
        (hive) =>
          hive.home === FOREST_HOME_APIARY &&
          hive !== this.scaleHive &&
          hive.born < `${year}-01-01`,
      )
      .sort((a, b) => b.strength - a.strength)
      .slice(0, FOREST_HIVES);
    const moveOut = `${year}-06-${pad(random.int(16, 20))}`;
    for (const hive of forest) {
      if (!this.happened(moveOut)) break;
      hive.forest = true;
      this.move(hive, FOREST_APIARY, moveOut);
    }
    this.round(year, 'varroa-june', '06-22', '06-30', (hive, visit) => {
      this.checkup(hive, visit, 'varroa', {
        varroa: round(clamp(random.normal(4, 2.5), 0.3, 14)),
      });
    });

    // July: harvest, then comb trapping and oxalic acid. Some old queens
    // are replaced.
    const requeen = new Set(
      this.active(`${year}-07-01`)
        .filter((hive) => hive.queen)
        .sort((a, b) =>
          (a.queen?.born ?? '').localeCompare(b.queen?.born ?? ''),
        )
        .slice(0, random.int(8, 12)),
    );
    const hatch = this.rearing(year, requeen.size);
    const honey = { flower: 0, forest: 0 };
    let harvestDate = `${year}-07-14`;
    this.round(year, 'harvest', '07-08', '07-14', (hive, visit) => {
      if (hive.born < `${year}-01-01`) {
        const kind = hive.forest ? 'forest' : 'flower';
        const amount = round(
          hive.forest
            ? clamp(random.normal(15, 4) * hive.strength, 5, 23)
            : clamp(random.normal(21, 8) * hive.strength, 6, 49),
        );
        honey[kind] = round(honey[kind] + amount);
        if (visit.date < harvestDate) harvestDate = visit.date;
        if (hive === this.scaleHive) this.event(visit.date, -(amount + 8));
        this.add('harvests', {
          date: visit.date,
          enddate: visit.date,
          amount,
          frames: Math.max(2, Math.round(amount / 2.2)),
          water: random.float(16, 18.4),
          charge: `${kind === 'forest' ? 'WH' : 'WB'}-${year}`,
          done: visit.date <= this.today,
          deleted: false,
          hive_id: hive.id,
          type_id: this.type('harvest_types', kind),
          ...this.stamps(visit.date, visit.time),
        });
      }
      this.treatment(hive, visit, 'trapIn', 1);
      if (requeen.has(hive) && this.happened(visit.date)) {
        this.checkup(hive, visit, 'requeen', { note: text.notes.requeen });
        this.endQueen(hive, visit.date);
        this.placeQueen(hive, this.queen(hatch, 'station'), visit.date);
      }
    });
    this.round(year, 'trap', '07-17', '07-23', (hive, visit) => {
      this.treatment(hive, visit, 'trapOut', 1);
      this.treatment(hive, visit, 'oxalic', 2);
    });
    const moveBack = `${year}-07-${pad(random.int(25, 28))}`;
    for (const hive of forest) {
      if (hive.lost || !hive.forest || !this.happened(moveBack)) continue;
      hive.forest = false;
      this.move(hive, hive.home, moveBack);
    }

    // July and August: autumn feeding with sugar water.
    const feedRounds = [
      ['07-29', '08-02'],
      ['08-05', '08-09'],
      ['08-12', '08-16'],
      ['08-19', '08-23'],
      ['08-26', '08-30'],
    ] as const;
    let syrup = 0;
    feedRounds.forEach(([from, to], index) => {
      this.round(year, `feed${index}`, from, to, (hive, visit) => {
        const amount = hive.born < `${year}-01-01` ? 3 : 2;
        syrup += amount;
        this.feed(hive, visit, 'syrup', amount);
        if (index === 2)
          this.checkup(hive, visit, 'check', {
            ...this.frames(hive, 8),
            ...this.note(0.1, text.notes.gentle),
          });
      });
    });

    // September and October: varroa control and winter preparation.
    this.round(year, 'varroa-sept', '09-10', '09-20', (hive, visit) => {
      this.checkup(hive, visit, 'varroa', {
        varroa: round(clamp(random.normal(1.5, 1), 0.1, 6)),
      });
    });
    this.round(year, 'narrow', '10-01', '10-15', (hive, visit) => {
      this.checkup(hive, visit, 'narrow', { ...this.frames(hive, 10) });
    });

    // November: oxalic acid in the brood-free time.
    let oxalic = 0;
    this.round(year, 'winter', '11-20', '12-05', (hive, visit) => {
      oxalic += 2;
      this.treatment(hive, visit, 'oxalic', 2);
    });
    oxalic +=
      this.data.treatments.filter(
        (row) =>
          String(row.date).startsWith(`${year}-07`) &&
          row.type_id === this.type('treatment_types', 'oxalic'),
      ).length * 2;

    this.charges(year, { syrup, oxalic, honey, harvestDate });
    this.todos(year);
  }

  charge(
    date: string,
    type: keyof DemoText['chargeTypes'],
    kind: 'in' | 'out',
    values: CsvRecord,
  ) {
    this.add('charges', {
      date,
      kind,
      deleted: false,
      type_id: this.type('charge_types', type),
      ...values,
      ...this.stamps(date),
    });
  }

  charges(
    year: number,
    used: {
      syrup: number;
      oxalic: number;
      honey: { flower: number; forest: number };
      harvestDate: string;
    },
  ) {
    const { random, text } = this;
    const names = text.chargeNames;
    // 1 l of 3:2 sugar water has about 0.8 kg sugar.
    const sugar = Math.ceil((used.syrup * 0.8) / 50) * 50;
    this.charge(`${year}-07-02`, 'sugar', 'in', {
      name: names.sugar,
      charge: `Z-${year}`,
      amount: sugar,
      price: 0.95,
      bestbefore: `${year + 2}-07-01`,
    });
    this.charge(`${year}-08-31`, 'sugar', 'out', {
      name: names.feeding,
      charge: `Z-${year}`,
      amount: round(used.syrup * 0.8),
    });
    this.charge(`${year}-06-03`, 'oxalic', 'in', {
      name: names.oxalic,
      charge: `OX-${year}`,
      amount: Math.ceil(used.oxalic / 50) * 50 + 50,
      price: 0.12,
      bestbefore: `${year + 3}-06-01`,
    });
    this.charge(`${year}-12-05`, 'oxalic', 'out', {
      name: names.treating,
      charge: `OX-${year}`,
      amount: used.oxalic,
    });
    this.charge(`${year}-06-20`, 'jars', 'in', {
      name: names.jars,
      amount:
        Math.ceil(((used.honey.flower + used.honey.forest) * 2) / 100) * 100,
      price: 0.62,
    });
    const harvested = addDays(used.harvestDate, 4);
    for (const kind of ['flower', 'forest'] as const) {
      const total = used.honey[kind];
      if (!total) continue;
      const lot = `${kind === 'forest' ? 'WH' : 'WB'}-${year}`;
      const bestbefore = `${year + 2}-07-31`;
      this.charge(harvested, kind, 'in', {
        name: names[kind],
        charge: lot,
        amount: total,
        bestbefore,
      });
      // Sales from August to December, about 90% of the honey.
      const sold = round(total * 0.9);
      const weights = Array.from({ length: random.int(4, 6) }, () =>
        random.float(0.5, 1.5, 2),
      );
      const sum = weights.reduce((value, weight) => value + weight, 0);
      let left = sold;
      weights.forEach((weight, index) => {
        const amount =
          index === weights.length - 1 ? left : round((sold * weight) / sum);
        left = round(left - amount);
        const month = 8 + Math.floor((index * 5) / weights.length);
        this.charge(
          `${year}-${pad(month)}-${pad(random.int(1, 28))}`,
          kind,
          'out',
          {
            name: random.pick(names.sale),
            charge: lot,
            amount,
            price: kind === 'forest' ? 18 : 15,
            bestbefore,
          },
        );
      });
    }
  }

  todos(year: number) {
    for (const [monthDay, name] of this.text.todos) {
      const date = `${year}-${monthDay}`;
      this.add('todos', {
        name,
        date,
        done: date < this.today,
        ...this.stamps(addDays(date, -14)),
      });
    }
    const date = `${year}-04-01`;
    this.add('todos', {
      name: this.text.forestTodo,
      date,
      done: date < this.today,
      apiary_id: this.apiaryId(FOREST_APIARY),
      ...this.stamps(addDays(date, -14)),
    });
  }

  /** Readings of the scale every 6 hours, from 1 January of the first year. */
  scale(years: number[]) {
    const { random } = this;
    const readings: DemoScaleReading[] = [];
    let weight = 42;
    for (const year of years) {
      const start = dayjs(`${year}-01-01`);
      const days = start.add(1, 'year').diff(start, 'day');
      const deltas: number[] = [];
      for (let day = 0; day < days; day++) {
        const date = start.add(day, 'day');
        const month = date.month();
        const flow = MONTH_WEIGHT[month] > 0.1 ? 0.25 : 0.03;
        deltas.push(
          MONTH_WEIGHT[month] +
            random.normal(0, flow) +
            (this.scaleEvents.get(date.format('YYYY-MM-DD')) ?? 0),
        );
      }
      // The hive weighs the same at the start of each year.
      const drift = deltas.reduce((sum, value) => sum + value, 0) / days;
      for (let day = 0; day < days; day++) {
        const date = start.add(day, 'day');
        const month = date.month();
        const delta = deltas[day] - drift;
        const dayOffset = random.normal(0, 3);
        let rain = random.chance(MONTH_RAIN_CHANCE[month])
          ? random.float(1, 18)
          : 0;
        for (const hour of [0, 6, 12, 18]) {
          // Foragers are out at noon in the season.
          const away = hour === 12 && month >= 3 && month <= 8 ? 0.6 : 0;
          const temperature =
            MONTH_TEMPERATURE[month] +
            dayOffset -
            4 * Math.cos(((hour - 3) / 24) * 2 * Math.PI);
          const slotRain = rain > 0 && random.chance(0.5) ? rain : 0;
          rain -= slotRain;
          readings.push({
            datetime: `${date.format('YYYY-MM-DD')} ${pad(hour)}:00:00`,
            weight: round(weight + delta * (hour / 24) - away, 2),
            temp1: round(temperature, 2),
            humidity: round(
              clamp(
                75 +
                  (hour === 12 ? -15 : 5) +
                  (slotRain ? 15 : 0) +
                  random.normal(0, 5),
                30,
                99,
              ),
              2,
            ),
            rain: round(slotRain, 2),
          });
        }
        weight += delta;
      }
    }
    return readings;
  }
}

/**
 * Generates the demo company data for the three years up to the year of
 * `today` (YYYY-MM-DD).
 */
export function generateDemoData(
  language: DemoLanguage,
  today: string,
): DemoData {
  const year = Number(today.slice(0, 4));
  const years = [year - 2, year - 1, year];
  const generator = new Generator(language, today);
  generator.options();
  generator.apiaries();
  generator.startHives(year - 2);
  for (const value of years) generator.year(value);
  return {
    companyName: generator.text.company,
    data: generator.data,
    rearings: generator.rearings,
    scale: {
      name: generator.text.scale,
      hive_id: generator.scaleHive.id,
      readings: generator.scale(years),
    },
  };
}
