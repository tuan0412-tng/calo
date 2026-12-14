export type Meal = 'lunch' | 'dinner' | 'extra';
/** Đã kiểm · Tham khảo · Tự tạo */
export type Trust = 'weighed' | 'reference' | 'custom';
/** Bình thường · Tết/nghỉ diet · Đi nhậu */
export type DayMode = 'normal' | 'break' | 'drinking';
export type Activity = 1.2 | 1.375 | 1.465 | 1.55 | 1.725;
/** Thâm hụt 300 / 500 / 750 kcal */
export type Rate = 'slow' | 'medium' | 'fast';
export type Sex = 'male' | 'female';

export interface Macros {
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
}

export interface Unit {
  id: string;
  label: string;
  grams: number | null;
  macros: Macros;
  /** Khẩu phần "của tôi" (đã tự cân) */
  mine: boolean;
}

export interface AddOn {
  label: string;
  macros: Macros;
}

/** Thành phần của món ghép: bản chụp số tại lúc ghép */
export interface Component {
  foodId: string | null;
  name: string;
  amount: string;
  macros: Macros;
}

export interface Food {
  id: string;
  name: string;
  aliases: string[];
  units: Unit[];
  addOns: AddOn[];
  trust: Trust;
  /** Bữa quen: ghi 1 chạm */
  isCombo: boolean;
  components: Component[];
  favorite: boolean;
  lastEatenAt: string | null;
}

export interface Entry {
  id: string;
  /** YYYY-MM-DD theo giờ Việt Nam */
  date: string;
  meal: Meal;
  foodId: string | null;
  name: string;
  unitLabel: string;
  qty: number;
  addOns: string[];
  macros: Macros;
  createdAt: string;
}

export type NewEntry = Omit<Entry, 'id' | 'createdAt'>;

export interface Profile {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  goalKg: number;
  activity: Activity;
  rate: Rate;
  targets: Macros;
  tdee: number;
  checkinWeekday: number;
  reminders: string[];
  goalWaistCm: number | null;
  startDate: string;
}

export interface Weight {
  date: string;
  kg: number;
}

export interface Measurement {
  date: string;
  waistCm: number | null;
  neckCm: number | null;
}

export interface Day {
  date: string;
  trained: boolean;
  complete: boolean;
  mode: DayMode;
}

export interface Checkin {
  weekStart: string;
  avgKcal: number;
  avgProtein: number;
  daysComplete: number;
  trendStart: number;
  trendEnd: number;
  tdee: number;
  proposedKcal: number;
  status: 'pending' | 'accepted' | 'kept';
}

export interface Backup {
  version: 1;
  exportedAt: string;
  profile: Profile | null;
  foods: Food[];
  entries: Entry[];
  weights: Weight[];
  measurements: Measurement[];
  days: Day[];
  checkins: Checkin[];
}
