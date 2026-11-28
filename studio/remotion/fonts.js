// Police chargée depuis les fichiers du studio (pas d'Internet nécessaire au rendu)
export function loadFonts(url) {
  return Promise.all([400, 500, 600, 700].map(async (weight) => {
    const face = new FontFace("Chakra Petch", `url(${url(`fonts/chakra-petch-${weight}.woff2`)})`, { weight: String(weight) });
    await face.load();
    document.fonts.add(face);
  }));
}
