// The original Quranic Arabic Corpus v0.4 rows are indexed in memory, one
// chapter at a time. The reading text is always taken from the reader.
const nourMorphChapter=(()=>{
 let cached=0,chapter;
 return s=>{
  if(s===cached)return chapter;
  const [length,packed]=nourMorphData[1][s-1];
  const bytes=Uint8Array.from(atob(packed),x=>x.charCodeAt(0));
  const raw=inflateNour(bytes,new Uint8Array(length));
  if(raw.length!==length)throw Error('Incomplete morphology data');
  const rows=[];
  for(const line of new TextDecoder('utf-8',{fatal:true}).decode(raw).split(/\r?\n/)){
   if(!line)continue;
   // A zero-length FORM is a real (implicit) pronoun, so keep empty fields.
   const [location,form,tag,features]=line.split('\t');
   const [surah,v,w,n]=location.slice(1,-1).split(':').map(Number);
   if(surah!==s||!v||!w||!features)throw Error('Invalid morphology reference');
   const verse=rows[v]??=[],word=verse[w-1]??=[];
   if(n!==word.length+1)throw Error('Invalid morphology segment order');
   word.push({form,tag,features});
  }
  chapter=rows;cached=s;
  return chapter
 }
})();

// Extended Buckwalter encoding used by the corpus. A trailing 2 marks a
// distinct dictionary sense and is not part of the Arabic spelling.
function nourMorphArabic(code){
 const source="'>&<}AbptvjHxd*rzs$SDTZEg_fqklmnhwYyFNKaui~o^#\x60{:@\"[;,.!-+%]";
 const arabic="ءأؤإئابةتثجحخدذرزسشصضطظعغـفقكلمنهوىيًٌٍَُِّْٰٓٔٱۣۜ۟۠ۢۥۦ۪ۭۨ۫۬";
 return code.replace(/2$/,'').split('').map(c=>arabic[source.indexOf(c)]??c).join('')
}

function wordMorph(s,v,i,text){
 const segments=nourMorphChapter(s)?.[v]?.[i];
 if(!segments||!text)return [];
 // Match only. These spelling equivalences never change the displayed word.
 // The corpus has an extra alif maqsura at the start of 12:39 and 12:41.
 const norm=x=>x.replace(/ـٔ/g,'ء').replace(/[ـ ]/g,'').replace(/ۧ/g,'ۦ');
 const result=[];
 let at=0;
 for(const {form,tag,features} of segments){
  const decoded=nourMorphArabic(form);
  const match=norm(s===12&&(v===39||v===41)&&i===0?decoded.replace('صَىٰحِبَ','صَٰحِبَ'):decoded);
  const start=at;
  if(result.length===segments.length-1)at=text.length;
  else while(at<text.length&&norm(text.slice(start,at)).length<match.length)at++;
  const chunk=text.slice(start,at);
  if(norm(chunk)!==match)return [];
  const lemma=nourMorphArabic(features.match(/(?:^|\|)LEM:([^|]+)/)?.[1]||'');
  const root=nourMorphArabic(features.match(/(?:^|\|)ROOT:([^|]+)/)?.[1]||'');
  result.push({text:chunk,tag,lemma,root,features})
 }
 return result
}

const nourMorphParts={
 N:['Noun','Nom'],PN:['Proper noun','Nom propre'],ADJ:['Adjective','Adjectif'],
 IMPN:['Imperative verbal noun','Nom verbal impératif'],PRON:['Personal pronoun','Pronom personnel'],
 DEM:['Demonstrative','Démonstratif'],REL:['Relative pronoun','Pronom relatif'],
 T:['Time adverb','Adverbe de temps'],LOC:['Place adverb','Adverbe de lieu'],
 V:['Verb','Verbe'],P:['Preposition','Préposition'],DET:['Determiner','Déterminant'],
 EMPH:['Emphasis','Emphase'],IMPV:['Imperative prefix','Préfixe impératif'],
 PRP:['Purpose prefix','Préfixe de but'],CONJ:['Conjunction','Conjonction'],
 SUB:['Subordinating conjunction','Conjonction de subordination'],
 ACC:['Accusative particle','Particule de l’accusatif'],AMD:['Amendment','Rectification'],
 ANS:['Answer','Réponse'],AVR:['Rebuke','Réprobation'],CAUS:['Cause','Cause'],
 CERT:['Certainty','Certitude'],CIRC:['Circumstance','Circonstance'],
 COM:['Accompaniment','Accompagnement'],COND:['Condition','Condition'],
 EQ:['Equalization','Équivalence'],EXH:['Exhortation','Exhortation'],
 EXL:['Explanation','Explication'],EXP:['Exception','Exception'],FUT:['Future','Futur'],
 INC:['Inceptive particle','Particule introductive'],INT:['Interpretation','Interprétation'],
 INTG:['Question','Interrogation'],NEG:['Negation','Négation'],
 PREV:['Preventive particle','Particule neutralisante'],PRO:['Prohibition','Interdiction'],
 REM:['Resumption','Reprise'],RES:['Restriction','Restriction'],RET:['Retraction','Rétractation'],
 RSLT:['Result','Conséquence'],SUP:['Supplement','Supplément'],SUR:['Surprise','Surprise'],
 VOC:['Vocative','Vocatif'],INL:['Quranic initials','Lettres isolées']
};
function wordPart(tag){
 const pair=nourMorphParts[tag];
 return Array.isArray(pair)?t(...pair):''
}

const nourMorphDetails={
 PREFIX:['Prefix','Préfixe'],SUFFIX:['Suffix','Suffixe'],
 PERF:['Perfect','Accompli'],IMPF:['Imperfect','Inaccompli'],IMPV:['Imperative','Impératif'],
 'MOOD:JUS':['Jussive','Apocopé'],'MOOD:SUBJ':['Subjunctive','Subjonctif'],
 ACT:['Active','Actif'],PASS:['Passive','Passif'],PCPL:['Participle','Participe'],
 VN:['Verbal noun','Nom verbal'],INDEF:['Indefinite','Indéfini'],
 NOM:['Nominative','Nominatif'],GEN:['Genitive','Génitif'],ACC:['Accusative','Accusatif'],
 '1':['First person','1re personne'],'2':['Second person','2e personne'],'3':['Third person','3e personne'],
 M:['Masculine','Masculin'],F:['Feminine','Féminin'],
 S:['Singular','Singulier'],D:['Dual','Duel'],P:['Plural','Pluriel']
};
function wordFeatures(features){
 const result=[];
 for(const feature of features.split('|')){
  const code=feature.replace(/^PRON:/,'');
  if(/^\((?:II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\)$/.test(code)){
   result.push(t('Form ','Forme ')+code.slice(1,-1))
  }else if(/^[123]?[MF]?[SDP]$/.test(code)){
   for(const c of code)result.push(t(...nourMorphDetails[c]))
  }else if(Array.isArray(nourMorphDetails[code]))result.push(t(...nourMorphDetails[code]))
 }
 return result
}
