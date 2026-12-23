import { useMemo, useState } from 'react';
import { Heart, RotateCcw } from 'lucide-react';
import { useNav } from '../../app/nav';
import { Big, Foot, Page, Title } from '../../components/Page';
import { Photo } from '../../components/Photo';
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
  if (picture.photo) return <Photo photo={{ id: picture.photo.id, alt: '' }} />;
  return <img className="photo" src={picture.src} alt="" />;
}

/** Photo match: find the pairs. No timer, no score, no losing. */
export function GameView() {
  const { data, save } = useStore();
  const { navigate } = useNav();
  const size = data.prefs.gameCards;
  const personal = useMemo(() => personalPictures(data), [data]);
  const fallback = useMemo(() => fallbackPictures(import.meta.env.BASE_URL ?? '/'), []);
  const [game, setGame] = useState<GameState>(() => newGame(buildDeck(personal, fallback, size)));
  /** What the last tap turned up. */
  const [found, setFound] = useState<{ label: string; pair: boolean } | null>(null);
  const done = isFinished(game);

  const deal = (cards: GameCards) => {
    setGame(newGame(buildDeck(personal, fallback, cards)));
    setFound(null);
  };

  const changeSize = (cards: GameCards) => {
    save({ prefs: { ...data.prefs, gameCards: cards } }).catch(() => undefined);
    deal(cards);
  };

  const tap = (index: number) => {
    const result = flipCard(game, index);
    if (result.state === game) return;
    setGame(result.state);
    const { label } = result.state.cards[index].picture;
    setFound({ label, pair: !!result.matched });
    if (result.matched && data.prefs.readAloud && speechAvailable()) speak(label, () => undefined);
  };

  const bigger = GAME_SIZES.find((s) => s > size);
  const smaller = [...GAME_SIZES].reverse().find((s) => s < size);
  const pictures = Array.from(new Map(game.cards.map((c) => [c.picture.key, c.picture])).values());

  const back = { label: 'Back to Things to do', onClick: () => navigate('/play') };

  if (done) {
    return (
      <Page tint="play" bar="enjoy" back={back} label="Photo match">
        <Title>You found them all!</Title>
        <ul className="photo-grid" aria-label="The pictures you matched">
          {pictures.map((p) => (
            <li key={p.key}>
              {p.path ? (
                <button type="button" onClick={() => navigate(p.path as string)}>
                  <Picture picture={p} />
                  <span>{p.label}</span>
                </button>
              ) : (
                <div>
                  <Picture picture={p} />
                  <span>{p.label}</span>
                </div>
              )}
            </li>
          ))}
        </ul>
        <Foot>
          <div className="pair">
            {smaller ? (
              <Big look="line" onClick={() => changeSize(smaller)}>
                Fewer photos
              </Big>
            ) : null}
            {bigger ? (
              <Big look="line" onClick={() => changeSize(bigger)}>
                More photos
              </Big>
            ) : null}
          </div>
          <Big icon={RotateCcw} onClick={() => deal(size)}>
            Play again
          </Big>
        </Foot>
      </Page>
    );
  }

  return (
    <Page tint="play" bar="enjoy" back={back} label="Photo match">
      <div className="told" role="status">
        <Title>{found ? (found.pair ? `You found ${found.label}!` : found.label) : 'Find two the same'}</Title>
        <p>{found ? 'Turn over another photo.' : 'Turn over a photo.'}</p>
      </div>
      <div className="game">
        {game.cards.map((card, i) => {
          const up = isFaceUp(game, i);
          const matched = game.matched.includes(i);
          return (
            <button
              key={card.id}
              type="button"
              className={`game-card${up ? ' is-up' : ''}${matched ? ' is-matched' : ''}`}
              aria-label={up ? `Photo ${i + 1}, ${card.picture.label}${matched ? ', found' : ''}` : `Turn over photo ${i + 1}`}
              aria-disabled={matched || undefined}
              onClick={() => tap(i)}
            >
              {up ? <Picture picture={card.picture} /> : <Heart size={60} strokeWidth={2.2} aria-hidden />}
            </button>
          );
        })}
      </div>
    </Page>
  );
}
