// Both samples come from the same word in 2:3. Read its original offsets
// so the two renderings always contain identical letters and vowel marks.
function scriptChoices(){
 const [start,end]=chapterStudy(2).words[2][5];
 const word=esc(QURAN[1][2][0].slice(start,end));
 const option=(face,label)=>`<span class="script-sample ${face}" dir="rtl" lang="ar" aria-hidden="true">${word}</span>${label}`;
 return chooser('script',t('Arabic script','Écriture arabe'),{
  madinah:option('madinah',t('Madinah','Médine')),
  amiri:option('amiri','Amiri')
 })
}

// Madina v1.0.0 lacks two combining signs used in 11:41 and 12:11.
// Render the complete affected word with Amiri Quran, keeping its joins,
// Tajweed spans, Unicode source and the study indices intact.
function scriptWord(text,html){
 return /[\u06ea\u06eb]/u.test(text)?'<span class="amiri-sign">'+html+'</span>':html
}
function scriptExcerpt(text){
 return text.split(/(\s+)/u).map(part=>scriptWord(part,esc(part))).join('')
}
