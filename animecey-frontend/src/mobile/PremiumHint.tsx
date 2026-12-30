import { Crown, ChevronRight } from "lucide-react";
import { Link } from "@/lib/router";
import { useEntitlements } from "@/lib/entitlements";
export function PremiumHint({ text = "Plus d’épisodes, moins d’interruptions. Ton prochain niveau t’attend." }: { text?: string }) {
  const { plan } = useEntitlements();
  if (plan === "mage") return null;
  return <Link to="/plans" className="magi-premium-hint flex items-center gap-3 rounded-[22px] p-4 text-left"><Crown className="shrink-0 w-7 h-7 text-primary" /><span className="min-w-0 flex-1"><span className="block text-[11px] uppercase tracking-[2px] text-primary font-black">{plan === "free" ? "Passe au niveau Premium" : "Deviens Mage"}</span><span className="block mt-1 text-sm font-semibold leading-relaxed">{text}</span></span><ChevronRight className="shrink-0 w-5 h-5 text-primary" /></Link>;
}
