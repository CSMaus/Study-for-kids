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

/**
 * the picture of the backdrop as a still image (a copy of the picture once drawn): it covers the layer as the canvas does and lies over it, so the canvas can be made behind it. when the
 * canvas shows the same picture it gives way (`leaving`): it fades out in a moment (the page then takes it out). an image that is only near to the picture (`near`: drawn for another
 * window, village or code, or built into the game) fades out more slowly, so that what differs melts into the live picture rather than jumps. whatever shape of window it was made for,
 * it covers the layer (object-fit: cover). it says nothing to a reader of the screen
 */
export function GameBackdropPicture({ leaving = false, near = false, ...props }: Omit<React.ComponentProps<"img">, "alt" | "className" | "style"> & { leaving?: boolean; near?: boolean }) {
  return <img data-part="picture" data-leaving={leaving ? "" : undefined} data-near={near ? "" : undefined} alt="" draggable={false} decoding="async" {...props} />;
}
