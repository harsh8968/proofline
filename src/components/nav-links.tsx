"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavGroup {
  label?: string;
  items: { href: string; label: string }[];
}

export function NavLinks({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  const isActive = (href: string) => path === href || (href.split("/").length > 2 && path.startsWith(`${href}/`));
  return (
    <nav aria-label="Main navigation" className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:gap-4 md:overflow-visible md:pb-6">
      {groups.map((g, gi) => (
        <div key={gi} className="flex gap-1 md:flex-col md:gap-0.5">
          {g.label && <p className="hidden px-2 pb-1 text-xs font-semibold text-ink-2 md:block">{g.label}</p>}
          {g.items.map((i) => {
            const active = isActive(i.href);
            return (
              <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap rounded-md px-2 py-2 text-sm transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-ink md:py-1.5 ${active ? "bg-white font-semibold text-ink shadow-[0_1px_2px_rgb(21_33_28/0.08)] ring-1 ring-line" : "text-ink-2 hover:bg-white/70 hover:text-ink"}`}>
                {i.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
