import { useMemo, useState } from 'react';
import { Check, Minus, Plus, RotateCcw } from 'lucide-react';
import { useNav } from '../../app/nav';
import { Photo } from '../../components/Photo';
import { Button, Heading, Screen, TopBar } from '../../components/ui';
import {
  buildDeck,
  fallbackPictures,
  flipCard,
  GAME_SIZES,
  isFaceUp,
  isFinished,
  newGame,
  personalPictures,
  type GamePicture,
  type GameState,
} from '../../lib/game';
import { speak, speechAvailable } from '../../lib/speech';
import { useStore } from '../../lib/store';
import type { GameCards } from '../../lib/types';

function Picture({ picture }: { picture: GamePicture }) {
  if (picture.photo) return <Photo photo={{ id: picture.photo.id, alt: '' }} className="game-picture" />;
  return <img className="photo game-picture" src={picture.src} alt="" />;
}

/** Three little stars for "You found them all!". */
function Stars() {
  return (
    <svg width="150" height="90" viewBox="0 0 150 90" aria-hidden>
      <path
        d="M75 8l9 19 21 3-15 15 4 21-19-10-19 10 4-21-15-15 21-3z"
        fill="#FFD45C"
        stroke="#E9B930"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M24 38l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z"
        fill="#F28CB1"
        stroke="#D9628E"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M126 38l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z"
        fill="#7CC4E8"
        stroke="#3E9BC9"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Photo match: find the pairs. No timer, no score, no losing. */
export function GameView() {
  const { data, save } = useStore();
  const { navigate } = useNav();
  const size = data.prefs.gameCards;
  const personal = useMemo(() => personalPictures(data), [data]);
  const fallback = useMemo(() => fallbackPictures(import.meta.env.BASE_URL ?? '/'), []);
  const [game, setGame] = useState<GameState>(() => newGame(buildDeck(personal, fallback, size)));
  const [announcement, setAnnouncement] = useState('');
  const [matchText, setMatchText] = useState('');
  const done = isFinished(game);

  const deal = (cards: GameCards) => {
    setGame(newGame(buildDeck(personal, fallback, cards)));
    setAnnouncement('');
    setMatchText('');
  };

  const changeSize = (cards: GameCards) => {
    save({ prefs: { ...data.prefs, gameCards: cards } }).catch(() => undefined);
    deal(cards);
  };

  const tap = (index: number) => {
    const result = flipCard(game, index);
    if (result.state === game) return;
    setGame(result.state);
    if (result.matched) {
      const finished = isFinished(result.state);
      setAnnouncement(finished ? `A match! ${result.matched.label}. You found them all!` : `A match! ${result.matched.label}.`);
      setMatchText(`A match! ${result.matched.label}.`);
      if (data.prefs.readAloud && speechAvailable()) speak(result.matched.label, () => undefined);
    } else {
      const card = result.state.cards[index];
      setAnnouncement(card.picture.label);
    }
  };

  const bigger = GAME_SIZES.find((s) => s > size);
  const smaller = [...GAME_SIZES].reverse().find((s) => s < size);
  const pictures = Array.from(new Map(game.cards.map((c) => [c.picture.key, c.picture])).values());

  const sizes = (
    <div className="game-sizes">
      {smaller ? (
        <Button size="md" icon={Minus} onClick={() => changeSize(smaller)}>
          Fewer cards
        </Button>
      ) : null}
      {bigger ? (
        <Button size="md" icon={Plus} onClick={() => changeSize(bigger)}>
          More cards
        </Button>
      ) : null}
    </div>
  );

  return (
    <Screen tone="game" top={<TopBar back={{ label: 'Back to Things to do', short: 'Back', onClick: () => navigate('/play') }} />} label="Photo match">
      {done ? (
        <div className="game-stars">
          <Stars />
          <Heading>You found them all!</Heading>
        </div>
      ) : (
        <Heading sub="Find the pairs. Take your time.">Photo match</Heading>
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      {done ? (
        <>
          <ul className="game-results" aria-label="The pictures you matched">
            {pictures.map((p) => (
              <li key={p.key} className="game-result">
                <Picture picture={p} />
                <span className="game-label">{p.label}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-game btn-xl btn-block" onClick={() => deal(size)}>
            <RotateCcw size={26} strokeWidth={2.5} aria-hidden />
            <span>Play again</span>
          </button>
        </>
      ) : (
        <>
          <div className={`game-grid game-grid-${game.cards.length}`}>
            {game.cards.map((card, i) => {
              const up = isFaceUp(game, i);
              const matched = game.matched.includes(i);
              return (
                <button
                  key={card.id}
                  type="button"
                  className={`game-card${up ? ' is-up' : ''}${matched ? ' is-matched' : ''}`}
                  aria-label={up ? `Card ${i + 1}, ${card.picture.label}${matched ? ', matched' : ''}` : `Card ${i + 1}, face down`}
                  aria-disabled={matched || undefined}
                  onClick={() => tap(i)}
                >
                  <span className="game-card-inner" aria-hidden>
                    <span className="game-card-back">?</span>
                    <span className="game-card-face">
                      {up ? <Picture picture={card.picture} /> : null}
                      <span className="game-label">{up ? card.picture.label : ''}</span>
                      {matched ? (
                        <span className="game-check">
                          <Check size={20} strokeWidth={3.5} />
                        </span>
                      ) : null}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {matchText ? (
            <p className="game-status" aria-hidden>
              {matchText}
            </p>
          ) : null}
        </>
      )}

      {sizes}
    </Screen>
  );
}
