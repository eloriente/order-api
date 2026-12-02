// Escapa los caracteres especiales de una expresión regular para que el texto
// del usuario se busque literalmente: "C++" o "(oferta)" no rompen el $regex.
export const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
