import Link from "next/link";
import { formatNaira } from "@margzjin/shared";
import { requireUser } from "@/lib/auth";
import { getStore } from "@/lib/server";
import { fmtDate } from "@/lib/format";
import { StateLga } from "@/components/StateLga";
import { logout, saveProfile, addAddress, removeAddress, deleteMyAccount } from "./actions";
import { Notice } from "../admin/Notice";

export const metadata = { title: "My account", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Account({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; denied?: string }> }) {
  const me = await requireUser();
  const { ok, err, denied } = await searchParams;
  const store = await getStore();
  const [user, addresses, orders] = await Promise.all([store.getUser(me.uid), store.listAddresses(me.uid), store.listOrdersByUid(me.uid)]);
  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <div className="flex items-center justify-between"><h1 className="font-display text-3xl">My account</h1>
        <div className="flex items-center gap-4">{me.admin && <Link href="/admin" className="underline">Admin</Link>}<form action={logout}><button className="underline">Log out</button></form></div></div>
      <Notice ok={ok} err={err ?? (denied ? "That area is for admins only." : undefined)} />

      <section aria-labelledby="orders"><h2 id="orders" className="mb-3 font-semibold">Orders</h2>
        {orders.length === 0 ? <p className="text-muted">No orders yet. <Link className="underline" href="/shop">Start shopping</Link></p> :
          <ul className="divide-y divide-line border border-line bg-white">{orders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm"><div><p className="font-semibold">{o.id}</p><p className="text-muted">{fmtDate(o.createdAt)} · {o.lines.reduce((s, l) => s + l.qty, 0)} item(s) · {formatNaira(o.total)}</p></div>
              <div className="text-right"><p className="font-semibold uppercase">{o.status}</p>{o.tracking && <p className="text-muted">{o.tracking.carrier} {o.tracking.number}</p>}
                <Link className="underline" href={`/orders/track?ref=${o.id}&email=${encodeURIComponent(o.customer.email)}`}>Track</Link></div></li>))}</ul>}
      </section>

      <section aria-labelledby="profile"><h2 id="profile" className="mb-3 font-semibold">Profile</h2>
        <form action={saveProfile} className="grid gap-3 md:grid-cols-3">
          <div><label className="label" htmlFor="name">Name</label><input id="name" name="name" defaultValue={user?.name} required className="input" /></div>
          <div><label className="label">Email</label><p className="input bg-paper">{me.email}</p></div>
          <div><label className="label" htmlFor="phone">Phone</label><input id="phone" name="phone" defaultValue={user?.phone} className="input" placeholder="08031234567" /></div>
          <button className="btn md:col-span-3 md:w-40">Save</button></form></section>

      <section aria-labelledby="addr"><h2 id="addr" className="mb-3 font-semibold">Saved addresses</h2>
        <ul className="mb-4 grid gap-3 md:grid-cols-2">{addresses.map((a) => <li key={a.id} className="border border-line bg-white p-4 text-sm"><p className="font-semibold">{a.label || "Address"}</p><p>{a.fullName}, {a.phone}<br />{a.line1}{a.landmark ? `, near ${a.landmark}` : ""}<br />{a.lga}, {a.state}</p>
          <form action={removeAddress} className="mt-2"><input type="hidden" name="id" value={a.id} /><button className="underline">Remove</button></form></li>)}</ul>
        <form action={addAddress} className="space-y-3 border border-line bg-white p-4"><p className="font-medium">Add an address</p>
          <div className="grid gap-3 md:grid-cols-3"><div><label className="label" htmlFor="label">Label</label><input id="label" name="label" placeholder="Home" className="input" /></div>
            <div><label className="label" htmlFor="fullName">Full name</label><input id="fullName" name="fullName" required className="input" /></div>
            <div><label className="label" htmlFor="aphone">Phone</label><input id="aphone" name="phone" required className="input" /></div></div>
          <div><label className="label" htmlFor="line1">Street address</label><input id="line1" name="line1" required className="input" /></div>
          <div><label className="label" htmlFor="landmark">Landmark</label><input id="landmark" name="landmark" className="input" /></div>
          <StateLga /><button className="btn">Save address</button></form></section>

      <section className="border border-line bg-white p-4 text-sm"><h2 className="font-semibold">Delete my data</h2>
        <p className="mt-1 text-muted">Removes your profile and saved addresses. Past orders are kept for accounting but are no longer linked to you.</p>
        <form action={deleteMyAccount} className="mt-3 flex flex-wrap items-end gap-2"><div><label className="label" htmlFor="confirm">Type DELETE to confirm</label><input id="confirm" name="confirm" className="input" /></div><button className="btn btn-outline">Delete my account</button></form></section>
    </div>
  );
}
