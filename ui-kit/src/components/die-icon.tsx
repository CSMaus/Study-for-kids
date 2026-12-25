import "./die-icon.css";

/**
 * the die of "Случайный" (the owner chose it on 23.12.2026, variant Д of .local/sandbox/dice.html, with rounded faces): a cube seen from above in the cream of the game's icons,
 * its faces rounded at every corner, dark pips, and a small pink star of magic over it; it glows softly as the other icons of the game. the colours are in die-icon.css
 */
export function DieIcon() {
  return (
    <svg data-slot="die-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <g transform="translate(1.2 2.4) scale(0.9)">
        {/* each face filled and outlined in its own colour with round joins: the corners are soft, and a thin seam stays between the faces */}
        <path data-face="right" d="M12.6 13.1 21.2 8.1V17.4L12.6 22.4Z" />
        <path data-face="left" d="M2.8 8.1 11.4 13.1V22.4L2.8 17.4Z" />
        <path data-face="top" d="M12 1.6 21.2 6.9 12 12.2 2.8 6.9Z" />
        <ellipse data-part="pip" cx="12" cy="6.9" rx="1.7" ry="1" />
        <circle data-part="pip" cx="5.4" cy="11.8" r="1.1" />
        <circle data-part="pip" cx="9" cy="18.2" r="1.1" />
        <circle data-part="pip" cx="14.8" cy="14.2" r="1.05" />
        <circle data-part="pip" cx="16.9" cy="15.2" r="1.05" />
        <circle data-part="pip" cx="19" cy="16.2" r="1.05" />
      </g>
      <path data-part="star" d="M20.5 0.6 21.3 2.7 23.4 3.5 21.3 4.3 20.5 6.4 19.7 4.3 17.6 3.5 19.7 2.7Z" />
      <path data-part="spark" d="M3 1.4 3.4 2.5 4.5 2.9 3.4 3.3 3 4.4 2.6 3.3 1.5 2.9 2.6 2.5Z" />
    </svg>
  );
}
