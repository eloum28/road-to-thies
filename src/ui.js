const $=s=>document.querySelector(s);
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=(v,d=0)=>v==null?'—':(v<0?'−':'')+'$'+Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const precise=v=>money(v,v%1?2:0);
const kfmt=v=>(v<0?'−':'')+'$'+(Math.abs(v)>=1000?(Math.round(Math.abs(v)/100)/10)+'k':Math.abs(v));
const percent=(v,total)=>total?Math.min(100,Math.round(v/total*1000)/10):100;
const sym={
 palette:'<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2.1-1.3 1.4-2.5-1.1-1.9.3-3.5 2.1-3.5H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8Z"/><circle cx="7" cy="13" r=".7"/><circle cx="9" cy="8.5" r=".7"/><circle cx="14" cy="7.5" r=".7"/><circle cx="17" cy="11" r=".7"/>',
 calculator:'<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 7h8M8 12h1m3 0h.1M16 12v5M8 17h1m3 0h.1"/>',
 solar:'<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
 budget:'<path d="M4 6l13-3v4M4 7h16v13H4a2 2 0 0 1-2-2V7q0-1 2-1M20 11h-5v5h5"/>',
 overview:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 projects:'<path d="M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
 debt:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>',
 folder:'<path d="M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v2M4 20h15a2 2 0 0 0 2-1.7l1-7a1 1 0 0 0-1-1.3H3a1 1 0 0 0-1 1.3l1 7A2 2 0 0 0 4 20Z"/>',
 down:'<path d="m6 9 6 6 6-6"/>',next:'<path d="m9 6 6 6-6 6"/>',
 edit:'<path d="m4 16-1 5 5-1L21 7a1.5 1.5 0 0 0 0-2l-2-2a1.5 1.5 0 0 0-2 0ZM14 6l4 4"/>',
 slider:'<path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18m-13 5h1m3 0h1"/>',
 pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/>',
 bank:'<path d="M2 9h20L12 3ZM3 21h18M5 12v6m5-6v6m4-6v6m5-6v6"/>',
 wallet:'<rect x="3" y="6" width="18" height="15" rx="3"/><path d="M4 7 16 3q2-.5 2 2v1m3 5h-5a2.5 2.5 0 1 0 0 5h5"/>',
 shield:'<path d="M12 2 3.5 5v6.5C4 16 7 19.5 12 22c5-2.5 8-6 8.5-10.5V5zM8.5 12l2.5 2.5 4.5-5"/>',
 flag:'<path d="M5 22V3c6-4 10 4 16 0v11c-6 4-10-4-16 0"/>',
 list:'<path d="m3 6 1.5 1.5 3-3M11 6h10M3 13l1.5 1.5 3-3M11 13h10M3 20l1.5 1.5 3-3M11 20h10"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
 plus:'<path d="M5 12h14M12 5v14"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
 done:'<path d="m5 12 4.5 4.5L19 7"/>',
 warn:'<path d="M12 6v7M12 17v.4"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.4"/>',
 reset:'<path d="M3 10a9 9 0 1 1 1 7M3 4v6h6"/>',
 download:'<path d="M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4M12 3v12m-5-5 5 5 5-5"/>',
 upload:'<path d="M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4M12 15V3m-5 5 5-5 5 5"/>',
 desktop:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4m-4 0h8"/>',
 bin:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7"/>',
 table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 10v10"/>',
 mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>',
 stop:'<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
 cloud:'<path d="M6 17a4 4 0 1 1 .5-8 6 6 0 0 1 11.7 1A3.5 3.5 0 1 1 19 17Z"/><path d="m10 14 2 2 4-4"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 1"/>'
};
function icon(name,w=18){return '<svg aria-hidden="true" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+sym[name]+'</svg>'}
function button(act,label,ico='',cls='outline',a=''){return '<button type="button" class="'+cls+'" data-act="'+act+'" '+a+'>'+(ico?icon(ico):'')+label+'</button>'}
function iconButton(act,label,ico,cls='iconOnly'){return button(act,'',ico,cls,'aria-label="'+escapeHTML(label)+'" title="'+escapeHTML(label)+'"')}
sym.roadmap=sym.folder;
const tabs={home:'Home',apps:'My apps',roadmap:'Notebook',calendar:'Calendar',move:'Move planner',budget:'My Budget',overview:'Overview',invest:'Investment plan',projects:'Projects',debt:'Debt',solar:'Solar planner'};
const settings={plan:'Timeline',bridge:'Before Social Security',fund:'401(k)',cash:'Cash & income',cost:'MA costs & income',benefits:'Benefits'};
const flag='<svg class="flag" viewBox="0 0 30 20" width="24" height="16" aria-label="Senegal"><path fill="#079361" d="M0 0h10v20H0z"/><path fill="#ffce24" d="M10 0h10v20H10z"/><path fill="#e64544" d="M20 0h10v20H20z"/><path fill="#087550" d="m15 5.5 1 3.3h3.4l-2.7 2 1 3.3-2.7-2-2.7 2 1-3.3-2.7-2H14z"/></svg>';
function caption(text){return '<span class="label">'+text+'</span>'}
function kv(a,b,cls=''){return '<div class="kv '+cls+'"><span>'+a+'</span><strong>'+b+'</strong></div>'}
function dated(p){return p.due?date(when(p,s)):'Unscheduled'}
function badge(msg,type=''){return '<span class="badge '+type+'">'+msg+'</span>'}
function banner(msg,act,label){return '<div class="notice">'+icon('info',19)+'<span>'+msg+'</span>'+(act?button(act,label,'','link'):'')+'</div>'}
function progress(v){return '<div class="progress"><i style="width:'+Math.min(100,Math.max(0,v))+'%"></i></div>'}
function metric(label,value,sub,act,ico,tone,extra=''){
  return '<button class="metric" data-act="'+act+'"><span class="metrichead">'+label+'<span class="pencil">'+icon(act.startsWith('go:')?'next':'edit',15)+'</span></span><strong class="amount">'+value+'</strong><span class="sub">'+sub+'</span></button>';
}
function numWithCents(n){return money(Math.floor(n))+'<small>.'+String(Math.round(n*100)%100).padStart(2,'0')+'</small>'}
function bridgeMetric(){
 return metric('Needed before Social Security',s.bridgeTotal==null?'<span class="enter">Set amount</span>':precise(s.bridgeTotal),'One-time total','bridge');
}
function planMetrics(){
 const pc=percent(s.k,s.goal);
 const net401=cents(s.k-m.debts-m.projectSum-(s.bridgeTotal??0));
 const balanceTone=net401>0?'positive':net401<0?'negative':'neutral';
 const active=s.projects.filter(p=>p.cost==null||remaining(p)>0).length;
 const debtN=s.debts.filter(d=>d.balance).length;
 return '<div class="metrics panel">'+
 metric('401(k) balance',numWithCents(s.k),'<b>'+pc+'%</b> of '+money(s.goal)+' goal','fund','bank','green',progress(pc))+
 '<div class="metric" data-balance="'+balanceTone+'"><span class="metrichead">Remaining 401(k)</span><strong class="amount">'+precise(net401)+'</strong><span class="sub">After all three deductions · Before taxes'+(m.missing?' · Unpriced projects excluded':'')+'</span></div>'+
 metric('Projects left',money(m.projectSum),active+' open'+(m.missing?' <span class="sep">·</span> '+m.missing+' unpriced':''),'go:projects','projects','gold')+
 metric('Debt at departure',precise(m.debts),debtN+' target balance'+(debtN===1?'':'s'),'go:debt','debt','violet')+bridgeMetric()+'</div>';
}
function check(label,text,act,ok,unknown=false){
 return '<button class="check" data-act="'+act+'"><i class="'+(ok?'yes':unknown?'maybe':'short')+'">'+icon(ok?'done':unknown?'edit':'warn',unknown?13:17)+'</i><span><b>'+label+'</b><small>'+text+'</small></span>'+icon('next',16)+'</button>';
}
function readiness(){
 return '<section class="panel readiness"><div class="heading"><h2>Financial checks</h2></div>'+
 check('401(k) target at exit',m.kGap?money(m.kGap)+' short of '+money(s.goal):s.contrib===null?'Confirm monthly contributions':money(m.kExit)+' projected','fund',m.kReady,!m.kGap)+
 check('Protected investments',m.drawGap?'Withdrawal exceeds balance':money(m.kMin)+(m.kMin<m.postDraw?' projected low':' after withdrawal')+' · '+kfmt(s.protect)+' floor','fund',m.protectionReady)+
 check('Emergency reserve',s.reserve===null?'Confirm '+money(s.reserveGoal)+' set aside':m.reserveGap?money(m.reserveGap)+' still needed':money(s.reserve)+' set aside','cash',!m.reserveGap&&s.reserve!==null,s.reserve===null)+
 check('Cash without benefits',m.missingCash.length?'Complete cash inputs':m.no.gap?money(m.no.gap)+' funding gap':m.incomplete?'Review unpriced items':'Listed costs covered through '+date(m.end),'cash',!m.incomplete&&!m.no.gap,!!m.missingCash.length)+
 check('Projects and debt',m.missing||m.missingDebt?[m.missing?m.missing+' unpriced':'',m.missingDebt?m.missingDebt+' debt plans missing':''].filter(Boolean).join(' · '):'Costs and payments entered',m.missing?'go:projects':m.missingDebt?'go:debt':'go:projects',!m.missing&&!m.missingDebt,true)+'</section>';
}
function hero(){
 return '<section class="hero"><div><h1>Overview</h1><p class="route"><span>Work exit <b>'+date(s.exit)+'</b></span><i></i><span>'+(s.spouse===s.move?'Move together to Thiès':'Thiès')+' <b>'+(s.spouse===s.move?date(s.move):date(s.spouse)+' – '+date(s.move))+'</b></span></p></div>'+button('plan','Edit plan','slider','primary')+'</section>';
}
function milestone(name,label,detail,act,ic){
 return '<button data-act="'+act+'"><span>'+caption(name)+'<b>'+label+'</b><small>'+detail+'</small></span></button>';
}
function milestones(){
 return '<section class="panel milestones"><h2>Plan milestones</h2><div>'+
 milestone('First payments',m.rows.find(r=>r.projects>0)?date(m.rows.find(r=>r.projects>0).m):'No date',money(m.rows.find(r=>r.projects>0)?.projects||0)+' that month','go:projects','projects')+
 milestone('Leave work',date(s.exit,'long'),money(m.kExit)+' projected in 401(k)','plan','calendar')+
 milestone('Move to Thiès',date(s.move,'long'),s.spouse===s.move?'Moving together':'Wife moves '+date(s.spouse),'plan','pin')+
 milestone('401(k) withdrawal',s.draw?date(s.drawMonth,'long'):'None planned',s.draw?money(s.draw)+' gross':'No initial withdrawal','fund','flag')+'</div></section>';
}
