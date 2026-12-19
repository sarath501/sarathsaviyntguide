import { filterCustomerActivity } from "./customer-activity";

type Customer = { id: string; name: string; phone: string; whatsapp?: string | null; created_at?: string };
type Payment = { id: string; amount: number | string; method: string; reference?: string | null; created_at: string };
type Item = { quantity: number | string; unit_price?: number | string | null; line_total: number | string; store_products?: { name: string; unit: string } | null };
type Sale = { id: string; created_at: string; total_amount: number | string; payment_verified?: boolean; store_sale_items?: Item[]; store_customer_payments?: Payment[] };
type Scope = "statement" | "sale" | "payment";

const escapeHtml = (value: unknown) => String(value ?? "—").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c] ?? c));
const money = (value: number | string) => Number(value).toLocaleString("en-IN", { style: "currency", currency: "INR" });
const date = (value: string) => new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
const paymentsOf = (sale: Sale) => sale.store_customer_payments ?? [];
const paid = (sale: Sale) => paymentsOf(sale).reduce((sum, payment) => sum + Number(payment.amount), 0);
const balance = (sale: Sale) => Math.max(0, Math.round((Number(sale.total_amount) - paid(sale)) * 100) / 100);
const status = (sale: Sale) => !sale.payment_verified ? "Unreconciled" : balance(sale) === 0 ? "Paid" : paid(sale) > 0 ? "Partially paid" : "Unpaid";
const row = (cells: unknown[]) => "<tr>" + cells.map(cell => "<td>" + escapeHtml(cell) + "</td>").join("") + "</tr>";
const table = (headers: string[], rows: string[], empty: string) => "<table><thead><tr>" + headers.map(header => "<th>" + escapeHtml(header) + "</th>").join("") + "</tr></thead><tbody>" + (rows.length ? rows.join("") : '<tr><td colspan="' + headers.length + '">' + escapeHtml(empty) + "</td></tr>") + "</tbody></table>";
const summary = (entries: [string, string][]) => '<div class="summary">' + entries.map(([label, value]) => '<div><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(value) + '</strong></div>').join("") + "</div>";

export function buildCustomerDocument(customer: Customer, sales: Sale[], scope: Scope = "statement", payment?: Payment, period?: {from:string;to:string}) {
  const title = scope === "statement" ? "Customer transaction statement" : scope === "sale" ? "Purchase transaction record" : "Payment receipt";
  const confirmedDue = sales.filter(s => s.payment_verified).reduce((sum, s) => sum + balance(s), 0);
  const unreconciled = sales.filter(s => !s.payment_verified).length;
  const activity = scope==="statement"&&period?filterCustomerActivity(sales,period.from,period.to):null;
  if(activity&&!activity.valid)throw new Error("From date must be on or before To date.");
  const periodHeading=activity?'<p class="muted">Report period (IST): '+escapeHtml(activity.label)+' · Purchases and payments use their own dates. Outstanding is current, not a historical closing balance.</p>':"";
  const totals = scope === "payment" && payment
    ? summary([["Payment received", money(payment.amount)], ["Payment method", payment.method]])
    : activity?summary([["Purchases in period",money(activity.purchaseTotal)],["Payments in period",money(activity.paymentTotal)],["Current confirmed outstanding (all dates)",money(confirmedDue)]])
    : summary([["Total purchases", money(sales.reduce((sum, s) => sum + Number(s.total_amount), 0))], ["Recorded payments", money(sales.reduce((sum, s) => sum + paid(s), 0))], ["Confirmed outstanding", money(confirmedDue)]]);
  const receipts = scope === "payment" && payment ? '<h2>Payment details</h2>' + table(["Payment ID", "Date (IST)", "Method", "Amount", "Reference"], [row([payment.id, date(payment.created_at), payment.method, money(payment.amount), payment.reference || "—"])], "") : "";
  const transactions = (activity?activity.purchases:sales).map(s => {
    const items = s.store_sale_items ?? [];
    const itemRows = items.map(i => row([i.store_products?.name || "Product (name unavailable)", i.quantity, i.store_products?.unit || "—", i.unit_price == null ? "Not recorded" : money(i.unit_price), money(i.line_total)]));
    const paymentRows = [...paymentsOf(s)].sort((a,b) => a.created_at.localeCompare(b.created_at)).map(p => row([date(p.created_at), p.method, money(p.amount), p.reference || "—", p.id]));
    return '<section class="transaction"><h2>Purchase · ' + escapeHtml(date(s.created_at)) + '</h2><p class="id">Transaction ID: ' + escapeHtml(s.id) + '</p>' +
      table(["Product", "Quantity", "Unit", "Unit price", "Line total"], itemRows, "No line items recorded") +
      summary([["Purchase total", money(s.total_amount)], [activity?"Recorded payments (all dates)":"Recorded payments", money(paid(s))], [activity?"Current outstanding":"Outstanding", s.payment_verified ? money(balance(s)) : "Not confirmed"], ["Payment status", status(s)]]) +
      (activity?"":'<h3>Payments against this purchase</h3>' + table(["Date (IST)", "Method", "Amount", "Reference", "Payment ID"], paymentRows, "No payments recorded")) + '</section>';
  }).join("");
  const methodTotals = scope === "statement" ? (() => {
    const methods = new Map<string, number>();
    const methodPayments=activity?activity.payments.map(entry=>entry.payment):sales.flatMap(paymentsOf);
    for (const p of methodPayments) methods.set(p.method, (methods.get(p.method) || 0) + Number(p.amount));
    return '<h2>Payment method breakdown</h2>' + table(["Method", "Recorded amount"], [...methods].map(([method, amount]) => row([method, money(amount)])), "No payments recorded");
  })() : "";
  const periodPayments=activity?'<h2>Payments received in selected period</h2>'+table(["Date (IST)","Method","Amount","Reference","Sale ID","Payment ID"],activity.payments.map(({sale,payment:p})=>row([date(p.created_at),p.method,money(p.amount),p.reference||"—",sale.id,p.id])),"No payments in this period"):"";
  const generated = date(new Date().toISOString());
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escapeHtml(title) + ' | SR Aqua Needs</title><style>' +
    '*{box-sizing:border-box}body{font:14px/1.5 system-ui,Arial,sans-serif;color:#172b36;margin:0;background:#eef4f6}main{max-width:1000px;margin:24px auto;background:white;padding:28px;border-radius:12px}header{border-bottom:3px solid #087e8b;padding-bottom:14px;margin-bottom:20px}h1{font-size:25px;margin:8px 0;color:#164e63}h2{font-size:18px;margin:20px 0 8px;color:#164e63}h3{font-size:15px;margin:16px 0 8px}p{margin:6px 0}.brand{font-size:23px;font-weight:800;color:#087e8b}.muted,.id{color:#526773;font-size:12px;overflow-wrap:anywhere}.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px;margin:12px 0}.summary div{border:1px solid #c7dce0;border-radius:8px;padding:10px}.summary span,.summary strong{display:block}.summary span{font-size:12px;color:#526773}.summary strong{font-size:16px;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px}th,td{text-align:left;padding:7px;border-bottom:1px solid #cddce1;overflow-wrap:anywhere;vertical-align:top}th{background:#e2f1f3;color:#174e59}tr{break-inside:avoid}.transaction{margin-top:18px;border-top:1px solid #cddce1;padding-top:6px}.notice{padding:10px;border:1px solid #b7791f;color:#754b09;background:#fffaf0}.toolbar{margin-bottom:12px}button{background:#087e8b;color:white;border:0;padding:10px 16px;border-radius:6px;cursor:pointer}footer{margin-top:20px;border-top:1px solid #cddce1;padding-top:10px;font-size:11px;color:#526773}@media(max-width:550px){main{margin:0;padding:12px}th,td{padding:4px}}@page{size:A4;margin:12mm}@media print{body{background:white}main{margin:0;padding:0;max-width:none;border-radius:0}.toolbar{display:none}thead{display:table-header-group}h2,h3{break-after:avoid}.summary div{break-inside:avoid}th{background:#eee;color:#111}}' +
    '</style></head><body><main><div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button></div><header><div class="brand">SR Aqua Needs</div><p>Proprietor: Utukuri Rambabu · Contact: 9493243244</p><h1>' + escapeHtml(title) + '</h1><p class="muted">Generated: ' + escapeHtml(generated) + ' (IST)</p></header><h2>Customer details</h2><p><strong>' + escapeHtml(customer.name) + '</strong></p><p>Mobile: ' + escapeHtml(customer.phone) + ' · WhatsApp: ' + escapeHtml(customer.whatsapp || "Not recorded") + '</p><p class="id">Customer ID: ' + escapeHtml(customer.id) + '</p>' +
    periodHeading + totals + (unreconciled ? '<p class="notice">' + unreconciled + ' purchase(s) have unverified payment status. Their outstanding amounts are excluded from confirmed dues.</p>' : "") + receipts + methodTotals + periodPayments + (transactions || (activity?"<p>No purchases in this period.</p>":"<p>No purchases recorded.</p>")) + '<footer>Customer transaction record · Amounts in INR · Product names and units reflect current catalogue records. This is not a tax invoice.</footer></main></body></html>';
}

export function downloadCustomerDocument(html: string, customerId: string, scope: Scope, recordId?: string) {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "SR-Aqua-" + scope + "-" + (recordId || customerId).replace(/[^a-zA-Z0-9_-]/g,"") + ".html";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printCustomerDocument(html: string) {
  const tab = window.open("", "_blank");
  if (!tab) throw new Error("Allow pop-ups to open the print preview, or download the document instead.");
  tab.opener = null;
  tab.document.open();
  tab.document.write(html);
  tab.document.close();
  tab.focus();
  tab.setTimeout(() => tab.print(), 150);
}
