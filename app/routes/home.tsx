import type { Route } from "./+types/home";
import { useEffect, useMemo, useState } from "react";

import { RevealStep } from "~/components/tarot/reveal-step";
import { Fan } from "~/components/tarot/dial";
import { Mark } from "~/components/tarot/temple";
import { SetupForm } from "~/components/tarot/setup-form";
import { useTarotSession } from "~/hooks/use-tarot-session";
import { trackEvent } from "~/lib/analytics";
import {
  getCardSlugVariant,
  getShareableImagePath,
} from "~/lib/tarot/content";
import { SPREADS } from "~/lib/tarot/spreads";
import type { DeckScope, SpreadType, TarotFocus } from "~/lib/tarot/types";

export function meta({}: Route.MetaArgs) {
  const title = "BullTarot";
  const description =
    "Discover playful bull terrier tarot readings with dog-themed card meanings for love, career, and life-upright, reversed, and full of zoomies.";
  const image = "https://bulltarot.com/cards/og.webp";

  return [
    { title },
    {
      name: "description",
      content: description,
    },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: title },
    { property: "og:locale", content: "en_US" },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:url", content: "/" },
    { property: "og:image", content: image },
    { property: "og:image:alt", content: "BullTarot card back artwork" },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: image },
    { name: "twitter:image:alt", content: "BullTarot card back artwork" },
  ];
}

export default function Home() {
  const [custom, setCustom] = useState(false);
  const [spread, setSpread] = useState<SpreadType>("single");
  const [focus, setFocus] = useState<TarotFocus>("general");
  const [deckScope, setDeckScope] = useState<DeckScope>("all_cards");
  const [revealedCards, setRevealedCards] = useState<boolean[]>([]);
  const session = useTarotSession();

  useEffect(() => {
    if (session.phase === "reveal") {
      setRevealedCards((previous) => {
        if (previous.length === session.cards.length) {
          return previous;
        }

        return new Array(session.cards.length).fill(false);
      });
      return;
    }

    setRevealedCards([]);
  }, [session.cards.length, session.phase]);

  const allRevealed = useMemo(
    () => revealedCards.length > 0 && revealedCards.every(Boolean),
    [revealedCards],
  );

  const revealCard = (index: number): void => {
    setRevealedCards((previous) => {
      if (previous[index]) {
        return previous;
      }

      const next = [...previous];
      next[index] = true;

      const revealedCount = next.filter(Boolean).length;
      trackEvent("tarot_card_revealed", {
        spread,
        focus,
        deck_scope: deckScope,
        card_index: index + 1,
        revealed_count: revealedCount,
        total_cards: session.cards.length,
        all_revealed: revealedCount === session.cards.length,
      });

      return next;
    });
  };

  const revealAll = (): void => {
    trackEvent("tarot_reveal_all", {
      spread,
      focus,
      deck_scope: deckScope,
      total_cards: session.cards.length,
    });
    setRevealedCards(new Array(session.cards.length).fill(true));
  };

  const shareSingleCard = async (): Promise<void> => {
    const singleCard = session.cards[0];
    if (!singleCard || !revealedCards[0] || typeof window === "undefined") {
      return;
    }

    const slug = getCardSlugVariant(singleCard.name, singleCard.orientation);
    const cardImageUrl = new URL(
      getShareableImagePath(singleCard.cardId, singleCard.orientation),
      window.location.origin,
    ).toString();
    const orientationText =
      singleCard.orientation === "reversed" ? " (Reversed)" : "";
    const shareText = `I pulled ${singleCard.name}${orientationText} on BullTarot. Check yours on bulltarot.com`;

    let shareMethod: "native_share" | "clipboard" = "clipboard";
    try {
      if (typeof navigator.share === "function") {
        const response = await fetch(cardImageUrl);
        const blob = await response.blob();
        const shareableFilename = `${singleCard.cardId}${singleCard.orientation === "reversed" ? "-reversed" : ""}.webp`;
        const file = new File([blob], shareableFilename, {
          type: blob.type || "image/webp",
        });

        const shareData: ShareData = {
          files: [file],
          text: shareText,
        };

        if (!navigator.canShare || navigator.canShare(shareData)) {
          await navigator.share(shareData);
          shareMethod = "native_share";
        }
      }
    } catch {
      shareMethod = "clipboard";
    }

    if (shareMethod === "clipboard") {
      void navigator.clipboard?.writeText(`${shareText}\n${cardImageUrl}`);
    }

    trackEvent("tarot_share", {
      spread,
      focus,
      deck_scope: deckScope,
      card_name: singleCard.name,
      orientation: singleCard.orientation,
      card_slug: slug,
      share_method: shareMethod,
    });
  };

  function startQuickReading(choice: "single" | "three_card") {
    setSpread(choice);
    setFocus("general");
    setDeckScope("all_cards");
    trackEvent("tarot_shuffle_draw", {
      spread: choice,
      focus: "general",
      deck_scope: "all_cards",
    });
    session.startSession({ spread: choice, focus: "general", deckScope: "all_cards" });
  }

  if (session.phase === "setup" && !custom) {
    return (
      <main className="landing">
        <header>
          <h1>Choose your<br/> <em>reading</em><span aria-hidden="true">✦</span></h1>
          <p>Take a breath. Bring a question to mind.</p>
        </header>
        <Fan />
        <div className="tarot-start">
          {session.setupError && <p role="alert">{session.setupError}</p>}
          {([
            ["single", "Draw one card", "A quick insight for today"],
            ["three", "Past, present & future", "A three-card look at your path"],
            ["custom", "Custom reading", "Choose your spread, focus and deck"],
          ] as const).map(([type, label, detail]) => (
            <button key={type} aria-label={label} onClick={() => type === "custom"
              ? setCustom(true) : startQuickReading(type === "single" ? "single" : "three_card")}>
              <Mark type={type}/>
              <span>{label}<small>{detail}</small></span>
              <svg width="24" height="18" fill="none" stroke="currentColor" aria-hidden="true">
                <path d="M1 9H22M15 2L22 9L15 16"/>
              </svg>
            </button>
          ))}
        </div>
      </main>
    );
  }

  if (session.phase === "setup") {
    return (
      <main className="tarot-shell bg-night">
        <div className="tarot-wrap">
          <header className="tarot-header">
            <button className="tarot-custom" onClick={() => setCustom(false)}>
              ← Back to quick readings
            </button>
            <h1 className="tarot-title">Custom reading</h1>
          </header>
          {session.setupError ? (
            <p role="alert" aria-live="polite" className="tarot-alert">
              {session.setupError}
            </p>
          ) : null}
          <SetupForm
            spread={spread}
            focus={focus}
            deckScope={deckScope}
            onSpreadChange={(nextSpread) => {
              trackEvent("tarot_option_changed", {
                option: "spread",
                value: nextSpread,
              });
              setSpread(nextSpread);
            }}
            onFocusChange={(nextFocus) => {
              trackEvent("tarot_option_changed", {
                option: "focus",
                value: nextFocus,
              });
              setFocus(nextFocus);
            }}
            onDeckScopeChange={(nextDeckScope) => {
              trackEvent("tarot_option_changed", {
                option: "deck_scope",
                value: nextDeckScope,
              });
              setDeckScope(nextDeckScope);
            }}
            onSubmit={() => {
              trackEvent("tarot_shuffle_draw", {
                spread,
                focus,
                deck_scope: deckScope,
              });
              session.startSession({ spread, focus, deckScope });
            }}
          />
        </div>
      </main>
    );
  }

  if (session.phase === "reveal" && session.cards.length > 0) {
    return (
      <main className="tarot-shell bg-night">
        <div className="tarot-wrap">
          <header className="tarot-header">
            <h1 className="tarot-title">
              {spread === "single" ? "Your card" : spread === "three_card" ? "Past, present & future" : SPREADS[spread].label}
            </h1>
          </header>
          <RevealStep
            title={allRevealed ? undefined : "Tap a card to reveal its meaning"}
            cards={session.cards}
            revealedCards={revealedCards}
            onRevealCard={revealCard}
            onRevealAll={revealAll}
            onShare={
              spread === "single" && revealedCards[0]
                ? shareSingleCard
                : undefined
            }
            allRevealed={allRevealed}
            onRestart={() => {
              trackEvent("tarot_new_reading_from_reveal", {
                spread,
                focus,
                deck_scope: deckScope,
                all_cards_revealed: allRevealed,
                revealed_cards: revealedCards.filter(Boolean).length,
                total_cards: session.cards.length,
              });
              setCustom(false);
              session.restart();
            }}
          />
        </div>
      </main>
    );
  }

  return null;
}
