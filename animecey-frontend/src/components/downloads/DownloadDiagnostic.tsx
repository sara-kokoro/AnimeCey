// TEMPORAIRE : pop-up de diagnostic des téléchargements. Pour le retirer, voir src/routes/__root.tsx.
import { useEffect, useState } from "react";
import { toast } from "sonner";
import api from "@/api/axios";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useDownloadsStore } from "@/stores/downloads";

function explain(msg: string): string {
  if (/HTTP 404/.test(msg)) {
    return /servcey1/.test(msg)
      ? "Le fichier n'est pas relié à cet épisode."
      : /HTTP 404\)\s*:/.test(msg)
        ? "Le serveur n'a pas trouvé la source (voir le détail)."
        : "404 sans détail : probablement une ancienne erreur ou un mauvais lien de serveur.";
  }
  if (/HTTP 403/.test(msg)) return "Accès refusé ou lien vidéo expiré. Réessaie.";
  if (/HTTP 503/.test(msg)) return "Telegram ou le fichier du canal ne répond pas.";
  if (/HTTP 5\d\d/.test(msg)) return "Erreur du serveur. Vérifie les logs.";
  if (/interrompue|coup|timeout|timed out|reset|unable to resolve|failed to fetch/i.test(msg)) {
    return "Problème de connexion pendant le transfert.";
  }
  return "Cause non reconnue : copie le diagnostic.";
}

export function DownloadDiagnostic() {
  const tasks = useDownloadsStore((s) => s.tasks);
  const retryTask = useDownloadsStore((s) => s.retryTask);
  const [seen, setSeen] = useState<number[]>([]);

  // un épisode qui quitte l'état « erreur » pourra rouvrir le pop-up s'il échoue de nouveau
  useEffect(() => {
    setSeen((ids) => ids.filter((id) => tasks.some((t) => t.episodeId === id && t.status === "error")));
  }, [tasks]);

  const failed = tasks.find((t) => t.status === "error" && !seen.includes(t.episodeId));
  if (!failed) return null;

  const message = failed.error ?? "Erreur sans message";
  const server = String(api.defaults.baseURL ?? "inconnu");
  const report = [
    `Titre : ${failed.animeTitle}`,
    `Épisode : ${failed.episodeNumber} (${failed.seasonLabel} ${failed.language})`,
    `ID épisode : ${failed.episodeId}`,
    `Progression : ${failed.progress}%`,
    `Erreur : ${message}`,
    `Serveur actuel : ${server}`,
    `Date : ${new Date().toISOString()}`,
  ].join("\n");

  const close = () => setSeen((ids) => [...ids, failed.episodeId]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(report);
      toast.success("Diagnostic copié");
    } catch {
      toast.error("Copie impossible : appuie longuement sur le texte.");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[85vh] max-w-[92vw] overflow-y-auto rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Téléchargement échoué</DialogTitle>
          <DialogDescription>{explain(message)}</DialogDescription>
        </DialogHeader>
        <pre className="select-text whitespace-pre-wrap break-all rounded-xl bg-surface p-3 text-xs">{report}</pre>
        <div className="flex flex-wrap gap-2">
          <button onClick={copy} className="h-10 rounded-full border border-border px-4 text-sm font-semibold">
            Copier le diagnostic
          </button>
          <button
            onClick={() => retryTask(failed.episodeId)}
            className="h-10 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            Réessayer
          </button>
          <button onClick={close} className="h-10 rounded-full px-4 text-sm font-semibold">
            Fermer
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
