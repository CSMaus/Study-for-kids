import { Slider } from "./ui/slider";

/**
 * the named slider of the panel of the castle, with its value read out: the same element as `Field` in controls.tsx, in a file of its own. the slider is a part of the library of the primitives
 * that weighs more than the rest of the controls together, and the controls are in the first pack of the app (the sandbox and the page for grown-ups use them); the field of the castle is
 * only on the page of the castle, which is loaded on demand, so it comes with that page and not with the first one.
 */
export function CastleField({
  label,
  min,
  max,
  step,
  value,
  format,
  onChange,
  className,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
  className?: string;
}) {
  const shown = format ? format(value) : String(value);
  return (
    <div data-slot="field" className={className}>
      <span data-slot="field-name" aria-hidden="true">
        {label}
      </span>
      <div data-slot="field-control">
        <Slider min={min} max={max} step={step} value={[value]} onValueChange={([v]) => onChange(v)} thumbLabel={label} valueText={shown} />
      </div>
      <span data-slot="field-value" aria-hidden="true">
        {shown}
      </span>
    </div>
  );
}
