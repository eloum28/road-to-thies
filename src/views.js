let chartType='cash',view='overview';
function chartBox(){
 return '<section class="panel chartPanel"><div class="heading"><h2 id="chartTitle">Cash forecast</h2><div class="segments">'+button('chart:cash','Cash','','')+button('chart:k','401(k)','','')+'</div></div><div id="legend"></div><div class="plot" tabindex="0" role="group" aria-label="Monthly projection. Use the left and right keys to inspect balances."><div id="graph"></div><div id="tip" hidden role="status"></div></div><div id="chartNote"></div></section>';
}
function drawChart(){
 const graph=$('#graph');if(!graph||!graph.clientWidth)return;
 const isK=chartType==='k',rows=m.rows,w=graph.clientWidth,h=graph.clientHeight,n=rows.length-1;
 const colors=['#007b70','#6870cc','#d18422'];
 const series=isK?[['k','401(k) balance'],['goal','Target'],['protect','Protected floor']]:[['cash','No unemployment'],['alt','With unemployment']];
 const val=(i,key)=>rows[i][key]??s[key];
 $('#chartTitle').textContent=isK?'401(k) forecast':'Cash forecast';
 document.querySelectorAll('.segments button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.act==='chart:'+chartType));
 $('#legend').innerHTML=series.map(([key,name],j)=>'<span style="--color:'+colors[j]+'"><i></i>'+name+'</span>').join('');
 const values=rows.flatMap((r,i)=>series.map(([key])=>val(i,key))).concat(isK?[]:[0]);
 let low=Math.min(...values),high=Math.max(...values);
 if(high===low){high+=1000;low-=1000}
 const rough=(high-low)/4,scale=10**Math.floor(Math.log10(rough));
 let step=[1,1.5,2,2.5,3,4,5,6,8,10].map(x=>x*scale).find(x=>x>=rough);
 if(step<1)step=1;
 const bottom=Math.floor(low/step)*step,top=Math.ceil(high/step)*step;
 const tickText=v=>Math.abs(v)<.001?'$0':Math.abs(v)>=1e6?(v<0?'−':'')+'$'+(+Math.abs(v/1e6).toFixed(2))+'m':Math.abs(v)>=1e3?(v<0?'−':'')+'$'+(+Math.abs(v/1e3).toFixed(2))+'k':money(v);
 const left=Math.max(46,Math.max(tickText(bottom).length,tickText(top).length)*7+12),right=19,y0=24,y1=h-30;
 const X=i=>left+i/n*(w-left-right),Y=v=>y1-(v-bottom)/(top-bottom)*(y1-y0);
 let svg='<svg width="100%" height="100%" aria-hidden="true" viewBox="0 0 '+w+' '+h+'"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#0aab98" stop-opacity=".15"/><stop offset="1" stop-color="#0aab98" stop-opacity=".012"/></linearGradient></defs>';
 const line=(x,y,x2,y2,color,dash='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="'+color+'" stroke-dasharray="'+dash+'"/>';
 const label=(x,y,text,align='middle',fill='#62748a')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+align+'" fill="'+fill+'" font-size="12">'+text+'</text>';
 for(let i=0;i<=Math.round((top-bottom)/step);i++){
   let v=bottom+i*step;svg+=line(left,Y(v),X(n),Y(v),Math.abs(v)<.01?'#bbcbd6':'#e4eaf0',Math.abs(v)<.01?'':'4 3')+label(left-10,Y(v)+4,tickText(v),'end');
 }
 const nLabels=Math.min(n,Math.max(2,Math.floor((w-left-right)/85)));
 for(let j=0;j<=nLabels;j++){
   const i=Math.round(n*j/nLabels);svg+=label(X(i)+(j===nLabels?-4:0),h-6,date(rows[i].m,'tiny'));
 }
 // Give the move priority when the last month in MA and the first in Thiès are adjacent.
 const markers=[[m.move,m.move===month(s.drawMonth)&&s.draw?'Move + draw':'Move to Thiès']];
 if(s.draw&&month(s.drawMonth)!==m.move)markers.push([month(s.drawMonth),'401(k) draw']);
 if(m.spouse!==m.move)markers.push([m.spouse,'First move']);
 if(m.exit!==m.move)markers.push([m.exit,'Work exit']);
 if(s.extend)markers.push([month(s.ssDate),'Benefits']);
 const occupied=[];
 for(const [at,title] of markers){
   const index=at-m.base;
   if(index<=0||index>n)continue;
   const x=X(index),tx=Math.min(w-40,Math.max(42,x));
   if(occupied.some(px=>Math.abs(px-tx)<82))continue;
   svg+=line(x,17,x,y1,'#b7c5d2','3 4')+label(tx,11,title,'middle','#51647a');
   occupied.push(tx);
 }
 const path=key=>rows.map((r,i)=>(i?'L':'M')+X(i)+' '+Y(val(i,key))).join(' ');
 svg+='<path d="'+path(series[0][0])+' L'+X(n)+' '+y1+' H'+left+'Z" fill="url(#fade)"/>';
 for(let j=series.length-1;j>=0;j--){
   const key=series[j][0];
   svg+='<path d="'+path(key)+'" stroke="'+colors[j]+'" stroke-width="'+(j?2:2.8)+'" stroke-dasharray="'+(j?'6 5':'')+'" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
   if(!j||!isK)svg+='<circle cx="'+X(n)+'" cy="'+Y(val(n,key))+'" r="4.4" fill="'+colors[j]+'" stroke="white" stroke-width="1.5"/>';
 }
 graph.innerHTML=svg+'<g id="crosshair"></g></svg>';
 const holder=graph.parentNode,tip=$('#tip');
 let active=n;
 function show(index){
   active=Math.max(0,Math.min(n,index));
   const x=X(active),row=rows[active];
   $('#crosshair').innerHTML=line(x,15,x,y1,'#52738c')+series.map(([k],j)=>'<circle cx="'+x+'" cy="'+Y(val(active,k))+'" r="4" fill="'+colors[j]+'" stroke="white" stroke-width="1.5"/>').join('');
   tip.innerHTML='<b>'+date(row.m,'long')+'</b>'+series.map(([k,name])=>kv(name,precise(val(active,k)))).join('')+(!isK&&row.projects?kv('Project costs',money(row.projects)):'')+(!isK&&row.net?kv('Net withdrawal',precise(row.net)):'');
   tip.hidden=false;tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,x>w*.55?x-tip.offsetWidth-12:x+12))+'px';
 }
 function hide(){tip.hidden=true;$('#crosshair').innerHTML=''}
 holder.onpointermove=holder.onpointerdown=e=>show(Math.round((e.clientX-graph.getBoundingClientRect().left-left)*n/(w-left-right)));
 holder.onpointerleave=holder.onblur=hide;
 holder.onfocus=()=>show(active);
 holder.onkeydown=e=>{if(e.key==='Escape')hide();if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();show(active+(e.key==='ArrowLeft'?-1:1))}};
 const hit=targetMonth(s);
 const note=isK?(hit?'Target in '+date(hit):'Target not reached within 10 years')+' if work continues · '+money(m.postDraw)+' after draw':m.incomplete?'Blanks count as $0. Only scheduled costs appear.':m.no.first?'First shortfall in '+date(m.no.first)+' without benefits.':'Cash stays nonnegative for scheduled costs.';
 $('#chartNote').innerHTML='<span>'+icon('info',16)+note+'</span>'+button(view==='flow'?(isK?'fund':'cash'):'go:flow',view==='flow'?'Edit inputs':'Monthly details','','link');
}
function overview(){return hero()+planMetrics()+'<div class="dash">'+chartBox()+readiness()+'</div>'+milestones()}
function sectionHead(title,description,act,label,ic='plus'){
 return '<div class="sectionHead"><div><h1>'+title+'</h1><p>'+description+'</p></div>'+button(act,label,ic,'primary')+'</div>';
}
function totals(items){return '<div class="panel totals">'+items.map(([a,b,c])=>'<div>'+caption(a)+'<strong>'+b+'</strong><small>'+c+'</small></div>').join('')+'</div>'}
function table(head,rows,cls=''){
 return '<div class="tablewrap '+cls+'" tabindex="0"><table><thead><tr>'+head.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
}
function projectsView(){
 const paid=sum(s.projects,p=>p.paid),priced=sum(s.projects,p=>p.cost);
 const items=s.projects.map((p,i)=>{
  const left=remaining(p),status=p.cost===null?badge('Unpriced','amber'):left===0?badge('Paid','ok'):p.paid?badge('In progress','blue'):badge('Planned');
  return '<tr><td>'+button('project:'+i,escapeHTML(p.name),'','rowname')+(p.done?'<small>Completed '+date(p.done)+'</small>':'')+'</td><td>'+status+'</td><td>'+(p.from?date(p.from,'tiny')+' – ':'')+dated(p)+'</td><td>'+precise(p.cost)+'</td><td>'+precise(p.paid)+'</td><td><b>'+(p.cost===null?'—':precise(left))+'</b></td><td>'+iconButton('project:'+i,'Edit '+p.name,'edit')+'</td></tr>';
 });
 return sectionHead('Projects','Track costs, payments and dates for the move to Thiès.','project:new','Add project')+
 totals([['Known costs',money(priced),m.missing?m.missing+' awaiting estimates':'All costs entered'],['Already paid',money(paid),'Before the forecast starts'],['Remaining',money(m.projectSum),Math.round(m.projectSum*s.rate).toLocaleString('en-US')+' CFA'],['Scheduled',money(m.scheduled),'Through '+date(m.end)]])+
 '<section class="panel ledger"><div class="heading"><h2>Project list</h2>'+button('plan','1 USD = '+s.rate+' CFA','slider','link')+'</div>'+
 (items.length?table(['Project','Status','Payment month','Cost','Paid','Remaining',''],items,'projects'):'<p class="empty">Add a project to include it in your plan.</p>')+
 '<div class="under">'+icon('info')+'<span>Open a project to record payments or spread the remaining cost over several months. '+(m.unscheduled?'<b>'+money(m.unscheduled)+'</b> is unscheduled. The plan sets this aside at the end of the forecast.':'')+'</span></div></section>';
}
function debtsView(){
 const paid=sum(m.rows,r=>r.debtPay),interest=sum(m.rows,r=>r.interest);
 const items=s.debts.map((d,i)=>{
   const dur=payoff(d,s);
   const status=!d.balance?badge('Paid','ok'):dur===Infinity?(d.payment?'No payoff in 50 yrs':'Unset'):date(m.base+dur);
   return '<tr><td>'+button('debt:'+i,escapeHTML(d.name),'','rowname')+'</td><td><b>'+precise(d.balance)+'</b></td><td>'+(d.apr===null?'—':d.apr+'%')+'</td><td>'+precise(d.payment)+'</td><td>'+(d.due?date(d.due):'—')+'</td><td>'+status+'</td><td>'+iconButton('debt:'+i,'Edit '+d.name,'edit')+'</td></tr>';
 });
 return sectionHead('Debt','Set the payment plan for each account.','debt:new','Add debt')+
 totals([['Current debt',money(m.debts),s.debts.length+' accounts'],['Monthly payments',money(sum(s.debts,d=>d.payment)),'Before any final payoff'],['Payments through '+date(m.end),money(paid),money(interest)+' interest accrued'],['Balance at plan end',money(m.last.debt),'Reserved from closing cash']])+
 '<section class="panel ledger"><div class="heading"><h2>Accounts</h2>'+(m.missingDebt?badge(m.missingDebt+' incomplete','amber'):'')+'</div>'+
 (items.length?table(['Account','Balance','APR','Monthly payment','Pay in full by','Est. payoff',''],items,'debts'):'<p class="empty">No outstanding accounts.</p>')+
 '<div class="under">'+icon('info')+'<span>Enter the current balance, annual rate and monthly payment. Blank rates and payments count as zero. A payoff date pays any remaining balance that month. Installment estimates exclude separate penalties and fees.</span></div></section>';
}
function flowView(){
 const seq=m.rows.slice(1).map(r=>{
 const names=[r.m===m.exit?'Exit':'',r.m===m.spouse&&m.spouse!==m.move?'Wife moves':'',r.m===m.move?(m.move===m.spouse?'Move together':'Move'):'',r.m===month(s.drawMonth)&&r.draw?'401(k) draw':'',r.m===month(s.ssDate)?'SS begins':''].filter(Boolean);
 return '<tr><td><b>'+date(r.m)+'</b>'+'<small>'+(names.length?names.join(' · '):r.phase)+'</small>'+'</td>'+['income','benefits','living','debtPay','projects','net','cash','alt','k'].map((key,i)=>'<td class="'+(r[key]<0?'negative':i>=6?'strong':'')+'">'+(!r[key]&&i<6?'—':money(r[key]))+'</td>').join('')+'</tr>';
 });
 const detail=(title,a)=>'<div><h3>'+title+'</h3>'+kv('First negative month',a.first?date(a.first):'None')+kv('Months covered after exit',a.runway+' of '+(m.end-m.exit+1))+kv('Lowest cash balance',money(a.low))+kv('End cash after holds',money(a.free))+kv('Extra cash needed',money(a.gap),'total')+'</div>';
 const uns=m.unscheduled;
 return sectionHead('Cash flow',date(m.base)+' – '+date(m.end)+' · Monthly estimates in USD','plan','Edit plan','slider')+
 (m.incomplete||s.contrib===null||s.reserve===null?banner('Estimates are incomplete. Blank amounts count as $0. Review the missing inputs before relying on a result.','review','Review inputs'):'')+
 '<div class="dash flowDash">'+chartBox()+'<section class="panel assumptions"><div class="heading"><h2>Plan inputs</h2></div>'+
 check('Cash at work exit',money(m.exitCash)+' before first month’s expenses','cash',!m.missingCash.length,true)+
 check('Massachusetts living costs',m.move>m.exit?money(s.rent+(s.extra||0))+'/mo through '+date(m.move-1):'No months between exit and move','cost',!m.missingCash.includes('extra'),true)+
 check('Unemployment scenario',m.weeks+' weeks · '+money(m.benefits)+' net','benefits',false,true)+
 check('401(k) withdrawal',money(m.withdrawal.net)+' net in '+date(s.drawMonth),'fund',m.protectionReady)+
 check('End-of-plan holds',money(m.hold)+' for projects and debt','method',!uns,true)+'</section></div>'+
 '<section class="panel compare"><div class="heading"><h2>Will cash cover the planned costs?</h2>'+button('benefits','Benefit assumptions','slider','link')+'</div><div class="compareGrid">'+detail('Without unemployment',m.no)+detail('With unemployment',m.yes)+'</div><p>Extra cash covers the deepest monthly shortfall and leaves enough at the end for '+money(uns)+' in undated projects and '+money(m.last.debt)+' in unpaid debt. The reserve stays separate. Unpriced projects are excluded.</p></section>'+
 '<section class="panel ledger"><div class="heading"><h2>Month by month</h2><div class="horizon">'+button('extend',s.extend?'Transition only':'Extend through Social Security','calendar','link')+button('csv','Export CSV','download','outline')+'</div></div>'+
 table(['Month','Cash in','Benefits','MA costs','Debt paid','Projects','Net draw','No benefits','With benefits','401(k)'],seq,'flows')+
 '<div class="under">'+icon('info')+'<span>Starting cash '+precise(s.cash||0)+'. Cash in includes net savings while working, other income after exit, one-time cash and Social Security if the plan extends to '+date(s.ssDate)+'. Massachusetts living costs stop in the move month. Both balances include the net withdrawal. Benefits apply only in the second scenario. See the CSV for cents.</span></div></section>';
}
