export type RingType = 'short' | 'long';
export type Season = 'summer' | 'winter';

export interface BellSchedule {
  id: string;
  time: string; // HH:mm format
  label: string;
  type: RingType;
  repeats?: number;
  days: number[]; // 0 for Sunday, 1 for Monday, ..., 6 for Saturday
}

export interface SeasonalConfig {
  summerStart: { month: number; day: number };
  winterStart: { month: number; day: number };
}

export interface Holiday {
  id: string;
  name: string;
  month: number;
  day: number;
}

export interface SpecialEvent {
  id: string;
  name: string;
  month: number;
  day: number;
  schedule: BellSchedule[];
}

export interface AppConfig {
  seasonalConfig: SeasonalConfig;
  summerSchedule: BellSchedule[];
  winterSchedule: BellSchedule[];
  holidays: Holiday[];
  specialEvents: SpecialEvent[];
}

export const INITIAL_SCHEDULE: BellSchedule[] = [
  { id: '1', time: '08:00', label: 'School Start', type: 'long', days: [1, 2, 3, 4, 5, 6] },
  { id: '2', time: '08:45', label: '1st Period', type: 'short', repeats: 1, days: [1, 2, 3, 4, 5, 6] },
  { id: '3', time: '09:30', label: '2nd Period', type: 'short', repeats: 2, days: [1, 2, 3, 4, 5, 6] },
  { id: '4', time: '10:15', label: '3rd Period', type: 'short', repeats: 3, days: [1, 2, 3, 4, 5, 6] },
  { id: '5', time: '14:00', label: 'Departure', type: 'long', days: [1, 2, 3, 4, 5, 6] },
];

export const INITIAL_CONFIG: AppConfig = {
  seasonalConfig: {
    summerStart: { month: 4, day: 1 }, // April 1st
    winterStart: { month: 11, day: 1 }, // Nov 1st
  },
  summerSchedule: [...INITIAL_SCHEDULE],
  winterSchedule: INITIAL_SCHEDULE.map(s => ({
    ...s,
    time: s.time === '08:00' ? '09:00' : 
          s.time === '08:45' ? '09:45' :
          s.time === '09:30' ? '10:30' :
          s.time === '10:15' ? '11:15' :
          s.time === '14:00' ? '15:00' : s.time
  })),
  holidays: [
    { id: 'h1', name: 'Independence Day', month: 8, day: 15 },
    { id: 'h2', name: 'Gandhi Jayanti', month: 10, day: 2 },
    { id: 'h3', name: 'Christmas', month: 12, day: 25 },
  ],
  specialEvents: [
    {
      id: 's1',
      name: 'Republic Day',
      month: 1,
      day: 26,
      schedule: [
        { id: 'rep1', time: '08:30', label: 'Flag Hoisting', type: 'long', days: [0, 1, 2, 3, 4, 5, 6] },
        { id: 'rep2', time: '10:30', label: 'Ceremony End', type: 'short', repeats: 2, days: [0, 1, 2, 3, 4, 5, 6] },
      ]
    }
  ]
};

export const ARDUINO_PINS = {
  RELAY: 7,
  SDA: 'A4',
  SCL: 'A5',
};
