import Link from "next/link";
import { isAdmin } from "@/lib/auth";
import { logout } from "../account/actions";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ok = await isAdmin();
  return (
    <div className="space-y-6">
      {ok && (
        <nav className="flex flex-wrap items-center gap-1 border-b border-line pb-3 text-sm print:hidden" aria-label="Admin">
          {[["/admin", "Dashboard"], ["/admin/orders", "Orders"], ["/admin/products", "Products"], ["/admin/coupons", "Coupons"], ["/admin/drops", "Drops"], ["/admin/settings", "Settings"], ["/admin/delivery", "Delivery"], ["/admin/customers", "Customers"], ["/admin/audit", "Audit log"]].map(([h, l]) => (
            <Link key={h} href={h!} className="inline-flex min-h-11 items-center px-3 font-medium hover:bg-white">{l}</Link>))}
          <form action={logout} className="ml-auto"><button className="px-3 underline">Log out</button></form>
        </nav>)}
      {children}
    </div>
  );
}
