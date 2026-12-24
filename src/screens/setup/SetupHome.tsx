import { useState } from 'react';
import { DoorOpen, LampDesk, MapPin, Move, Plus, Trash2 } from 'lucide-react';
import { useNav } from '../../app/nav';
import { Field, ListField, PhotoField, TextArea, TextField } from '../../components/fields';
import { Big } from '../../components/Page';
import { Button, Card } from '../../components/ui';
import { newId } from '../../lib/defaults';
import { showing, tidyApprovals } from '../../lib/shows';
import { useStore } from '../../lib/store';
import type { AppData, FamiliarSpace, Hotspot, Place } from '../../lib/types';
import { HotspotPhoto } from '../companion/HomeViews';
import { EditFold, EditPage, HelperPage, Lead, RemoveButton, SectionTitle, ThingList, useDraft, useWho } from './common';

const HOME = { words: 'Home', path: '/setup/home' };

/** Changes the home, and stops showing anything that has gone from it. */
const withHome = (patch: Partial<Place>) => (d: AppData) => {
  const home = { ...d.home, ...patch };
  return { home, approvals: tidyApprovals({ ...d, home }) };
};
const lines = (items: string[] | undefined) => (items ?? []).map((i) => i.trim()).filter(Boolean);

export function SetupHome() {
  const { data } = useStore();
  const { navigate } = useNav();
  const who = useWho();
  const { home } = data;
  const things = (n: number) => (n ? `${n} ${n === 1 ? 'thing' : 'things'} to find` : 'Nothing marked yet');
  return (
    <HelperPage
      className="is-close"
      title="Home"
      sub={`How ${who.name} knows where ${who.they} ${who.verb('are', 'is')}.`}
      back={{ words: `${who.Name}’s pages`, path: '/setup/pages' }}
      tab="pages"
    >
      <ThingList
        things={[
          {
            id: 'door',
            lead: <Lead photo={home.photo} icon={DoorOpen} shade="blue" />,
            name: 'Front door',
            // The clue as they'd say it, without the words everyone's starts with.
            sub: home.cue.trim().replace(/\.$/, '').replace(/^my front door is (.)/i, (_, c: string) => c.toUpperCase()) || (home.photo ? 'No clue yet' : 'No photo or clue yet'),
            warn: !home.cue.trim(),
            path: '/setup/home/door',
          },
          {
            id: 'address',
            lead: <Lead icon={MapPin} shade="blue" />,
            name: 'Address',
            sub: home.address.trim() || 'Not added yet',
            warn: !home.address.trim(),
            path: '/setup/home/address',
          },
          ...home.spaces.map((s) => ({
            id: s.id,
            lead: <Lead photo={s.photo} icon={LampDesk} shade="blue" />,
            name: s.label.trim() || 'A room',
            sub: s.photo ? things(s.hotspots.length) : 'No photo yet',
            warn: !s.photo || !s.hotspots.length,
            path: `/setup/home/${s.id}`,
          })),
        ]}
      />
      <Big icon={Plus} className="is-last" onClick={() => navigate('/setup/home/new')}>
        Add a room
      </Big>
    </HelperPage>
  );
}

export function SetupDoor() {
  const { data, save } = useStore();
  const who = useWho();
  const { draft, setDraft, dirty } = useDraft(() => ({ photo: data.home.photo, cue: data.home.cue }));
  const shows = showing(data, 'home').on;
  return (
    <EditPage title="Front door" back={HOME} dirty={dirty} onSave={() => save(withHome({ photo: draft.photo, cue: draft.cue.trim() }))}>
      <PhotoField
        label="A photo of it"
        hint="Choose one without the house number or street name, as it can show to anyone holding the phone."
        value={draft.photo}
        defaultAlt="My front door"
        onChange={(photo) => setDraft({ ...draft, photo })}
      />
      <TextField
        label={`How ${who.name} would know it`}
        placeholder="My front door is blue."
        value={draft.cue}
        maxLength={120}
        onChange={(cue) => setDraft({ ...draft, cue })}
      />
      {shows ? <p className="h-note">This shows without {who.their} numbers. You can change that in Settings.</p> : null}
    </EditPage>
  );
}

export function SetupAddress() {
  const { data, save } = useStore();
  const who = useWho();
  const { home } = data;
  const { draft, setDraft, dirty } = useDraft(() => ({ address: home.address, label: home.label, landmarks: home.landmarks, facts: home.facts ?? [] }));
  const shows = showing(data, 'address').on;
  return (
    <EditPage
      title="Address"
      sub={shows ? `It shows on ${who.their} help message, even without ${who.their} numbers. You can change that in Settings.` : `It stays hidden until ${who.they} ${who.verb('open', 'opens')} the app.`}
      back={HOME}
      dirty={dirty}
      onSave={() => save(withHome({ address: draft.address.trim(), label: draft.label.trim(), landmarks: lines(draft.landmarks), facts: lines(draft.facts) }))}
    >
      <TextArea label="The full address" value={draft.address} rows={2} maxLength={200} onChange={(address) => setDraft({ ...draft, address })} />
      <ListField
        label="What’s nearby"
        itemLabel="Landmark"
        addLabel="Add a landmark"
        items={draft.landmarks}
        placeholder="The red post box on the corner"
        onChange={(landmarks) => setDraft({ ...draft, landmarks })}
      />
      <ListField
        label="About living here"
        itemLabel="Home fact"
        addLabel="Add a fact"
        items={draft.facts}
        placeholder="I’ve lived here since 1968."
        onChange={(facts) => setDraft({ ...draft, facts })}
      />
      <TextField
        label={`What ${who.name} calls it`}
        placeholder="My home"
        value={draft.label}
        maxLength={60}
        onChange={(label) => setDraft({ ...draft, label })}
      />
    </EditPage>
  );
}

/** A room: its photo, and where the everyday things in it are. */
export function SetupSpace({ spaceId }: { spaceId: string }) {
  const { data, save } = useStore();
  const saved = data.home.spaces.find((s) => s.id === spaceId);
  const { draft, setDraft, dirty } = useDraft<FamiliarSpace>(() => saved ?? { id: newId('space'), label: '', photo: null, hotspots: [] });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** The one waiting for a tap on the photo, to say where it goes. Opening another one calls it off. */
  const [movingId, setMovingId] = useState<string | null>(null);
  const moving = movingId === selectedId ? draft.hotspots.find((x) => x.id === movingId) : undefined;

  const updateHotspot = (id: string, patch: Partial<Hotspot>) => setDraft((d) => ({ ...d, hotspots: d.hotspots.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));

  const addAt = (x: number, y: number) => {
    const spot: Hotspot = { id: newId('hs'), x, y, label: '', detail: '' };
    setDraft((d) => ({ ...d, hotspots: [...d.hotspots, spot] }));
    setSelectedId(spot.id);
  };
  const tapPhoto = (x: number, y: number) => {
    if (!moving) return addAt(x, y);
    updateHotspot(moving.id, { x, y });
    setMovingId(null);
  };

  return (
    <EditPage
      title={saved ? saved.label.trim() || 'A room' : 'Add a room'}
      back={HOME}
      dirty={dirty}
      missing={draft.label.trim() ? null : 'Say which room it is first.'}
      onSave={() => {
        const space: FamiliarSpace = {
          ...draft,
          label: draft.label.trim(),
          hotspots: draft.hotspots.map((x) => ({ ...x, label: x.label.trim() || 'Something', detail: x.detail.trim() })),
        };
        return save(({ home }) => ({
          home: { ...home, spaces: home.spaces.some((s) => s.id === space.id) ? home.spaces.map((s) => (s.id === space.id ? space : s)) : [...home.spaces, space] },
        }));
      }}
    >
      <TextField label="Which room?" placeholder="Kitchen" value={draft.label} onChange={(label) => setDraft((d) => ({ ...d, label }))} maxLength={60} />
      <PhotoField
        label="A wide photo of it"
        value={draft.photo}
        defaultAlt={draft.label.trim() ? `My ${draft.label.trim().toLowerCase()}` : 'A familiar room'}
        onChange={(photo) => setDraft((d) => ({ ...d, photo }))}
      />

      <SectionTitle>Where things are</SectionTitle>
      {draft.photo ? (
        <>
          <p className="h-sub" role="status">
            {moving
              ? `Now tap the photo where ${moving.label.trim() ? `“${moving.label.trim()}”` : 'it'} is.`
              : 'Tap the photo where something is kept. Tap a number to change it.'}
          </p>
          <HotspotPhoto space={draft} selectedId={selectedId} onSelect={setSelectedId} onPhotoClick={tapPhoto} placing={!!moving} />
          <Button icon={Plus} onClick={() => addAt(50, 50)}>
            Add something
          </Button>
        </>
      ) : (
        <Card>
          <p className="h-sub">Add the photo first, then tap it to mark things like glasses, keys or the tea tin.</p>
        </Card>
      )}
      <div className="h-list is-roomy">
        {draft.hotspots.map((x, i) => (
          <EditFold
            key={x.id}
            open={x.id === selectedId}
            onToggle={(open) => setSelectedId((id) => (open ? x.id : id === x.id ? null : id))}
            lead={
              <span className={`hotspot-num${x.id === selectedId ? ' is-selected' : ''}`} aria-hidden>
                {i + 1}
              </span>
            }
            title={x.label.trim() || 'Something new'}
            sub={x.detail}
          >
            <TextField label="What is it?" value={x.label} placeholder="Blue mug" onChange={(label) => updateHotspot(x.id, { label })} maxLength={60} />
            <TextField label="Where is it?" value={x.detail} placeholder="In the cupboard left of the window" onChange={(detail) => updateHotspot(x.id, { detail })} maxLength={160} />
            {data.routines.length ? (
              <Field id={`how-${x.id}`} label="How to use it" hint="Opens one of the step-by-steps.">
                <select
                  id={`how-${x.id}`}
                  className="input"
                  aria-describedby={`how-${x.id}-hint`}
                  value={data.routines.some((r) => r.id === x.routineId) ? x.routineId : ''}
                  onChange={(e) => updateHotspot(x.id, { routineId: e.target.value || undefined })}
                >
                  <option value="">None</option>
                  {data.routines.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title || 'No name yet'}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            <div className="move-tools">
              <Button
                size="md"
                block={false}
                icon={Move}
                onClick={() => {
                  setMovingId(moving ? null : x.id);
                  if (!moving) document.querySelector('.hotspot-wrap')?.scrollIntoView?.({ block: 'center' });
                }}
              >
                {moving?.id === x.id ? 'Leave it where it is' : 'Move it on the photo'}
              </Button>
              <Button
                size="md"
                variant="quiet"
                block={false}
                icon={Trash2}
                aria-label={`Remove ${x.label.trim() || 'it'}`}
                onClick={() => setDraft((d) => ({ ...d, hotspots: d.hotspots.filter((y) => y.id !== x.id) }))}
              >
                Remove
              </Button>
            </div>
          </EditFold>
        ))}
      </div>
      {saved ? (
        <RemoveButton
          what={saved.label.trim() || 'this room'}
          body="Its photo and everything marked on it go from this phone."
          back={HOME.path}
          onRemove={() => save(({ home }) => ({ home: { ...home, spaces: home.spaces.filter((s) => s.id !== draft.id) } }))}
        />
      ) : null}
    </EditPage>
  );
}
