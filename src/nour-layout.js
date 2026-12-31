// Each layout remembers its own sizes and word display. Keep language,
// translations, script, Tajweed and commentary shared.
function readingLayout(from,compact){
 const size=(n,min,fallback)=>Number.isInteger(n)&&n>=min&&n<=100?n:fallback;
 return {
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
 })
}
pref.layout=savedSizes?.layout==='compact'?'compact':'regular';
if(savedSizes?.otherLayout)pref.otherLayout=readingLayout(savedSizes.otherLayout,pref.layout!=='compact');
if(pref.layout==='compact')Object.assign(pref,readingLayout(savedSizes,true));
