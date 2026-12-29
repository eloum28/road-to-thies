let chartType='cash',view='overview';
function chartBox(){
 return '<section class="panel chartPanel"><div class="heading"><h2 id="chartTitle">Cash forecast</h2><div class="segments">'+button('chart:cash','Cash','','')+button('chart:k','401(k)','','')+'</div></div><div id="legend"></div><div class="plot" tabindex="0" role="group" aria-label="Monthly projection. Use the left and right keys to inspect balances."><div id="graph"></div><div id="tip" hidden role="status"></div></div><div id="chartNote"></div></section>';
}
function drawChart(){
 const graph=$('#graph');if(!graph||!graph.clientWidth)return;
 const isK=chartType==='k',rows=m.rows,w=graph.clientWidth,h=graph.clientHeight,n=rows.length-1;
 const colors=['#2859b8','#7b8798','#a66324'];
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
 let svg='<svg width="100%" height="100%" aria-hidden="true" viewBox="0 0 '+w+' '+h+'">';
 const line=(x,y,x2,y2,color,dash='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="'+color+'" stroke-dasharray="'+dash+'"/>';
 const label=(x,y,text,align='middle',fill='#62748a')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+align+'" fill="'+fill+'" font-size="12">'+text+'</text>';
 for(let i=0;i<=Math.round((top-bottom)/step);i++){
   let v=bottom+i*step;svg+=line(left,Y(v),X(n),Y(v),Math.abs(v)<.01?'#aab5c2':'#e6e9ed','')+label(left-10,Y(v)+4,tickText(v),'end');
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
 for(let j=series.length-1;j>=0;j--){
   const key=series[j][0];
   svg+='<path d="'+path(key)+'" stroke="'+colors[j]+'" stroke-width="'+(j?2:2.8)+'" stroke-dasharray="'+(j?'6 5':'')+'" stroke-linecap="square" stroke-linejoin="miter" fill="none"/>';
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
 $('#chartNote').innerHTML='<span>'+icon('info',16)+note+'</span>'+button(isK?'fund':'cash','Edit inputs','','link');
}
function overview(){return hero()+planMetrics()+investmentLink()}
function sectionHead(title,description,act,label,ic='plus'){
 return '<div class="sectionHead"><div><h1>'+title+'</h1><p>'+description+'</p></div>'+button(act,label,ic,'primary')+'</div>';
}
function totals(items){return '<div class="panel totals">'+items.map(([a,b,c])=>'<div>'+caption(a)+'<strong>'+b+'</strong><small>'+c+'</small></div>').join('')+'</div>'}
function tableWithBodies(head,bodies,cls){
 return '<div class="tablewrap '+cls+'" tabindex="0"><table><thead><tr>'+head.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead>'+bodies+'</table></div>';
}
function table(head,rows,cls=''){
 return tableWithBodies(head,'<tbody>'+rows.join('')+'</tbody>',cls);
}
function projectCfaText(usd){
 if(!Number.isFinite(usd)||usd<0||!Number.isSafeInteger(Math.round(usd*100)))return '';
 // Both inputs have at most two decimals. Round once, to the nearest whole franc.
 const product=BigInt(Math.round(usd*100))*BigInt(Math.round(s.rate*100));
 return ((product+5000n)/10000n).toLocaleString('en-US')+' CFA';
}
function projectCfa(usd){
 return usd==null?'':'<span class="projectCfa">'+projectCfaText(usd)+'</span>';
}
function projectUsd(usd){
 return '<span class="projectUsd">'+precise(usd)+'</span>';
}
function projectAmounts(usd){
 return projectCfa(usd)+projectUsd(usd);
}
function projectsView(){
 const paid=sum(s.projects,p=>p.paid),priced=sum(s.projects,p=>p.cost);
 const columns=['Project','Status','Payment month','Cost','Paid','Remaining','Actions'];
 const full=[],partial=[],unpaid=[];
 // Group the rendered rows only. Editing and search use the original plan indices.
 s.projects.forEach((p,i)=>{
  const left=remaining(p),settled=p.cost!==null&&left===0;
  const rows=settled?full:p.paid>0?partial:unpaid;
  const status=settled?badge(icon('done',14)+'Paid','ok'):p.paid>0?badge('Partially paid','blue'):p.cost===null?badge('Unpriced','amber'):badge('Planned');
  const name=escapeHTML(p.name),act='project:'+i;
  const label=(text,value='')=>'aria-label="'+text+' '+name+value+'" aria-haspopup="dialog"';
  const field=(key,title,value)=>{
   const amount=key!=='due'&&p[key]!=null;
   const edit='Edit '+title.toLowerCase(),unit=key==='due'?'':' in USD';
   const spoken=amount?projectCfaText(p[key])+', '+value:value;
   return '<td><span class="projectLabel" aria-hidden="true">'+title+'</span>'+
    button(act+':'+key,amount?projectAmounts(p[key]):value,'','projectValue',
     label(edit+' for',', '+spoken+(unit?', edit'+unit:''))+' title="'+edit+unit+'"')+'</td>';
  };
  rows.push('<tr><td>'+button(act,name,'','rowname')+(p.done?'<small>Completed '+date(p.done)+'</small>':'')+'</td><td>'+status+'</td>'+
   field('due','Payment month',(p.from?date(p.from,'tiny')+' – ':'')+dated(p))+
   field('cost','Cost',p.cost===null?'Set cost':precise(p.cost))+field('paid','Paid',precise(p.paid))+
   '<td><span class="projectLabel" aria-hidden="true">Remaining</span>'+(p.cost===null?'<b>—</b>':projectAmounts(left))+'</td>'+
   '<td><div class="projectActions">'+button(act,'Edit','edit','outline',label('Edit'))+
   button('delete-project:'+p.roadId,'Delete','bin','outline projectDelete',label('Delete'))+'</div></td></tr>');
 });
 const group=(title,rows,cls='')=>rows.length?
  '<tbody class="'+cls+'"><tr class="projectGroup"><th scope="rowgroup" colspan="'+columns.length+'">'+title+
  ' <span>'+rows.length+'</span></th></tr>'+rows.join('')+'</tbody>':'';
 const groups=group('Paid &amp; partially paid',full.concat(partial),'projectPayments')+group('No payments yet',unpaid);
 const summary=(title,usd,hint)=>[title,projectCfa(usd),projectUsd(usd)+hint];
 return sectionHead('Projects','Track costs, payments and dates for the move to Thiès.','project:new','Add project')+
 totals([summary('Known costs',priced,m.missing?m.missing+' awaiting estimates':'All costs entered'),
  summary('Already paid',paid,'Before the forecast starts'),summary('Remaining',m.projectSum,'Balance on priced projects'),
  summary('Scheduled',m.scheduled,'Through '+date(m.end))])+
 '<section class="panel ledger"><div class="heading"><h2>Project list</h2>'+
 button('project-rate','1 USD = '+s.rate+' CFA <span>'+icon('edit',15)+' Edit rate</span>','','outline projectRate','aria-haspopup="dialog"')+'</div>'+
 (groups?tableWithBodies(columns,groups,'projects'):'<p class="empty">Add a project to include it in your plan.</p>')+
 (groups?'<div class="under">'+icon('info')+'<span>Select a project name, payment month, cost or payment to edit it. Enter amounts in USD. '+(m.unscheduled?'<b>'+projectCfaText(m.unscheduled)+'</b> ('+precise(m.unscheduled)+') is unscheduled. The plan sets this aside at the end of the forecast.':'')+'</span></div>':'')+'</section>';
}
function debtComparison(d){
 const original=d.originalBalance??d.balance;
 const paid=d.paidDown??0;
 const difference=Math.max(0,cents(original-d.balance));
 return {original,paid,difference,left:Math.max(0,cents(difference-paid))};
}
function debtsView(){
 const rows=s.debts.map(debtComparison);
 const total=key=>sum(rows,r=>r[key]);
 const items=s.debts.map((d,i)=>{
  const r=rows[i];
  return '<tr><td>'+button('debt:'+i,escapeHTML(d.name),'','rowname')+'</td><td>'+precise(r.original)+'</td><td>'+precise(d.balance)+'</td><td>'+precise(r.difference)+'</td><td>'+precise(r.paid)+'</td><td><b>'+precise(r.left)+'</b></td><td>'+iconButton('debt:'+i,'Edit '+d.name,'edit')+'</td></tr>';
 });
 return sectionHead('Debt','Balance targets for the move to Thiès in '+date(s.move,'long')+'.','debt:new','Add debt')+
 totals([['Original debt',precise(total('original')),rows.length+' accounts'],['Departure target',precise(m.debts),'Used in Overview'],['Total reduction',precise(total('difference')),'Original less target per account'],['Still to pay',precise(total('left')),precise(total('paid'))+' paid down']])+
 '<section class="panel ledger"><div class="heading"><h2>Accounts</h2></div>'+
 (items.length?table(['Account','Original','Target','Difference','Paid down','Still to pay',''],items,'debts'):'<p class="empty">No outstanding accounts.</p>')+
 '<div class="under">'+icon('info')+'<span>Choose an account to update how much its balance has fallen. Interest, fees and new charges may increase the payments needed.</span></div></section>';
}
