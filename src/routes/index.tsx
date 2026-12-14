import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/")({
  beforeLoad: () => { throw redirect({ to: "/auth" }); },
  component: () => null,
  head: () => ({ meta: [{ title: "Aqua Medicines & Prawns Feed Store" }, { name: "description", content: "Private store management system." }] }),
});
