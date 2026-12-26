// Voice notes through the browser's speech-recognition service.
// Notebook dictation autosaves. Calendar dictation edits only the draft field.
const voicePreference='TM.thies.voice.language';
const voiceConsent='TM.thies.voice.consent';
const voiceLanguages=['en-US','fr-FR'];
let dictationSession=null,dictationConsented=false,dictationLanguage='en-US';
try{
 const pref=localStorage.getItem(voicePreference);
 if(voiceLanguages.includes(pref))dictationLanguage=pref;
 else if((navigator.language||'').startsWith('fr'))dictationLanguage='fr-FR';
 dictationConsented=localStorage.getItem(voiceConsent)==='yes';
}catch{}
function dictationToolbar(){
 return '<div class="dictationBar">'+
 button('note-dictate','Dictate','mic','dictateButton','id="noteDictate" aria-pressed="false" title="Dictate a note using your microphone"')+
 '<select id="dictationLanguage" aria-label="Dictation language"><option value="en-US" '+(dictationLanguage==='en-US'?'selected':'')+'>English</option><option value="fr-FR" '+(dictationLanguage==='fr-FR'?'selected':'')+'>Français</option></select>'+
 '<span id="dictationStatus" role="status" aria-live="polite"></span></div>';
}
function setDictationLanguage(lang){
 if(!voiceLanguages.includes(lang)||dictationSession)return;
 dictationLanguage=lang;
 try{localStorage.setItem(voicePreference,lang)}catch{}
}
function voiceControls(message='',state='idle'){
 const editor=$('#calDialog')?.open;
 const lang=$(editor?'#calLanguage':'#dictationLanguage'),status=$(editor?'#calVoiceStatus':'#dictationStatus');
 const btn=editor?null:$('#noteDictate');
 if(editor)for(const mic of document.querySelectorAll('#calDialog [data-dictate]')){
  const active=dictationSession?.target?.id===mic.dataset.dictate;
  mic.setAttribute('aria-pressed',String(active));
  mic.innerHTML=icon(active?'stop':'mic',18);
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
  try{session.rec.stop()}catch{endDictation(true);voiceControls('Dictation stopped.')}
 }
}
function toggleDictation(target=null){
 if(dictationSession){endDictation();return;}
 const note=target||$('#personalNote');if(!note)return;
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
 const session={target,topicId:noteCurrent(notebook).id,first:true,stopping:false,rapid:0};
 dictationSession=session;
 function listen(){
 session.restart=null;
 if(dictationSession!==session||session.stopping)return;
 if(document.hidden||noteCurrent(notebook).id!==session.topicId){dictationSession=null;voiceControls();return}
 const began=Date.now();
 let rec;
 try{rec=new Speech()}catch{dictationSession=null;voiceControls('Could not start dictation. Try your device’s voice typing.');return;}
 session.rec=rec;session.seen=new Set();
 rec.lang=dictationLanguage;rec.continuous=true;rec.interimResults=true;
 const current=()=>dictationSession===session&&session.rec===rec;
 rec.onstart=()=>{if(current()&&!session.stopping)voiceControls('Listening…','listening')};
 rec.onresult=e=>{
  if(!current()||noteCurrent(notebook).id!==session.topicId)return;
  const field=target||$('#personalNote');if(!field||(target&&!target.isConnected))return;
  let next=field.value;
  for(let i=e.resultIndex||0;i<e.results.length;i++){
   const result=e.results[i];
   if(!result.isFinal||session.seen.has(i))continue;
   session.seen.add(i);
   const phrase=(result[0]?.transcript||'').trim();if(!phrase)continue;
   const separator=!next||/\s$/.test(next)||/^[,.!?;:]/.test(phrase)?'':session.first&&target?.type!=='text'?'\n\n':' ';
   next=noteText(next+separator+phrase).slice(0,target?.maxLength??20000);
   session.first=false;
  }
  if(next!==field.value){
   field.value=next;if(!target&&!field.isContentEditable)saveNotebookText(next);field.scrollTop=field.scrollHeight;
  }
  if(next.length>=(target?.maxLength??20000)){
   endDictation(true);voiceControls(target?'This field is full.':'This note is full. Add another topic to continue.');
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
  if(session.stopping||document.hidden||noteCurrent(notebook).id!==session.topicId){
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
