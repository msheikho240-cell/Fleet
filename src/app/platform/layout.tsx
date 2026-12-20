import Sidebar, { type NavItem } from "@/components/ui/Sidebar";

const nav: NavItem[] = [
  { label: "Companies", href: "/platform" },
  { label: "Overview", href: "/admin/overview" },
];

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lg:flex min-h-screen">
      <Sidebar items={nav} role="Platform owner" />
      <main className="flex-1 min-w-0 bg-slate-50">{children}</main>
    </div>
  );
}
