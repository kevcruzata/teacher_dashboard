import { useId } from "react";
import { COLORS, type ColorId } from "@/src/lib/colors";

/** The colors as circles, with the name of the chosen one in words. */
export function ColorChoice({ label, value, onChange, className }: {
  label: string; value: ColorId; onChange: (id: ColorId, circle: Element) => void; className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={className}>
      <legend className="mb-1.5 font-semibold">{label}: {COLORS.find((c) => c.id === value)?.name}</legend>
      <div className="flex flex-wrap gap-1">
        {COLORS.map((c) => (
          <label key={c.id} className="color-circle" title={c.name}>
            <input
              type="radio" name={name} className="sr-only" aria-label={c.name} checked={value === c.id}
              onChange={(e) => onChange(c.id, e.currentTarget.parentElement!)}
            />
            <span aria-hidden style={{ background: `#${c.hex}` }} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
