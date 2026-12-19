import { useQuery } from "@tanstack/react-query";
import { Section } from "@/components/home/Section";
import { BlogCard } from "@/components/blog/BlogCard";
import { fetchBlogPosts } from "@/api/blog";

/** Bloc « Derniers articles » de la page d'accueil : les 3 derniers articles du blog (rien s'il n'y en a pas). */
export function LatestArticles() {
  const { data } = useQuery({
    queryKey: ["blog", "latest-home"],
    queryFn: () => fetchBlogPosts(1, 3),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const items = data?.items ?? [];
  if (items.length === 0) return null;
  return (
    <Section title="Derniers articles" href="/blog">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((p) => (
          <BlogCard key={p.id} post={p} />
        ))}
      </div>
    </Section>
  );
}

export default LatestArticles;
