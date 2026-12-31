/**
 * Images PNG de l'app (mascottes, avatars, affiches, décor), déposées dans src/mobile/img/ puis intégrées à l'APK
 * à la construction. Sans fichier, chaque emplacement retombe sur le dessin SVG d'origine : l'app fonctionne
 * avant que toutes les images soient là. La liste complète des noms : src/mobile/img/LISTE-DES-IMAGES.md
 */
const IMAGES = import.meta.glob("../img/**/*.png", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const VIDEOS = import.meta.glob(["../img/**/*.{mp4,webm}", "!../img/kling_20261229_VIDEO_Create_a_h_5703_0.mp4"], { eager: true, query: "?url", import: "default" }) as Record<string, string>;

/** Adresse d'une image, par exemple artUrl("maki/salut") pour src/mobile/img/maki/salut.png (undefined si absente). */
export function artUrl(name: string): string | undefined {
  return IMAGES[`../img/${name}.png`];
}

/** Adresse d'une vidéo, par exemple artVideo("intro/intro") pour intro.mp4 ou intro.webm. */
export function artVideo(name: string): string | undefined {
  return VIDEOS[`../img/${name}.mp4`] ?? VIDEOS[`../img/${name}.webm`];
}
