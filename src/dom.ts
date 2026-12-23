export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  klassen?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const knoten = document.createElement(tag);
  if (klassen) knoten.className = klassen;
  if (text !== undefined) knoten.textContent = text;
  return knoten;
}
