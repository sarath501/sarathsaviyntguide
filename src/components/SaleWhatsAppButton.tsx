import {useRef,useState} from "react";
import {supabase} from "@/integrations/supabase/client";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle,DialogTrigger} from "@/components/ui/dialog";
import {MessageCircle} from "lucide-react";
import {toast} from "sonner";
import {buildSaleWhatsAppMessage,whatsappNumber} from "@/components/sale-whatsapp-message";
const db=supabase as any;

export function SaleWhatsAppButton({customerId,saleId}:{customerId:string;saleId:string}){
 const [busy,setBusy]=useState(false);
 const [preview,setPreview]=useState<{name:string;phone:string;message:string}|null>(null);
 const requestLock=useRef(false);
 async function prepare(){
  if(requestLock.current)return;
  requestLock.current=true;setBusy(true);
  try{
   const [contact,transaction]=await Promise.all([
    db.from("store_customers").select("id,name,phone,whatsapp").eq("id",customerId).single(),
    db.from("store_sales").select("id,created_at,total_amount,payment_verified,store_customer_payments(amount,method),store_sale_items(quantity,line_total,store_products(name,unit))").eq("id",saleId).eq("customer_id",customerId).single()
   ]);
   if(contact.error||transaction.error)throw new Error((contact.error||transaction.error).message);
   const phone=whatsappNumber(contact.data);
   const sales:any[]=[];
   let cursor:string|undefined;
   for(;;){
    let query=db.from("store_sales").select("id,total_amount,payment_verified,store_customer_payments(amount,method)").eq("customer_id",customerId).order("id",{ascending:true}).limit(200);
    if(cursor)query=query.gt("id",cursor);
    const {data,error}=await query;
    if(error)throw new Error(error.message);
    if(!data?.length)break;
    sales.push(...data);
    const next=data[data.length-1].id;
    if(!next||next===cursor)throw new Error("Could not complete the customer balance lookup.");
    cursor=next;
   }
   const latest=sales.find(s=>s.id===saleId);
   if(!latest)throw new Error("The sale was not found in this customer's ledger. Refresh and try again.");
   const sale={...transaction.data,...latest};
   if(!sale.store_sale_items?.length)throw new Error("No saved products found for this sale.");
   const message=buildSaleWhatsAppMessage(contact.data,sale,sales);
   setPreview({name:contact.data.name,phone,message});
  }catch(e){toast.error(e instanceof Error?e.message:"Could not prepare WhatsApp notification.");}
  finally{requestLock.current=false;setBusy(false);}
 }
 return <Dialog open={preview!==null} onOpenChange={open=>{if(open)void prepare();else setPreview(null);}}><DialogTrigger asChild><Button type="button" size="sm" variant="outline" className="border-emerald-300 text-emerald-800 hover:bg-emerald-50" disabled={busy}><MessageCircle className="mr-2 h-4 w-4"/>{busy?"Preparing…":"WhatsApp notification"}</Button></DialogTrigger>{preview&&<DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl"><DialogHeader><DialogTitle>WhatsApp purchase notification</DialogTitle><DialogDescription>To: {preview.name} · +{preview.phone}</DialogDescription></DialogHeader><pre className="whitespace-pre-wrap break-words rounded-xl bg-emerald-50 p-4 font-sans text-sm text-slate-900">{preview.message}</pre><p className="text-xs text-slate-600">Review the recipient and message, then open WhatsApp and press Send. Nothing is sent automatically.</p><div className="flex flex-wrap gap-2"><a className="inline-flex items-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800" href={"https://wa.me/"+preview.phone+"?text="+encodeURIComponent(preview.message)} target="_blank" rel="noopener noreferrer">Open WhatsApp</a><Button type="button" variant="outline" onClick={()=>setPreview(null)}>Close</Button></div></DialogContent>}</Dialog>;
}
