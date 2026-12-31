import { useEffect } from "react";

/**
 * the card duel inside the game (the owner, 31.12.2026: the mode is entered from the menu of the game). the mode is a page of its own with its own look and sounds, so it stands in a frame
 * over the whole window and nothing of it meets the styles of the game. its files still lie in `.local/battle`, a folder that is not in the repository: so the item of the menu is shown
 * only where that folder is (the owner's computer, the dev server) and never in a test. when the files are moved into `src/`, `CARDS_PAGE` and `cardsHere` are the two lines to change.
 */
const found = import.meta.glob("/.local/battle/show.ts");
const CARDS_PAGE = ".local/battle/show.html";

/** is the card duel there to be opened */
export const cardsHere = import.meta.env.DEV && import.meta.env.MODE !== "test" && Object.keys(found).length > 0;

export function CardsFrame({ title, onClose }: { title: string; onClose: () => void }) {
  // the button "back into the game" stands on the page of the mode and says so to this window
  useEffect(() => {
    const heard = (e: MessageEvent) => {
      if (e.origin === window.location.origin && (e.data as { type?: string } | null)?.type === "cards.close") onClose();
    };
    window.addEventListener("message", heard);
    return () => window.removeEventListener("message", heard);
  }, [onClose]);
  return (
    <iframe
      data-game="cards"
      title={title}
      src={`${import.meta.env.BASE_URL}${CARDS_PAGE}`}
      allow="autoplay; fullscreen"
      style={{ position: "fixed", inset: 0, width: "100%", height: "100%", border: 0, zIndex: 1000, background: "#0d1238" }}
    />
  );
}
