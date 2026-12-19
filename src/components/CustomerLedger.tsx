import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { buildCustomerDocument, downloadCustomerDocument, printCustomerDocument } from "@/components/customer-transaction-document";
const db = supabase as any;
const money = (n:number) => n.toLocaleString("en-IN",{style:"currency",currency:"INR"});
export function CustomerLedger({customer,onUpdated}:{customer:{id:string;name:string;phone:string};onUpdated:()=>void}) {
 const [profile,setProfile]=useState<any>(null);
 const [savedProfile,setSavedProfile]=useState<any>(null);
 const [sales,setSales]=useState<any[]>([]);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [sale,setSale]=useState("");
 const [amount,setAmount]=useState("");
 const [method,setMethod]=useState("Cash");
 const [reference,setReference]=useState("");
 async function load(){
  const c=await db.from("store_customers").select("*").eq("id",customer.id).single();
  if(c.error){setError(c.error.message);return;}
  const allSales:any[]=[];
  const pageSize=200;
  for(let offset=0;;offset+=pageSize){
   const s=await db.from("store_sales").select("*,store_sale_items(*,store_products(name,unit)),store_customer_payments(*)").eq("customer_id",customer.id).order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+pageSize-1);
   if(s.error){setError(s.error.message);return;}
   const records=s.data||[];allSales.push(...records);if(records.length<pageSize)break;
  }
  setError("");setProfile(c.data);setSavedProfile(c.data);setSales(allSales);
 }
 useEffect(()=>{void load();},[customer.id]);
 const paid=(s:any)=>(s.store_customer_payments||[]).reduce((n:number,p:any)=>n+Number(p.amount),0);
 const balance=(s:any)=>Math.max(0,Math.round((Number(s.total_amount)-paid(s))*100)/100);
 const total=sales.reduce((n,s)=>n+Number(s.total_amount),0);
 const received=sales.reduce((n,s)=>n+paid(s),0);
 const due=sales.filter(s=>s.payment_verified).reduce((n,s)=>n+balance(s),0);
 const unknown=sales.filter(s=>!s.payment_verified);
 const selected=sales.find(s=>s.id===sale);
 const payments=sales.flatMap(s=>s.store_customer_payments||[]);
 function exportDocument(action:"print"|"download",scope:"statement"|"sale"|"payment"="statement",transaction?:any,payment?:any){
  try{
   if(!savedProfile)throw new Error("Customer details are not loaded.");
   if(scope!=="statement"&&!transaction)throw new Error("Transaction details are unavailable.");
   const html=buildCustomerDocument(savedProfile,transaction?[transaction]:sales,scope,payment);
   if(action==="print")printCustomerDocument(html);else downloadCustomerDocument(html,savedProfile.id,scope,payment?.id||transaction?.id);
  }catch(e){toast.error(e instanceof Error?e.message:"Unable to prepare transaction document.");}
 }
 function share(message:string){let phone=String(profile.whatsapp||profile.phone).replace(/\D/g,"");if(phone.length===10)phone="91"+phone;if(phone.length<11||phone.length>15){toast.error("Enter a valid WhatsApp number");return;}window.open("https://wa.me/"+phone+"?text="+encodeURIComponent(message),"_blank","noopener,noreferrer");}
 async function savePayment(){if(busy||!selected||!Number.isFinite(Number(amount))||Number(amount)<=0||Number(amount)>balance(selected))return;setBusy(true);try{const {error}=await db.rpc("record_customer_payment",{p_id:crypto.randomUUID(),p_sale:sale,p_amount:Number(amount),p_method:method,p_reference:reference});if(error)throw error;setAmount("");setReference("");await load();onUpdated();toast.success("Payment recorded");}catch(e:any){toast.error(e.message);}finally{setBusy(false);}}
 if(error)return <p className="text-red-700">Customer ledger unavailable: {error}. Apply the customer ledger migration first.</p>;
 if(!profile)return <p>Loading customer profile…</p>;
 return <section className="mt-5 space-y-4 rounded-2xl border bg-slate-50 p-4">
 <h2 className="text-xl font-bold">{profile.name} · Customer profile</h2>
 <form className="grid gap-2 sm:grid-cols-2" onSubmit={async e=>{e.preventDefault();const {error}=await db.from("store_customers").update({name:profile.name.trim(),phone:profile.phone.trim(),whatsapp:profile.whatsapp||null}).eq("id",customer.id);if(error)return toast.error(error.message);setSavedProfile({...profile,name:profile.name.trim(),phone:profile.phone.trim(),whatsapp:profile.whatsapp||null});toast.success("Contact updated");onUpdated();}}>
 <label>Name<Input required value={profile.name} onChange={e=>setProfile({...profile,name:e.target.value})}/></label>
 <label>Mobile<Input required value={profile.phone} onChange={e=>setProfile({...profile,phone:e.target.value})}/></label>
 <label>WhatsApp<Input value={profile.whatsapp||""} onChange={e=>setProfile({...profile,whatsapp:e.target.value})}/></label>
 <label className="flex items-center gap-2"><input type="checkbox" checked={profile.whatsapp===profile.phone} onChange={e=>setProfile({...profile,whatsapp:e.target.checked?profile.phone:""})}/>Same as mobile</label>
 <Button>Save contact details</Button></form>
 <p className="text-xs text-slate-500">Customer ID: {profile.id} · Registered {new Date(profile.created_at).toLocaleDateString("en-IN")}</p>
 <div className="grid gap-2 sm:grid-cols-3">{[["Purchases",total],["Recorded payments",received],["Confirmed dues",due]].map(([label,value])=><div key={label} className="rounded-xl bg-white p-3"><p className="text-sm">{label}</p><b className="text-xl">{money(Number(value))}</b></div>)}</div>
 {unknown.length>0&&<p className="text-amber-800">Unreconciled sales: {unknown.length}. Confirm credit or record actual payments before sending reminders.</p>}
 <Button disabled={due<=0||unknown.length>0} onClick={()=>share("Dear "+profile.name+", your outstanding balance at SR Aqua Needs is "+money(due)+". Kindly arrange payment. Contact: 9493243244.")}>WhatsApp payment reminder</Button>
 <div className="rounded-xl border bg-white p-3"><h3 className="font-bold">Customer transaction statement</h3><p className="mb-3 text-sm text-slate-600">All recorded purchases, payments and confirmed outstanding balances.</p><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={()=>exportDocument("print")}>Print / Save as PDF</Button><Button type="button" onClick={()=>exportDocument("download")}>Download statement</Button></div><p className="mt-2 text-xs text-slate-500">Downloads are printable HTML documents. Choose Save as PDF in the print dialog for a PDF copy.</p></div>
 <h3 className="font-bold">Purchase history</h3>
 {sales.map(s=><div key={s.id} className="space-y-2 rounded-xl border bg-white p-3"><p>{new Date(s.created_at).toLocaleString("en-IN")} · <b>{money(Number(s.total_amount))}</b></p><p>{!s.payment_verified?"Unreconciled":balance(s)===0?"Paid":paid(s)>0?"Partially paid":"Unpaid"}</p><div className="grid grid-cols-2 gap-2 text-sm"><div className="rounded-lg bg-emerald-50 p-2 text-emerald-900">Paid: <b>{money(paid(s))}</b></div><div className="rounded-lg bg-amber-50 p-2 text-amber-900">Due: <b>{s.payment_verified?money(balance(s)):"Not confirmed"}</b></div></div>{(s.store_sale_items||[]).map((i:any)=><p key={i.id}>{i.store_products?.name} — {i.quantity} {i.store_products?.unit} · {money(Number(i.line_total))}</p>)}<div className="flex flex-wrap gap-2">{!s.payment_verified&&<Button size="sm" variant="outline" onClick={async()=>{if(!window.confirm("Confirm this sale has no recorded payment?"))return;const {error}=await db.rpc("confirm_store_credit",{p_sale:s.id});if(error)return toast.error(error.message);await load();}}>Confirm unpaid</Button>}<Button size="sm" variant="outline" disabled={balance(s)<=0} onClick={()=>{setSale(s.id);setAmount(String(balance(s)));}}>Record payment</Button><Button size="sm" variant="outline" onClick={()=>share("SR Aqua Needs purchase summary\n"+new Date(s.created_at).toLocaleDateString("en-IN")+"\n"+(s.store_sale_items||[]).map((i:any)=>i.store_products?.name+" × "+i.quantity+" = "+money(Number(i.line_total))).join("\n")+"\nTotal: "+money(Number(s.total_amount)))}>Share purchase</Button><Button size="sm" variant="outline" onClick={()=>exportDocument("print","sale",s)}>Print / PDF</Button><Button size="sm" variant="outline" onClick={()=>exportDocument("download","sale",s)}>Download transaction</Button></div></div>)}
 {selected&&<div className="space-y-2 rounded-xl bg-white p-3"><h3 className="font-bold">Record payment · Remaining {money(balance(selected))}</h3><Input type="number" min="0.01" step="0.01" max={balance(selected)} value={amount} onChange={e=>setAmount(e.target.value)}/><select className="w-full rounded border p-2" value={method} onChange={e=>setMethod(e.target.value)}>{["Cash","UPI","Bank transfer","Cheque"].map(m=><option key={m}>{m}</option>)}</select><Input placeholder="Transaction reference (optional)" value={reference} onChange={e=>setReference(e.target.value)}/><Button variant="outline" onClick={()=>setAmount(String(balance(selected)))}>Full settlement of this sale</Button> <Button disabled={busy||Number(amount)<=0||Number(amount)>balance(selected)} onClick={()=>void savePayment()}>Save payment</Button></div>}
 <h3 className="font-bold">Payment history</h3>
 {["Cash","UPI","Bank transfer","Cheque"].map(m=><p key={m}>{m}: <b>{money(payments.filter(p=>p.method===m).reduce((n,p)=>n+Number(p.amount),0))}</b></p>)}
 {sales.flatMap(s=>(s.store_customer_payments||[]).map((p:any)=><div key={p.id} className="space-y-2 border-t py-3 text-sm"><p>{new Date(p.created_at).toLocaleString("en-IN")} · {p.method} · {money(Number(p.amount))} · {p.reference||"No reference"}</p><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={()=>exportDocument("print","payment",s,p)}>Print receipt / PDF</Button><Button size="sm" variant="outline" onClick={()=>exportDocument("download","payment",s,p)}>Download receipt</Button></div></div>))}
 </section>;
}
