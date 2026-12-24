import { describe, expect, it } from 'vitest';
import {
  dayWords,
  daysLabel,
  finishedToday,
  formatBirthday,
  isBirthday,
  nextWith,
  peopleIn,
  pickForDay,
  plainTime,
  toggleDone,
  isValidTime, nextUp, partOfDay, pausedStep, todayEntries, upNext } from '../lib/schedule';
import { dayKey, noteUntil, timeInNote } from '../lib/schedule';
import { demoAppData } from '../lib/seed';
import { splitStep } from '../screens/companion/RoutineViews';

describe('schedule', () => {
  const data = demoAppData();
  const entries = todayEntries(data.schedule, data.routines, new Date(2026, 10, 15));

  it('merges plain items and timed routines in time order', () => {
    expect(entries.map((e) => e.time)).toEqual(['08:00', '10:30', '12:00', '15:00', '18:00', '21:30']);
    const timed = data.routines.map((r) => (r.id === 'routine-go-out' ? { ...r, scheduleTime: '10:00' } : r));
    const all = todayEntries(data.schedule, timed, new Date(2026, 10, 15));
    expect(all.map((e) => e.time)).toEqual(['08:00', '10:00', '10:30', '12:00', '15:00', '18:00', '21:30']);
    expect(all[1]).toMatchObject({ label: 'Get ready to go out', routineId: 'routine-go-out' });
  });

  it('offers steps to get ready until they are done that day, and never ones that are gone', () => {
    const now = new Date(2026, 10, 15, 9, 0);
    const walk = (routines: typeof data.routines, at = now) => todayEntries(data.schedule, routines, at).find((e) => e.time === '10:30')!.prepId;
    expect(walk(data.routines)).toBe('routine-go-out');
    const finished = data.routines.map((r) => ({ ...r, progress: { stepIndex: r.steps.length, updatedAt: now.getTime() } }));
    expect(walk(finished)).toBeNull();
    expect(walk(finished, new Date(2026, 10, 16, 9, 0))).toBe('routine-go-out');
    expect(walk([])).toBeNull();
  });

  it('says times the short way, as a clock face does', () => {
    expect(['00:05', '08:00', '12:30', '15:00'].map((t) => plainTime(t))).toEqual(['12:05', '8:00', '12:30', '3:00']);
    expect(plainTime(new Date(2026, 10, 15, 14, 10))).toBe('2:10');
  });

  it('shows the first sentence of a step large, and the rest as detail', () => {
    expect(splitStep('Pick up your keys. They are in the blue bowl.')).toEqual(['Pick up your keys.', 'They are in the blue bowl.']);
    expect(splitStep('Ring Mrs. Hall at noon')).toEqual(['Ring Mrs. Hall at noon', '']);
    expect(splitStep('  Lock the door.  ')).toEqual(['Lock the door.', '']);
  });

  it('keeps items and routines to their days, and shows those without days every day', () => {
    const schedule = {
      lockedCue: '',
      note: null,
      items: [
        { id: 'a', time: '09:00', label: 'Breakfast' },
        { id: 'b', time: '15:00', label: 'Tea with Maya', days: [4] },
        { id: 'c', time: '16:00', label: 'Post', days: [] },
      ],
    };
    const routines = [{ ...data.routines[0], scheduleTime: '10:00', days: [0, 6] }];
    const labels = (day: number) => todayEntries(schedule, routines, new Date(2026, 10, day)).map((e) => e.label);
    expect(labels(16)).toEqual(['Breakfast', 'Post']); // Monday
    expect(labels(19)).toEqual(['Breakfast', 'Tea with Maya', 'Post']); // Thursday
    expect(labels(22)).toEqual(['Breakfast', 'Get ready to go out', 'Post']); // Sunday
  });

  it('names the days in week order, from Monday', () => {
    expect(daysLabel(undefined)).toBe('Every day');
    expect(daysLabel([])).toBe('Every day');
    expect(daysLabel([0, 4, 1])).toBe('Mon, Thu, Sun');
    expect(daysLabel([6])).toBe('Saturdays');
  });

  it('keeps something for one day to that day', () => {
    const today = new Date(2026, 10, 5, 9, 0);
    const once = { ...data.schedule, items: [{ id: 'visit', time: '15:00', label: 'A visit', date: dayKey(today) }] };
    expect(dayKey(today)).toBe('2026-11-05');
    expect(todayEntries(once, [], today).map((e) => e.label)).toEqual(['A visit']);
    // Not tomorrow, and not the same weekday next week.
    expect(todayEntries(once, [], new Date(2026, 10, 6, 9, 0))).toEqual([]);
    expect(todayEntries(once, [], new Date(2026, 10, 12, 9, 0))).toEqual([]);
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
      const { entry, isNow } = upNext(entries, new Date(2026, 10, 15, h, m));
      return [entry?.time, isNow];
    };
    expect(at(11, 59)).toEqual(['12:00', false]);
    expect(at(12, 0)).toEqual(['12:00', true]);
    expect(at(12, 29)).toEqual(['12:00', true]);
    expect(at(12, 30)).toEqual(['15:00', false]);
    expect(at(10, 30)).toEqual(['10:30', true]);
    expect(at(23, 0)).toEqual([undefined, false]);
  });

  it('keeps something longer as now for its whole length, with shorter things in the middle', () => {
    const items = [
      { id: 'choir', time: '14:00', label: 'Choir', minutes: 120 },
      { id: 'tea', time: '14:30', label: 'Tea' },
      { id: 'supper', time: '18:00', label: 'Supper' },
    ];
    const at = (h: number, m: number) => {
      const now = new Date(2026, 10, 15, h, m);
      const { entry, isNow } = upNext(todayEntries({ lockedCue: '', note: null, items }, [], now), now);
      return [entry?.label, isNow];
    };
    expect(at(14, 10)).toEqual(['Choir', true]);
    expect(at(14, 40)).toEqual(['Tea', true]);
    expect(at(15, 30)).toEqual(['Choir', true]);
    expect(at(16, 0)).toEqual(['Supper', false]);
  });

  it('finds everyone named in a plan item', () => {
    const people = [{ name: 'Maya' }, { name: 'Sam' }, { name: 'May' }, { name: ' ' }];
    expect(peopleIn("Lunch with Maya and Sam's boys", people).map((p) => p.name)).toEqual(['Maya', 'Sam']);
    expect(peopleIn('Lunch', people)).toEqual([]);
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
      new Date(2026, 10, 15),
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

describe('the time a note mentions', () => {
  const at = (text: string, hour = 9, minute = 0) => timeInNote(text, new Date(2026, 10, 14, hour, minute));

  it('finds it, meaning the afternoon unless it says so', () => {
    expect(at('Maya is coming at 3:00. Your coat is by the door.')).toBe('15:00');
    expect(at('The nurse comes at 11')).toBe('11:00');
    expect(at('Back by 4.30pm')).toBe('16:30');
    expect(at('Lunch is at 12')).toBe('12:00');
    expect(at('The train is at 17:45')).toBe('17:45');
    expect(at('Ring me at 8', 14)).toBe('20:00');
  });

  it('leaves alone what is not a time, or has gone', () => {
    expect(at('Take 2 tablets with food.')).toBe('');
    expect(at('The number is 07700 900123')).toBe('');
    expect(at('Flat 12, at 99 Elm Street')).toBe('');
    expect(at('I left at 8am')).toBe('');
    expect(at('Sam comes at 3:00', 16)).toBe('');
  });
});

describe('ticking off the plan', () => {
  it('counts only on the day, moves Next up on, and can be undone', () => {
    const data = demoAppData();
    const noon = new Date(2026, 10, 16, 12, 5);
    const lunch = (s = data.schedule, now = noon) => todayEntries(s, [], now).find((e) => e.label === 'Lunch')!;
    const ticked = toggleDone(data.schedule, lunch(), noon);
    expect(lunch(ticked).doneAt).toBe(noon.getTime());
    expect(upNext(todayEntries(ticked, [], noon), noon).entry?.label).toBe('Tea with Maya');
    expect(lunch(ticked, new Date(2026, 10, 17, 12, 5)).doneAt).toBeNull();
    expect(lunch(toggleDone(ticked, lunch(ticked), noon)).doneAt).toBeNull();
  });
});

describe('people through the week', () => {
  it('finds when someone is next in the plan, by whole name', () => {
    const { schedule } = demoAppData();
    const items = [
      { id: 'a', time: '15:00', label: 'Tea with Maya', days: [4] },
      { id: 'b', time: '10:00', label: "Sam's visit", days: [1] },
    ];
    const at = (name: string, day: number, h: number) => {
      const now = new Date(2026, 10, day, h);
      const next = nextWith(name, { ...schedule, items }, [], now);
      return next && `${next.entry.label} ${dayWords(next.day, now)}`;
    };
    expect(at('Maya', 19, 9)).toBe('Tea with Maya today'); // Thursday
    expect(at('maya', 18, 9)).toBe('Tea with Maya tomorrow');
    expect(at('Maya', 16, 9)).toBe('Tea with Maya on Thursday');
    expect(at('Sam', 15, 9)).toBe("Sam's visit tomorrow");
    expect(at('May', 19, 9)).toBeNull();
    expect(at('', 19, 9)).toBeNull();
  });

  it('knows birthdays without showing the year', () => {
    expect(isBirthday('1970-03-14', new Date(2027, 2, 14, 9))).toBe(true);
    expect(isBirthday('1970-03-14', new Date(2027, 2, 15))).toBe(false);
    expect(isBirthday('1972-02-29', new Date(2027, 2, 1))).toBe(true);
    expect(isBirthday(undefined, new Date())).toBe(false);
    expect(formatBirthday('1972-02-29')).toMatch(/29/);
    expect(formatBirthday('1972-02-29')).not.toMatch(/19|20/);
  });

  it("keeps the day's pick all day, then changes it", () => {
    const pick = (day: number, h: number) => pickForDay(['a', 'b', 'c'], new Date(2026, 10, day, h));
    expect(pick(16, 0)).toBe(pick(16, 23));
    expect(new Set([pick(16, 9), pick(17, 9), pick(18, 9)]).size).toBe(3);
    expect(pickForDay([], new Date())).toBeUndefined();
  });
});
