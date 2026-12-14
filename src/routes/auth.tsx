import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";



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
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-cyan-900/60 bg-slate-900 p-8 text-white shadow-2xl">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500 text-2xl">🐟</div>
          <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">SR Aqua Needs</p><h1 className="text-xl font-bold">Store Management</h1></div>
        </div>
        <h2 className="text-2xl font-semibold">Admin sign in</h2>
        <p className="mt-2 text-sm text-slate-400">Sign in to manage products, customers, stock and daily sales.</p>
        <form onSubmit={submit} className="mt-7 space-y-5">
          <div className="space-y-2"><Label htmlFor="admin-email" className="text-slate-200">Admin email</Label><Input id="admin-email" type="email" value={email} required onChange={e=>setEmail(e.target.value)} className="border-slate-700 bg-slate-800 text-white" /></div>
          <div className="space-y-2"><Label htmlFor="admin-password" className="text-slate-200">Password</Label><Input id="admin-password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="border-slate-700 bg-slate-800 text-white" placeholder="Enter admin password" /></div>
          <Button type="submit" disabled={busy} className="w-full bg-cyan-500 text-slate-950 hover:bg-cyan-400">{busy ? "Signing in…" : "Sign in securely"}</Button>
        </form>
        <p className="mt-6 text-xs leading-5 text-slate-500">Customers do not need accounts. Only the store administrator can access this system.</p>
        <Link to="/" className="mt-5 inline-block text-sm text-cyan-300 hover:underline">Store home</Link>
      </div>
    </main>
  );
}
