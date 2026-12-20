import Sidebar, { type NavItem } from "@/components/ui/Sidebar";

const driverNav: NavItem[] = [{ label: "Today", href: "/driver/dashboard" }];

export default function DriverLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lg:flex min-h-screen">
      <Sidebar items={driverNav} role="Driver app" />
      <main className="flex-1 min-w-0 bg-slate-50">{children}</main>
    </div>
  );
}
