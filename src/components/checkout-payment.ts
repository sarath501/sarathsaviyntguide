export function buildCheckoutPayment(amount: string, total: number) {
  const input=amount.trim();
  const paid=Number(input);
  const paidCents=Math.round(paid*100);
  const totalCents=Math.round(total*100);
  let error="";
  if(!input)error="Enter amount paid, or choose full payment / credit.";
  else if(!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(input)||!Number.isSafeInteger(paidCents)||paidCents<0)error="Enter a non-negative amount with up to two decimal places.";
  else if(!Number.isSafeInteger(totalCents)||totalCents<0||paidCents>totalCents)error="Amount paid cannot exceed the sale total.";
  return {valid:!error,error,paid:paidCents/100,due:error?null:(totalCents-paidCents)/100};
}
