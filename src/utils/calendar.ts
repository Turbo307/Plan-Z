import { dateKey } from "./activity";

export const WEEKDAY_INITIALS = ["L", "M", "X", "J", "V", "S", "D"];

export function monthDates(date: Date): Date[] {
  return Array.from({ length: new Date(date.getFullYear(), date.getMonth() + 1, 0, 12).getDate() },
    (_, index) => new Date(date.getFullYear(), date.getMonth(), index + 1, 12));
}
export function monthGrid(date: Date): (Date | null)[] {
  const days: (Date | null)[] = monthDates(date);
  const offset = (days[0]!.getDay() + 6) % 7;
  days.unshift(...Array<null>(offset).fill(null));
  while (days.length % 7) days.push(null);
  return days;
}
export function addMonths(date: Date, amount: number): Date {
  const first = new Date(date.getFullYear(), date.getMonth() + amount, 1, 12);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), last), 12);
}
export function monthRange(date: Date) {
  const days = monthDates(date);
  return { start: dateKey(days[0]), end: dateKey(days[days.length - 1]) };
}
