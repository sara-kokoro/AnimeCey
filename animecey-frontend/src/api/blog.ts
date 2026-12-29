import api from "./axios";

const API_BASE: string = api.defaults.baseURL ?? "";
const API_ORIGIN = API_BASE.replace(/\/api\/?$/, "");

/** Les images envoyées depuis l'admin sont stockées en « /api/blog/media/12 » : on les relie au serveur actuel. */
export function mediaUrl(src: string | null | undefined): string {
  if (!src) return "";
  return src.startsWith("/api/blog/media/") ? `${API_ORIGIN}${src}` : src;
}

export interface BlogCardData {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  cover_url: string | null;
  author: string;
  is_sponsored: boolean;
  sponsor_name: string | null;
  published_at: string | null;
}

export interface BlogPostFull extends BlogCardData {
  content: string;
  dofollow: boolean;
  updated_at: string | null;
}

export interface BlogAdminPost extends BlogPostFull {
  published: boolean;
}

export interface BlogList<T = BlogCardData> {
  items: T[];
  total: number;
  page: number;
  pages: number;
}

export interface BlogInput {
  title: string;
  slug?: string | null;
  excerpt?: string;
  content: string;
  cover_url?: string | null;
  author?: string;
  is_sponsored: boolean;
  sponsor_name?: string | null;
  dofollow: boolean;
  published: boolean;
}

export async function fetchBlogPosts(page = 1, limit = 12): Promise<BlogList> {
  const res = await api.get("/blog", { params: { page, limit } });
  return res.data;
}

export async function fetchBlogPost(slug: string): Promise<BlogPostFull> {
  const res = await api.get(`/blog/${encodeURIComponent(slug)}`);
  return res.data;
}

// ── Admin ──────────────────────────────────────────────────────────────

export async function adminListBlog(): Promise<BlogList<BlogAdminPost>> {
  const res = await api.get("/admin/blog", { params: { limit: 100 } });
  return res.data;
}

export async function adminCreateBlog(body: BlogInput): Promise<BlogAdminPost> {
  const res = await api.post("/admin/blog", body);
  return res.data;
}

export async function adminUpdateBlog(id: number, body: BlogInput): Promise<BlogAdminPost> {
  const res = await api.put(`/admin/blog/${id}`, body);
  return res.data;
}

export async function adminDeleteBlog(id: number): Promise<void> {
  await api.delete(`/admin/blog/${id}`);
}

export async function adminUploadBlogImage(file: Blob): Promise<{ id: number; url: string }> {
  const form = new FormData();
  form.append("file", file, "image");
  const res = await api.post("/admin/blog/images", form, { headers: { "Content-Type": "multipart/form-data" } });
  return res.data;
}

/** « Actualiser le blog » : les applications recevront le journal à jour à leur prochaine ouverture. */
export async function adminPublishPack(): Promise<{ version: string }> {
  const res = await api.post("/admin/blog/publish-pack");
  return res.data;
}

export async function adminSeedBlog(): Promise<{ created: number }> {
  const res = await api.post("/admin/blog/seed");
  return res.data;
}
