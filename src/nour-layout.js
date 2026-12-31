// Each layout remembers its own sizes and word display. Keep language,
// translations, script, Tajweed and commentary shared.
function readingZoom(value){
 return Number.isInteger(value)&&value>=75&&value<=200?value:100
}
function readingLayout(from,compact){
 const size=(n,min,fallback)=>Number.isInteger(n)&&n>=min&&n<=100?n:fallback;
 return {
  zoom:readingZoom(from?.zoom),
  arabic:size(from?.arabic,23,compact?23:matchMedia('(max-width:680px)').matches?31:36),
  latin:size(from?.latin,15,compact?16:17),
  glossSize:size(from?.glossSize,compact?11:13,compact?12:15),
  mode:from?.mode==='flow'?'flow':'verses',
  interlinear:typeof from?.interlinear==='boolean'?from.interlinear:compact
 }
}
function changeLayout(next){
 if(next===pref.layout||!['compact','regular'].includes(next))return;
 const previous=readingLayout(pref,pref.layout==='compact');
 Object.assign(pref,readingLayout(pref.otherLayout,next==='compact'));
 pref.otherLayout=previous;
 pref.layout=next
}
function layoutChoices(){
 return chooser('layout',t('Reading layout','Mise en page'),{
  regular:t('Regular','Normale'),compact:t('Compact','Compacte')
 })+`<div class="row split text-zoom">
  <h3>${t('Text zoom','Zoom du texte')}</h3>
  <div class="row">
   ${tool('zoom:-10','minus',t('Zoom out','Réduire'))}
   <output id="zoomValue">${pref.zoom}%</output>
   ${tool('zoom:10','plus',t('Zoom in','Agrandir'))}
   <button class="textbtn" data-act="zoom:0">${t('Reset','Réinitialiser')}</button>
  </div>
 </div>`
}
pref.layout=savedSizes?.layout==='compact'?'compact':'regular';
pref.zoom=readingZoom(savedSizes?.zoom);
if(savedSizes?.otherLayout)pref.otherLayout=readingLayout(savedSizes.otherLayout,pref.layout!=='compact');
if(pref.layout==='compact')Object.assign(pref,readingLayout(savedSizes,true));
