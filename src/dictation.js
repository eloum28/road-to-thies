// Auto uses local bilingual recognition. Manual languages use browser dictation.
// Notebook dictation autosaves. Calendar dictation edits only the draft field.
const voicePreference='TM.thies.voice.language';
const autoDictationAvailable=typeof bilingualSearch!=='undefined'&&bilingualSearch.supported();
let autoDictation=autoDictationAvailable,dictationDownloadApproved=false;
const voiceConsent='TM.thies.voice.consent';
const voiceLanguages=['en-US','fr-FR'];
let dictationSession=null,dictationConsented=false,dictationLanguage='en-US';
try{
 const pref=localStorage.getItem(voicePreference);
 if(voiceLanguages.includes(pref))dictationLanguage=pref;
 else if((navigator.language||'').startsWith('fr'))dictationLanguage='fr-FR';
 autoDictation=autoDictationAvailable&&localStorage.getItem('TM.thies.voice.mode')!=='manual';
 dictationDownloadApproved=localStorage.getItem('workspace.autoConsent')==='yes';
 dictationConsented=localStorage.getItem(voiceConsent)==='yes';
}catch{}
function dictationOptions(){
 const choices=[['en-US','English'],['fr-FR','Français']];
 if(autoDictationAvailable)choices.unshift(['auto','Auto · EN / FR']);
 const mode=autoDictation?'auto':dictationLanguage;
 return choices.map(([key,label])=>`<option value="${key}" ${mode===key?'selected':''}>${label}</option>`).join('');
}
function dictationToolbar(){
 return '<div class="dictationBar">'+
 button('note-dictate','Dictate','mic','dictateButton','id="noteDictate" aria-pressed="false" title="Dictate a note using your microphone"')+
 '<select id="dictationLanguage" aria-label="Dictation language">'+dictationOptions()+'</select>'+
 '<span id="dictationStatus" role="status" aria-live="polite"></span></div>';
}
function setDictationLanguage(lang){
 if(dictationSession||!(voiceLanguages.includes(lang)||(autoDictationAvailable&&lang==='auto')))return;
 autoDictation=lang==='auto';
 if(!autoDictation)dictationLanguage=lang;
 try{
  localStorage.setItem('TM.thies.voice.mode',autoDictation?'auto':'manual');
  localStorage.setItem(voicePreference,dictationLanguage);
 }catch{}
 for(const selector of ['#calLanguage','#dictationLanguage']){
  const picker=$(selector);if(picker)picker.value=lang;
 }
 voiceControls();
}
function voiceControls(message='',state='idle'){
 const editor=$('#calDialog')?.open;
 const lang=$(editor?'#calLanguage':'#dictationLanguage'),status=$(editor?'#calVoiceStatus':'#dictationStatus');
 const btn=editor?null:$('#noteDictate');
 if(editor)for(const mic of document.querySelectorAll('#calDialog [data-dictate]')){
  const active=dictationSession?.target?.id===mic.dataset.dictate;
  mic.setAttribute('aria-pressed',String(active));
  mic.innerHTML=icon(active?'stop':'mic',18);
  const label=active?'Stop dictation':mic.dataset.dictate==='calTitle'?'Dictate event name':'Dictate notes';
  mic.title=label;mic.setAttribute('aria-label',label);
  mic.disabled=state==='stopping'||(!active&&!!dictationSession);
 }
 if(btn){
  const active=state==='listening'||state==='starting';
  btn.innerHTML=icon(active||state==='stopping'?'stop':'mic',17)+(state==='stopping'?'Stopping…':active?'Stop':'Dictate');
  btn.setAttribute('aria-pressed',String(active));
  btn.disabled=state==='stopping';
 }
 if(lang)lang.disabled=state!=='idle';
 if(status){status.textContent=message;status.dataset.state=state;}
}
function endDictation(abort=false){
 const session=dictationSession;if(!session)return;
 if(session.restart){clearTimeout(session.restart);dictationSession=null;voiceControls(abort?"":"Dictation stopped.");return}
 if(abort){
  dictationSession=null;
  try{session.rec.abort()}catch{}
  voiceControls();
 }else if(!session.stopping){
  session.stopping=true;voiceControls('Finishing dictation…','stopping');
  try{
   if(session.rec.stop()===false&&session.auto){endDictation(true);voiceControls('Dictation canceled.')}
  }catch{endDictation(true);voiceControls('Dictation stopped.')}
 }
}
// Read at delivery time so typing and rich-text edits made while a phrase
// was processing survive. Quill's value setter appends via its own save path.
function appendDictation(session,text){
 const {target}=session;
 const field=target||$('#personalNote');
 if(session!==dictationSession||!field||field.isConnected===false||noteCurrent(notebook)?.id!==session.topicId)return;
 const phrase=(text||'').trim();if(!phrase)return;
 const previous=field.value,limit=target?.maxLength??20000;
 const separator=!previous||/\s$/.test(previous)||/^[,.!?;:]/.test(phrase)?'':session.first&&target?.type!=='text'?'\n\n':' ';
 const next=noteText(previous+separator+phrase).slice(0,limit);
 session.first=false;
 if(next!==previous){
  field.value=next;
  if(!target&&!field.isContentEditable)saveNotebookText(next);
  field.scrollTop=field.scrollHeight;
 }
 if(next.length>=limit){
  endDictation(true);voiceControls(target?'This field is full.':'This note is full. Add another topic to continue.');
 }
}
function startAutoDictation(target,field){
 if(!dictationDownloadApproved){
  try{dictationDownloadApproved=localStorage.getItem('workspace.autoConsent')==='yes'}catch{}
  if(!dictationDownloadApproved){
   if(!window.confirm('Enable English and French dictation on this device? The shared voice files are about 66 MB. Audio stays on the device. Dictated text follows your normal note and calendar sync settings.')){
    setDictationLanguage(dictationLanguage);voiceControls('Manual mode. Select Auto to try again.');return;
   }
   dictationDownloadApproved=true;
   try{localStorage.setItem('workspace.autoConsent','yes')}catch{}
  }
 }
 const session={target,topicId:noteCurrent(notebook)?.id,first:true,stopping:false,auto:true};
 dictationSession=session;
 const current=()=>dictationSession===session&&!document.hidden&&field.isConnected!==false&&
  noteCurrent(notebook)?.id===session.topicId&&(target?$('#calDialog')?.open&&$('#'+target.id)===target:$('#personalNote')===field);
 function status(message,state='starting'){
  if(!current())return;
  if(state==='stopping')session.stopping=true;
  voiceControls(message,state);
 }
 status('Preparing Auto…');
 session.rec=bilingualSearch.run(status,message=>{
  if(!current())return;
  dictationSession=null;voiceControls(message);
 },current,phrase=>{if(current())appendDictation(session,phrase)});
}
function toggleDictation(target=null){
 if(dictationSession){endDictation();return;}
 const note=target||$('#personalNote');if(!note)return;
 if(autoDictation){startAutoDictation(target,note);return}
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Speech){
  note.focus();voiceControls('Browser dictation unavailable. On Windows, press Win + H in the field.');
  return;
 }
 if(!dictationConsented){
  if(!window.confirm('Your browser may send microphone audio to its speech recognition service. This app saves only the resulting text. Start dictation?'))return;
  dictationConsented=true;
  try{localStorage.setItem(voiceConsent,'yes')}catch{}
 }
 const session={target,topicId:noteCurrent(notebook)?.id,first:true,stopping:false,rapid:0};
 dictationSession=session;
 function listen(){
 session.restart=null;
 if(dictationSession!==session||session.stopping)return;
 if(document.hidden||noteCurrent(notebook)?.id!==session.topicId){dictationSession=null;voiceControls();return}
 const began=Date.now();
 let rec;
 try{rec=new Speech()}catch{dictationSession=null;voiceControls('Could not start dictation. Try your device’s voice typing.');return;}
 session.rec=rec;session.seen=new Set();
 rec.lang=dictationLanguage;rec.continuous=true;rec.interimResults=true;
 const current=()=>dictationSession===session&&session.rec===rec;
 rec.onstart=()=>{if(current()&&!session.stopping)voiceControls('Listening…','listening')};
 rec.onresult=e=>{
  if(!current()||noteCurrent(notebook)?.id!==session.topicId)return;
  const field=target||$('#personalNote');if(!field||(target&&!target.isConnected))return;
  for(let i=e.resultIndex||0;i<e.results.length;i++){
   const result=e.results[i];
   if(!result.isFinal||session.seen.has(i))continue;
   session.seen.add(i);
   appendDictation(session,result[0]?.transcript);
   if(!current())break;
  }
 };
 rec.onerror=e=>{
  if(!current())return;
  if(e.error==='no-speech'&&!session.stopping)return;
  endDictation(true);
  const messages={
   'not-allowed':'Microphone access denied. Allow it in your browser settings and try again.',
   'service-not-allowed':'Speech recognition is blocked. Try your device’s voice typing.',
   'audio-capture':'No microphone detected. Check your microphone and try again.',
   'network':'Speech service unavailable. Try again or use your device’s voice typing.',
   'no-speech':'No speech heard. Click Dictate to try again.',
   'language-not-supported':'Dictation language unavailable. Try another language.',
   'aborted':'Dictation stopped.'
  };
  voiceControls(messages[e.error]||'Dictation stopped. Click Dictate to try again.');
 };
 rec.onend=()=>{
  if(!current())return;
  if(session.stopping||document.hidden||noteCurrent(notebook)?.id!==session.topicId){
   dictationSession=null;voiceControls('Dictation stopped.');return;
  }
  session.rapid=Date.now()-began<1200?session.rapid+1:0;
  if(session.rapid>=4){dictationSession=null;voiceControls('Microphone disconnected. Click Dictate to retry.');return}
  session.rec=null;
  voiceControls('Resuming…','starting');
  session.restart=setTimeout(listen,300);
 };
 voiceControls('Starting microphone…','starting');
 try{rec.start()}catch{endDictation(true);voiceControls('Could not start the microphone. Check browser permissions.')}
 }
 listen();
}

