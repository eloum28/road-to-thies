// All scenario fields are isolated from the actual plan and use its normal save path.
function investmentLink(){
  const p=projectInvestment(s,m);
  const detail=p.missing?'Add your living costs':p.unpriced?'Review project estimates':
    p.gap?precise(p.gap)+' extra cash needed':precise(p.low)+' cash cushion';
  return `<a class="invLink" href="#invest"><i>${icon('shield',23)}</i>
    <span><b>Investment plan</b><small>Keep ${money(p.v.principal)} invested for ${p.v.years} ${p.v.years===1?'year':'years'} · Zakat included</small></span>
    <strong>${detail}</strong>${icon('next')}</a>`;
}

function investmentView(){
  const v=investmentInputs(s,m);
  function field(key,title,unit='$',slider=false){
    const [min=0,max=1e9,step=.01]=investmentLimits[key]||[];
    const value=v[key]??'',isDate=key==='first';
    const attrs=isDate?'type="month" min="2000-01" max="2099-12"':
      `type="number" min="${min}" max="${max}" step="${step}" inputmode="${step===1?'numeric':'decimal'}"`;
    const range=slider?`<input type="range" aria-label="${title} slider" data-range="${key}" min="${min}" max="${max}" step="${step}" value="${value}">`:'';
    return `<div class="ivField${slider?' ivSlide':''}">
      <label for="iv-${key}">${title}</label>
      <div class="inputbox">${unit==='$'?'<span>$</span>':''}
      <input id="iv-${key}" name="${key}" ${attrs} value="${value}" required placeholder="Enter amount" aria-describedby="iv-error-${key}">
      ${unit&&unit!=='$'?'<span>'+unit+'</span>':''}</div>${range}
      <small id="iv-error-${key}" class="ivError" role="alert" hidden></small></div>`;
  }
  function group(id,title,contents,open=false){
    return `<details id="ivGroup-${id}" class="ivGroup" ${open?'open':''}>
      <summary>${title}<span id="ivSummary-${id}"></span>${icon('down',16)}</summary>
      <div class="ivInner">${contents}</div></details>`;
  }
  return `<section class="ivPage">
    <div class="ivHead"><div><a href="#overview">‹ Road to Thiès</a><h1>Investment plan</h1></div>
      <button type="button" class="outline" id="ivReset">${icon('reset',16)}Reset scenario</button></div>
    <div class="ivGrid">
      <div class="ivBanner" id="ivBanner" role="status" aria-live="polite" aria-atomic="true"></div>
      <form id="investmentForm" autocomplete="off" novalidate>
        <div class="ivCard ivControls">
          ${field('principal','Keep invested')}
          ${field('years','Investment period','yrs',true)}
          ${field('growth','Annual return','%',true)}
          <div class="ivFixed">${icon('lock',16)}Annual Zakat <strong>2.5% fixed</strong></div>
          <p>Paid from outside cash each year. All investment earnings stay invested.</p>
        </div>
        <div class="ivCard ivCosts">
          <h2>Test your budget</h2>
          <p>Edits here save with your scenario. Your Overview stays unchanged.</p>
          ${group('living','Living costs',`
            ${field('first','First Social Security payment','')}
            <div class="ivSwitch">
              <button type="button" data-method="total">Overview total</button>
              <button type="button" data-method="monthly">Monthly budget</button>
            </div>
            <div data-costs="total">
              ${field('bridge','Total needed before benefits')}
              <p id="ivMonths"></p>
              ${field('after','Monthly surplus after benefits')}
              <p>Include benefits and living costs here. Use a negative amount for a shortage.</p>
            </div>
            <div data-costs="monthly">
              ${field('budget','Monthly spending','CFA')}
              ${field('fx','CFA per US dollar','CFA')}
              ${field('support','Children’s support / month')}
              ${field('income','Other net income / month')}
              ${field('benefit','Social Security / month')}
              <p>This replaces the Overview total. Exclude rent and support from other income.</p>
              <div id="ivMonthly"></div>
            </div>`,v.method==='monthly'||v.bridge===null)}
          ${group('assets','Available money',`
            ${field('fund','401(k) balance at move')}
            ${field('tax','Tax allowance on spendable part','%')}
            ${field('cash','Cash available at move')}
            ${field('extra','Car sales & other net proceeds')}
            <p>Count each amount once. Exclude emergency savings and unconfirmed proceeds.</p>`)}
          ${group('costs','Debt & projects',`
            ${field('debt','Debt at departure')}
            ${field('projects','Projects to fund now')}
            ${field('reserve','Emergency reserve still needed')}
            <p>Set aside all three amounts at the start. Lower the project budget to try postponing work beyond this period.</p>`)}
          ${group('rent','Rental income',`
            ${field('rent','Net rent / month')}
            ${field('delay','Months until rent starts','months')}
            <p>Only add rent that isn’t already in your budget. Allow for vacancies and repairs.</p>`)}
        </div>
        <p class="ivSources">Starting figures follow your plan until you edit them here. Reset to use the latest plan figures again.</p>
      </form>
      <div class="ivReports">
        <div class="ivCard ivProjection" id="ivChart"></div>
        <div class="ivCard ivSheet">
          <h2>Outside the investment</h2>
          <div id="ivLedger"></div>
        </div>
        <details class="ivCard ivAnnual" open>
          <summary>Year by year ${icon('down',17)}</summary>
          <div id="ivTable"></div>
        </details>
        <details class="ivCard ivFoot">
          <summary>How this works ${icon('down',17)}</summary>
          <p>The plan starts in your move month. It uses your saved 401(k) and cash balances unless you enter estimates for that month. It excludes ongoing contributions, future earnings on cash, inflation, currency changes and unscheduled income.</p>
          <p>Tax is a flat planning allowance on the 401(k) amount above your investment. If your 401(k) is smaller, outside cash must fund the difference. Confirm withdrawal access and actual taxes separately.</p>
          <p>Each year the investment earns the selected return. The estimate for Zakat is 2.5% of that year’s closing value, even after a loss. This simplified annual estimate covers only this investment. Your own Zakat date and assessment may differ.</p>
          <p>Cash is checked at the start and every month. A gap is the extra money needed at the start to avoid any shortage. Later surpluses cannot fix an earlier shortfall. A negative cash balance shows an unfunded expense, never a withdrawal.</p>
          <p>Returns are hypothetical and your investment can lose value. The calculator does not make trades, lock funds or pay Zakat.</p>
        </details>
      </div>
    </div>
  </section>`;
}

function investmentChart(p){
  const data=[p.v.principal,...p.rows.map(row=>row.value)];
  const min=Math.min(...data), span=Math.max(...data)-min;
  const x=i=>4+592*i/p.v.years;
  const y=v=>span?106-96*(v-min)/span:58;
  const line=data.map((v,i)=>(i?'L':'M')+x(i)+' '+y(v)).join(' ');
  const ink=p.gain<0?'#ac5030':'#087968';
  return `<div class="ivChartHead">
    <div>Projected investment · ${date(p.end)}<strong>${money(p.value)}</strong>
      <small style="color:${ink}">${p.gain>0?'+':''}${money(p.gain)} ${p.gain<0?'loss':'growth'}</small></div>
    <div>Total Zakat<strong>${money(p.zakat)}</strong><small>${precise(p.rows[0].zakat)} in year 1</small></div>
  </div>
  <svg class="ivTrend" viewBox="0 0 600 124" preserveAspectRatio="none" role="img" aria-label="Projected investment from ${money(data[0])} to ${money(p.value)}">
    <defs><linearGradient id="ivTint" x2="0" y2="1"><stop stop-color="${ink}" stop-opacity=".18"/><stop offset="1" stop-color="${ink}" stop-opacity=".01"/></linearGradient></defs>
    <path d="M4 10H596M4 58H596M4 106H596" stroke="#dde5e6" stroke-dasharray="4 5"/>
    <path d="${line} V124H4Z" fill="url(#ivTint)"/>
    <path d="${line}" stroke="${ink}" fill="none" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
    ${data.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="white" stroke="${ink}" stroke-width="2"><title>${i?'Year '+i:'Start'} · ${precise(v)}</title></circle>`).join('')}
  </svg><div class="ivAxis"><span>${date(p.start)} · ${money(data[0])}</span><span>${date(p.end)}</span></div>`;
}

function investmentReport(p){
  const {v}=p, incomplete=p.missing||p.unpriced>0, startGap=Math.max(0,-p.opening);
  const title=incomplete?'Complete your estimate':p.gap?'Extra cash needed':'Cash cushion';
  const figure=incomplete?'Review inputs':precise(Math.abs(p.low));
  let guidance;
  if(p.missing)guidance='Enter your living costs to check whether your investment can stay untouched.';
  else if(p.unpriced)guidance='Some projects have no price. Enter their costs or set a project budget here.';
  else if(startGap)guidance=p.requiredMonthly?'Or cover '+precise(startGap)+' up front and add '+money(p.requiredMonthly)+'/month from the start.':'Cover this amount before the move to leave the investment untouched.';
  else if(p.gap)guidance='First shortfall in '+date(p.shortAt)+'. Alternatively, add '+money(p.requiredMonthly)+'/month from the start.';
  else guidance='No withdrawals needed for the costs entered. Cash is lowest in '+date(p.lowAt)+'.';
  const banner=$('#ivBanner');
  banner.dataset.tone=incomplete?'missing':p.gap?'gap':'funded';
  banner.innerHTML=`<div><span>${title}</span><strong>${figure}</strong></div>
    <div><b>${date(p.start)} – ${date(p.end)} · ${v.years} ${v.years===1?'year':'years'}</b><p>${guidance}</p></div>
    <div class="ivMini"><span>Invested at end</span><strong>${money(p.value)}</strong><span>Zakat ${money(p.zakat)}</span></div>`;
  $('#ivChart').innerHTML=investmentChart(p);
  const amount=(name,n,cls='')=>kv(name,precise(n),cls+(cls&&n<0?' ivDeficit':''));
  $('#ivLedger').innerHTML=
    amount('401(k) above your target',p.gross)+
    amount('Tax allowance ('+v.tax+'%)',-p.allowance)+
    amount('Cash & other proceeds',cents(v.cash+v.extra))+
    (p.topup?amount('Cash needed to reach target',-p.topup):'')+
    amount('Debt, projects & reserve',-cents(v.debt+v.projects+v.reserve))+
    amount('Cash at the start',p.opening,'ivTotal')+
    (p.missing?kv('Living costs','To enter'):amount('Income less living costs',p.net))+
    amount('Additional net rent',p.rent)+amount('Zakat from cash',-p.zakat)+
    (incomplete?kv('Cash at the end','Incomplete','ivTotal'):amount('Cash at the end',p.cash,'ivTotal'))+
    '<p>Cash needs are checked every month, including before income starts. The investment always stays separate.</p>';
  $('#ivTable').innerHTML=table(['Year end','Investment','Zakat','Cash left'],p.rows.map(r=>
    `<tr><td>${date(r.at)}</td><td>${precise(r.value)}</td><td>${precise(r.zakat)}</td><td class="${!incomplete&&r.cash<0?'ivNegative':''}">${incomplete?'—':precise(r.cash)}</td></tr>`));
  $('#ivSummary-assets').textContent=money(p.available);
  $('#ivSummary-costs').textContent=money(cents(v.debt+v.projects+v.reserve));
  $('#ivSummary-rent').textContent=money(v.rent)+'/mo';
  $('#ivSummary-living').textContent=p.missing?'Enter amount':v.method==='total'?money(v.bridge??0):money(v.budget/v.fx)+'/mo';
  $('#ivMonths').textContent=p.before?'Spread across '+p.before+' months. '+(p.before>v.years*12?'Only the first '+v.years*12+' count. ':'')+'Use the amount left after support.':'Benefits start by the move month. The total above is unused.';
  const net=v.support+v.income-(v.budget??0)/v.fx;
  $('#ivMonthly').innerHTML=v.budget===null?'':(p.before?kv('Before benefits / mo',precise(cents(net))):'')+
    (p.before<v.years*12?kv('With benefits / mo',precise(cents(net+v.benefit))):'')+
    '<small>Before rent and Zakat</small>';
}

function bindInvestment(){
  const form=$('#investmentForm');
  const show=()=>{
    const p=projectInvestment(s,m);
    for(const b of form.querySelectorAll('[data-method]'))b.setAttribute('aria-pressed',String(b.dataset.method===p.v.method));
    for(const box of form.querySelectorAll('[data-costs]')){
      box.hidden=box.dataset.costs!==p.v.method;
      for(const el of box.querySelectorAll('input'))el.disabled=box.hidden;
    }
    investmentReport(p);
  };
  const save=(patch)=>{
    const investment=validateInvestment({...s.investment,...patch});
    s={...s,investment};
    persist();
    updateStorageLabel();
    show();
  };
  $('#ivReset').onclick=()=>{
    if(!window.confirm('Reset this scenario to the latest plan figures and default investment settings? Your Overview will stay unchanged.'))return;
    s={...s,investment:{}};
    persist();render();toast('Scenario reset');
  };
  form.onsubmit=e=>e.preventDefault();
  for(const b of form.querySelectorAll('[data-method]'))b.onclick=()=>save({method:b.dataset.method});
  form.oninput=e=>{
    const el=e.target, key=el.dataset.range||el.name;
    if(!key)return;
    const input=form.elements.namedItem(key);
    if(el.dataset.range)input.value=el.value;
    const error=input.closest('.ivField').querySelector('.ivError');
    const valid=input.validity.valid;
    input.setAttribute('aria-invalid',String(!valid));
    error.hidden=valid;
    if(!valid){
      error.textContent='Using the last saved value. '+input.validationMessage;
      return;
    }
    const slider=form.querySelector('[data-range="'+key+'"]');
    if(slider)slider.value=input.value;
    save({[key]:input.type==='month'?input.value:input.valueAsNumber});
  };
  show();
}
