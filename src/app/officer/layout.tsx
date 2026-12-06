import { requireRole } from "@/lib/auth";
import { Shell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("officer", "dept_head");
  return <Shell user={user}>{children}</Shell>;
}
