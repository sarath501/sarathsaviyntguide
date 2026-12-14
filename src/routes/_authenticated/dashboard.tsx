import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Package, Users, IndianRupee, AlertTriangle, Plus, Search, RefreshCw, LogOut, Fish, Phone, MapPin, ArrowUpRight, Droplets, Wheat, Sparkles } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Store Dashboard | Aqua Store" }] }),
  component: StoreDashboard,
});

type Customer = { id: string; name: string; phone: string; notes?: string | null; created_at: string };
type Product = { id: string; name: string; category: string; unit: string; price: number; stock_qty: number; low_stock_at: number; active: boolean };
type Sale = { id: string; customer_id: string; total_amount: number; created_at: string; customers?: { name: string; phone: string } | null };

const db = supabase as any;
const money = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n || 0);

function StoreDashboard() {
  const [tab, setTab] = useState<"overview" | "sales" | "customers" | "products">("overview");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [productName, setProductName] = useState("");
  const [category, setCategory] = useState("Prawn Feed");
  const [unit, setUnit] = useState("kg");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [saleCustomer, setSaleCustomer] = useState("");
  const [saleProduct, setSaleProduct] = useState("");
  const [saleQty, setSaleQty] = useState("1");
  const [salePrice, setSalePrice] = useState("");
  const [history, setHistory] = useState<any[]>([]);
  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);
  const [productFilter, setProductFilter] = useState("All");

  const load = useCallback(async () => {
    setLoading(true);
    const [c, p, s] = await Promise.all([
      db.from("store_customers").select("*").order("name"),
      db.from("store_products").select("*").eq("active", true).order("name"),
      db.from("store_sales").select("id,customer_id,total_amount,created_at,customers:store_customers(name,phone)").order("created_at", { ascending: false }).limit(100),
    ]);
    const err = c.error || p.error || s.error;
    if (err) toast.error("Could not load store data. Apply the supplied store database SQL first.");
    setCustomers(c.data ?? []); setProducts(p.data ?? []); setSales(s.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const channel = supabase.channel("aqua-store-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "store_customers" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "store_products" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "store_sales" }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [load]);

  const today = new Date().toLocaleDateString("en-CA");
  const todaySales = sales.filter(s => new Date(s.created_at).toLocaleDateString("en-CA") === today);
  const revenue = todaySales.reduce((n, s) => n + Number(s.total_amount), 0);
  const lowStock = products.filter(p => Number(p.stock_qty) <= Number(p.low_stock_at));
  const filteredCustomers = customers.filter(c => (c.name + " " + c.phone).toLowerCase().includes(search.toLowerCase()));
  const filteredProducts = products.filter(p => (p.name + " " + p.category).toLowerCase().includes(search.toLowerCase()) && (productFilter === "All" || p.category === productFilter));

  async function addCustomer(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await db.from("store_customers").insert({ name: customerName.trim(), phone: customerPhone.trim() });
    if (error) return toast.error(error.message);
    setCustomerName(""); setCustomerPhone(""); toast.success("Customer added."); await load();
  }
  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await db.from("store_products").insert({ name: productName.trim(), category, unit, price: Number(price), stock_qty: Number(stock), low_stock_at: 5 });
    if (error) return toast.error(error.message);
    setProductName(""); setPrice(""); setStock(""); toast.success("Product added."); await load();
  }
  async function recordSale(e: React.FormEvent) {
    e.preventDefault();
    const qty = Number(saleQty); const itemPrice = Number(salePrice);
    if (!saleCustomer || !saleProduct || qty <= 0 || itemPrice < 0) return toast.error("Enter valid sale details.");
    const { error } = await db.rpc("record_store_sale", { p_customer_id: saleCustomer, p_items: [{ product_id: saleProduct, quantity: qty, unit_price: itemPrice }] });
    if (error) return toast.error(error.message);
    setSaleQty("1"); setSalePrice(""); toast.success("Sale saved and stock updated."); await load(); setTab("overview");
  }
  async function showHistory(customer: Customer) {
    const { data, error } = await db.from("store_sales").select("id,customer_id,total_amount,created_at,store_sale_items(quantity,unit_price,line_total,store_products(name,unit))").eq("customer_id", customer.id).order("created_at", { ascending: false });
    if (error) return toast.error(error.message);
    setHistoryCustomer(customer); setHistory(data ?? []);
  }
  async function logout() { await supabase.auth.signOut(); window.location.href = "/auth"; }

  return (
    <div className="min-h-screen space-y-6 bg-slate-50 p-4 text-slate-900 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-950 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3"><div className="rounded-xl bg-cyan-500 p-3 text-slate-950"><Fish className="h-6 w-6" /></div><div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">Aqua Medicines & Prawns Feed</p><h1 className="text-2xl font-bold">Store Management</h1></div></div>
        <div className="flex gap-2"><Button variant="outline" onClick={() => void load()} className="border-slate-600 bg-transparent text-white hover:bg-slate-800"><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button><Button variant="outline" onClick={logout} className="border-slate-600 bg-transparent text-white hover:bg-slate-800"><LogOut className="mr-2 h-4 w-4" />Sign out</Button></div>
      </header>
      <nav className="flex flex-wrap gap-2">{(["overview","sales","customers","products"] as const).map(t => <Button key={t} onClick={() => setTab(t)} variant={tab === t ? "default" : "outline"} className={tab === t ? "bg-cyan-700 hover:bg-cyan-800" : ""}>{t[0].toUpperCase()+t.slice(1)}</Button>)}</nav>
      {loading ? <div className="rounded-xl border bg-white p-8 text-slate-500">Loading store data…</div> : <>
      {tab === "overview" && <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric icon={<IndianRupee />} label="Today's sales" value={money(revenue)} />
          <Metric icon={<Users />} label="Customers" value={String(customers.length)} />
          <Metric icon={<Package />} label="Active products" value={String(products.length)} />
          <Metric icon={<AlertTriangle />} label="Low-stock products" value={String(lowStock.length)} />
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <section className="rounded-2xl border bg-white p-5"><h2 className="mb-4 text-lg font-semibold">Recent sales</h2>{sales.slice(0,8).map(s => <div key={s.id} className="flex justify-between border-b py-3 text-sm"><div><p className="font-medium">{s.customers?.name ?? "Customer"}</p><p className="text-slate-500">{new Date(s.created_at).toLocaleString("en-IN")}</p></div><b>{money(Number(s.total_amount))}</b></div>)}{sales.length===0 && <p className="text-sm text-slate-500">No sales recorded yet.</p>}</section>
          <section className="rounded-2xl border bg-white p-5"><h2 className="mb-4 flex items-center gap-2 text-lg font-semibold"><AlertTriangle className="h-5 w-5 text-amber-600"/>Low stock alerts</h2>{lowStock.map(p => <div key={p.id} className="flex justify-between border-b py-3 text-sm"><span>{p.name}</span><b className="text-amber-700">{p.stock_qty} {p.unit} left</b></div>)}{lowStock.length===0 && <p className="text-sm text-slate-500">All products are above their low-stock threshold.</p>}</section>
        </div>
      </>}
      {tab === "sales" && <div className="grid gap-5 lg:grid-cols-[minmax(280px,0.8fr)_1.2fr]">
        <form onSubmit={recordSale} className="space-y-4 rounded-2xl border bg-white p-5"><h2 className="text-lg font-semibold">Record a sale</h2><Field label="Customer"><select required value={saleCustomer} onChange={e=>setSaleCustomer(e.target.value)} className="h-10 w-full rounded-md border px-3"><option value="">Select customer</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name} — {c.phone}</option>)}</select></Field><Field label="Product"><select required value={saleProduct} onChange={e=>{setSaleProduct(e.target.value);const p=products.find(x=>x.id===e.target.value);setSalePrice(p?String(p.price):"");}} className="h-10 w-full rounded-md border px-3"><option value="">Select product</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} ({p.stock_qty} {p.unit} available)</option>)}</select></Field><Field label="Quantity"><Input required type="number" min="0.01" step="0.01" value={saleQty} onChange={e=>setSaleQty(e.target.value)}/></Field><Field label="Unit price (₹)"><Input required type="number" min="0" step="0.01" value={salePrice} onChange={e=>setSalePrice(e.target.value)}/></Field><div className="rounded-lg bg-cyan-50 p-3 text-sm">Total: <b>{money(Number(saleQty)*Number(salePrice))}</b></div><Button className="w-full bg-cyan-700 hover:bg-cyan-800">Save sale & update stock</Button></form>
        <section className="rounded-2xl border bg-white p-5"><h2 className="mb-4 text-lg font-semibold">Sales history</h2>{sales.map(s=><div key={s.id} className="flex justify-between border-b py-3 text-sm"><div><b>{s.customers?.name ?? "Customer"}</b><p className="text-slate-500">{s.customers?.phone} · {new Date(s.created_at).toLocaleString("en-IN")}</p></div><b>{money(Number(s.total_amount))}</b></div>)}</section>
      </div>}
      {tab === "customers" && <div className="grid gap-5 lg:grid-cols-[320px_1fr]"><form onSubmit={addCustomer} className="h-fit space-y-4 rounded-2xl border bg-white p-5"><h2 className="text-lg font-semibold">Add customer</h2><Field label="Customer name"><Input required value={customerName} onChange={e=>setCustomerName(e.target.value)} placeholder="Full name"/></Field><Field label="Phone number"><Input required value={customerPhone} onChange={e=>setCustomerPhone(e.target.value)} placeholder="Mobile number"/></Field><Button className="w-full bg-cyan-700 hover:bg-cyan-800"><Plus className="mr-2 h-4 w-4"/>Save customer</Button></form><section className="rounded-2xl border bg-white p-5"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Customers ({customers.length})</h2><div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400"/><Input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name or phone" className="pl-9"/></div></div>{filteredCustomers.map(c=><div key={c.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-3"><div><b>{c.name}</b><p className="text-sm text-slate-500">{c.phone}</p></div><Button variant="outline" size="sm" onClick={()=>void showHistory(c)}>Purchase history</Button></div>)}{historyCustomer && <div className="mt-5 rounded-xl bg-slate-50 p-4"><div className="flex justify-between"><b>Purchases: {historyCustomer.name}</b><button onClick={()=>setHistoryCustomer(null)} className="text-sm text-cyan-700">Close</button></div>{history.map(s=><div key={s.id} className="border-b py-3 text-sm"><div className="flex justify-between"><span>{new Date(s.created_at).toLocaleString("en-IN")}</span><b>{money(Number(s.total_amount))}</b></div><div className="mt-1 space-y-1 text-slate-600">{(s.store_sale_items ?? []).map((item:any)=><p key={item.store_products?.name}>{item.store_products?.name ?? "Product"} — {item.quantity} {item.store_products?.unit ?? ""} × {money(Number(item.unit_price))}</p>)}</div></div>)}</div>}</section></div>}
      {tab === "products" && <div className="grid gap-5 lg:grid-cols-[320px_1fr]"><form onSubmit={addProduct} className="h-fit space-y-4 rounded-2xl border bg-white p-5"><h2 className="text-lg font-semibold">Add new product</h2><Field label="Product name"><Input required value={productName} onChange={e=>setProductName(e.target.value)} placeholder="Medicine or feed name"/></Field><Field label="Category"><select value={category} onChange={e=>setCategory(e.target.value)} className="h-10 w-full rounded-md border px-3"><option>Prawn Feed</option><option>Aqua Medicine</option><option>Water Treatment</option><option>Other</option></select></Field><Field label="Unit"><select value={unit} onChange={e=>setUnit(e.target.value)} className="h-10 w-full rounded-md border px-3"><option>kg</option><option>packet</option><option>piece</option><option>litre</option><option>box</option></select></Field><Field label="Selling price (₹)"><Input required type="number" min="0" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></Field><Field label="Opening stock"><Input required type="number" min="0" step="0.01" value={stock} onChange={e=>setStock(e.target.value)}/></Field><Button className="w-full bg-cyan-700 hover:bg-cyan-800"><Plus className="mr-2 h-4 w-4"/>Add product</Button></form><section className="space-y-4">
        <div className="rounded-2xl bg-gradient-to-r from-cyan-50 to-teal-50 p-5"><div className="flex items-center gap-2 text-cyan-800"><Sparkles className="h-5 w-5"/><span className="text-xs font-bold uppercase tracking-widest">SR Aqua Needs catalogue</span></div><h2 className="mt-2 text-2xl font-bold text-slate-900">Products for healthier ponds</h2><p className="mt-1 text-sm text-slate-600">Browse feed, aqua medicines and pond-care essentials. Add products from the form to grow your catalogue.</p></div>
        <div className="rounded-2xl border bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Product catalogue <span className="text-sm font-normal text-slate-400">({filteredProducts.length})</span></h2><p className="text-xs text-slate-500">Inventory and current selling price</p></div><div className="relative w-full sm:w-64"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400"/><Input className="pl-9" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a product..."/></div></div>
          <div className="mb-5 flex flex-wrap gap-2">{["All","Prawn Feed","Aqua Medicine","Water Treatment","Other"].map(cat=><Button key={cat} size="sm" variant={productFilter===cat?"default":"outline"} onClick={()=>setProductFilter(cat)} className={productFilter===cat?"bg-cyan-700 hover:bg-cyan-800":""}>{cat}</Button>)}</div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{filteredProducts.map(p=>{const pct=Math.min(100,Number(p.low_stock_at)>0?Number(p.stock_qty)/Math.max(Number(p.low_stock_at)*4,1)*100:100);const low=Number(p.stock_qty)<=Number(p.low_stock_at);return <article key={p.id} className="group rounded-2xl border border-slate-200 bg-white p-4 transition duration-200 hover:-translate-y-1 hover:border-cyan-300 hover:shadow-lg"><div className="mb-4 flex items-start justify-between gap-2"><div className="rounded-xl bg-cyan-50 p-3 text-cyan-800">{p.category==="Prawn Feed"?<Wheat className="h-5 w-5"/>:<Droplets className="h-5 w-5"/>}</div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">{p.category}</span></div><h3 className="font-bold text-slate-900">{p.name}</h3><p className="mt-1 text-lg font-extrabold text-cyan-800">{money(Number(p.price))}<span className="text-xs font-medium text-slate-400"> / {p.unit}</span></p><div className="mt-4 flex items-center justify-between text-xs"><span className="text-slate-500">Available stock</span><b className={low?"text-amber-700":"text-slate-700"}>{p.stock_qty} {p.unit}</b></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className={low?"h-full rounded-full bg-amber-500":"h-full rounded-full bg-cyan-600"} style={{width:pct+"%"}}/></div><p className={low?"mt-2 text-xs font-medium text-amber-700":"mt-2 text-xs text-slate-400"}>{low?"Low stock — restock soon":"In stock"}</p></article>})}</div>
          {filteredProducts.length===0&&<div className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">No products match this filter. Add a product or try another search.</div>}
        </div>
      </section></div>}
      </>}
      <footer className="flex flex-col items-center justify-between gap-2 border-t border-slate-200 pt-5 text-center text-xs text-slate-400 sm:flex-row"><span>© {new Date().getFullYear()} SR Aqua Needs · Utukuri Rambabu</span><span>Private admin workspace · Live data sync across connected devices</span></footer>
    </div>
  );
}
function Metric({icon,label,value}:{icon:React.ReactNode;label:string;value:string}){return <div className="rounded-2xl border bg-white p-5 shadow-sm"><div className="flex items-center justify-between text-slate-500"><span className="text-sm">{label}</span><span className="text-cyan-700">{icon}</span></div><p className="mt-3 text-2xl font-bold">{value}</p></div>}
function Field({label,children}:{label:string;children:React.ReactNode}){return <div className="space-y-2"><Label>{label}</Label>{children}</div>}
