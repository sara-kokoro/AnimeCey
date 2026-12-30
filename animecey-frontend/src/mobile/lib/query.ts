import { useMemo } from "react";
import { useSearchParams } from "@/lib/router";

/** Lit l'adresse. Le routeur met entre guillemets les textes qui ressemblent à un nombre (months="3") : on les retire. */
export function readQuery(params: URLSearchParams): (key: string) => string {
  return (key) => (params.get(key) ?? "").replace(/^"(.*)"$/, "$1");
}
export function useQueryText() {
  const [params] = useSearchParams();
  return useMemo(() => readQuery(params), [params]);
}
