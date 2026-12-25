const sides = ["top", "right", "bottom", "left"] as const;
/** Four sides in CSS shorthand order, as computed: 18 or "18 20 18 20". */
export function spacing(element: Element, name: "padding" | "margin") {
  const look = getComputedStyle(element);
  return sides.map(side => Math.round((parseFloat(look.getPropertyValue(`${name}-${side}`)) || 0) * 10) / 10);
}
export const short = (v: number[]) => v[0] === v[2] && v[1] === v[3] ? v[0] === v[1] ? String(v[0]) : `${v[0]} ${v[1]}` : v.join(" ");
export const div = (className: string, look: string) => { const el = document.createElement("div"); el.className = className; el.style.cssText = look; return el; };
export const px = (value: number) => Math.round(value * 100) / 100 + "px";
