import { initials } from "./initials";

export function Avatar({ name, hue, size }: { name: string; hue: number; size?: "lg" | "xl" }) {
  return (
    <span className={`avatar ${size ? `avatar-${size}` : ""}`} style={{ ["--h" as string]: hue }} title={name} aria-hidden>
      {initials(name)}
    </span>
  );
}
