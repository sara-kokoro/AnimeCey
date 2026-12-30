import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useScroll } from "framer-motion";
import { Heart, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate, useParams } from "@/lib/router";
import { AdSlot } from "@/components/ads/AdSlot";
import { BlogContent } from "@/components/blog/BlogContent";
import { formatBlogDate } from "@/components/blog/BlogCard";
import { classifyPost } from "@/components/blog/classifyPost";
import { mediaUrl } from "@/api/blog";
import { useAuthStore } from "@/stores/auth";
import { Navbar } from "../AppBar";
import { blogLikeState, setBlogLike, useBlogPack, type PackPost } from "../lib/blogPack";
import { BlogComments } from "../BlogComments";
import { share, SITE } from "../lib/api";
import { Empty, Img, cta } from "../ui";

const TABS = [["all", "Tout"], ["anime", "Animés"], ["film", "Films"], ["serie", "Séries"], ["magi", "La vie de Magi"]] as const;
const minutes = (p: PackPost) => Math.max(1, Math.round(p.content.split(/\s+/).length / 210));
const cover = (p: PackPost) => (p.cover_url ? mediaUrl(p.cover_url) : null);

function LikeButton({ slug, initial }: { slug: string; initial: number }) {
  const authed = useAuthStore((s) => s.isAuthenticated);
  const nav = useNavigate();
  const qc = useQueryClient();
  const key = ["blog-like", slug, authed];
  const { data } = useQuery({ queryKey: key, queryFn: () => blogLikeState(slug), staleTime: 60_000, retry: false });
  const s = data ?? { liked: false, likes_count: initial };
  const press = async () => {
    if (!authed) return nav("/auth");
    qc.setQueryData(key, { liked: !s.liked, likes_count: Math.max(0, s.likes_count + (s.liked ? -1 : 1)) });
    try { qc.setQueryData(key, await setBlogLike(slug, !s.liked)); } catch { qc.setQueryData(key, s); toast.error("Pas de réseau. Réessaie dans un instant."); }
  };
  return (
    <motion.button whileTap={{ scale: 0.85 }} onClick={press} aria-pressed={s.liked} aria-label={`J'aime, ${s.likes_count}`} className="h-12 px-5 rounded-full border border-border flex items-center gap-2.5 font-extrabold tabular-nums">
      <motion.span animate={s.liked ? { scale: [1, 1.5, 1], rotate: [0, -14, 0] } : { scale: 1 }}><Heart className={`w-6 h-6 ${s.liked ? "fill-highlight text-highlight" : ""}`} /></motion.span>{s.likes_count}
    </motion.button>
  );
}
function ShareButton({ p }: { p: PackPost }) {
  return <button onClick={async () => { if ((await share(p.title, `${SITE}/blog/${p.slug}`)) === "copied") toast.success("Lien copié."); }} aria-label="Partager" className="w-12 h-12 rounded-full border border-border grid place-items-center active:scale-90 transition-transform"><Share2 className="w-5 h-5" /></button>;
}

export default function AppBlog() {
  const { data, isLoading, isError, refetch } = useBlogPack();
  const [tab, setTab] = useState<string>("all");
  const posts = useMemo(() => (data?.items ?? []).filter((p) => tab === "all" || classifyPost(p) === tab), [data, tab]);
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pb-36" style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 80px)" }}>
        <h1 className="px-5 font-display font-black text-[54px] leading-[.88] tracking-[-2.6px]">Le<br />journal<span className="text-primary">.</span></h1>
        <p className="px-5 mt-4 text-[16px] text-muted-foreground font-medium">Ce qui se dit une fois le générique passé.</p>
        <div className="mt-6 px-5 flex gap-2 overflow-x-auto no-scrollbar">{TABS.map(([id, l]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)} className={`shrink-0 h-11 px-5 rounded-full font-extrabold text-[15px] ${tab === id ? "bg-foreground text-background" : "border border-border"}`}>{l}</button>)}</div>
        {isLoading && <div className="mt-6 mx-5 aspect-[4/5] rounded-[28px] shimmer" />}
        {isError && !posts.length && <Empty who="ghost" eyes="sad" title="L'encre n'est pas sèche." text="Le journal n'a pas pu arriver jusqu'ici."><button className={cta} onClick={() => void refetch()}>Réessayer</button></Empty>}
        {!isLoading && !isError && !posts.length && <Empty eyes="sleep" title="Page blanche." text="Pas encore d'article ici. L'équipe taille ses crayons." />}
        <div className="mt-6 space-y-12">
          {posts.map((p, i) => (
            <motion.article key={p.id} initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.45 }}>
              <Link to={`/blog/${p.slug}`} className="block active:scale-[.99] transition-transform">
                {i === 0 ? (
                  <div className="relative mx-5 aspect-[4/5] rounded-[28px] overflow-hidden bg-surface"><Img src={cover(p)} className="absolute inset-0 w-full h-full object-cover" eager /><div className="absolute inset-0 bg-gradient-to-t from-background via-background/45 to-transparent" /><div className="absolute bottom-0 p-6"><h2 className="font-display font-black text-[33px] leading-[1.04] tracking-[-1.1px]">{p.title}</h2><p className="mt-3 text-[15px] leading-relaxed text-foreground/85 line-clamp-2">{p.excerpt}</p></div></div>
                ) : (
                  <><Img src={cover(p)} className="w-full aspect-[16/10] object-cover" /><div className="px-5 pt-5"><h2 className="font-display font-black text-[27px] leading-[1.1] tracking-[-.8px]">{p.title}</h2><p className="mt-2.5 text-[15.5px] leading-relaxed text-muted-foreground line-clamp-3">{p.excerpt}</p></div></>
                )}
              </Link>
              <div className="px-5 mt-4 flex items-center gap-2.5"><p className="flex-1 min-w-0 text-[13.5px] font-semibold text-muted-foreground">{p.is_sponsored ? `Article sponsorisé${p.sponsor_name ? ` par ${p.sponsor_name}` : ""}` : `${minutes(p)} min, ${formatBlogDate(p.published_at)}`}</p><LikeButton slug={p.slug} initial={p.likes_count ?? 0} /><ShareButton p={p} /></div>
            </motion.article>
          ))}
        </div>
      </main>
    </div>
  );
}

export function AppBlogPost() {
  const { slug } = useParams();
  const { data, isLoading, refetch } = useBlogPack();
  const { scrollYProgress } = useScroll();
  const p = data?.items.find((x) => x.slug === slug);
  const next = data?.items.filter((x) => x.slug !== slug)[0];
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <motion.div style={{ scaleX: scrollYProgress }} className="fixed top-0 inset-x-0 h-1 bg-primary origin-left z-[60]" />
      {!p ? <div className="pt-28">{isLoading ? <div className="mx-5 h-80 rounded-[28px] shimmer" /> : <Empty who="ghost" eyes="sad" title="Article envolé." text="Il n'est plus dans le journal, ou ton exemplaire n'est pas à jour."><button className={cta} onClick={() => void refetch()}>Chercher encore</button></Empty>}</div> : (
        <article className="pb-36">
          <div className="relative h-[52vh] min-h-[340px]"><Img src={cover(p)} className="w-full h-full object-cover" eager /><div className="absolute inset-0 bg-gradient-to-t from-background via-background/20 to-background/30" /></div>
          <div className="px-5 -mt-24 relative">
            {p.is_sponsored && <p className="mb-3 font-extrabold text-primary">Article sponsorisé{p.sponsor_name ? ` par ${p.sponsor_name}` : ""}</p>}
            <h1 className="font-display font-black text-[38px] leading-[1.02] tracking-[-1.5px]">{p.title}</h1>
            <p className="mt-4 text-[14px] font-semibold text-muted-foreground">{p.author}, {formatBlogDate(p.published_at)}. {minutes(p)} min de lecture.</p>
            <div className="mt-5 flex gap-2.5"><LikeButton slug={p.slug} initial={p.likes_count ?? 0} /><ShareButton p={p} /></div>
            <div className="mt-8 text-[17.5px] leading-[1.7]"><BlogContent content={p.content} nofollowLinks={p.is_sponsored && !p.dofollow} /></div>
            <AdSlot slot="blog_article" className="mt-10" />
            <BlogComments slug={p.slug} />
            {next && <Link to={`/blog/${next.slug}`} className="mt-12 block rounded-[26px] overflow-hidden bg-surface border border-border"><Img src={cover(next)} className="w-full aspect-video object-cover" /><div className="p-5"><p className="font-bold text-primary">Et ensuite</p><h2 className="mt-1 font-display font-black text-[23px] leading-tight">{next.title}</h2></div></Link>}
          </div>
        </article>
      )}
    </div>
  );
}
