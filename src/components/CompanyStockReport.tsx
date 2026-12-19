import {useEffect,useState} from "react";
import {supabase} from "@/integrations/supabase/client";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Factory, Package, RefreshCw, Search} from "lucide-react";
import {groupCompanyStock,totalsByUnit,type CompanyGroup,type CompanyProduct,type SoldItem} from "@/components/company-stock-data";

const db=supabase as any;
const qty=(n:number|string)=>Number(n).toLocaleString("en-IN",{maximumFractionDigits:2});

// Keyset pagination avoids the default database API row limit and duplicate offsets.
async function readAll<T>(table:string,columns:string,cancelled:()=>boolean):Promise<T[]>{
 const rows:T[]=[];let cursor:string|undefined;
 while(!cancelled()){
  let query=db.from(table).select(columns).order("id",{ascending:true}).limit(250);
  if(cursor)query=query.gt("id",cursor);
  const {data,error}=await query;
  if(error)throw new Error(error.message);
  if(!data?.length)break;
  rows.push(...data);
  const next=data[data.length-1].id;
  if(!next||next===cursor)throw new Error("Could not complete report pagination.");
  cursor=next;
 }
 return rows;
}

export default function CompanyStockReport(){
 const [groups,setGroups]=useState<CompanyGroup[]>([]);
 const [search,setSearch]=useState("");
 const [company,setCompany]=useState("all");
 const [revision,setRevision]=useState(0);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 useEffect(()=>{
  let cancelled=false;
  setLoading(true);setError("");
  void (async()=>{
   try{
    const [products,items]=await Promise.all([
     readAll<CompanyProduct>("store_products","*",()=>cancelled),
     readAll<SoldItem>("store_sale_items","id,product_id,quantity",()=>cancelled),
    ]);
    if(cancelled)return;
    setGroups(groupCompanyStock(products,items));
   }catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Could not load company stock.");}
   finally{if(!cancelled)setLoading(false);}
  })();
  return()=>{cancelled=true;};
 },[revision]);
 const term=search.trim().toLowerCase();
 const filtered=groups.filter(g=>company==="all"||g.key===company).map(g=>({...g,rows:g.rows.filter(p=>!term||[g.name,p.name,p.category].some(v=>v.toLowerCase().includes(term)))})).filter(g=>g.rows.length>0);
 const visibleRows=filtered.flatMap(g=>g.rows);
 return <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Company-wise inventory</h2><p className="mt-1 text-sm text-slate-600">Current stock and all-time recorded sales, grouped by the product’s current company / brand.</p></div><Button type="button" variant="outline" onClick={()=>setRevision(v=>v+1)} disabled={loading}><RefreshCw className="mr-2 h-4 w-4"/>Refresh report</Button></div>
  <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm font-medium"><span>Company / brand</span><select value={company} onChange={e=>setCompany(e.target.value)} className="h-10 w-full rounded-md border bg-white px-3"><option value="all">All companies</option>{groups.map(g=><option key={g.key} value={g.key}>{g.name}</option>)}</select></label><label className="space-y-1 text-sm font-medium"><span>Search products</span><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400"/><Input className="pl-9" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Product, category or company"/></div></label></div>
  {loading?<p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">Loading inventory and all recorded sales…</p>:error?<p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">Unable to load report: {error}</p>:<>
   <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-cyan-50 p-4"><p className="text-sm text-cyan-900">Companies / groups</p><p className="mt-1 text-2xl font-bold text-cyan-950">{filtered.length}</p></div><div className="rounded-xl bg-slate-100 p-4"><p className="text-sm text-slate-600">Products displayed</p><p className="mt-1 text-2xl font-bold">{visibleRows.length}</p></div><div className="rounded-xl bg-amber-50 p-4"><p className="text-sm text-amber-800">Active low-stock products</p><p className="mt-1 text-2xl font-bold text-amber-900">{visibleRows.filter(p=>p.active&&Number(p.stock_qty)<=Number(p.low_stock_at)).length}</p></div></div>
   {groups.some(g=>g.key==="unassigned")&&<p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Products without a company are shown under Unassigned company. To assign them, open Business operations → Inventory and update the Brand field.</p>}
   {filtered.length===0&&<p className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">No matching products.</p>}
   {filtered.map(g=><article key={g.key} className="overflow-hidden rounded-xl border border-slate-200">
    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-4"><div className="flex items-center gap-2"><Factory className="h-5 w-5 text-cyan-800"/><h3 className="font-bold text-slate-900">{g.name}</h3></div><span className="text-sm text-slate-600">{g.rows.length} products</span></div>
    <div className="overflow-x-auto"><table className="w-full min-w-[560px] border-collapse text-sm"><thead className="bg-cyan-50 text-left text-cyan-900"><tr><th scope="col" className="p-3">Product name</th><th scope="col" className="p-3">Unit</th><th scope="col" className="p-3 text-right">Stock left</th><th scope="col" className="p-3 text-right">Quantity sold</th><th scope="col" className="p-3">Status</th></tr></thead><tbody>{g.rows.map(p=><tr key={p.id} className="border-b border-slate-100"><td className="p-3"><p className="font-semibold">{p.name}</p><p className="text-xs text-slate-500">{p.category}</p></td><td className="p-3">{p.unit}</td><td className="p-3 text-right font-bold tabular-nums text-cyan-900">{qty(p.stock_qty)}</td><td className="p-3 text-right font-bold tabular-nums">{qty(p.sold)}</td><td className="p-3"><span className={(!p.active?"bg-slate-100 text-slate-600":Number(p.stock_qty)<=Number(p.low_stock_at)?"bg-amber-100 text-amber-800":"bg-emerald-100 text-emerald-800")+" inline-block rounded-full px-2 py-1 text-xs font-medium"}>{!p.active?"Inactive":Number(p.stock_qty)===0?"Out of stock":Number(p.stock_qty)<=Number(p.low_stock_at)?"Low stock":"In stock"}</span></td></tr>)}</tbody></table></div>
    <div className="p-3"><p className="mb-2 flex items-center gap-2 text-sm font-semibold"><Package className="h-4 w-4 text-cyan-800"/>Displayed totals by unit</p><div className="flex flex-wrap gap-2">{totalsByUnit(g.rows).map(t=><div key={t.unit} className="rounded-lg bg-slate-50 px-3 py-2 text-sm"><b>{t.unit}</b><p className="text-slate-600">Left: {qty(t.stock)} · Sold: {qty(t.sold)}</p></div>)}</div></div>
   </article>)}
  </>}
 </section>;
}
