import { redirect } from "next/navigation";
import { VENDAS_ATIVAS } from "@/lib/modulos";

export default function LayoutVendas({ children }: LayoutProps<"/vendas">) {
  if (!VENDAS_ATIVAS) redirect("/");
  return children;
}
