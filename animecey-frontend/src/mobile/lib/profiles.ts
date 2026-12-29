/** Profils (« Qui regarde ? »). Copie locale d'abord : l'écran s'affiche aussi sans connexion. */
import { create } from "zustand";
import api from "@/api/axios";
import { useAuthStore } from "@/stores/auth";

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
      const last = Number(localStorage.getItem(CUR(uid())) ?? 0);
      set({ list: local, current: get().current ?? local.find((p) => p.id === last) ?? null });
      try {
        const { data } = await api.get<Profile[]>("/profiles");
        put(data);
        set({ offline: false });
      } catch {
        if (!local.length) {
          const u = useAuthStore.getState().user;
          if (u) set({ list: [{ id: 0, name: u.username, avatar: "renard" }] });
        }
        set({ offline: true });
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
      const { data } = await api.put<Profile>(`/profiles/${p.id}`, { name: p.name, avatar: p.avatar });
      put(get().list.map((x) => (x.id === data.id ? data : x)));
    },
    remove: async (id) => {
      await api.delete(`/profiles/${id}`);
      put(get().list.filter((p) => p.id !== id));
    },
  };
});
