// A separate what-if scenario. Only explicit edits belong in plan.investment.
// Missing values continue to follow the source plan, including later edits.
const investmentZakat = 0.025;
const investmentLimits = {
  principal:[1,1e9], years:[1,30,1], growth:[-20,25,0.1],
  fund:[], tax:[0,100], cash:[], reserve:[], debt:[], projects:[], extra:[],
  bridge:[], after:[-1e9,1e9], budget:[0,1e12], fx:[1,100000],
  support:[], income:[], benefit:[], rent:[], delay:[0,360,1]
};

function validateInvestment(raw){
  if(!raw || typeof raw!=='object' || Array.isArray(raw))throw Error('Check the investment plan.');
  const clean={};
  for(const [key,[low=0,high=1e9,step=.01]] of Object.entries(investmentLimits)){
    if(!Object.hasOwn(raw,key))continue;
    const n=raw[key];
    if(!Number.isFinite(n)||n<low||n>high||Math.abs(Math.round(n/step)*step-n)>0.000001)
      throw Error('Check the investment value for '+key+'.');
    clean[key]=n;
  }
  if(Object.hasOwn(raw,'method')){
    if(!['total','monthly'].includes(raw.method))throw Error('Choose a living cost method.');
    clean.method=raw.method;
  }
  if(Object.hasOwn(raw,'first')){
    if(typeof raw.first!=='string'||!/^20\d\d-(0[1-9]|1[0-2])$/.test(raw.first))throw Error('Check the first payment month.');
    clean.first=raw.first;
  }
  return clean;
}

function investmentInputs(plan,forecast){
  return {
    principal:100000, years:5, growth:6,
    fund:plan.k, tax:plan.tax, cash:plan.cash??0, reserve:forecast.reserveGap,
    debt:forecast.debts, projects:forecast.projectSum, extra:0,
    method:'total', bridge:plan.bridgeTotal??null, after:0,
    budget:null, fx:plan.rate, support:0, income:plan.snIncome, benefit:plan.ss,
    first:plan.ssDate, rent:0, delay:0, ...plan.investment
  };
}

function projectInvestment(plan,forecast){
  const v=investmentInputs(plan,forecast);
  const start=month(plan.move), months=v.years*12, end=start+months-1;
  const before=Math.max(0,month(v.first)-start);
  // The principal is ring-fenced once. If the account is smaller, the remainder
  // must come from outside cash. Only the spendable part bears the tax allowance.
  const gross=Math.max(0,cents(v.fund-v.principal)), topup=Math.max(0,cents(v.principal-v.fund));
  const allowance=cents(gross*v.tax/100);
  const available=cents(gross-allowance+v.cash+v.extra);
  const upfront=cents(topup+v.debt+v.projects+v.reserve);
  const opening=cents(available-upfront);
  const monthly=v.method==='monthly', missing=monthly?v.budget===null:before>0&&v.bridge===null;
  const unpriced=Object.hasOwn(plan.investment||{},'projects')?0:forecast.missing;
  // Signed monthly amounts. Positive numbers add to outside cash. Round the
  // cumulative amount so all instalments of an entered total add back exactly.
  const monthlyNet=v.income+v.support-(v.budget??0)/v.fx;
  const netThrough=i=>{
    const prior=Math.min(i,before), later=i-prior;
    return cents(monthly?i*monthlyNet+later*v.benefit:
      (before?-(v.bridge??0)*prior/before:0)+later*v.after);
  };
  let low=opening, cash=opening, value=v.principal, zakat=0, rent=0;
  let shortAt=opening<0?start:null, lowAt=start;
  let requiredMonthly=0;
  const rows=[];
  for(let i=1;i<=months;i++){
    const at=start+i-1;
    rent=cents(Math.max(0,i-v.delay)*v.rent);
    if(i%12===0){
      value=cents(value*(1+v.growth/100));
      zakat=cents(zakat+cents(value*investmentZakat));
    }
    cash=cents(opening+netThrough(i)+rent-zakat);
    if(cash<low){low=cash;lowAt=at}
    if(cash<0&&shortAt===null)shortAt=at;
    // Constant extra monthly income required to cover every month, after
    // funding any day-one shortfall separately. Round UP to a whole dollar.
    requiredMonthly=Math.max(requiredMonthly,Math.ceil((Math.min(0,opening)-cash)/i));
    if(i%12===0)rows.push({at,value,zakat:cents(value*investmentZakat),cash});
  }
  return {v,start,end,before,gross,topup,allowance,available,upfront,opening,low,lowAt,shortAt,
    missing,unpriced,requiredMonthly,rows,value,zakat,rent,cash,net:netThrough(months),
    gap:Math.max(0,-low),gain:cents(value-v.principal),ready:!missing&&!unpriced&&low>=0};
}
