/** Commentaires d'un article du journal. Tant que le serveur ne les propose pas, la section reste cachée. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import api, { getApiError } from "@/api/axios";
import { Link } from "@/lib/router";
import { useAuthStore } from "@/stores/auth";
import { ProfileAvatar } from "./art/avatars";

export interface BlogComment {
  id: number;
  content: string;
  created_at: string;
  user_id?: number;
  username: string;
  avatar?: string;
}

export function BlogComments({ slug }: { slug: string }) {
  const authed = useAuthStore((s) => s.isAuthenticated);
  const me = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const key = ["blog-comments", slug];
  const q = useQuery({ queryKey: key, queryFn: async () => (await api.get<BlogComment[]>(`/blog/${encodeURIComponent(slug)}/comments`)).data, retry: false, staleTime: 60_000 });
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  if (q.isError) return null;
  const list = q.data ?? [];

  const send = async () => {
    const content = text.trim();
    if (content.length < 2 || busy) return;
    setBusy(true);
    try {
      const { data } = await api.post<BlogComment>(`/blog/${encodeURIComponent(slug)}/comments`, { content });
      qc.setQueryData<BlogComment[]>(key, [data, ...list]);
      setText("");
    } catch (e) {
      toast.error(getApiError(e, "Commentaire non envoyé. Réessaie dans un instant."));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    try {
      await api.delete(`/blog/comments/${id}`);
      qc.setQueryData<BlogComment[]>(key, list.filter((c) => c.id !== id));
    } catch (e) {
      toast.error(getApiError(e, "Suppression impossible."));
    }
  };

  return (
    <section className="mt-12" aria-label="Commentaires">
      <h2 className="font-display font-black text-[24px] tracking-[-.5px]">Commentaires{list.length ? ` (${list.length})` : ""}</h2>
      {authed ? (
        <div className="mt-4">
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={3} placeholder="Ton avis, ta théorie, ta blague. Bouh lira." className="w-full rounded-2xl bg-surface border border-border p-4 text-[16px] leading-relaxed placeholder:text-muted-foreground" />
          <button onClick={() => void send()} disabled={text.trim().length < 2 || busy} className="mt-2 h-12 px-6 rounded-full bg-primary text-primary-foreground font-extrabold disabled:opacity-40 flex items-center gap-2">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}Publier
          </button>
        </div>
      ) : (
        <p className="mt-3 text-[15px] text-foreground/80"><Link to="/auth" className="font-extrabold text-primary">Connecte-toi</Link> pour commenter.</p>
      )}
      {q.isLoading && <div className="mt-5 h-20 rounded-2xl shimmer" />}
      {!q.isLoading && !list.length && <p className="mt-5 text-[15px] text-muted-foreground">Personne n'a rien dit. Lance la conversation.</p>}
      <ul className="mt-5 space-y-5">
        {list.map((c) => (
          <li key={c.id} className="flex gap-3">
            <ProfileAvatar id={c.avatar} seed={c.username} size={40} />
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-bold">{c.username}<span className="ml-2 font-medium text-muted-foreground">{new Date(c.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</span></p>
              <p className="mt-1 text-[15.5px] leading-relaxed whitespace-pre-wrap break-words">{c.content}</p>
              {(me?.id === c.user_id || me?.role === "admin") && <button onClick={() => void remove(c.id)} className="mt-1 text-[13px] font-bold text-muted-foreground">Supprimer</button>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
