type Contact = {name:string;phone?:string|null;whatsapp?:string|null};
type Payment = {amount:number|string;method:string};
type Sale = {id:string;created_at?:string;total_amount:number|string;payment_verified?:boolean;store_customer_payments?:Payment[]|null;store_sale_items?:{quantity:number|string;line_total:number|string;store_products?:{name:string;unit:string}|null}[]|null};

const money = (cents:number) => (cents/100).toLocaleString("en-IN",{style:"currency",currency:"INR"});
const cents = (value:number|string) => Math.round(Number(value)*100);
const paid = (sale:Sale) => (sale.store_customer_payments||[]).reduce((sum,payment)=>sum+cents(payment.amount),0);
const balance = (sale:Sale) => Math.max(0,cents(sale.total_amount)-paid(sale));

export function whatsappNumber(contact:Contact){
 const raw=contact.whatsapp?.trim()||contact.phone?.trim()||"";
 let digits=raw.replace(/\D/g,"");
 if(/^0[6-9]\d{9}$/.test(digits))digits=digits.slice(1);
 if(/^[6-9]\d{9}$/.test(digits))digits="91"+digits;
 if(!/^[1-9]\d{10,14}$/.test(digits)||/^([0-9])\1+$/.test(digits))throw new Error("No valid WhatsApp number is saved. Update the customer contact details first.");
 return digits;
}

export function buildSaleWhatsAppMessage(contact:Contact,sale:Sale,customerSales:Sale[]){
 const confirmedDue=customerSales.filter(s=>s.payment_verified).reduce((sum,s)=>sum+balance(s),0);
 const unverified=customerSales.filter(s=>!s.payment_verified).length;
 const paymentMethods=new Map<string,number>();
 for(const p of sale.store_customer_payments||[])paymentMethods.set(p.method,(paymentMethods.get(p.method)||0)+cents(p.amount));
 const paymentText=[...paymentMethods].map(([method,amount])=>method+": "+money(amount)).join(", ");
 const lines=[
  "Hi "+contact.name+",",
  "This is SR Aqua Needs. Thank you for purchasing from us!",
  "",
  ...(sale.created_at?["Purchase date: "+new Date(sale.created_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})]:[]),
  "Purchased products:",
  ...(sale.store_sale_items||[]).map(item=>"• "+(item.store_products?.name||"Product")+" × "+item.quantity+(item.store_products?.unit?" "+item.store_products.unit:"")+" — "+money(cents(item.line_total))),
  "",
  "Total purchase amount: "+money(cents(sale.total_amount)),
  "Amount paid for this purchase: "+money(paid(sale))+(paymentText?" ("+paymentText+")":""),
  "Due for this purchase: "+(sale.payment_verified?money(balance(sale)):"Not yet confirmed"),
  "Total confirmed pending balance: "+money(confirmedDue),
  ...(unverified?["Please note: "+unverified+" purchase(s) have unverified payment status and are excluded from confirmed pending balance."]:[]),
  "",
  "Thank you.",
  "SR Aqua Needs — Utukuri Rambabu",
  "Contact: 9493243244"
 ];
 return lines.join("\n");
}
