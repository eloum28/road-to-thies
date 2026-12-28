function investmentTerm(years){
  return years===1?'1 year':years+' years';
}

function investmentLink(){
  const p=projectInvestment(s.investment);
  return `<a class="invLink" href="#invest"><i>${icon('shield',23)}</i>
    <span><b>Investment plan</b><small>${money(p.principal)} invested for ${investmentTerm(p.years)} at ${p.growth}% per year${p.deductZakat?' · Zakat deducted annually':''}</small></span>
    <strong>Projected balance · ${money(p.value)}</strong>${icon('next')}</a>`;
}

function investmentAmount(value){
  return value.toLocaleString('en-US',{maximumFractionDigits:2});
}

function investmentView(){
  const p=projectInvestment(s.investment);
  function field(key,title,unit){
    const [min,max,step=.01]=investmentLimits[key];
    const amount=key==='principal';
    const attrs=amount?'type="text" maxlength="20"':
      `type="number" min="${min}" max="${max}" step="${step}"`;
    const range=amount?'':`<input type="range" aria-label="${title} slider" data-range="${key}" min="${min}" max="${max}" step="${step}" value="${p[key]}">`;
    return `<div class="ivField${amount?'':' ivSlide'}">
      <label for="iv-${key}">${title}</label>
      <div class="inputbox">${amount?'<span>$</span>':''}
        <input id="iv-${key}" name="${key}" ${attrs} inputmode="${step===1?'numeric':'decimal'}"
          value="${amount?investmentAmount(p[key]):p[key]}" required aria-describedby="iv-error-${key}">
        ${amount?'':'<span>'+unit+'</span>'}
      </div>${range}
      <small id="iv-error-${key}" class="ivError" role="alert" hidden></small></div>`;
  }
  return `<section class="ivPage">
    <div class="ivHead"><div><a href="#overview">‹ Road to Thiès</a><h1>Investment plan</h1></div>
      <button type="button" class="outline" id="ivReset">${icon('reset',16)}Reset</button>
    </div>
    <div class="ivGrid">
      <form id="investmentForm" class="ivCard ivControls" autocomplete="off" novalidate>
        ${field('principal','Starting amount')}
        ${field('years','Investment period','yrs')}
        ${field('growth','Annual return','%')}
        <div class="ivFixed">${icon('lock',16)}Annual Zakat <strong>2.5% fixed</strong></div>
        <label class="ivZakat" for="iv-deductZakat">Deduct from investment
          <input id="iv-deductZakat" type="checkbox" role="switch" aria-label="Deduct Zakat from investment" aria-describedby="ivZakatNote" ${p.deductZakat?'checked':''}>
        </label>
        <p id="ivZakatNote"></p>
      </form>
      <div class="ivCard ivProjection">
        <div id="ivResults" aria-live="polite" aria-atomic="true"></div>
        <div id="ivChart"></div>
      </div>
    </div>
    <details class="ivCard ivAnnual">
      <summary>Year by year ${icon('down',17)}</summary>
      <div id="ivTable"></div>
      <p>Zakat is estimated at 2.5% of the balance after each year’s return, before payment. Actual returns can vary.</p>
    </details>
  </section>`;
}

function investmentChart(p){
  const data=[p.principal,...p.rows.map(row=>row.value)];
  const min=Math.min(...data),span=Math.max(...data)-min;
  const x=i=>4+592*i/p.years;
  const y=v=>span?106-96*(v-min)/span:58;
  const line=data.map((v,i)=>(i?'L':'M')+x(i)+' '+y(v)).join(' ');
  const ink=p.gain<0?'#ac5030':'#087968';
  return `<svg class="ivTrend" viewBox="0 0 600 124" preserveAspectRatio="none" role="img" aria-label="Projected investment from ${precise(p.principal)} to ${precise(p.value)}">
    <defs><linearGradient id="ivTint" x2="0" y2="1"><stop stop-color="${ink}" stop-opacity=".18"/><stop offset="1" stop-color="${ink}" stop-opacity=".01"/></linearGradient></defs>
    <path d="M4 10H596M4 58H596M4 106H596" stroke="#dde5e6" stroke-dasharray="4 5"/>
    <path d="${line} V124H4Z" fill="url(#ivTint)"/>
    <path d="${line}" stroke="${ink}" fill="none" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
    ${data.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="white" stroke="${ink}" stroke-width="2"><title>${i?'Year '+i:'Start'} · ${precise(v)}</title></circle>`).join('')}
  </svg><div class="ivAxis"><span>Start · ${money(p.principal)}</span><span>Year ${p.years} · ${money(p.value)}</span></div>`;
}

function investmentReport(){
  const p=projectInvestment(s.investment);
  $('#ivZakatNote').textContent=p.deductZakat
    ?'Each year’s Zakat reduces the balance that earns next year’s return.'
    :'Zakat is paid separately. All gains stay invested.';
  $('#ivResults').innerHTML=`<div class="ivBalance">Projected balance after ${investmentTerm(p.years)}
      <strong>${precise(p.value)}</strong></div>
    <div class="ivFigures">
      <div>${p.deductZakat?'Net change':p.gain<0?'Total loss':'Total growth'}<strong class="${p.gain<0?'ivLoss':'ivGain'}">${p.gain>0?'+':''}${precise(p.gain)}</strong></div>
      <div>${p.deductZakat?'Zakat deducted':'Total Zakat'}<strong>${precise(p.zakat)}</strong></div>
    </div>`;
  $('#ivChart').innerHTML=investmentChart(p);
  $('#ivTable').innerHTML=table(['Year',p.deductZakat?'Net change':'Change','Balance','Zakat'],p.rows.map(r=>
    `<tr><td>${r.year}</td><td>${precise(r.gain)}</td><td>${precise(r.value)}</td><td>${precise(r.zakat)}</td></tr>`));
}

function bindInvestment(){
  const form=$('#investmentForm');
  const amount=form.elements.namedItem('principal');
  function save(values){
    s={...s,investment:validateInvestment(values)};
    persist();
    updateStorageLabel();
    investmentReport();
  }
  $('#ivReset').onclick=()=>{
    const {principal,years,growth,deductZakat,...legacy}=s.investment||{};
    save(legacy);
    render();
  };
  form.onsubmit=e=>e.preventDefault();
  amount.onfocus=()=>{amount.value=amount.value.replaceAll(',','');amount.select()};
  amount.onblur=()=>{
    if(amount.validity.valid)amount.value=investmentAmount(projectInvestment(s.investment).principal);
  };
  form.oninput=e=>{
    const el=e.target, key=el.dataset.range||el.name;
    if(el.id==='iv-deductZakat'){
      save({...s.investment,deductZakat:el.checked});
      return;
    }
    const input=form.elements.namedItem(key);
    if(el.dataset.range)input.value=el.value;
    const error=$('#iv-error-'+key);
    let value=input.valueAsNumber;
    if(input===amount){
      const text=input.value.trim().replace(/^\$\s*/,'');
      value=Number(text.replaceAll(',',''));
      const valid=/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?$/.test(text)&&value>=1&&value<=1e9;
      input.setCustomValidity(valid?'':'Enter $1 to $1,000,000,000 with up to two decimal places.');
    }
    const valid=input.validity.valid;
    input.setAttribute('aria-invalid',String(!valid));
    error.hidden=valid;
    if(!valid){
      error.textContent='Using the last saved value. '+input.validationMessage;
      return;
    }
    const slider=form.querySelector('[data-range="'+key+'"]');
    if(slider)slider.value=input.value;
    save({...s.investment,[key]:value});
  };
  investmentReport();
}
