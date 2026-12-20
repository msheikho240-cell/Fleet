import Sidebar from "@/components/ui/Sidebar";

const driverNav = [
  {
    label: "Dashboard",
    href: "/driver/dashboard",
    icon: "M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25",
  },
];

export default function DriverLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar items={driverNav} role="Driver" />
      <main className="flex-1 bg-slate-50">{children}</main>
    </div>
  );
}
