import { requireRole } from "@/lib/auth";
import { Shell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("recruiter");
  return <Shell user={user}>{children}</Shell>;
}
