import { useState, type CSSProperties } from 'react';
import { House, Navigation, Search } from 'lucide-react';
import { useNav } from '../../app/nav';
import { backTarget, mapsHref, withFrom } from '../../app/paths';
import { Modal } from '../../components/Modal';
import { Big, Empty, Foot, Page, Part, Title } from '../../components/Page';
import { Photo } from '../../components/Photo';
import { ReadAloudButton } from '../../components/Sound';
import { Button, LinkButton } from '../../components/ui';
import { useStore } from '../../lib/store';
import type { FamiliarSpace, Hotspot } from '../../lib/types';

/** "14 Elm Street, Riverton" as its first line, which is what matters most, and the rest. */
function addressLines(address: string): [string, string] {
  const [first, ...rest] = address.split(/\s*[,\n]\s*/).filter(Boolean);
  return [first ?? '', rest.join(', ')];
}

export function HomeFull() {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const [confirmMaps, setConfirmMaps] = useState(false);
  const home = data.home;
  const back = backTarget(route);
  const address = home.address.trim();
  const cue = home.cue.trim();
  const facts = (home.facts ?? []).map((f) => f.trim()).filter(Boolean);
  const landmarks = home.landmarks.map((l) => l.trim()).filter(Boolean);
  // Photos of places with nothing pointed out in them. The rest show in "Where is my…?".
  const places = home.spaces.filter((s) => s.photo && !s.hotspots.some((h) => h.label.trim()));
  const hasThings = home.spaces.some((s) => s.hotspots.some((h) => h.label.trim()));
  const hasMore = !!(facts.length || landmarks.length || places.length || address);
  const here = withFrom('/home', route);

  if (route.more) {
    return (
      <Page tint="home" bar="today" back={{ label: 'Back to Home', onClick: () => navigate(here) }}>
        <Title>More about home</Title>
        {facts.length ? (
          <Part title="About my home">
            <ul className="facts">
              {facts.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </Part>
        ) : null}
        {landmarks.length ? (
          <Part title="Near my home">
            <ul className="facts">
              {landmarks.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </Part>
        ) : null}
        {places.map((s) => (
          <Part key={s.id} title={s.label || 'A familiar place'}>
            <Photo photo={s.photo} className="page-photo" />
          </Part>
        ))}
        <ReadAloudButton text={[...facts, ...landmarks].join(' ')} />
        {address ? (
          <Big icon={Navigation} onClick={() => setConfirmMaps(true)}>
            See it on a map
          </Big>
        ) : null}
        {confirmMaps ? (
          <Modal title="Open your address in maps?" onClose={() => setConfirmMaps(false)}>
            <div className="modal-body">
              <p>This opens your maps app with your home address. Your address leaves RememberMe when you do this.</p>
            </div>
            <div className="modal-actions">
              <LinkButton href={mapsHref(address)} variant="primary" icon={Navigation} newTab onClick={() => setConfirmMaps(false)}>
                Open maps
              </LinkButton>
              <Button onClick={() => setConfirmMaps(false)} data-autofocus>
                Not now
              </Button>
            </div>
          </Modal>
        ) : null}
      </Page>
    );
  }

  const [street, town] = addressLines(address);
  return (
    <Page
      tint="home"
      bar="today"
      label="Home"
      back={{ label: back.label, onClick: () => navigate(back.path) }}
      more={hasMore ? { label: 'More about home', onClick: () => navigate(`${here}&more=1`) } : undefined}
    >
      {home.photo ? <Photo photo={home.photo} className="page-photo" /> : null}
      <Title className={cue ? 'cue' : undefined}>{cue || home.label.trim() || 'Home'}</Title>
      {address ? (
        <div className="address">
          <p>My address</p>
          <p className="address-street">{street}</p>
          {town ? <p className="address-town">{town}</p> : null}
        </div>
      ) : null}
      {!home.photo && !cue && !address && !hasThings && !hasMore ? (
        <Empty icon={House} title="Nothing here yet">
          A photo of your home, your address and where things are will be here. A helper can add them in Helper setup.
        </Empty>
      ) : null}
      <Foot>
        <ReadAloudButton text={[cue, address ? `My address is ${address}.` : ''].filter(Boolean).join(' ')} />
        {hasThings ? (
          <Big icon={Search} className="snug" onClick={() => navigate(withFrom('/home/places', route))}>
            Where is my…?
          </Big>
        ) : null}
      </Foot>
    </Page>
  );
}

/** Points to something on a photo of the room it lives in. */
export function WhereIsMy() {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const things = data.home.spaces.flatMap((space) => space.hotspots.filter((h) => h.label.trim()).map((thing) => ({ space, thing })));
  const [chosen, setChosen] = useState<string | null>(null);
  /** The photo's width for its height, so it can be made to fit. */
  const [shape, setShape] = useState(4 / 3);
  const shown: { space: FamiliarSpace; thing: Hotspot } | undefined =
    things.find((t) => t.thing.id === (chosen ?? route.item)) ?? things.find((t) => t.space.id === route.id) ?? things[0];
  const howTo = data.routines.find((r) => r.id === shown?.thing.routineId && r.steps.length);
  const back = { label: 'Back to Home', onClick: () => navigate(withFrom('/home', route)) };

  if (!shown) {
    return (
      <Page tint="home" bar="today" back={back}>
        <Title>Where is my…?</Title>
        <Empty icon={Search} title="Nothing here yet">
          Where to find your things will be here. A helper can add them in Helper setup.
        </Empty>
      </Page>
    );
  }

  const { space, thing } = shown;
  return (
    <Page tint="home" bar="today" back={back} className="where">
      <Title>Where is my…?</Title>
      {space.photo ? (
        <div
          className="where-photo"
          style={{ '--shape': shape } as CSSProperties}
          onLoadCapture={(e) => {
            const img = e.target as HTMLImageElement;
            if (img.naturalHeight) setShape(img.naturalWidth / img.naturalHeight);
          }}
        >
          <Photo photo={space.photo} />
          {/* Kept a little way in, so the ring is never cut off by the edge. */}
          <span style={{ left: `clamp(2.25rem, ${thing.x}%, 100% - 2.25rem)`, top: `clamp(2.25rem, ${thing.y}%, 100% - 2.25rem)` }} aria-hidden />
        </div>
      ) : null}
      <p className="where-words" aria-live="polite">
        <span className="sr-only">{thing.label}: </span>
        {thing.detail.trim() || `In this photo of ${space.label.trim() || 'my home'}.`}
      </p>
      {howTo ? (
        <Big look="line" className="snug" onClick={() => navigate(withFrom(`/routine/${howTo.id}`, route))}>
          {howTo.title}
        </Big>
      ) : null}
      <div className="where-choices" role="group" aria-label="Where is my…?">
        {things.map((t) => (
          <button key={t.thing.id} type="button" aria-pressed={t.thing === thing} onClick={() => setChosen(t.thing.id)}>
            {t.thing.label}
          </button>
        ))}
      </div>
    </Page>
  );
}

/** A photo with numbered highlights, for Helper setup. */
export function HotspotPhoto({
  space,
  selectedId,
  onSelect,
  onPhotoClick,
  placing = false,
}: {
  space: { photo: { id: string; alt: string } | null; hotspots: Array<{ id: string; x: number; y: number; label: string }> };
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Used by the editor to place a new highlight. Receives percentages. */
  onPhotoClick?: (x: number, y: number) => void;
  /** The next tap says where a highlight goes, even on top of another one. */
  placing?: boolean;
}) {
  return (
    <div
      className={`hotspot-wrap${onPhotoClick ? ' is-editing' : ''}${placing ? ' is-placing' : ''}`}
      onClick={(e) => {
        if (!onPhotoClick || (e.target as HTMLElement).closest('.hotspot')) return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        onPhotoClick(Math.round(Math.min(98, Math.max(2, x)) * 10) / 10, Math.round(Math.min(96, Math.max(4, y)) * 10) / 10);
      }}
    >
      <Photo photo={space.photo} className="photo-hotspot" missingText="No photo of this place yet" />
      {space.photo
        ? space.hotspots.map((h, i) => (
            <button
              key={h.id}
              type="button"
              className={`hotspot${h.id === selectedId ? ' is-selected' : ''}`}
              style={{ left: `${h.x}%`, top: `${h.y}%` }}
              aria-label={`${i + 1}: ${h.label}`}
              aria-pressed={h.id === selectedId}
              onClick={() => onSelect(h.id)}
            >
              {i + 1}
            </button>
          ))
        : null}
    </div>
  );
}
