import { useNav } from '../app/nav';
import { useStore } from '../lib/store';
import { Photo } from './Photo';

/** The people a photo or song belongs with. Each opens that person's page. */
export function PeopleRow({ ids }: { ids: string[] | undefined }) {
  const { data } = useStore();
  const { navigate } = useNav();
  const people = data.contacts.filter((c) => c.name.trim() && ids?.includes(c.id));
  if (!people.length) return null;
  return (
    <div className="people-row">
      {people.map((c) => (
        <button key={c.id} type="button" className="person-chip" aria-label={`See ${c.name.trim()}`} onClick={() => navigate(`/family/${c.id}?from=today`)}>
          <Photo photo={c.photo && { id: c.photo.id, alt: '' }} kind="person" name={c.name} />
          <span>{c.name.trim()}</span>
        </button>
      ))}
    </div>
  );
}
