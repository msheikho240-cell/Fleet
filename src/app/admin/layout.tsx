import Link from "next/link";
import Sidebar, { type NavItem } from "@/components/ui/Sidebar";
import { getSession } from "@/lib/auth";
import prisma from "@/lib/db";
import { isLockedOut, subscriptionState } from "@/lib/plans";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

const adminNav: NavItem[] = [
  { label: "Overview", href: "/admin/overview" },
  { label: "Live Map", href: "/admin/live" },
  { label: "Dispatch", href: "/admin/dispatch" },
  { label: "Delivered", href: "/admin/delivered" },
  { label: "Routes", href: "/admin/routes" },
  { label: "Drivers", href: "/admin/drivers" },
  { label: "Vehicles", href: "/admin/vehicles" },
  { label: "Settings", href: "/admin/settings" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  const company = session?.companyId
    ? await prisma.company.findUnique({
        where: { id: session.companyId },
        select: { name: true, plan: true, status: true, trialEndsAt: true, currentPeriodEnd: true, stripeSubscriptionId: true, closedAt: true },
      })
    : null;
  // Paused or closed by the platform owner: straight back to sign-in
  if (company && session?.role !== "SUPER_ADMIN" && isLockedOut(company)) redirect("/login?paused=1");
  const sub = company ? subscriptionState(company) : null;

  const items = session?.role === "SUPER_ADMIN" ? [...adminNav, { label: "Platform", href: "/platform" }] : adminNav;

  return (
    <div className="lg:flex min-h-screen">
      <Sidebar items={items} role={company?.name || "Admin"} />
      <main className="flex-1 min-w-0 bg-paper">
        {sub?.message && (
          <div
            className={`no-print flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 lg:px-8 py-2.5 text-sm font-medium ${
              sub.tone === "danger" ? "bg-red-600 text-white" : sub.tone === "warn" ? "bg-amber-400 text-amber-950" : "bg-brand-600 text-white"
            }`}
          >
            <span>{sub.message}</span>
            <Link href="/admin/settings?tab=billing" className="underline underline-offset-2 font-semibold">
              {sub.active ? "See plans" : "Choose a plan"}
            </Link>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
