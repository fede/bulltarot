import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { pointRadial, range, scaleLinear } from "d3";
import { useFetcher } from "react-router";
import { Dial } from "./dial";

import type { TarotSessionCard } from "~/hooks/use-tarot-session";
import { getCardBackPath, getImagePath } from "~/lib/tarot/content";
import type { CardInterpretations } from "~/lib/tarot/types";

function DealtReading({ card, onReady }: {
  card: TarotSessionCard;
  onReady: (id: number, meaning: string) => void;
}) {
  const { load, data } = useFetcher<CardInterpretations>();

  useEffect(() => {
    void load(`/api/cards/${card.cardId}/weekly`);
  }, [card.cardId, load]);

  useEffect(() => {
    if (data) onReady(card.cardId, data[card.orientation][card.focus]);
  }, [card, data, onReady]);

  return null;
}

type RevealStepProps = Readonly<{
  cards: TarotSessionCard[];
  revealedCards: boolean[];
  onRevealCard: (index: number) => void;
  onRevealAll: () => void;
  onShare?: () => void;
  allRevealed: boolean;
  onRestart: () => void;
  title?: string;
}>;

const rays = range(40).map(i => {
  const [x, y] = pointRadial(i * Math.PI / 20, 85 + (i * 47) % 46);
  return <circle key={i} cx={x} cy={y*1.35} r={i%3 + .7} />;
});

export function RevealStep({
  cards,
  revealedCards,
  onRevealCard,
  onRevealAll,
  onShare,
  allRevealed,
  onRestart,
  title,
}: RevealStepProps) {
  const [missingFrontIds, setMissingFrontIds] = useState<number[]>([]);
  const [meanings, setMeanings] = useState<Record<number, string>>({});
  const onReady = useCallback((id: number, meaning: string) => {
    setMeanings(previous => ({ ...previous, [id]: meaning }));
  }, []);
  const offset = scaleLinear([0, cards.length - 1], [-1, 1]);

  const flagMissingFront = (cardId: number): void => {
    setMissingFrontIds((previous) =>
      previous.includes(cardId) ? previous : [...previous, cardId],
    );
  };

  return (
    <section aria-label="Guided reveal" className="tarot-reveal">
      <Dial />
      <p className="instruction">{title}</p>

      <div
        className={`tarot-table-grid tarot-table-grid-${Math.min(cards.length, 10)}`}
      >
        {cards.map((card, index) => {
          const meaning = meanings[card.cardId];
          const revealed = revealedCards[index] && !!meaning;
          const pending = revealedCards[index] && !meaning;
          const frontMissing = missingFrontIds.includes(card.cardId);

          return (
            <div
              key={`${card.positionLabel}-${card.cardId}`}
              className="tarot-table-slot"
              style={{
                "--deal": `${offset(index) * -112}%`,
                "--tilt": `${cards.length === 3 ? offset(index) * 5 : 0}deg`,
                "--delay": `${index * 65}ms`,
              } as CSSProperties}
            >
              <DealtReading card={card} onReady={onReady} />
              <p className="tarot-position-label">{card.positionLabel}</p>

              <button
                type="button"
                aria-busy={!!pending}
                className={`tarot-flip-card${revealed ? " is-revealed" : ""}`}
                aria-label={
                  revealed
                    ? `${card.name}${card.orientation === "reversed" ? ", reversed" : ""}`
                    : pending ? `Preparing reading for ${card.positionLabel}` : `Reveal card for ${card.positionLabel}`
                }
                onClick={() => onRevealCard(index)}
              >
                {revealed && (
                  <svg className="burst" viewBox="-100 -150 200 300" aria-hidden="true">{rays}</svg>
                )}
                <span className="tarot-flip-inner">
                  <span className="tarot-face tarot-face-back">
                    <img
                      className="tarot-card-image"
                      src={getCardBackPath()}
                      alt={`Card back for ${card.positionLabel}`}
                    />
                  </span>

                  <span className="tarot-face tarot-face-front">
                    {frontMissing ? (
                      <p className="tarot-fallback">Image unavailable</p>
                    ) : (
                      <img
                        className={`tarot-card-image${card.orientation === "reversed" ? " is-reversed" : ""}`}
                        src={getImagePath(card.cardId)}
                        alt={revealed ? card.name : ""}
                        onError={() => flagMissingFront(card.cardId)}
                      />
                    )}
                  </span>
                </span>
              </button>

              {revealed ? (
                <article className="tarot-slot-reading tarot-card">
                  <span className="reading-position">{card.positionLabel}</span>
                  <p className="tarot-card-name">{card.name}</p>
                  {card.orientation === "reversed" ? (
                    <span className="tarot-reversed-badge">Reversed</span>
                  ) : null}
                  <p className="tarot-card-meaning">{meaning}</p>
                </article>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="tarot-action-row">
        {!allRevealed ? (
          <button type="button" className="tarot-button" onClick={onRevealAll}>
            Reveal All
          </button>
        ) : null}
        {onShare && meanings[cards[0].cardId] ? (
          <button type="button" className="tarot-button" onClick={onShare}>
            Share
          </button>
        ) : null}
        <button type="button" className="tarot-button" onClick={onRestart}>
          New Reading
        </button>
      </div>
    </section>
  );
}
