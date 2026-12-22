export function el(tag, klassen, text) {
  const knoten = document.createElement(tag);
  if (klassen) knoten.className = klassen;
  if (text !== undefined) knoten.textContent = text;
  return knoten;
}
