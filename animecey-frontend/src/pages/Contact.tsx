import { Mail, Send } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Seo } from "@/components/Seo";
import { ADVERTISE } from "@/config/contact";

export default function Contact() {
  return (
    <div className="min-h-screen bg-background">
      <Seo
        title="Contact | Magi-Stream"
        description="Contacte l'équipe Magi-Stream : questions, signalements, demandes de retrait de contenu, publicité et partenariats."
        path="/contact"
      />
      <Navbar />
      <main className="pt-20 pb-10 mx-auto max-w-2xl px-4 md:px-6">
        <h1 className="font-display font-extrabold text-3xl">Contact</h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
          Une question, un problème sur le site ou l'application, un signalement ou une demande de retrait de
          contenu ? Écris-nous. Pour la publicité et les articles sponsorisés, indique ton site ou ta chaîne et
          l'emplacement qui t'intéresse.
        </p>

        <div className="mt-8 grid gap-3">
          <a
            href={ADVERTISE.telegramUrl}
            target="_blank"
            rel="noopener"
            className="flex items-center gap-3 rounded-2xl bg-surface border border-border-subtle p-4 hover:border-primary/50 transition-colors"
          >
            <Send className="w-5 h-5 text-primary shrink-0" />
            <span>
              <span className="block font-display font-bold text-sm">Telegram</span>
              <span className="text-sm text-muted-foreground">{ADVERTISE.telegramName}</span>
            </span>
          </a>
          <a
            href={`mailto:${ADVERTISE.email}`}
            className="flex items-center gap-3 rounded-2xl bg-surface border border-border-subtle p-4 hover:border-primary/50 transition-colors"
          >
            <Mail className="w-5 h-5 text-primary shrink-0" />
            <span>
              <span className="block font-display font-bold text-sm">E-mail</span>
              <span className="text-sm text-muted-foreground">{ADVERTISE.email}</span>
            </span>
          </a>
        </div>
      </main>
      <Footer />
    </div>
  );
}
