import { CATEGORIES } from "@margzjin/shared";
import { requireAdmin } from "@/lib/admin-auth";
import { createProduct } from "../../actions";
import { Notice } from "../../Notice";

export default async function NewProduct({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  await requireAdmin(); const { err } = await searchParams;
  return (
    <form action={createProduct} className="mx-auto max-w-xl space-y-4"><h1 className="font-display text-3xl">New product</h1><Notice err={err} />
      <div><label className="label" htmlFor="name">Name</label><input id="name" name="name" required className="input" /></div>
      <div><label className="label" htmlFor="category">Category</label><select id="category" name="category" className="input">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
      <div><label className="label" htmlFor="description">Description</label><textarea id="description" name="description" rows={3} className="input" /></div>
      <div className="grid grid-cols-2 gap-3"><div><label className="label" htmlFor="colors">Colors (comma separated)</label><input id="colors" name="colors" required placeholder="Black, Olive" className="input" /></div>
        <div><label className="label" htmlFor="sizes">Sizes (comma separated)</label><input id="sizes" name="sizes" required defaultValue="S, M, L, XL" className="input" /></div>
        <div><label className="label" htmlFor="price">Price (₦)</label><input id="price" name="price" type="number" min={1} step="0.01" required className="input" /></div>
        <div><label className="label" htmlFor="stock">Stock per variant</label><input id="stock" name="stock" type="number" min={0} defaultValue={0} className="input" /></div></div>
      <div><label className="label" htmlFor="file">Main image (JPEG, PNG or WebP, up to 8 MB)</label><input id="file" name="file" type="file" accept="image/jpeg,image/png,image/webp" required className="input" /></div>
      <div><label className="label" htmlFor="alt">Main image alt text</label><input id="alt" name="alt" required className="input" /></div>
      <button className="btn w-full">Create draft</button>
    </form>
  );
}
