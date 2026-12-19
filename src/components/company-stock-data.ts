export type CompanyProduct = { id: string; name: string; category: string; unit: string; brand?: string | null; stock_qty: number | string; low_stock_at: number | string; active: boolean };
export type SoldItem = { product_id: string; quantity: number | string };
export type CompanyRow = CompanyProduct & { sold: number };
export type CompanyGroup = { key: string; name: string; rows: CompanyRow[] };

export function groupCompanyStock(products: CompanyProduct[], items: SoldItem[]): CompanyGroup[] {
  const soldByProduct = new Map<string,number>();
  for(const item of items) soldByProduct.set(item.product_id,(soldByProduct.get(item.product_id)||0)+Math.round(Number(item.quantity)*100));
  const groups = new Map<string,CompanyGroup>();
  for(const product of products){
    const name = product.brand?.trim().replace(/\s+/g," ") || "";
    const key = name ? "brand:"+name.toLowerCase() : "unassigned";
    const group = groups.get(key) || {key,name:name||"Unassigned company",rows:[]};
    group.rows.push({...product,sold:(soldByProduct.get(product.id)||0)/100});
    groups.set(key,group);
  }
  return [...groups.values()].map(g=>({...g,rows:g.rows.sort((a,b)=>a.name.localeCompare(b.name))})).sort((a,b)=>a.key==="unassigned"?1:b.key==="unassigned"?-1:a.name.localeCompare(b.name));
}

export function totalsByUnit(rows: CompanyRow[]) {
  const totals = new Map<string,{stockCents:number;soldCents:number}>();
  for(const row of rows){
    const unit=row.unit.trim()||"unit";
    const sum=totals.get(unit)||{stockCents:0,soldCents:0};
    sum.stockCents+=Math.round(Number(row.stock_qty)*100);
    sum.soldCents+=Math.round(row.sold*100);
    totals.set(unit,sum);
  }
  return [...totals.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([unit,t])=>({unit,stock:t.stockCents/100,sold:t.soldCents/100}));
}
