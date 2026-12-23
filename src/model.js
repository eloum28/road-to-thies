'use strict';
// Months are calendar months. Monetary inputs are USD, with each transaction rounded to cents.
// Blank personal values are intentional: the public repository contains no actual plan.
const LEGACY_AGE_MONTH = '2028-07';
const projectShape={name:'Project',cost:null,paid:0,due:'',from:'',done:'',note:''};
const debtShape={name:'Account',balance:0,apr:null,payment:null,due:'',note:''};
const example = {
  asof:'2026-12',exit:'2027-07',spouse:'2027-08',move:'2027-08',end:'2028-07',
  extend:false,ss:0,ssDate:'2032-01',monthlyDraw:0,monthlyDate:'2028-08',
  k:0,goal:100000,protect:0,contrib:null,annual:0,
  cash:null,saving:null,reserve:null,reserveGoal:0,
  rsu:0,rsuNet:0,rsuMonth:'2027-03',bonus:0,bonusMonth:'2027-03',
  rent:0,extra:null,usIncome:0,snIncome:0,rate:540,
  draw:0,drawMonth:'2028-07',ageMonth:LEGACY_AGE_MONTH,tax:20,exempt:false,weekly:0,weeks:0,uiTax:20,lag:1,
  projects:[],debts:[]
};
// Correct the previous default itinerary while keeping the rest of a saved plan intact.
function restorePlan(raw){
  const plan=validate({...raw,ageMonth:raw.ageMonth??LEGACY_AGE_MONTH});
  if(raw.itineraryVersion===2||plan.exit>example.move||plan.move!=='2028-07'||plan.spouse!=='2028-02')return plan;
  const changed={...plan,spouse:example.spouse,move:example.move};
  changed.projects=plan.projects.map(p=>{
    if(['move','spouse'].includes(p.due)&&p.from>changed.move)return {...p,from:''};
    return p;
  });
  return validate(changed);
}
const cents = n=>Math.round((n+Number.EPSILON)*100)/100;
const sum = (a,f)=>cents(a.reduce((s,x)=>s+(f(x)||0),0));
const month = str=>Number(str.slice(0,4))*12+Number(str.slice(5,7))-1;
const ym = m=>Math.floor(m/12)+'-'+String(1+m%12).padStart(2,'0');
const names=['January','February','March','April','May','June','July','August','September','October','November','December'];
function date(m,mode='short'){
  if(typeof m==='string')m=month(m);
  return (mode==='long'?names[m%12]:names[m%12].slice(0,3))+(mode==='tiny'?' ’'+String(Math.floor(m/12)).slice(-2):' '+Math.floor(m/12));
}
const remaining=p=>p.cost===null?0:cents(p.cost-p.paid);
const when=(p,s)=>p.due==='move'?s.move:p.due==='spouse'?s.spouse:p.due;
function debtPayment(balance,d,m){
  const interest=cents(balance*(d.apr||0)/1200),owed=cents(balance+interest);
  const paid=d.due && m>=month(d.due)?owed:Math.min(owed,d.payment||0);
  return {interest,paid,balance:cents(owed-paid)};
}
function payoff(d,s){
  if(!d.balance)return 0;
  let left=d.balance;
  for(let i=1;i<=600;i++){
    left=debtPayment(left,d,month(s.asof)+i).balance;
    if(!left)return i;
    if(!d.due&&left>=d.balance)return Infinity;
  }
  return Infinity;
}
function horizon(s){return s.extend?Math.max(month(s.end),month(s.ssDate)+12):month(s.end)}
function targetMonth(s){
  let value=s.k;
  for(let i=0;i<=120;i++){
    if(value>=s.goal)return month(s.asof)+i;
    value=cents(value+cents(value*(Math.pow(1+s.annual/100,1/12)-1))+(s.contrib||0));
  }
  return null;
}
function model(s){
  const base=month(s.asof),exit=month(s.exit),move=month(s.move),spouse=month(s.spouse),end=horizon(s),drawAt=month(s.drawMonth);
  const debts=sum(s.debts,d=>d.balance), projectSum=sum(s.projects,remaining),unscheduled=sum(s.projects,p=>!p.due?remaining(p):0);
  const missing=s.projects.filter(p=>p.cost===null).length, missingDebt=s.debts.filter(d=>d.balance&&(d.apr===null||d.payment===null)).length;
  let k=s.k,cash=s.cash||0,alt=cash,owed=s.debts.map(d=>d.balance);
  let kExit=k,preDraw=k,postDraw=k,exitCash=cash,hit=k>=s.goal?base:null;
  const outlays=new Map(),benefitMap=new Map();
  function add(m,v){outlays.set(m,cents((outlays.get(m)||0)+v))}
  // Unscheduled commitments and unpaid debt remain visible as separate end-of-plan holds.
  for(const p of s.projects){
    if(!p.due)continue;
    const due=Math.max(base+1,month(when(p,s))),start=p.from?Math.max(base+1,month(p.from)):due;
    const total=Math.round(remaining(p)*100),monthly=Math.floor(total/(due-start+1));
    for(let i=start;i<=due;i++)add(i,(i===due?total-(due-start)*monthly:monthly)/100);
  }
  // Each hypothetical benefit is assigned to the week-ending month, after the waiting period.
  let weeks=0;
  for(let w=0;w<s.weeks;w++){
    const dt=new Date(Date.UTC(Math.floor(exit/12),exit%12,7*(w+s.lag+1)));
    const m=dt.getUTCFullYear()*12+dt.getUTCMonth();
    if(m>=move||m>end)break;
    benefitMap.set(m,(benefitMap.get(m)||0)+1);weeks++;
  }
  const rows=[{m:base,k,cash,alt,debt:debts,interest:0,debtPay:0,living:0,income:0,benefits:0,projects:0,draw:0,net:0,contrib:0,growth:0}];
  let drawGap=0;
  const early=drawAt<month(s.ageMonth)&&!s.exempt;
  for(let m=base+1;m<=end;m++){
    const atWork=m<exit,inMA=m<move;
    if(m===exit){kExit=k;exitCash=cash;}
    const contrib=atWork?(s.contrib||0):0;
    const growth=cents(k*(Math.pow(1+s.annual/100,1/12)-1));
    k=cents(k+growth+contrib);
    const requested=cents((m===drawAt?s.draw:0)+(m>=month(s.monthlyDate)?s.monthlyDraw:0));
    const draw=Math.min(k,requested);
    drawGap=cents(drawGap+requested-draw);
    if(m===drawAt)preDraw=k;
    const net=cents(draw*Math.max(0,100-s.tax-(m<month(s.ageMonth)&&!s.exempt?10:0))/100);
    k=cents(k-draw);
    if(m===drawAt)postDraw=k;
    if(k>=s.goal&&hit===null)hit=m;
    const split=m>=spouse&&inMA;
    const phase=atWork?'Working':split?'Two homes':inMA?'MA':'Thiès';
    const living=!atWork&&inMA?cents(s.rent+(s.extra||0)):0;
    const regular=atWork?(s.saving||0):inMA?s.usIncome:s.snIncome;
    const oneTime=cents((s.bonusMonth===ym(m)?s.bonus:0)+(s.rsuMonth===ym(m)?s.rsuNet:0));
    const ss=m>=month(s.ssDate)?s.ss:0;
    const income=cents(regular+oneTime+ss);
    const projects=outlays.get(m)||0;
    const payments=s.debts.map((d,i)=>debtPayment(owed[i],d,m));
    owed=payments.map(p=>p.balance);
    const debtPay=sum(payments,p=>p.paid),interest=sum(payments,p=>p.interest),debt=sum(payments,p=>p.balance);
    const benefits=cents((benefitMap.get(m)||0)*cents(s.weekly*(100-s.uiTax)/100));
    const change=cents(income+net-projects-debtPay-living);
    cash=cents(cash+change);alt=cents(alt+change+benefits);
    rows.push({m,phase,ss,k,cash,alt,debt,interest,debtPay,living,income,regular,oneTime,benefits,projects,draw,net,contrib,growth});
  }
  const last=rows.at(-1),hold=cents(unscheduled+last.debt);
  function scenario(key){
    const first=rows.find(r=>r[key]<0);
    const low=rows.reduce((a,b)=>a[key]<=b[key]?a:b);
    const free=cents(last[key]-hold);
    const gap=Math.max(0,-free,-low[key]);
    const runway=first?Math.max(0,first.m-exit):end-exit+1;
    return {first:first?.m,low:low[key],lowDate:low.m,free,gap,runway};
  }
  const no=scenario('cash'),yes=scenario('alt'),withdrawal=rows.find(r=>r.m===drawAt);
  const kMin=Math.min(...rows.filter(r=>r.m>=drawAt).map(r=>r.k));
  const missingCash=['cash','saving',...(exit<move?['extra']:[])].filter(key=>s[key]===null);
  const incomplete=missing+missingDebt+missingCash.length;
  const kGap=Math.max(0,cents(s.goal-kExit)),reserveGap=Math.max(0,cents(s.reserveGoal-(s.reserve||0)));
  const protectGap=Math.max(0,cents(s.protect-kMin));
  const kReady=!kGap&&s.contrib!==null,protectionReady=!protectGap&&!drawGap;
  const ready=kReady&&protectionReady&&!reserveGap&&s.reserve!==null&&!incomplete&&!no.gap;
  return {base,exit,spouse,move,end,kExit,exitCash,hit,rows,debts,projectSum,missing,missingDebt,unscheduled,hold,weeks,no,yes,last,preDraw,postDraw,kMin,withdrawal,early,missingCash,incomplete,kGap,reserveGap,protectGap,drawGap,kReady,protectionReady,ready,benefits:sum(rows,r=>r.benefits),scheduled:sum(rows,r=>r.projects)};
}
