import type { TodayNote } from '../lib/types';
import { useNow } from '../lib/useNow';

/** The words of today's note ("You're at the dentist…"), or null once it has ended. */
export function useTodayNote(note: TodayNote | null): string | null {
  const now = useNow();
  return note && note.text.trim() && now.getTime() < note.until ? note.text : null;
}

export function TodayNoteStrip({ note }: { note: TodayNote | null }) {
  const text = useTodayNote(note);
  return text ? (
    <p className="strip" role="note" aria-label="A note for today">
      {text}
    </p>
  ) : null;
}
