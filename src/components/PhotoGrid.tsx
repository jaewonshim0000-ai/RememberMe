import { useNav } from '../app/nav';
import type { Memory } from '../lib/types';
import { Photo } from './Photo';

/** Photos two across, each opening in Memories. */
export function PhotoGrid({ memories }: { memories: Memory[] }) {
  const { navigate } = useNav();
  return (
    <div className="photo-grid">
      {memories.map((m) => (
        <button key={m.id} type="button" onClick={() => navigate(`/memories/${m.id}`)}>
          <Photo photo={m.photo && { id: m.photo.id, alt: '' }} />
          <span>{m.title.trim() || 'A photo'}</span>
        </button>
      ))}
    </div>
  );
}
