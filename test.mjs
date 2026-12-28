import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=f=>fs.readFileSync('src/'+f+'.js','utf8');
const c={assert,structuredClone,console,document:{querySelector:()=>({textContent:'null'})},window:{},Intl};
vm.runInNewContext(read('model')+'\n'+read('ui')+'\n'+read('investment')+'\n'+read('investment-view')+'\n'+read('views')+'\n'+read('edit')+'\n'+read('calendar-model')+'\n'+read('roadmap')+'\n'+read('dictation')+'\n'+read('cloud-engine')+'\n'+read('cloud-ui')+'\n'+read('events').split('function persist')[0]+'\n'+fs.readFileSync('checks.js','utf8'),c);
