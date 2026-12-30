// Keep the draft and its attachments isolated until Save succeeds.
async function calendarAttachment(file){
 const name=file.name.slice(0,180)||'Attachment';
 if(/^image\/(jpeg|png|webp|gif|bmp|avif)$/i.test(file.type)){
  if(file.size>30000000)throw Error('Choose a picture under 30 MB.');
  const picture=await createImageBitmap(file);
  try{
   const canvas=document.createElement('canvas');
   for(const maxEdge of [1600,1100,800]){
    const scale=Math.min(1,maxEdge/Math.max(picture.width,picture.height));
    canvas.width=Math.max(1,Math.round(picture.width*scale));
    canvas.height=Math.max(1,Math.round(picture.height*scale));
    canvas.getContext('2d').drawImage(picture,0,0,canvas.width,canvas.height);
    const data=canvas.toDataURL('image/webp',.86);
    if(data.length<=1500000)return {name:name.replace(/\.[^.]*$/,'').slice(0,174)+(data.startsWith('data:image/webp')?'.webp':'.png'),data};
   }
   throw Error('This picture is too large to attach.');
  }finally{picture.close()}
 }
 if(!file.size||file.size>1000000)throw Error('Choose a nonempty document up to 1 MB.');
 const data=await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(Error('Could not read the file.'));
  reader.readAsDataURL(file.slice(0,file.size,'application/octet-stream'));
 });
 return {name,data};
}
function closeCalendarEditor(){
 const dialog=$('#calDialog');
 if(!dialog?.open)return;
 endDictation(true);
 dialog.close();
 dialog.replaceChildren();
 dialog.oncancel=null;
}
function openCalendarEditor({event=null,duplicate=false,date,topic='',title='',note='',area='',after=''}={}){
 closeCalendarEditor();
 endDictation(true);
 const dialog=$('#calDialog'),list=calendarEntries();
 const draft=event||{id:globalThis.crypto?.randomUUID?.()||rdNewId(),title,date,time:'',topic,area,note,follow:'',after,done:false,files:[]};
 const files=draft.files.slice();
 const mic=(id,label)=>`<button type="button" data-dictate="${id}" title="Dictate ${label}" aria-label="Dictate ${label}" aria-pressed="false">${icon('mic',18)}</button>`;
 const dayAttrs=`type="date" min="${CAL_START}" max="${CAL_END}"`;
 dialog.innerHTML=`
 <form id="calForm" autocomplete="off">
  <div class="ce-heading"><h2 id="calEditorTitle">${duplicate?'Duplicate event':event?'Edit event':'Add event'}</h2>
   <button type="button" data-dismiss aria-label="Close">${icon('close',21)}</button></div>
  <div class="ce-body">
   <div class="ce-voice"><label for="calTitle">Event name</label>
    <select id="calLanguage" aria-label="Dictation language">${dictationOptions()}</select>
    ${mic('calTitle','event name')}</div>
   <input type="text" id="calTitle" name="title" maxlength="160" placeholder="What needs doing?" required autofocus>
   <div id="calVoiceStatus" role="status"></div>
   <div class="ce-pair">
    <label>Date<input ${dayAttrs} name="date" required></label>
    <label>Time <small>Optional</small><input type="time" name="time"></label>
   </div>
   <div class="ce-pair">
    <label>Notebook topic<select name="topic"><option value="">No linked topic</option></select></label>
    <label>Timeline area<input type="text" name="area" maxlength="80" list="calAreas" placeholder="General"></label>
    <datalist id="calAreas"></datalist>
   </div>
   <div class="ce-voice"><label for="calNote">Notes</label>${mic('calNote','notes')}</div>
   <textarea name="note" id="calNote" maxlength="20000" rows="3" placeholder="Write a note, paste a link or add a photo…"></textarea>
   <input id="calUpload" type="file" multiple hidden>
   <button id="calAttach" type="button">${icon('plus',17)}Attach photos or files</button>
   <div id="calFileList"></div>
   ${draft.waiting?'<label><input type="checkbox" name="hold" checked> Keep waiting until I reopen this task</label>':''}
   <details ${draft.follow||draft.after?'open':''}>
    <summary>Follow-up &amp; prerequisites</summary>
    <div class="ce-pair">
     <label>Follow up on<input ${dayAttrs} name="follow"></label>
     <label>Wait for<select name="after"><option value="">No prerequisite</option></select></label>
    </div>
    <p>Follow-ups appear in the calendar until you mark the event done.</p>
   </details>
  </div>
  <div class="ce-foot">
   <p role="alert" id="calEditorError"></p>
   <button type="button" data-dismiss>Cancel</button>
   <button type="submit">${event&&!duplicate?'Save changes':'Save event'}</button>
  </div>
 </form>`;
 const form=$('#calForm'),fields=form.elements,alert=$('#calEditorError'),picker=$('#calUpload');
 const fileList=$('#calFileList'),attach=$('#calAttach'),submit=form.querySelector('button[type=submit]');
 for(const t of notebook.topics)fields.topic.add(new Option(t.title,t.id));
 for(const name of new Set(list.map(item=>item.area).filter(Boolean)))$('#calAreas').append(new Option(name,name));
 for(const item of list.filter(item=>item.id!==draft.id).sort((a,b)=>a.date.localeCompare(b.date))){
  fields.after.add(new Option(item.title+' · '+item.date,item.id));
 }
 for(const key of ['title','date','time','topic','area','note','follow','after'])fields[key].value=draft[key]||'';
 fields.topic.onchange=()=>{fields.area.placeholder=fields.topic.value?fields.topic.selectedOptions[0].text:'General'};
 fields.topic.onchange();
 const lang=$('#calLanguage');
 lang.onchange=()=>setDictationLanguage(lang.value);
 for(const btn of form.querySelectorAll('[data-dictate]'))btn.onclick=()=>toggleDictation($('#'+btn.dataset.dictate));
 for(const btn of form.querySelectorAll('[data-dismiss]'))btn.onclick=closeCalendarEditor;
 dialog.oncancel=e=>{e.preventDefault();closeCalendarEditor()};
 function showFiles(){
  fileList.replaceChildren();
  files.forEach(({name,data},i)=>{
   const row=document.createElement('div'),label=document.createElement('span'),remove=document.createElement('button');
   if(data.startsWith('data:image/')){
    const image=new Image();image.src=data;image.alt='';row.append(image);
   }
   label.textContent=name;
   remove.type='button';remove.innerHTML=icon('close',18);remove.setAttribute('aria-label','Detach '+name);
   remove.onclick=()=>{files.splice(i,1);showFiles();alert.textContent=''};
   row.append(label,remove);fileList.append(row);
  });
 }
 let reading=false;
 async function addFiles(batch){
  if(reading||!batch.length)return;
  if(files.length+batch.length>5){alert.textContent='Attach up to five files per event.';return}
  reading=attach.disabled=submit.disabled=true;
  alert.textContent='Preparing files…';
  try{
   const additions=[];
   for(const file of batch){
    additions.push(await calendarAttachment(file));
    if(!form.isConnected)return;
   }
   files.push(...additions);showFiles();alert.textContent='';
  }catch(error){alert.textContent=error.message}
  finally{reading=attach.disabled=submit.disabled=false}
 }
 attach.onclick=()=>picker.click();
 picker.onchange=()=>{addFiles(Array.from(picker.files));picker.value=''};
 form.onpaste=e=>{
  if(!e.clipboardData?.files.length)return;
  e.preventDefault();addFiles(Array.from(e.clipboardData.files));
 };
 form.onsubmit=e=>{
  e.preventDefault();
  if(reading)return;
  if(dictationSession){endDictation();alert.textContent='Wait for dictation to finish, then save.';return}
  const item={...draft,files};
  for(const key of ['title','date','time','topic','area','note','follow','after'])item[key]=fields[key].value;
  if(draft.waiting)item.waiting=fields.hold.checked&&!item.after;
  item.title=item.title.trim();item.area=item.area.trim();
  if(!item.title){alert.textContent='Enter an event name.';fields.title.focus();return}
  try{
   if(saveCalendarEvent(item))closeCalendarEditor();
  }catch(error){alert.textContent=error.message}
 };
 showFiles();
 dialog.showModal();
 fields.title.focus();
 dialog.scrollTop=0;
}

