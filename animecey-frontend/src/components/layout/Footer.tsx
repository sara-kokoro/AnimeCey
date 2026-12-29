import { Link } from "@/lib/router";
import { AppDownloadButton } from "@/components/AppDownloadButton";

export function Footer() {
  return (
    <footer className="mt-24 border-t border-border bg-background">
      <div className="mx-auto max-w-7xl px-4 md:px-6 py-12 flex flex-col md:flex-row gap-6 md:items-center md:justify-between">
        <div>
          <p className="font-display font-extrabold text-xl">
            Magi-<span className="text-primary">Stream</span>
          </p>
          <p className="text-sm text-muted-foreground font-body mt-1">
            Un écran. Tous tes univers. Animés, films & séries.
          </p>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-body text-muted-foreground">
          <Link to="/catalogue" className="hover:text-foreground transition-colors">Catalogue</Link>
          <Link to="/genres" className="hover:text-foreground transition-colors">Genres</Link>
          <Link to="/blog" className="hover:text-foreground transition-colors">Blog</Link>
          <Link to="/parametres" className="hover:text-foreground transition-colors">Paramètres</Link>
          <Link to="/legal" className="hover:text-foreground transition-colors">Mentions légales</Link>
          <Link to="/donate" className="hover:text-foreground transition-colors">Faire un don</Link>
          <Link to="/contact" className="hover:text-foreground transition-colors">Contact</Link>
          <AppDownloadButton variant="inline" />
        </nav>
        <p className="text-xs font-body text-muted-dim">
          © {new Date().getFullYear()} Magi-Stream
        </p>
      </div>
    </footer>
  );
}