/* Dibuixos de la carpeta art/ (versions lleugeres WebP). */
export const POP_ART = {
  happy: 'art/pop-happy.webp',
  cheer: 'art/pop-cheer.webp',
  wow: 'art/pop-wow.webp',
  think: 'art/pop-think.webp',
  sad: 'art/pop-sad.webp',
  avatar: 'art/pop-avatar.webp'
};

export function popArt(mood) {
  return POP_ART[mood] || POP_ART.happy;
}

const cache = new Map();

/* Carrega una imatge de art/ per dibuixar-la al canvas. Retorna null si falla. */
export function loadArt(src) {
  if (!cache.has(src)) {
    cache.set(src, new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    }));
  }
  return cache.get(src);
}
