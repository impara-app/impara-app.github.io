/* =====================================================================
   css.js — Styles chargés à la demande (F3)
   La construction (tools/build.mjs) sort de la feuille principale les
   règles qui ne servent qu'à certains écrans (amis, suivi, mots…) et les
   place dans de petits fichiers séparés. Chaque écran concerné attend son
   fichier avant de s'afficher (await needCss("amis") en tête du module) :
   jamais de page sans style. Après le premier affichage, tous ces fichiers
   sont préchargés en tâche de fond.
   Sans construction (sources brutes), la feuille complète est chargée et
   needCss() ne fait rien.
   ===================================================================== */
const MAP = (typeof window !== "undefined" && window.__CSS) || {};
const loading = {};

/** Charge (une seule fois) les styles d'un groupe d'écrans */
export function needCss(group) {
  const href = MAP[group];
  if (!href) return Promise.resolve();
  return (loading[group] ||= new Promise((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet"; link.href = href; link.dataset.css = group;
    const done = () => resolve();
    link.onload = done; link.onerror = done;       // en cas d'échec, on affiche quand même
    setTimeout(done, 6000);                          // réseau très lent : pas d'écran bloqué
    document.head.appendChild(link);
  }));
}

/** Précharge tous les groupes (appelé quand l'appli est au repos) */
export function preloadAllCss() { Object.keys(MAP).forEach((g) => needCss(g)); }
