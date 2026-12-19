type PaymentActivity={id:string;created_at:string;amount:number|string;method:string;reference?:string|null};
type SaleActivity={id:string;created_at:string;total_amount:number|string;store_customer_payments?:PaymentActivity[]|null};
const dateFormatter=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"});
export function customerDateKey(value:string|Date){
 const date=new Date(value);
 if(!Number.isFinite(date.getTime()))return "";
 const parts=dateFormatter.formatToParts(date);
 const part=(type:string)=>parts.find(p=>p.type===type)?.value||"";
 return part("year")+"-"+part("month")+"-"+part("day");
}
export function filterCustomerActivity<S extends SaleActivity>(sales:S[],from:string,to:string){
 const valid=!from||!to||from<=to;
 const matches=(value:string)=>{const key=customerDateKey(value);return !!key&&valid&&(!from||key>=from)&&(!to||key<=to);};
 const purchases=sales.filter(s=>matches(s.created_at));
 const payments=sales.flatMap(s=>(s.store_customer_payments||[]).filter(p=>matches(p.created_at)).map(p=>({sale:s,payment:p}))).sort((a,b)=>Date.parse(b.payment.created_at)-Date.parse(a.payment.created_at));
 const sum=(values:(number|string)[])=>values.reduce<number>((n,v)=>n+Math.round(Number(v)*100),0)/100;
 return {valid,purchases,payments,purchaseTotal:sum(purchases.map(s=>s.total_amount)),paymentTotal:sum(payments.map(p=>p.payment.amount)),label:!from&&!to?"All dates":(from||"Earliest") + " to " + (to||"Latest")};
}
export function customerPaymentDraft(amount:string,balance:number){
 const input=amount.trim();
 const cents=Math.round(Number(input)*100);
 const due=Math.round(balance*100);
 const valid=/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(input)&&Number.isSafeInteger(cents)&&cents>0&&Number.isSafeInteger(due)&&cents<=due;
 return {valid,amount:cents/100,remaining:valid?(due-cents)/100:null};
}
