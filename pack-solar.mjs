// Build a private account resource from a verified static planner release.
// This tool is never part of the public deployment build. Keep its output outside Git.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
const [src,out]=process.argv.slice(2);
if(!src||!out||!path.isAbsolute(out)||path.resolve(out).startsWith(process.cwd()+'/'))throw Error('Use an external private output path.');
const read=file=>fs.readFileSync(path.join(src,file),'utf8');
const data=file=>fs.readFileSync(path.join(src,file)).toString('base64');
const script=text=>'<script>'+text.replace(/<\/script/gi,'<\\/script')+'</script>';
const docs=Object.fromEntries(fs.readdirSync(path.join(src,'documents')).filter(f=>f.endsWith('.pdf')).map(f=>['documents/'+f,data('documents/'+f)]));
const css=read('style.css').replaceAll('url(thies.webp)','var(--solar-image)');
const style='<style>:root{--solar-image:url(data:image/webp;base64,'+data('thies.webp')+')}'+css+'\nbody{min-width:0} #syncDialog .syncCopy pre{max-height:12rem;overflow:auto}</style>';
let app=read('app.js');
app=app.slice(0,app.indexOf('try{\n const raw=localStorage'))+
 "function save(){window.solarSync.save();saveLabel()}\n"+app.slice(app.indexOf('function saveLabel()'));
app=app.slice(0,app.indexOf('function current()'))+
 "let solarPage='roadmap'; function current(){return solarPage} function go(id){if(!Object.hasOwn(routes,id))return;if($('modal').open)$('modal').close();solarPage=id;render();window.scrollTo(0,0)}\n"+app.slice(app.indexOf('function stepTabs('));
app=app.replace('Use Sync to share the plan across your own devices.', 'TM Home syncs this plan across your devices.')
 .replace('If sync is on, this change will reach your other devices.', 'This change will sync to your other devices.');
const store=read('solar-store.js').split(' function transport(')[0]+' return {same,decide};})();';
const csp="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'";
const head=read('index.html').split('<script')[0].replace(/<link rel="icon".*\n<link rel="stylesheet".*/,()=>'<meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="referrer" content="no-referrer">'+style)
 .replace('src="mark.svg"','src="data:image/svg+xml;base64,'+data('mark.svg')+'"');
const html=head+script('const solarDocs='+JSON.stringify(docs)+';')+
 ['model','flow','bank','daylight','plan'].map(n=>script(read(n+'.js'))).join('')+
 script(store)+script(app)+'<!--solar-adapter--></body></html>';
if(!html.includes('function current()')||!html.includes('function saveLabel()')||!html.includes('Content-Security-Policy')||
 /sb_publishable_|supabase\.co|localStorage|signInWithPassword|auth\.session/i.test(html))throw Error('Unexpected standalone login, storage or build changes.');
const bytes=gzipSync(Buffer.from(html),{level:9});
fs.writeFileSync(out,bytes,{mode:0o600});
console.log(createHash('sha256').update(bytes).digest('hex'),bytes.length,Object.keys(docs).length+' documents');
