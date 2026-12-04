export type Child = Node | string | null | undefined | false;

type Props = Record<string, string | number | boolean | EventListener | undefined>;

/** Minimal element builder: attributes, event listeners (on*) and children. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;

    if (typeof value === "function") {
      node.addEventListener(key.replace(/^on/i, "").toLowerCase(), value);
      continue;
    }

    node.setAttribute(key, value === true ? "" : String(value));
  }

  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child);
  }

  return node;
}
