import * as React from "react";
import "./game-backdrop.css";

/**
 * the picture behind the start screen of the game: a layer that fills the game's window over the ground of the cover and under the book of the menu. the page puts its picture in it (a
 * canvas) and says when the picture is there (`ready`): until then the layer is not seen and the ground of the cover shows, and then it comes in softly. it is an ornament: it takes no
 * press and no focus, and a reader of the screen is not told of it. the dusk that keeps the book readable is drawn over the picture here.
 */
export function GameBackdrop({ ready = false, children, className, ...props }: React.ComponentProps<"div"> & { ready?: boolean }) {
  return (
    <div data-slot="game-backdrop" data-ready={ready ? "" : undefined} aria-hidden="true" inert className={className} {...props}>
      {children}
      <span data-part="shade" />
    </div>
  );
}
