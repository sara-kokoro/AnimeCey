/** Profils (« Qui regarde ? »). Copie locale d'abord : l'écran s'affiche aussi sans connexion. */
import { create } from "zustand";
import api from "@/api/axios";
import { useAuthStore } from "@/stores/auth";
import { updateProfile } from "@/api/auth";
import { isAvatar, randomAvatar } from "../art/avatars";

export interface Profile { id: number; name: string; avatar: string }

const KEY = (uid: number) => `magi:profiles:${uid}`;
const CUR = (uid: number) => `magi:profile:${uid}`;
const uid = () => useAuthStore.getState().user?.id ?? 0;

function readList(): Profile[] {
  try {
    return JSON.parse(localStorage.getItem(KEY(uid())) ?? "[]") as Profile[];
  } catch {
    return [];
  }
}
function save(list: Profile[]) {
  try {
    localStorage.setItem(KEY(uid()), JSON.stringify(list));
  } catch {
    /* stockage plein */
  }
}

/** Photo du compte, par la route qui existe déjà (PUT /auth/me). Sans réseau, elle reste sur le téléphone. */
async function savePhoto(avatar: string) {
  try {
    await updateProfile({ avatar_url: avatar });
    const cur = useAuthStore.getState().user;
    if (cur) useAuthStore.getState().setUser({ ...cur, avatar_url: avatar });
  } catch {
    /* gardée localement */
  }
}

interface State {
  list: Profile[];
  current: Profile | null;
  offline: boolean;
  /** true tant que la personne n'a pas choisi son profil depuis l'ouverture de l'app */
  asking: boolean;
  load: () => Promise<void>;
  choose: (p: Profile) => void;
  ask: () => void;
  reset: () => void;
  create: (name: string, avatar: string) => Promise<Profile>;
  update: (p: Profile) => Promise<void>;
  remove: (id: number) => Promise<void>;
}

export const useProfiles = create<State>((set, get) => {
  const put = (list: Profile[]) => {
    save(list);
    const cur = get().current;
    set({ list, current: cur ? (list.find((p) => p.id === cur.id) ?? null) : null });
  };
  return {
    list: [],
    current: null,
    offline: false,
    asking: true,
    load: async () => {
      const local = readList();
      // Compte neuf ou ancien avatar dessiné : une photo au hasard, gardée ensuite pour toujours.
      const withPhoto = (p: Profile): Profile => {
        if (isAvatar(p.avatar)) return p;
        const kept = local.find((x) => x.id === p.id)?.avatar;
        return { ...p, avatar: isAvatar(kept) ? kept : randomAvatar() };
      };
      const last = Number(localStorage.getItem(CUR(uid())) ?? 0);
      if (local.length) put(local.map(withPhoto));
      set({ current: get().current ?? get().list.find((p) => p.id === last) ?? null });
      try {
        const { data } = await api.get<Profile[]>("/profiles");
        const list = data.map(withPhoto);
        put(list);
        set({ offline: false });
        for (const p of list) if (p.avatar !== data.find((x) => x.id === p.id)?.avatar) void api.put(`/profiles/${p.id}`, { name: p.name, avatar: p.avatar }).catch(() => undefined);
      } catch (e) {
        const user = useAuthStore.getState().user;
        const reachable = !!(e as { response?: unknown }).response;
        if (!get().list.length && user) {
          // Serveur sans profils : la photo du compte lui-même sert de profil unique.
          const mine = withPhoto({ id: 0, name: user.username, avatar: user.avatar_url ?? "" });
          put([mine]);
          if (reachable && mine.avatar !== user.avatar_url) void savePhoto(mine.avatar);
        }
        set({ offline: !reachable });
      }
    },
    choose: (p) => {
      try {
        localStorage.setItem(CUR(uid()), String(p.id));
      } catch {
        /* sans effet */
      }
      set({ current: p, asking: false });
    },
    ask: () => set({ asking: true }),
    reset: () => set({ list: [], current: null, asking: true }),
    create: async (name, avatar) => {
      const { data } = await api.post<Profile>("/profiles", { name, avatar });
      put([...get().list.filter((p) => p.id !== 0), data]);
      return data;
    },
    update: async (p) => {
      if (!p.id) {
        put(get().list.map((x) => (x.id === 0 ? p : x)));
        await savePhoto(p.avatar);
        return;
      }
      const { data } = await api.put<Profile>(`/profiles/${p.id}`, { name: p.name, avatar: p.avatar });
      put(get().list.map((x) => (x.id === data.id ? data : x)));
    },
    remove: async (id) => {
      await api.delete(`/profiles/${id}`);
      put(get().list.filter((p) => p.id !== id));
    },
  };
});
