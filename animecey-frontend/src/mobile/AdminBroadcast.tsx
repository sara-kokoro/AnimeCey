/** Envoi de notifications Android ; ne modifie pas l’administration du site. */
import { useState } from "react";
import { Send, Loader2 } from "lucide-react";
import api, { getApiError } from "@/api/axios";
import { cta } from "./ui";
export default function AdminBroadcast() {
  const [title,setTitle]=useState(""); const [body,setBody]=useState(""); const [path,setPath]=useState("/notifications");
  const [image,setImage]=useState<File | null>(null); const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");
  async function send() {
    setBusy(true);setMessage("");
    try {
      const data=new FormData();data.set("title",title);data.set("body",body);data.set("path",path);if(image)data.set("image",image);
      const res=await api.post<{push_sent:number;devices:number}>("/admin/app-broadcast",data,{headers:{"Content-Type":"multipart/form-data"}});
      setMessage(`Notification enregistrée. Firebase : ${res.data.push_sent}/${res.data.devices} appareils. Les autres appareils la recevront lors de la vérification périodique.`);
      setTitle("");setBody("");setImage(null);
    } catch(e){setMessage(getApiError(e,"Impossible d’envoyer la notification."));} finally{setBusy(false);}
  }
  return <section className="max-w-xl"><h1 className="text-3xl font-black">Notifications de l’application</h1><p className="mt-3 text-muted-foreground">Envoi à tous les appareils. L’image reste disponible sept jours.</p>
    <label className="block mt-6 font-bold">Titre<input maxLength={120} value={title} onChange={(e)=>setTitle(e.target.value)} className="block mt-2 w-full rounded-xl bg-surface border border-border p-3" /></label>
    <label className="block mt-4 font-bold">Message<textarea maxLength={5000} value={body} onChange={(e)=>setBody(e.target.value)} rows={4} className="block mt-2 w-full rounded-xl bg-surface border border-border p-3" /></label>
    <label className="block mt-4 font-bold">Page ouverte au clic<input value={path} onChange={(e)=>setPath(e.target.value)} placeholder="/anime/12" className="block mt-2 w-full rounded-xl bg-surface border border-border p-3" /></label>
    <label className="block mt-4 font-bold">Image temporaire (2 Mo maximum)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e)=>setImage(e.target.files?.[0]??null)} className="block mt-3 w-full text-sm" /></label>
    <button disabled={busy||!title.trim()||!path.startsWith("/")} onClick={()=>void send()} className={`${cta} mt-6`}>{busy?<Loader2 className="w-5 h-5 animate-spin"/>:<Send className="w-5 h-5"/>}Envoyer aux appareils</button>
    {message&&<p role="status" className="mt-4 text-sm leading-relaxed">{message}</p>}
  </section>;
}
