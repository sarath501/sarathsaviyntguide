import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AquaMark } from "@/components/AquaMark";
import { MapPin,Phone,ShieldCheck } from "lucide-react";
import "@/components/aqua-typography.css";



export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Admin Login | SR Aqua Needs" }, { name: "description", content: "Secure administrator sign in for Aqua Medicines & Prawns Feed Store." }] }),
  component: AuthPage,
});

function AuthPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function submit(e: React.FormEvent) {
    e.preventDefault();

    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      const check = await (supabase as any).rpc("is_store_admin");
      if(check.error || check.data !== true){await supabase.auth.signOut();throw new Error("Administrator access required.");}
      navigate({ to: "/dashboard" });
    } catch (err) {
      toast.error((err as Error).message || "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="sr-aqua-auth min-h-screen px-4 py-8 md:px-8 md:py-12">
      <div className="aqua-auth-shell mx-auto grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/80 bg-white shadow-2xl md:grid-cols-[1.05fr_1fr]">
        <section className="aqua-auth-brand relative flex flex-col justify-between overflow-hidden p-7 text-white md:min-h-[550px] md:p-10">
          <div className="relative">
            <div className="flex items-center gap-3"><AquaMark label="" className="h-16 w-16 rounded-2xl"/><div><p className="text-2xl font-bold tracking-tight">SR Aqua Needs</p><p className="text-sm text-teal-100">Aqua medicines &amp; prawn feed</p></div></div>
            <div className="mt-10 hidden md:block"><AquaMark label="" className="aqua-auth-emblem mx-auto h-48 w-48 rounded-full"/><h2 className="mt-6 max-w-sm text-4xl font-bold leading-tight">Manage your aqua business with confidence.</h2></div>
          </div>
          <div className="relative mt-8 border-t border-white/20 pt-5 text-sm">
            <p className="font-semibold">Utukuri Rambabu</p><p className="text-xs text-teal-100">Proprietor</p>
            <div className="mt-3 flex flex-wrap gap-4"><a href="tel:9493243244" className="inline-flex items-center gap-2 text-white hover:underline"><Phone className="h-4 w-4"/>9493243244</a><a href="https://maps.app.goo.gl/KHovxZGVxikNQGC66" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-white hover:underline"><MapPin className="h-4 w-4"/>Store location</a></div>
          </div>
        </section>
        <section className="flex flex-col justify-center p-7 md:p-12">
          <div className="mb-6 flex items-center gap-2 text-sm font-semibold text-teal-800"><ShieldCheck className="h-5 w-5"/>Private administrator workspace</div>
          <h1 className="text-3xl font-bold tracking-tight text-teal-950 md:text-4xl">Welcome back</h1>
          <p className="mt-2 text-sm text-slate-600">Sign in to manage products, customers, stock and daily sales.</p>
          <form onSubmit={submit} className="mt-7 space-y-5">
            <div className="space-y-2"><Label htmlFor="admin-email" className="text-slate-700">Admin email</Label><Input id="admin-email" type="email" autoComplete="username" value={email} required onChange={e=>setEmail(e.target.value)} className="h-12 border-teal-200 bg-teal-50/40 text-slate-900" placeholder="Enter your email"/></div>
            <div className="space-y-2"><Label htmlFor="admin-password" className="text-slate-700">Password</Label><Input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} className="h-12 border-teal-200 bg-teal-50/40 text-slate-900" placeholder="Enter admin password"/></div>
            <Button type="submit" disabled={busy} className="aqua-primary h-12 w-full rounded-xl text-base">{busy?"Signing in…":"Sign in securely"}</Button>
          </form>
          <p className="mt-6 text-xs leading-5 text-slate-500">Customers do not need accounts. Access is restricted to the store administrator.</p>
        </section>
      </div>
    </main>
  );
}
