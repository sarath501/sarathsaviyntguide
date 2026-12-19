export type SaleLine = { id: number; productId: string; quantity: string; unitPrice: string };
type AvailableProduct = { id: string; name: string; active: boolean; stock_qty: number | string };
type SaleItem = { product_id: string; quantity: number; unit_price: number };
const MAX_CENTS = 999_999_999_999; // numeric(12,2)

export const blankSaleLine = (id: number): SaleLine => ({ id, productId: "", quantity: "1", unitPrice: "" });

export function buildSaleDraft(lines: SaleLine[], products: AvailableProduct[]) {
  const seen = new Set<string>();
  let totalCents = 0;
  const items: SaleItem[] = [];
  const rows = lines.map(line => {
    const product = products.find(p => p.id === line.productId && p.active);
    const qty = Number(line.quantity);
    const price = Number(line.unitPrice);
    let error = "";
    if (!product) error = "Select an active product.";
    else if (seen.has(product.id)) error = "This product is already added. Update its quantity above.";
    else if (!Number.isSafeInteger(qty) || qty < 1) error = "Enter a whole quantity of at least 1.";
    else if (!Number.isFinite(Number(product.stock_qty)) || qty > Number(product.stock_qty)) error = "Quantity exceeds available stock.";
    else if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(line.unitPrice.trim()) || !Number.isFinite(price) || price < 0 || Math.round(price * 100) > MAX_CENTS) error = "Enter a valid non-negative price with up to two decimals.";
    const cents = Math.round(price * 100) * qty;
    if (!error && (!Number.isSafeInteger(cents) || cents > MAX_CENTS)) error = "Item total exceeds the supported amount.";
    if (product) seen.add(product.id);
    if (!error && product) {
      totalCents += cents;
      items.push({ product_id: product.id, quantity: qty, unit_price: price });
    }
    return { id: line.id, error, total: error ? null : cents / 100 };
  });
  const orderError = totalCents > MAX_CENTS ? "Order total exceeds the supported amount." : "";
  // Stable lock order reduces deadlock risk when concurrent orders share products.
  items.sort((a,b) => a.product_id.localeCompare(b.product_id));
  return { rows, items, total: totalCents / 100, orderError, valid: lines.length > 0 && rows.every(row => !row.error) && !orderError };
}
