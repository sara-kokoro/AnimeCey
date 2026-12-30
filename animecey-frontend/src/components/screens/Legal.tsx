import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Seo } from "@/components/Seo";
import { ADVERTISE } from "@/config/contact";

export default function Legal() {
  return (
    <div className="min-h-screen bg-background">
      <Seo
        title="Mentions légales | Magi-Stream"
        description="Mentions légales de Magi-Stream : éditeur, hébergement, droits d'auteur, demandes de retrait, publicité et données personnelles."
        path="/legal"
      />
      <Navbar />
      <main className="pt-20 pb-10 mx-auto max-w-2xl px-4 md:px-6 space-y-8 text-[15px] leading-relaxed text-foreground/90">
        <h1 className="font-display font-extrabold text-3xl text-foreground">Mentions légales</h1>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-lg text-foreground">Éditeur du site</h2>
          <p>
            Magi-Stream (magi-stream.online) est édité par Magi. Contact : Telegram {ADVERTISE.telegramName} ou{" "}
            <a className="text-primary underline" href={ADVERTISE.telegramUrl}>{ADVERTISE.telegramName}</a>.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-lg text-foreground">Hébergement</h2>
          <p>
            Le site est hébergé par Vercel Inc. (340 S Lemon Ave #4133, Walnut, CA 91789, États-Unis). Le serveur de
            données est hébergé par Koyeb.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-lg text-foreground">Droits d'auteur et demandes de retrait</h2>
          <p>
            Les œuvres (animés, films, séries) et leurs marques appartiennent à leurs titulaires respectifs. Magi-Stream
            ne prétend détenir aucun droit sur elles. Tout titulaire de droits qui estime qu'un contenu porte atteinte à
            ses droits peut nous écrire à l'adresse de contact ci-dessus, en indiquant le contenu concerné et la preuve
            de ses droits. Le contenu signalé est retiré dans les meilleurs délais.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-lg text-foreground">Publicité et contenus sponsorisés</h2>
          <p>
            Le site affiche de la publicité. Les articles du blog payés par un annonceur portent la mention « Article
            sponsorisé ». Pour afficher une publicité ou publier un article sponsorisé, consulte la page{" "}
            <a className="text-primary underline" href="/pub">Affiche ta pub ici</a>.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-lg text-foreground">Données personnelles</h2>
          <p>
            Pour fonctionner, le site utilise un compte facultatif (nom d'utilisateur, e-mail), des cookies et le
            stockage local du navigateur, ainsi qu'un identifiant anonyme d'appareil pour les statistiques de
            fréquentation. Des services tiers (mesure d'audience et publicité) peuvent déposer leurs propres cookies.
            Pour accéder à tes données, les corriger ou les supprimer, écris-nous à l'adresse de contact.
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
