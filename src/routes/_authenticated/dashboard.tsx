import "@/components/aqua-typography.css";
import { AquaMark } from "@/components/AquaMark";
import { CustomerLedger } from "@/components/CustomerLedger";
import { SaleWhatsAppButton } from "@/components/SaleWhatsAppButton";
import StoreOperations from "@/components/StoreOperations";
import CompanyStockReport from "@/components/CompanyStockReport";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { blankSaleLine, buildSaleDraft, type SaleLine } from "@/components/store-sale-draft";
import { buildCheckoutPayment } from "@/components/checkout-payment";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Package, Users, IndianRupee, AlertTriangle, Plus, Search, RefreshCw, LogOut, Phone, MapPin, ArrowUpRight, Droplets, Wheat, Sparkles, LayoutDashboard, ShoppingCart, CalendarDays, Factory } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard | SR Aqua Needs" }] }),
  component: StoreDashboard,
});

type Customer = { id: string; name: string; phone: string; notes?: string | null; whatsapp?: string | null; created_at: string };
type Product = { id: string; name: string; category: string; unit: string; price: number; stock_qty: number; low_stock_at: number; active: boolean };
type Sale = { id: string; customer_id: string; total_amount: number; created_at: string; payment_verified?: boolean; store_customer_payments?: {amount:number;method:string}[]; store_sale_items?: { id: string; quantity: number; line_total: number; store_products?: {name:string;unit:string} | null }[]; customers?: { name: string; phone: string } | null };

const db = supabase as any;
const money = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n || 0);
const quantity = (n: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 6 }).format(Number(n));
const stockValue = (p: Product) => Number(p.stock_qty) * Number(p.price);

function StoreDashboard() {
  const [tab, setTab] = useState<"overview" | "sales" | "customers" | "products" | "companies">("overview");
  const currentTab=useRef(tab);
  useEffect(()=>{currentTab.current=tab;},[tab]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [search, setSearch] = useState("");
  const [todayOnly,setTodayOnly] = useState(false);
  const [lowOnly,setLowOnly] = useState(false);
  function navigateTo(next: typeof tab, filter?: "today" | "low") { setTab(next); setSearch(""); setProductFilter("All"); setTodayOnly(filter==="today"); setLowOnly(filter==="low"); setHistoryCustomer(null); }
  const [loading, setLoading] = useState(true);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [productName, setProductName] = useState("");
  const [brand,setBrand] = useState("");
  const [category, setCategory] = useState("Prawn Feed");
  const [unit, setUnit] = useState("kg");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [saleCustomer, setSaleCustomer] = useState("");
  const [lastSavedSale,setLastSavedSale]=useState<{id:string;customerId:string;name:string}|null>(null);
  const [saleLines, setSaleLines] = useState<SaleLine[]>([blankSaleLine(0)]);
  const nextLineId = useRef(1);
  const savingSaleRef = useRef(false);
  const [savingSale, setSavingSale] = useState(false);
  const [salePaid,setSalePaid]=useState("");
  const [salePaymentMethod,setSalePaymentMethod]=useState("Cash");
  const [salePaymentReference,setSalePaymentReference]=useState("");
  
  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);
  const [productFilter, setProductFilter] = useState("All");

  const load = useCallback(async () => {
    if(currentTab.current!=="customers")setLoading(true);
    const [c, p, s] = await Promise.all([
      db.from("store_customers").select("*").order("name"),
      db.from("store_products").select("*").eq("active", true).order("name"),
      db.from("store_sales").select("id,customer_id,total_amount,created_at,payment_verified,store_customer_payments(amount,method),customers:store_customers(name,phone),store_sale_items(id,quantity,line_total,store_products(name,unit))").order("created_at", { ascending: false }).limit(100),
    ]);
    const err = c.error || p.error || s.error;
    if (err) toast.error("Could not load store data: " + err.message);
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

  const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const today = dayKey(new Date());
  const week = Array.from({length:7}, (_,i) => { const d = new Date(Date.now() - (6-i)*86400000); return { label:d.toLocaleDateString("en-IN",{weekday:"short",timeZone:"Asia/Kolkata"}), total:sales.filter(s=>dayKey(new Date(s.created_at))===dayKey(d)).reduce((n,s)=>n+Number(s.total_amount),0) }; });
  const peak = Math.max(1,...week.map(d=>d.total));
  const todaySales = sales.filter(s => dayKey(new Date(s.created_at)) === today);
  const revenue = todaySales.reduce((n, s) => n + Number(s.total_amount), 0);
  const lowStock = products.filter(p => Number(p.stock_qty) <= Number(p.low_stock_at));
  const filteredCustomers = customers.filter(c => (c.name + " " + c.phone + " " + (c.whatsapp || "")).toLowerCase().includes(search.toLowerCase()));
  const filteredProducts = products.filter(p => (p.name + " " + p.category).toLowerCase().includes(search.toLowerCase()) && (productFilter === "All" || p.category === productFilter) && (!lowOnly || Number(p.stock_qty)<=Number(p.low_stock_at)));

  const catalogueValue = filteredProducts.reduce((total, p) => total + stockValue(p), 0);
  const saleDraft = buildSaleDraft(saleLines, products);
  const checkoutPayment=buildCheckoutPayment(salePaid,saleDraft.total);
  function updateSaleLine(id: number, patch: Partial<SaleLine>) { setSaleLines(lines => lines.map(line => line.id===id ? {...line,...patch} : line)); }

  async function addCustomer(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await db.from("store_customers").insert({ name: customerName.trim(), phone: customerPhone.trim() });
    if (error) return toast.error(error.message);
    setCustomerName(""); setCustomerPhone(""); toast.success("Customer added."); await load();
  }
  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await db.from("store_products").insert({ name: productName.trim(), ...(brand.trim()?{brand:brand.trim()}:{}), category, unit, price: Number(price), stock_qty: Number(stock), low_stock_at: 5 });
    if (error) return toast.error(error.message);
    setProductName(""); setBrand(""); setPrice(""); setStock(""); toast.success("Product added."); await load();
  }
  async function recordSale(e: React.FormEvent) {
    e.preventDefault();
    if (savingSaleRef.current) return;
    if (!customers.some(c => c.id===saleCustomer)) return toast.error("Select a customer.");
    const draft = buildSaleDraft(saleLines, products);
    if (!draft.valid) return toast.error(draft.orderError || draft.rows.find(row=>row.error)?.error || "Add at least one valid product.");
    const payment=buildCheckoutPayment(salePaid,draft.total);
    if(!payment.valid)return toast.error(payment.error);
    savingSaleRef.current = true; setSavingSale(true);
    try {
      const { data:savedSaleId,error } = await db.rpc("record_store_sale_with_payment", { p_customer_id: saleCustomer, p_items: draft.items, p_amount_paid:payment.paid, p_payment_method:payment.paid>0?salePaymentMethod:null, p_payment_reference:payment.paid>0?salePaymentReference.trim():null });
      if (error) { toast.error(error.code==="PGRST202"?"Apply the new checkout payment SQL before saving sales.":error.message); return; }
      if(typeof savedSaleId==="string")setLastSavedSale({id:savedSaleId,customerId:saleCustomer,name:customers.find(c=>c.id===saleCustomer)?.name||"Customer"});
      setSaleLines([blankSaleLine(0)]);setSalePaid("");setSalePaymentMethod("Cash");setSalePaymentReference(""); toast.success("Sale and payment saved. Due: "+money(payment.due??0));
      await load(); setTab("overview");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Unable to save sale. Check sales history before retrying."); }
    finally { savingSaleRef.current = false; setSavingSale(false); }
  }
  async function logout() { await supabase.auth.signOut(); window.location.href = "/auth"; }

  return (
    <div className="sr-aqua-workspace min-h-screen text-slate-900 lg:grid lg:grid-cols-[254px_minmax(0,1fr)]">
      <aside className="aqua-sidebar p-5 text-white lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:flex lg:flex-col">
        <div className="flex items-center gap-3"><AquaMark label="" className="h-14 w-14 rounded-2xl"/><div><h1 className="text-xl font-bold">SR Aqua Needs</h1><p className="text-xs text-teal-100">Store workspace</p></div></div>
        <nav aria-label="Store navigation" className="mt-6 grid grid-cols-2 gap-2 lg:grid-cols-1">{([{id:"overview",label:"Overview",Icon:LayoutDashboard},{id:"sales",label:"Sales",Icon:ShoppingCart},{id:"customers",label:"Customers",Icon:Users},{id:"products",label:"Catalogue",Icon:Package},{id:"companies",label:"Company-wise stock",Icon:Factory}] as const).map(({id,label,Icon})=><button key={id} aria-current={tab===id?"page":undefined} onClick={()=>{navigateTo(id);}} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition ${tab===id?"aqua-active-nav":"text-teal-50 hover:bg-white/10 hover:text-white"}`}><Icon className="h-5 w-5"/>{label}</button>)}</nav>
        <div className="mt-6 rounded-2xl border border-white/20 bg-white/5 p-4 lg:mt-auto"><p className="text-xs uppercase tracking-widest text-cyan-300">Proprietor</p><p className="mt-2 font-semibold">Utukuri Rambabu</p><a className="mt-3 flex items-center gap-2 text-sm text-slate-300 hover:text-white" href="tel:9493243244"><Phone className="h-4 w-4"/>9493243244</a><a className="mt-3 flex items-center gap-2 text-sm text-slate-300 hover:text-white" href="https://maps.app.goo.gl/KHovxZGVxikNQGC66" target="_blank" rel="noreferrer"><MapPin className="h-4 w-4"/>Store location <ArrowUpRight className="h-3 w-3"/></a></div>
      </aside>
      <main className="min-w-0 space-y-6 p-4 md:p-8">
        <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-cyan-800">Administration / {tab}</p><h2 className="mt-1 text-3xl font-bold tracking-tight">{({overview:"Store overview",sales:"Sales management",customers:"Customer directory",products:"Product catalogue",companies:"Company-wise stock"})[tab]}</h2></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>void load()}><RefreshCw className="mr-2 h-4 w-4"/>Refresh</Button><EmailSettings/><PasswordSettings/><Button variant="outline" onClick={logout}><LogOut className="mr-2 h-4 w-4"/>Sign out</Button></div></header>
        <section className="aqua-hero relative overflow-hidden rounded-3xl p-6 text-white shadow-lg md:p-8"><div className="pointer-events-none absolute -right-10 -top-20 h-72 w-72 rounded-full border-[32px] border-white/10"/><div className="aqua-hero-mark pointer-events-none absolute right-8 top-1/2 hidden -translate-y-1/2 lg:block"><AquaMark label="" className="h-36 w-36 rounded-full xl:h-44 xl:w-44"/></div><div className="relative lg:max-w-[72%]"><p className="flex items-center gap-2 text-sm text-cyan-200"><CalendarDays className="h-4 w-4"/>{new Date().toLocaleDateString("en-IN",{dateStyle:"long",timeZone:"Asia/Kolkata"})}</p><h2 className="mt-3 text-3xl font-bold">Manage your aqua business</h2><p className="mt-2 text-sm text-cyan-100">Aqua medicines, prawn feed and pond-care essentials in one workspace.</p><div className="mt-5 flex flex-wrap gap-2"><Button onClick={()=>{navigateTo("sales");}} className="aqua-hero-action"><Plus className="mr-2 h-4 w-4"/>New sale</Button><Button onClick={()=>{navigateTo("customers");}} variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20">Add customer</Button><Button onClick={()=>{navigateTo("products");}} variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20">Browse products</Button></div></div></section>
      {lastSavedSale&&<section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><div><p className="font-bold text-emerald-900">Sale saved · {lastSavedSale.name}</p><p className="text-sm text-emerald-800">Send the purchase and payment summary when ready.</p></div><div className="flex flex-wrap items-center gap-2"><SaleWhatsAppButton key={lastSavedSale.id} customerId={lastSavedSale.customerId} saleId={lastSavedSale.id}/><Button type="button" variant="ghost" size="sm" onClick={()=>setLastSavedSale(null)}>Dismiss</Button></div></section>}
      {loading ? <div className="rounded-xl border bg-white p-8 text-slate-500">Loading store data…</div> : <>
      {tab === "overview" && <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric icon={<IndianRupee />} label="Today's sales" value={money(revenue)} onClick={()=>navigateTo("sales","today")} />
          <Metric icon={<Users />} label="Customers" value={String(customers.length)} onClick={()=>navigateTo("customers")} />
          <Metric icon={<Package />} label="Active products" value={String(products.length)} onClick={()=>navigateTo("products")} />
          <Metric icon={<AlertTriangle />} label="Low-stock products" value={String(lowStock.length)} onClick={()=>navigateTo("products","low")} />
        </div>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-bold">Sales activity</h2><p className="text-xs text-slate-500">Last seven days · based on the latest 100 transactions</p></div><span className="rounded-full bg-cyan-50 px-3 py-1 text-sm font-semibold text-cyan-800">{money(week.reduce((n,d)=>n+d.total,0))}</span></div><div className="mt-5 grid grid-cols-7 gap-2">{week.map((d,i)=><div key={i} className="min-w-0 text-center"><div className="truncate text-xs text-slate-500" title={money(d.total)}>{money(d.total)}</div><div className="mt-2 flex h-32 items-end justify-center rounded-lg bg-slate-50"><div className="w-3/5 rounded-t-md bg-gradient-to-t from-cyan-800 to-teal-400" style={{height:(d.total/peak*100)+"%"}}/></div><p className="mt-2 text-xs font-medium text-slate-600">{d.label}</p></div>)}</div></section>
        <div className="grid gap-5 xl:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="mb-4 text-lg font-semibold">Recent sales</h2>{sales.slice(0,8).map(s => <div key={s.id} className="flex justify-between border-b py-3 text-sm"><div><p className="font-medium">{s.customers?.name ?? "Customer"}</p><p className="text-slate-500">{new Date(s.created_at).toLocaleString("en-IN")}</p></div><b>{money(Number(s.total_amount))}</b></div>)}{sales.length===0 && <p className="text-sm text-slate-500">No sales recorded yet.</p>}</section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="mb-4 flex items-center gap-2 text-lg font-semibold"><AlertTriangle className="h-5 w-5 text-amber-600"/>Low stock alerts</h2>{lowStock.map(p => <div key={p.id} className="flex justify-between border-b py-3 text-sm"><span>{p.name}</span><b className="text-amber-700">{p.stock_qty} {p.unit} left</b></div>)}{lowStock.length===0 && <p className="text-sm text-slate-500">All products are above their low-stock threshold.</p>}</section>
        </div>
      </>}
      {tab === "sales" && <div className="grid gap-5 lg:grid-cols-[minmax(280px,0.8fr)_1.2fr]">
        <form onSubmit={recordSale} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Record a sale</h2>
          <fieldset disabled={savingSale} className="min-w-0 space-y-4">
            <Field label="Customer"><select required value={saleCustomer} onChange={e=>setSaleCustomer(e.target.value)} className="h-10 w-full rounded-md border px-3"><option value="">Select customer</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name} — {c.phone}</option>)}</select></Field>
            <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Products</h3><span className="text-xs text-slate-500">{saleLines.length} item{saleLines.length===1?"":"s"}</span></div>
            {saleLines.map((line,index)=>{
              const product=products.find(p=>p.id===line.productId);
              const row=saleDraft.rows[index];
              return <div key={line.id} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between"><span className="text-sm font-semibold">Product {index+1}</span>{saleLines.length>1&&<Button type="button" size="sm" variant="ghost" className="text-red-700 hover:text-red-900" onClick={()=>setSaleLines(lines=>lines.filter(l=>l.id!==line.id))}>Remove</Button>}</div>
                <label className="block space-y-1 text-sm font-medium"><span>Product</span><select aria-label={`Product ${index+1}`} required value={line.productId} onChange={e=>{const p=products.find(x=>x.id===e.target.value);updateSaleLine(line.id,{productId:e.target.value,unitPrice:p?String(p.price):""});}} className="h-10 w-full rounded-md border bg-white px-3"><option value="">Select product</option>{products.map(p=><option key={p.id} value={p.id} disabled={Number(p.stock_qty)<1||saleLines.some(other=>other.id!==line.id&&other.productId===p.id)}>{p.name} ({quantity(p.stock_qty)} {p.unit} available)</option>)}</select></label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block min-w-0 space-y-1 text-sm font-medium"><span>Quantity</span><Input required type="number" inputMode="numeric" min="1" step="1" max={product?Math.floor(Number(product.stock_qty)):undefined} value={line.quantity} onChange={e=>updateSaleLine(line.id,{quantity:e.target.value})} aria-label={`Quantity for product ${index+1}`}/></label>
                  <label className="block min-w-0 space-y-1 text-sm font-medium"><span>Unit price (₹)</span><Input required type="number" min="0" step="0.01" value={line.unitPrice} onChange={e=>updateSaleLine(line.id,{unitPrice:e.target.value})} aria-label={`Unit price for product ${index+1}`}/></label>
                </div>
                {line.productId&&row.error&&<p className="text-xs text-red-700" role="alert">{row.error}</p>}
                <div className="flex items-center justify-between gap-2 text-sm"><span className="text-slate-600">Line total</span><b className="tabular-nums">{row.total===null?"—":money(row.total)}</b></div>
              </div>;
            })}
            <Button type="button" variant="outline" className="w-full border-dashed border-cyan-600 text-cyan-800" onClick={()=>{const id=nextLineId.current++;setSaleLines(lines=>[...lines,blankSaleLine(id)]);}} disabled={!products.some(p=>Number(p.stock_qty)>=1&&!saleLines.some(l=>l.productId===p.id))||saleLines.some(l=>!l.productId)}><Plus className="mr-2 h-4 w-4"/>Add another product</Button>
            <p className="text-xs text-slate-500">Use whole quantities only (1, 2, 3…). Each product can be added once.</p>
            {saleDraft.orderError&&<p className="text-sm text-red-700" role="alert">{saleDraft.orderError}</p>}
            <div className="rounded-xl bg-cyan-50 p-4"><p className="text-sm text-slate-600">{saleDraft.items.length} valid item{saleDraft.items.length===1?"":"s"}</p><div className="mt-1 flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">Grand total</span><b className="text-xl tabular-nums text-cyan-900">{saleDraft.valid?money(saleDraft.total):"—"}</b></div></div>
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
              <h3 className="font-semibold">Payment details</h3>
              <label className="block space-y-1 text-sm font-medium"><span>Amount paid (₹)</span><Input required type="number" min="0" step="0.01" max={saleDraft.valid?saleDraft.total:undefined} value={salePaid} onChange={e=>setSalePaid(e.target.value)} placeholder="Enter amount received"/></label>
              <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={!saleDraft.valid} onClick={()=>setSalePaid(saleDraft.total.toFixed(2))}>Full payment</Button><Button type="button" size="sm" variant="outline" onClick={()=>setSalePaid("0")}>No payment / Credit</Button></div>
              {Number(salePaid)>0&&<><label className="block space-y-1 text-sm font-medium"><span>Payment method</span><select value={salePaymentMethod} onChange={e=>setSalePaymentMethod(e.target.value)} className="h-10 w-full rounded-md border bg-white px-3">{["Cash","UPI","Bank transfer","Cheque"].map(m=><option key={m}>{m}</option>)}</select></label><label className="block space-y-1 text-sm font-medium"><span>Payment reference (optional)</span><Input value={salePaymentReference} onChange={e=>setSalePaymentReference(e.target.value)} placeholder="UPI / transaction reference"/></label></>}
              {salePaid!==""&&!checkoutPayment.valid&&saleDraft.valid&&<p role="alert" className="text-xs text-red-700">{checkoutPayment.error}</p>}
              <div className="flex items-center justify-between rounded-lg bg-amber-50 p-3"><span className="text-sm font-semibold text-amber-900">Amount due</span><b className="text-xl tabular-nums text-amber-900">{saleDraft.valid&&checkoutPayment.valid?money(checkoutPayment.due??0):"—"}</b></div>
              <p className="text-xs text-slate-500">Any unpaid amount is automatically added to the customer’s confirmed outstanding balance.</p>
            </div>
            <Button type="submit" disabled={savingSale||!saleCustomer||!saleDraft.valid||!checkoutPayment.valid} className="w-full bg-cyan-700 hover:bg-cyan-800">{savingSale?"Saving sale…":"Save sale & payment"}</Button>
          </fieldset>
        </form>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="mb-4 text-lg font-semibold">{todayOnly?"Today’s sales":"Sales history"}</h2><Button size="sm" variant="outline" onClick={()=>setTodayOnly(v=>!v)}>{todayOnly?"Show all recent sales":"Show today only"}</Button>{(todayOnly?todaySales:sales).length===0&&<p className="py-4 text-sm text-slate-500">No sales for this period.</p>}{(todayOnly?todaySales:sales).map(s=><div key={s.id} className="flex justify-between border-b py-3 text-sm"><div><b>{s.customers?.name ?? "Customer"}</b><p className="text-slate-500">{s.customers?.phone} · {new Date(s.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</p>{s.store_sale_items?.map(i=><p key={i.id} className="text-xs text-slate-600">{i.store_products?.name??"Product"} · {i.quantity} {i.store_products?.unit} · {money(Number(i.line_total))}</p>)}{(()=>{const paid=(s.store_customer_payments||[]).reduce((n,p)=>n+Number(p.amount),0);return <p className="mt-1 text-xs font-medium text-slate-700">Paid: {money(paid)} · {s.payment_verified?"Due: "+money(Math.max(0,Math.round((Number(s.total_amount)-paid)*100)/100)):"Due not confirmed"}</p>;})()}<div className="mt-2"><SaleWhatsAppButton customerId={s.customer_id} saleId={s.id}/></div></div><b>{money(Number(s.total_amount))}</b></div>)}</section>
      </div>}
      {tab === "customers" && <div className="grid gap-5 lg:grid-cols-[320px_1fr]"><form onSubmit={addCustomer} className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-semibold">Add customer</h2><Field label="Customer name"><Input required value={customerName} onChange={e=>setCustomerName(e.target.value)} placeholder="Full name"/></Field><Field label="Phone number"><Input required value={customerPhone} onChange={e=>setCustomerPhone(e.target.value)} placeholder="Mobile number"/></Field><Button className="w-full bg-cyan-700 hover:bg-cyan-800"><Plus className="mr-2 h-4 w-4"/>Save customer</Button></form><section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Customers ({customers.length})</h2><div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400"/><Input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name or phone" className="pl-9"/></div></div>{filteredCustomers.map(c=><div key={c.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-3"><div><b>{c.name}</b><p className="text-sm text-slate-500">{c.phone}</p></div><Button variant="outline" size="sm" onClick={()=>setHistoryCustomer(c)}>View customer</Button></div>)}{historyCustomer && <CustomerLedger key={historyCustomer.id} customer={historyCustomer} refreshKey={sales} onUpdated={()=>void load()}/>}</section></div>}
      {tab === "companies" && <CompanyStockReport />}
      {tab === "products" && <div className="grid gap-5 lg:grid-cols-[320px_1fr]"><form onSubmit={addProduct} className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-semibold">Add new product</h2><Field label="Product name"><Input required value={productName} onChange={e=>setProductName(e.target.value)} placeholder="Medicine or feed name"/></Field><Field label="Company / brand"><Input value={brand} onChange={e=>setBrand(e.target.value)} placeholder="Company or brand name"/></Field><Field label="Category"><select value={category} onChange={e=>setCategory(e.target.value)} className="h-10 w-full rounded-md border px-3"><option>Prawn Feed</option><option>Aqua Medicine</option><option>Water Treatment</option><option>Other</option></select></Field><Field label="Unit"><select value={unit} onChange={e=>setUnit(e.target.value)} className="h-10 w-full rounded-md border px-3"><option>kg</option><option>packet</option><option>piece</option><option>litre</option><option>box</option></select></Field><Field label="Selling price (₹)"><Input required type="number" min="0" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></Field><Field label={`Opening stock (${unit})`}><Input required type="number" min="0" step="0.01" value={stock} onChange={e=>setStock(e.target.value)}/></Field><div className="rounded-xl bg-cyan-50 p-3 text-sm"><span className="text-slate-600">Opening stock selling value</span><p className="mt-1 text-lg font-bold text-cyan-900">{money(Number(price)*Number(stock))}</p><p className="text-xs text-slate-500">Selling price × opening quantity</p></div><Button className="w-full bg-cyan-700 hover:bg-cyan-800"><Plus className="mr-2 h-4 w-4"/>Add product</Button></form><section className="space-y-4">
        <div className="rounded-2xl bg-gradient-to-r from-cyan-50 to-teal-50 p-5"><div className="flex items-center gap-2 text-cyan-800"><Sparkles className="h-5 w-5"/><span className="text-xs font-bold uppercase tracking-widest">SR Aqua Needs catalogue</span></div><h2 className="mt-2 text-2xl font-bold text-slate-900">Products for healthier ponds</h2><p className="mt-1 text-sm text-slate-600">Browse feed, aqua medicines and pond-care essentials. Add products from the form to grow your catalogue.</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">{lowOnly?"Low-stock products":"Product catalogue"} <span className="text-sm font-normal text-slate-400">({filteredProducts.length})</span></h2><p className="text-xs text-slate-500">Live quantities and current selling prices</p></div><div className="relative w-full sm:w-64"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400"/><Input className="pl-9" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a product..."/></div></div>
          <div className="mb-5 flex flex-wrap gap-2"><Button size="sm" variant={lowOnly?"default":"outline"} onClick={()=>setLowOnly(v=>!v)}>{lowOnly?"Show all stock":"Low stock only"}</Button>{["All","Prawn Feed","Aqua Medicine","Water Treatment","Other"].map(cat=><Button key={cat} size="sm" variant={productFilter===cat?"default":"outline"} onClick={()=>setProductFilter(cat)} className={productFilter===cat?"bg-cyan-700 hover:bg-cyan-800":""}>{cat}</Button>)}</div>
          <div className="mb-5 rounded-xl border border-teal-200 bg-teal-50 p-4"><p className="text-sm font-medium text-teal-900">Stock selling value · {filteredProducts.length} displayed products</p><p className="mt-1 text-2xl font-bold tabular-nums text-teal-950">{money(catalogueValue)}</p><p className="mt-1 text-xs text-teal-800">Available quantity × current selling price (not purchase cost)</p></div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{filteredProducts.map(p=>{const pct=Math.min(100,Number(p.low_stock_at)>0?Number(p.stock_qty)/Math.max(Number(p.low_stock_at)*4,1)*100:100);const low=Number(p.stock_qty)<=Number(p.low_stock_at);return <article key={p.id} className="group rounded-2xl border border-slate-200 bg-white p-4 transition duration-200 hover:-translate-y-1 hover:border-cyan-300 hover:shadow-lg"><div className="mb-4 flex items-start justify-between gap-2"><div className="rounded-xl bg-cyan-50 p-3 text-cyan-800">{p.category==="Prawn Feed"?<Wheat className="h-5 w-5"/>:<Droplets className="h-5 w-5"/>}</div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">{p.category}</span></div><h3 className="font-bold text-slate-900">{p.name}</h3><p className="mt-1 text-lg font-extrabold text-cyan-800">{money(Number(p.price))}<span className="text-xs font-medium text-slate-400"> / {p.unit}</span></p><dl className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"><div><dt className="text-xs font-medium text-slate-600">Available quantity</dt><dd className={`mt-1 break-words text-2xl font-bold tabular-nums ${low?"text-amber-700":"text-slate-900"}`}>{quantity(p.stock_qty)} <span className="text-sm font-medium">{p.unit}</span></dd></div><div className="border-t border-slate-200 pt-3"><dt className="text-xs font-medium text-slate-600">Stock selling value</dt><dd className="mt-1 break-words text-lg font-bold tabular-nums text-teal-800">{money(stockValue(p))}</dd></div></dl><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className={low?"h-full rounded-full bg-amber-500":"h-full rounded-full bg-cyan-600"} style={{width:pct+"%"}}/></div><p className={low?"mt-2 text-xs font-medium text-amber-700":"mt-2 text-xs text-slate-400"}>{Number(p.stock_qty)===0?"Out of stock":low?"Low stock — restock soon":"In stock"}</p></article>})}</div>
          {filteredProducts.length===0&&<div className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">No products match this filter. Add a product or try another search.</div>}
        </div>
      </section></div>}
      </>}
      <StoreOperations onInventoryUpdated={load} refreshKey={sales} />
      <footer className="flex flex-col items-center justify-between gap-2 border-t border-slate-200 pt-5 text-center text-xs text-slate-400 sm:flex-row"><span>© {new Date().getFullYear()} SR Aqua Needs · Utukuri Rambabu</span><span>Private admin workspace · Live data sync across connected devices</span></footer>
      </main>
    </div>
  );
}
function Metric({icon,label,value,onClick}:{icon:React.ReactNode;label:string;value:string;onClick:()=>void}){return <button type="button" onClick={onClick} className="aqua-metric group w-full cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-400 hover:shadow-md focus-visible:ring-2 focus-visible:ring-cyan-600 focus-visible:ring-offset-2"><div className="flex items-center justify-between text-slate-500"><span className="text-sm">{label}</span><span className="rounded-xl bg-cyan-50 p-3 text-cyan-800">{icon}</span></div><p className="mt-3 text-2xl font-bold">{value}</p><span className="mt-2 flex items-center gap-1 text-xs font-medium text-cyan-800">View details <ArrowUpRight className="h-3 w-3"/></span></button>}
function Field({label,children}:{label:string;children:React.ReactNode}){return <div className="space-y-2"><Label>{label}</Label>{children}</div>}

function PasswordSettings(){
 const [open,setOpen]=useState(false),[current,setCurrent]=useState(""),[next,setNext]=useState(""),[confirm,setConfirm]=useState(""),[busy,setBusy]=useState(false);
 async function change(e:React.FormEvent){
 e.preventDefault(); if(busy)return;
 if(next.length<12||next!==confirm||next===current){toast.error("Use a different password of at least 12 characters and confirm it.");return;}
 setBusy(true);
 try{
 const {data,error}=await supabase.auth.getUser(); if(error||!data.user?.email)throw new Error("Administrator session required.");
 const check=await (supabase as any).rpc("is_store_admin");if(check.error||check.data!==true)throw new Error("Administrator access required.");
 const {error:verify}=await supabase.auth.signInWithPassword({email:data.user.email,password:current});if(verify)throw new Error("Current password verification failed.");
 const {error:update}=await supabase.auth.updateUser({password:next});if(update)throw update;
 setCurrent("");setNext("");setConfirm("");setOpen(false);toast.success("Password updated. Use your new password next time.");
 }catch(e){toast.error(e instanceof Error?e.message:"Password update failed.");}finally{setBusy(false);}
 }
 return <><Button variant="outline" onClick={()=>setOpen(true)}>Change password</Button>{open&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><form role="dialog" aria-modal="true" aria-label="Change administrator password" onSubmit={change} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"><h2 className="text-xl font-bold">Change password</h2><label className="block">Current password<Input autoFocus required type="password" autoComplete="current-password" value={current} onChange={e=>setCurrent(e.target.value)}/></label><label className="block">New password<Input required minLength={12} type="password" autoComplete="new-password" value={next} onChange={e=>setNext(e.target.value)}/></label><label className="block">Confirm new password<Input required type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><div className="flex gap-2"><Button type="submit" disabled={busy}>{busy?"Saving…":"Update password"}</Button><Button type="button" variant="outline" disabled={busy} onClick={()=>{setOpen(false);setCurrent("");setNext("");setConfirm("");}}>Cancel</Button></div></form></div>}</>;
}

function EmailSettings(){
 const [open,setOpen]=useState(false),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false);
 async function change(e:React.FormEvent){e.preventDefault();if(busy)return;setBusy(true);try{
 const {data,error}=await supabase.auth.getUser();if(error||!data.user?.email)throw new Error("Sign in again.");
 const check=await (supabase as any).rpc("is_store_admin");if(check.error||check.data!==true)throw new Error("Administrator access required.");
 if(email.trim().toLowerCase()===data.user.email.toLowerCase())throw new Error("Enter a different email.");
 const verify=await supabase.auth.signInWithPassword({email:data.user.email,password});if(verify.error)throw new Error("Current password verification failed.");
 const update=await supabase.auth.updateUser({email:email.trim()},{emailRedirectTo:window.location.origin+"/auth"});if(update.error)throw update.error;
 toast.success("Email change requested. Follow the confirmation instructions sent by the authentication service.");setOpen(false);setEmail("");setPassword("");
 }catch(e){toast.error(e instanceof Error?e.message:"Email change failed.");}finally{setBusy(false);}}
 return <><Button variant="outline" onClick={()=>setOpen(true)}>Change email</Button>{open&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><form role="dialog" aria-modal="true" aria-label="Change admin email" onSubmit={change} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6"><h2 className="text-xl font-bold">Change admin email</h2><label className="block">New email<Input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="block">Current password<Input type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><p className="text-sm">Follow the email confirmation instructions before signing in with your new address.</p><Button disabled={busy} type="submit">Request email change</Button> <Button disabled={busy} type="button" variant="outline" onClick={()=>{setOpen(false);setEmail("");setPassword("");}}>Cancel</Button></form></div>}</>;
}
