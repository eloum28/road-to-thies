const investmentLimits = {
  principal:[1,1e9], years:[1,30,1], growth:[-20,25,0.1],
  // Retain old budget fields on sync and backup, without using them in the calculator.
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
  if(Object.hasOwn(raw,'deductZakat')){
    if(typeof raw.deductZakat!=='boolean')throw Error('Check the Zakat payment option.');
    clean.deductZakat=raw.deductZakat;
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

// Work in cents and tenths of a percent. Older plans pay Zakat separately.
function projectInvestment({principal=100000,years=5,growth=6,deductZakat=false}={}){
  const rows=[];
  const initial=Math.round(principal*100);
  const factor=1000+Math.round(growth*10);
  let balance=initial, totalZakat=0;
  for(let year=1;year<=years;year++){
    const opening=balance;
    const beforeZakat=Math.round(opening*factor/1000);
    const due=Math.round(beforeZakat/40); // 2.5% after this year's return.
    balance=deductZakat?beforeZakat-due:beforeZakat;
    totalZakat+=due;
    rows.push({year,value:balance/100,gain:(balance-opening)/100,zakat:due/100});
  }
  return {principal,years,growth,deductZakat,value:balance/100,gain:(balance-initial)/100,zakat:totalZakat/100,rows};
}
