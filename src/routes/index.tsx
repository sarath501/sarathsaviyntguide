import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/")({
  beforeLoad: () => { throw redirect({ to: "/auth" }); },
  component: () => null,
  head: () => ({ meta: [{ title: "SR Aqua Needs | Aqua Medicines & Prawn Feed" }, { name: "description", content: "Private store management system." }] }),
});
