import { formatNaira, type Order } from "@margzjin/shared";

export async function sendEmail(msg: { to: string; subject: string; html: string }): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) { console.info(`[email:dev] to=${msg.to} subject="${msg.subject}"`); return; }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "MARGZJIN <orders@example.com>", to: msg.to, subject: msg.subject, html: msg.html }),
    });
    if (!res.ok) console.error(`[email] provider returned ${res.status}`);
  } catch (e) { console.error("[email] send failed", (e as Error).message); }
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function orderEmail(order: Order, kind: "confirmation" | "shipped" | "delivered") {
  const items = order.lines.map((l) => `<li>${l.qty} × ${esc(l.name)} (${esc(l.color)}, ${esc(l.size)}): ${formatNaira(l.unitPrice * l.qty)}</li>`).join("");
  const head = { confirmation: `Order ${order.id} confirmed`, shipped: `Order ${order.id} has shipped`, delivered: `Order ${order.id} was delivered` }[kind];
  const track = kind === "shipped" && order.tracking ? `<p>Courier: ${esc(order.tracking.carrier)}, tracking: ${esc(order.tracking.number)}</p>` : "";
  const pre = order.isPreorder && order.shipDate ? `<p>This is a pre-order. Estimated ship date: ${order.shipDate.slice(0, 10)}.</p>` : "";
  return {
    to: order.customer.email, subject: `MARGZJIN: ${head}`,
    html: `<h2>${head}</h2><p>Hi ${esc(order.customer.name)},</p><ul>${items}</ul><p>Delivery: ${formatNaira(order.deliveryFee)}<br><b>Total: ${formatNaira(order.total)}</b></p>${pre}${track}`,
  };
}
