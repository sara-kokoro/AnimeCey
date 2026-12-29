import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, ImagePlus, Loader2, Newspaper, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  adminCreateBlog,
  adminDeleteBlog,
  adminListBlog,
  adminPublishPack,
  adminSeedBlog,
  adminUpdateBlog,
  adminUploadBlogImage,
  type BlogAdminPost,
  type BlogInput,
} from "@/api/blog";
import { getApiError } from "@/api/axios";
import { prepareImage } from "@/lib/prepareImage";

const EMPTY: BlogInput = {
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  cover_url: "",
  author: "Rédaction Magi-Stream",
  is_sponsored: false,
  sponsor_name: "",
  dofollow: false,
  published: true,
};

const field =
  "w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm font-body focus:outline-none focus:border-primary transition-colors";

function Check({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-2.5 cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 w-4 h-4 accent-primary" />
      <span>
        <span className="block text-sm font-body font-semibold">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground font-body">{hint}</span>}
      </span>
    </label>
  );
}

export default function AdminBlog() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<BlogAdminPost | "new" | null>(null);
  const [form, setForm] = useState<BlogInput>(EMPTY);
  const [uploading, setUploading] = useState(false);
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const { data, isLoading } = useQuery({ queryKey: ["admin-blog"], queryFn: adminListBlog });
  const posts = data?.items ?? [];

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-blog"] });
    qc.invalidateQueries({ queryKey: ["blog"] });
  };

  const save = useMutation({
    mutationFn: () => {
      const body: BlogInput = {
        ...form,
        slug: form.slug?.trim() || null,
        cover_url: form.cover_url?.trim() || null,
        sponsor_name: form.is_sponsored ? form.sponsor_name?.trim() || null : null,
      };
      return editing && editing !== "new" ? adminUpdateBlog(editing.id, body) : adminCreateBlog(body);
    },
    onSuccess: () => {
      toast.success(editing === "new" ? "Article créé" : "Article enregistré");
      setEditing(null);
      refresh();
    },
    onError: (err: unknown) => toast.error(getApiError(err, "Enregistrement impossible")),
  });

  const remove = useMutation({
    mutationFn: (id: number) => adminDeleteBlog(id),
    onSuccess: () => {
      toast.success("Article supprimé");
      refresh();
    },
    onError: (err: unknown) => toast.error(getApiError(err, "Suppression impossible")),
  });

  const publish = useMutation({
    mutationFn: adminPublishPack,
    onSuccess: () => toast.success("C'est parti : l'app recevra le journal à jour."),
    onError: (err: unknown) => toast.error(getApiError(err, "Actualisation impossible")),
  });

  const seed = useMutation({
    mutationFn: adminSeedBlog,
    onSuccess: (r) => {
      toast.success(`${r.created} articles ajoutés`);
      refresh();
    },
    onError: (err: unknown) => toast.error(getApiError(err, "Ajout impossible")),
  });

  const openNew = () => {
    setForm(EMPTY);
    setEditing("new");
  };
  const openEdit = (p: BlogAdminPost) => {
    setForm({
      title: p.title,
      slug: p.slug,
      excerpt: p.excerpt,
      content: p.content,
      cover_url: p.cover_url ?? "",
      author: p.author,
      is_sponsored: p.is_sponsored,
      sponsor_name: p.sponsor_name ?? "",
      dofollow: p.dofollow,
      published: p.published,
    });
    setEditing(p);
  };
  /** Envoie l'image (réduite) et renvoie son adresse, ou null en cas d'erreur. */
  const upload = async (file: File): Promise<string | null> => {
    setUploading(true);
    try {
      const blob = await prepareImage(file);
      const r = await adminUploadBlogImage(blob);
      return r.url;
    } catch (err) {
      toast.error(getApiError(err, "Envoi de l'image impossible"));
      return null;
    } finally {
      setUploading(false);
    }
  };

  /** Image dans le texte : insérée à l'endroit du curseur, avec sa légende. */
  const addImage = async (file: File) => {
    const url = await upload(file);
    if (!url) return;
    const caption = (window.prompt("Légende de l'image (facultatif) :") ?? "").replace(/[[\]\n]/g, " ").trim();
    const md = `\n\n![${caption}](${url})\n\n`;
    const pos = contentRef.current?.selectionStart;
    setForm((f) => {
      const at = typeof pos === "number" && pos <= f.content.length ? pos : f.content.length;
      return { ...f, content: f.content.slice(0, at) + md + f.content.slice(at) };
    });
    toast.success("Image ajoutée dans le texte");
  };

  const addCover = async (file: File) => {
    const url = await upload(file);
    if (url) {
      setForm((f) => ({ ...f, cover_url: url }));
      toast.success("Couverture envoyée");
    }
  };

  const set = <K extends keyof BlogInput>(k: K, v: BlogInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  if (editing) {
    const canSave = form.title.trim().length >= 3 && form.content.trim().length > 0 && !save.isPending;
    return (
      <div className="max-w-3xl">
        <div className="flex items-center justify-between mb-5">
          <h1 className="font-display font-extrabold text-3xl">{editing === "new" ? "Nouvel article" : "Modifier l'article"}</h1>
          <button onClick={() => setEditing(null)} aria-label="Fermer" className="w-9 h-9 rounded-lg hover:bg-surface flex items-center justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-body font-semibold mb-1">Titre</label>
            <input className={field} value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={200} />
          </div>
          <div>
            <label className="block text-sm font-body font-semibold mb-1">Adresse de l'article (facultatif)</label>
            <input className={field} value={form.slug ?? ""} onChange={(e) => set("slug", e.target.value)} placeholder="créée automatiquement à partir du titre" maxLength={160} />
          </div>
          <div>
            <label className="block text-sm font-body font-semibold mb-1">Résumé (facultatif, 400 caractères max)</label>
            <textarea className={field} rows={2} value={form.excerpt ?? ""} onChange={(e) => set("excerpt", e.target.value)} maxLength={400} />
          </div>
          <div>
            <label className="block text-sm font-body font-semibold mb-1">Contenu</label>
            <textarea ref={contentRef} className={`${field} font-mono`} rows={16} value={form.content} onChange={(e) => set("content", e.target.value)} />
            <div className="mt-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold disabled:opacity-50"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />} Ajouter une image dans le texte
              </button>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void addImage(f);
                }}
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground font-body">
              Titres : <code>## Titre</code> et <code>### Sous-titre</code>. Listes : <code>- point</code> ou <code>1. point</code>. Gras : <code>**texte**</code>. Lien :
              <code> [texte](https://…)</code>. Citation : <code>&gt; texte</code>. Image avec légende : <code>![légende](adresse)</code>. Saute une ligne entre les paragraphes.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-body font-semibold mb-1">Image de couverture (adresse https://…)</label>
              <input className={field} value={form.cover_url ?? ""} onChange={(e) => set("cover_url", e.target.value)} maxLength={600} placeholder="https://… ou envoie une image" />
              <button
                type="button"
                disabled={uploading}
                onClick={() => coverInputRef.current?.click()}
                className="mt-2 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                <ImagePlus className="w-3.5 h-3.5" /> Envoyer une image
              </button>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void addCover(f);
                }}
              />
            </div>
            <div>
              <label className="block text-sm font-body font-semibold mb-1">Auteur</label>
              <input className={field} value={form.author ?? ""} onChange={(e) => set("author", e.target.value)} maxLength={80} />
            </div>
          </div>

          <div className="rounded-xl bg-surface border border-border p-4 space-y-3">
            <Check label="Article sponsorisé" hint="Affiche la mention « Article sponsorisé » en haut et en bas de l'article." checked={form.is_sponsored} onChange={(v) => set("is_sponsored", v)} />
            {form.is_sponsored && (
              <>
                <div>
                  <label className="block text-sm font-body font-semibold mb-1">Nom de l'annonceur (facultatif)</label>
                  <input className={field} value={form.sponsor_name ?? ""} onChange={(e) => set("sponsor_name", e.target.value)} maxLength={120} />
                </div>
                <Check
                  label="Liens sortants « dofollow »"
                  hint="Coché : les liens transmettent le poids SEO, comme vendu sur Collaborator. Décoché : liens marqués rel=sponsored nofollow (recommandé par Google pour les contenus payés)."
                  checked={form.dofollow}
                  onChange={(v) => set("dofollow", v)}
                />
              </>
            )}
          </div>

          <Check label="Publié" hint="Décoché : l'article reste en brouillon et n'est pas visible sur le site." checked={form.published} onChange={(v) => set("published", v)} />

          <div className="flex gap-2 pt-2">
            <button
              disabled={!canSave}
              onClick={() => save.mutate()}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Enregistrer
            </button>
            <button onClick={() => setEditing(null)} className="rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold">
              Annuler
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="font-display font-extrabold text-3xl mb-1">Blog</h1>
          <p className="text-muted-foreground font-body">{data?.total ?? 0} articles.</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button disabled={publish.isPending} onClick={() => publish.mutate()} className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2.5 text-sm font-semibold disabled:opacity-50">
            {publish.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Actualiser dans l'app
          </button>
          <button onClick={openNew} className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shrink-0">
            <Plus className="w-4 h-4" /> Nouvel article
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : posts.length === 0 ? (
        <div className="bg-surface border border-border rounded-xl p-8 text-center">
          <Newspaper className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
          <p className="text-sm text-muted-foreground font-body">Le blog est vide.</p>
          <button
            disabled={seed.isPending}
            onClick={() => seed.mutate()}
            className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {seed.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Ajouter 3 articles d'exemple
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {posts.map((p) => (
            <div key={p.id} className="flex items-center gap-3 p-3 bg-surface border border-border rounded-lg">
              <div className="flex-1 min-w-0">
                <p className="font-body font-semibold text-sm truncate">{p.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground font-body flex flex-wrap gap-x-2">
                  <span>/blog/{p.slug}</span>
                  <span>{p.published ? "Publié" : "Brouillon"}</span>
                  {p.is_sponsored && <span>Sponsorisé{p.dofollow ? " · dofollow" : ""}</span>}
                </p>
              </div>
              <a href={`/blog/${p.slug}`} target="_blank" rel="noopener" aria-label="Voir l'article" className="w-8 h-8 rounded-md hover:bg-background flex items-center justify-center text-muted-foreground">
                <ExternalLink className="w-4 h-4" />
              </a>
              <button onClick={() => openEdit(p)} aria-label="Modifier" className="w-8 h-8 rounded-md hover:bg-background flex items-center justify-center text-muted-foreground">
                <Pencil className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  if (confirm("Supprimer cet article ?")) remove.mutate(p.id);
                }}
                aria-label="Supprimer"
                className="w-8 h-8 rounded-md hover:bg-destructive/10 flex items-center justify-center text-destructive"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
