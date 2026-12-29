import type { BlogCardData } from "@/api/blog";
export type PostUniverse = "anime" | "film" | "serie" | "magi";
export function classifyPost(post: Pick<BlogCardData, "title" | "excerpt">): PostUniverse {
  const text = `${post.title} ${post.excerpt}`.toLowerCase();
  if (/animé|anime|shonen|seinen|shojo|isekai/.test(text)) return "anime";
  if (/film|cinéma|cinema|long.métrage/.test(text)) return "film";
  if (/série|serie|saison/.test(text)) return "serie";
  return "magi";
}
