import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { CartProvider } from "@/components/cart";
import { CartLink } from "@/components/CartLink";
import { Analytics } from "@/components/Analytics";
import { NewsletterForm } from "@/components/NewsletterForm";
import { CATEGORIES } from "@margzjin/shared";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "MARGZJIN | Fleece joggers, made for Nigeria", template: "%s | MARGZJIN" },
  description: "MARGZJIN fleece joggers, track suits, hoodies and hats. Nationwide delivery in Nigeria.",
  openGraph: { siteName: "MARGZJIN", type: "website" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#111111" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const wa = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;
  return (
    <html lang="en-NG">
      <body>
        <CartProvider>
          <Analytics />
          <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur">
            <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2">
              <Link href="/" className="font-display text-2xl font-bold tracking-widest">MARGZJIN</Link>
              <nav className="flex items-center gap-2 text-sm"><Link href="/shop" className="inline-flex min-h-11 items-center px-2 font-semibold">Shop</Link><Link href="/drops" className="inline-flex min-h-11 items-center px-2 font-semibold">Drops</Link><Link href="/account" className="inline-flex min-h-11 items-center px-2 font-semibold">Account</Link><CartLink /></nav>
            </div>
          </header>
          <main className="mx-auto min-h-[70vh] max-w-6xl px-4 py-8">{children}</main>
          <footer className="mt-16 border-t border-line bg-white">
            <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-3">
              <div><p className="font-display text-xl font-bold tracking-widest">MARGZJIN</p><p className="mt-2 text-sm text-muted">Nationwide delivery across Nigeria.</p>
                {wa && !wa.includes("X") && <a className="mt-2 inline-block text-sm underline" href={`https://wa.me/${wa}`}>Chat on WhatsApp</a>}</div>
              <div className="text-sm"><p className="font-semibold">Shop</p><ul className="mt-2 space-y-1 text-muted">{CATEGORIES.map((c) => <li key={c}><Link href={`/shop?category=${encodeURIComponent(c)}`}>{c}</Link></li>)}</ul>
                <p className="mt-4 font-semibold">Help</p><ul className="mt-2 space-y-1 text-muted">
                  <li><Link href="/orders/track">Track an order</Link></li><li><Link href="/policies/shipping">Shipping</Link></li><li><Link href="/policies/returns">Returns</Link></li>
                  <li><Link href="/policies/preorder">Pre-orders</Link></li><li><Link href="/policies/privacy">Privacy</Link></li><li><Link href="/policies/terms">Terms</Link></li></ul></div>
              <div><p className="font-semibold">Get first access to drops</p><div className="mt-2"><NewsletterForm source="footer" /></div></div>
            </div>
          </footer>
        </CartProvider>
      </body>
    </html>
  );
}
