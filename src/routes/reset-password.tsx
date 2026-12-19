import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AquaMark } from "@/components/AquaMark";
import "@/components/aqua-typography.css";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — SR Aqua Needs" },
      { name: "description", content: "Choose a new password for your SR Aqua Needs account." },
      { property: "og:title", content: "Set a new password — SR Aqua Needs" },
      { property: "og:description", content: "Choose a new password for your SR Aqua Needs account." },
    ],
  }),
  component: Reset,
});

function Reset() {
  const [pw, setPw] = useState("");
  const navigate = useNavigate();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) { toast.error(error.message); return; }
    toast.success("Password updated");
    navigate({ to: "/dashboard" });
  }
  return (
    <div className="sr-aqua-auth flex min-h-screen items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-7 shadow-xl">
        <div className="flex items-center gap-3"><AquaMark label="" className="h-14 w-14 rounded-xl"/><b className="text-xl text-teal-950">SR Aqua Needs</b></div>
        <h1 className="text-2xl font-semibold">Set a new password</h1>
        <Input type="password" minLength={8} required placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <Button className="aqua-primary w-full" type="submit">Update password</Button>
      </form>
    </div>
  );
}
