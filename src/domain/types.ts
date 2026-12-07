/** Calendar date without time, always `YYYY-MM-DD`, interpreted in the user's time zone. */
export type LocalDate = string;

export type WeekStart = 'monday' | 'sunday';

/** 0 = Monday … 6 = Sunday (ISO order, independent of the user's week start). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const CATEGORIES = ['health', 'mind', 'learning', 'home', 'social'] as const;
export type Category = (typeof CATEGORIES)[number];

export const HABIT_COLORS = ['whisky', 'oak', 'amber', 'sage', 'clay', 'slate'] as const;
export type HabitColor = (typeof HABIT_COLORS)[number];

export type ScheduleType = 'daily' | 'days' | 'times';

export interface Schedule {
  type: ScheduleType;
  /** Weekdays for `days` schedules, otherwise null. */
  days: Weekday[] | null;
  /** Target for `times` schedules, otherwise null. */
  timesPerWeek: number | null;
  /** Missed scheduled days per week that are excused. Ignored for `times`. */
  restDaysPerWeek: number;
}

/** A schedule that applies from `effectiveFrom` until the next version. */
export interface ScheduleVersion extends Schedule {
  effectiveFrom: LocalDate;
}

/** An archived period. `to === null` means the habit is archived right now. */
export interface Pause {
  from: LocalDate;
  to: LocalDate | null;
}

export interface Habit {
  id: string;
  name: string;
  category: Category;
  color: HabitColor;
  reminder: string | null;
  startDate: LocalDate;
  why: string;
  order: number;
  schedules: ScheduleVersion[];
  pauses: Pause[];
  createdAt: string;
  updatedAt: string;
}

export interface Checkin {
  habitId: string;
  date: LocalDate;
}

export interface Note {
  id: string;
  habitId: string;
  date: LocalDate;
  text: string;
  createdAt: string;
}

export const SEVERITIES = ['low', 'medium', 'high'] as const;
export type Severity = (typeof SEVERITIES)[number];

/** A one-off to-do. Unfinished dated tasks stay on Today as overdue until done. */
export interface Task {
  id: string;
  title: string;
  /** Optional details, shown in the details popup. */
  notes: string;
  /** Optional due date. Undated tasks only appear in the Tasks section. */
  date: LocalDate | null;
  /** Optional time `HH:MM`; only set when there is a date. */
  time: string | null;
  severity: Severity | null;
  /** The day it was checked off, or null while open. */
  doneOn: LocalDate | null;
  createdAt: string;
  updatedAt: string;
}

/** What the task editor produces. */
export interface TaskDraft {
  title: string;
  notes: string;
  date: LocalDate | null;
  time: string | null;
  severity: Severity | null;
}

/** Colour palettes the app can be shown in (see src/index.css). */
export const PALETTES = ['oat', 'graphite', 'sage', 'indigo'] as const;
export type Palette = (typeof PALETTES)[number];

/** Settings the user controls; part of every export. */
export interface ProfileSettings {
  name: string;
  timezone: string;
  weekStart: WeekStart;
  defaultRestDays: number;
  showStreaks: boolean;
  celebrate: boolean;
  /** Synced across devices. Null until first chosen, so a device's earlier choice can move into the account. */
  palette: Palette | null;
}

export interface Profile extends ProfileSettings {
  id: string;
  email: string;
  avatarUrl: string | null;
  onboarded: boolean;
  lastExportAt: string | null;
  createdAt: string;
}

/** Everything a user owns, as moved by export / import. */
export interface Snapshot {
  profile: ProfileSettings;
  habits: Habit[];
  checkins: Checkin[];
  notes: Note[];
  tasks: Task[];
}

/** What the habit editor produces. */
export interface HabitDraft {
  name: string;
  category: Category;
  color: HabitColor;
  schedule: Schedule;
  startDate: LocalDate;
  reminder: string | null;
  why: string;
}
