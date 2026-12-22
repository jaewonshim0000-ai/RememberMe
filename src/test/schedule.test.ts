import { describe, expect, it } from 'vitest';
import { finishedToday, isValidTime, nextUp, partOfDay, pausedStep, todayEntries, upNext } from '../lib/schedule';
import { noteUntil } from '../lib/schedule';
import { demoAppData } from '../lib/seed';

describe('schedule', () => {
  const data = demoAppData();
  const entries = todayEntries(data.schedule, data.routines);

  it('merges plain items and timed routines in time order', () => {
    expect(entries.map((e) => e.time)).toEqual(['08:00', '08:30', '10:00', '10:30', '12:00', '15:00', '18:00', '21:30']);
    expect(entries.find((e) => e.time === '10:00')).toMatchObject({ label: 'Get ready to go out', routineId: 'routine-go-out' });
  });

  it('finds the next entry at or after now', () => {
    expect(nextUp(entries, new Date(2026, 10, 15, 11, 59))?.label).toBe('Lunch');
    expect(nextUp(entries, new Date(2026, 10, 15, 12, 0))?.label).toBe('Lunch');
    expect(nextUp(entries, new Date(2026, 10, 15, 7, 0))?.label).toBe('Breakfast');
  });

  it('returns null once everything has passed', () => {
    expect(nextUp(entries, new Date(2026, 10, 15, 23, 0))).toBeNull();
  });

  it('shows what started in the last 30 minutes as now, until something newer starts', () => {
    const at = (h: number, m: number) => {
      const { entry, isNow } = upNext(entries, data.routines, new Date(2026, 10, 15, h, m));
      return [entry?.time, isNow];
    };
    expect(at(11, 59)).toEqual(['12:00', false]);
    expect(at(12, 0)).toEqual(['12:00', true]);
    expect(at(12, 29)).toEqual(['12:00', true]);
    expect(at(12, 30)).toEqual(['15:00', false]);
    expect(at(10, 30)).toEqual(['10:30', true]);
    expect(at(23, 0)).toEqual([undefined, false]);
  });

  it('counts a pause or a finish only on the day it happened', () => {
    const today = new Date(2026, 10, 15, 9, 0);
    const tomorrow = new Date(2026, 10, 16, 9, 0);
    const routine = data.routines[0];
    const paused = { ...routine, progress: { stepIndex: 2, updatedAt: today.getTime() } };
    const finished = { ...routine, progress: { stepIndex: routine.steps.length, updatedAt: today.getTime() } };
    expect(pausedStep(paused, today)).toBe(2);
    expect(pausedStep(paused, tomorrow)).toBeNull();
    expect(pausedStep(finished, today)).toBeNull();
    expect(finishedToday(finished, today)).toBe(true);
    expect(finishedToday(finished, tomorrow)).toBe(false);
    expect(finishedToday({ ...routine, progress: null }, today)).toBe(false);
  });

  it('calls 10 pm to 5 am night', () => {
    const part = (h: number, m = 0) => partOfDay(new Date(2026, 10, 15, h, m));
    expect([part(4, 59), part(5), part(12), part(18), part(21, 59), part(22)]).toEqual([
      'night', 'morning', 'afternoon', 'evening', 'evening', 'night',
    ]);
  });

  it('ignores invalid times and blank labels', () => {
    const list = todayEntries(
      { lockedCue: '', note: null, items: [{ id: 'a', time: '25:00', label: 'Bad' }, { id: 'b', time: '09:00', label: '  ' }, { id: 'c', time: '09:00', label: 'Ok' }] },
      [],
    );
    expect(list.map((e) => e.label)).toEqual(['Ok']);
    expect(isValidTime('9:00')).toBe(false);
    expect(isValidTime('09:00')).toBe(true);
  });
});

describe('noteUntil', () => {
  const now = new Date(2026, 10, 14, 9, 0);

  it('ends at the end of today when no time is given', () => {
    expect(noteUntil('', now)).toBe(new Date(2026, 10, 14, 23, 59, 59, 999).getTime());
  });

  it('ends at a later time today', () => {
    expect(noteUntil('11:30', now)).toBe(new Date(2026, 10, 14, 11, 30).getTime());
  });

  it('means tomorrow when the time has already passed today', () => {
    expect(noteUntil('08:15', now)).toBe(new Date(2026, 10, 15, 8, 15).getTime());
  });
});
