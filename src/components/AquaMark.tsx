export function AquaMark({className="",label="SR Aqua Needs prawn logo"}:{className?:string;label?:string}){
 return <span className={"aqua-logo-frame "+className}><img src="/sr-aqua-prawn.png" width={160} height={160} alt={label} className="aqua-logo-image"/></span>;
}
