import { HeartHandshake } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Seo } from "@/components/Seo";
import { Component, Suspense, lazy, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { MobileMoneyDonation } from "@/components/donate/MobileMoneyDonation";

const DonateCard = lazy(() => import("@/components/donate/DonateCard").then((m) => ({ default: m.DonateCard })));

function CryptoLoading() {
  return (
    <div className="mt-3 rounded-3xl border border-border bg-surface p-6 flex flex-col items-center gap-2 text-center">
      <Loader2 className="w-7 h-7 animate-spin text-primary" />
      <p className="text-sm font-bold">Chargement…</p>
      <p className="text-xs text-muted-foreground">Préparation des adresses crypto.</p>
    </div>
  );
}

/** Isole une section : si elle plante, le reste de la page reste utilisable et l'erreur est affichée. */
class SectionBoundary extends Component<{ name: string; children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override componentDidCatch(error: Error) {
    console.error(`[donate:${this.props.name}]`, error);
  }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mt-3 rounded-3xl border border-border bg-surface p-5 text-center">
        <p className="text-sm font-bold">Cette section n'a pas pu se charger.</p>
        <p className="mt-1 text-xs text-muted-foreground break-words">{this.state.error.message}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-3 h-10 px-5 rounded-full bg-primary text-primary-foreground text-sm font-bold"
        >
          Recharger la page
        </button>
      </div>
    );
  }
}

export default function Don() {
  return (
    <div className="min-h-screen bg-background">
      <Seo title="Faire un don | Magi-Stream" description="Soutiens Magi-Stream : ton don nous aide à garder le service gratuit." path="/donate" />
      <Navbar />
      <main className="pt-20 pb-10 mx-auto max-w-2xl px-4 md:px-6">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-primary/15 text-primary flex items-center justify-center">
            <HeartHandshake className="w-6 h-6" />
          </span>
          <h1 className="font-display font-extrabold text-2xl md:text-3xl">Faire un don</h1>
        </div>
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
          Magi-Stream est gratuit, et on veut que ça reste comme ça. Chaque don nous aide à payer les serveurs, à
          ajouter plus d'animés au catalogue et à garder un service rapide et sans abonnement. Même un petit montant
          compte. Merci d'être là&nbsp;!
        </p>

        <SectionBoundary name="mobile-money">
          <MobileMoneyDonation className="mt-6" />
        </SectionBoundary>

        <h2 className="mt-8 font-display font-bold text-lg">Ou en cryptomonnaie</h2>
        <SectionBoundary name="crypto">
          <Suspense fallback={<CryptoLoading />}>
            <DonateCard className="mt-3" />
          </Suspense>
        </SectionBoundary>
      </main>
      <Footer />
    </div>
  );
}
