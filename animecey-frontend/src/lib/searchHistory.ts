/** Les 7 dernières recherches, gardées dans le navigateur (site et application Android, qui affiche le site). */
const KEY = "magi_search_history";
const MAX = 7;

const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function loadHistory(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

function save(list: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch {
    /* stockage indisponible : tant pis */
  }
}

/** Ajoute une recherche en tête. « nar » puis « naruto » ne laissent que « naruto » ; pas de doublon. */
export function addSearch(q: string): string[] {
  const term = q.trim();
  if (term.length < 2) return loadHistory();
  let list = loadHistory();
  if (list[0] && norm(term).startsWith(norm(list[0]))) list = list.slice(1); // le mot s'allonge : on remplace
  list = [term, ...list.filter((x) => norm(x) !== norm(term))];
  save(list);
  return list.slice(0, MAX);
}

export function removeSearch(q: string): string[] {
  const list = loadHistory().filter((x) => x !== q);
  save(list);
  return list;
}

export function clearHistory(): string[] {
  save([]);
  return [];
}
