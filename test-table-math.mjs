import assert from 'node:assert/strict';
import {calculateTable,adjustFormula,columnName,copyFormula} from './src/table-math.mjs';

assert.deepEqual([0,25,26,51,52,701,702].map(columnName),['A','Z','AA','AZ','BA','ZZ','AAA']);
assert.deepEqual(calculateTable([]),[]);
assert.deepEqual(calculateTable([['Name','Value'],['Sample']]),[['Name','Value'],['Sample','']]);
const items=[
 ['Item','Quantity','Price','Cost'],
 ['Part A','2','$1,200.50','=B2*C2'],
 ['Part B','3','1 000,50 CFA','=b3*c3'],
 ['Total','','','=SUM(D2:D3)'],
 ['Average','=avg(B1:B4)','=count(A1:C4)','=average(D2:D3)'],
 ['Low / high','=MIN(B3:B1)','=MAX(C2:C3)','=ROUND(D4*2.5%,2)']
];
const original=structuredClone(items);
const result=calculateTable(items);
assert.deepEqual(items,original);
assert.deepEqual(result.map(row=>row[3]),['Cost','2,401','3,001.5','5,402.5','2,701.25','135.06']);
assert.deepEqual(result[4].slice(1),['2.5','4','2,701.25']);
assert.deepEqual(result[5].slice(1),['2','1,200.5','135.06']);
items[1][1]='4';
assert.equal(calculateTable(items)[3][3],'7,803.5');
assert.equal(result[3][3],'5,402.5');
assert.deepEqual(calculateTable([
 ['€20.25','(10.25)','-2','+7','30%'],
 ['XOF 1\u202f000','2,000.75 USD','30.25','=$a$1*e1','=SUM(A1:C2)']
])[1].slice(-2),['6.075','3,039']);
assert.deepEqual(calculateTable([['=B1+C1','=C1+1','1/2']])[0],['#VALUE!','#VALUE!','1/2']);
assert.deepEqual(calculateTable([['=B1+C1','=C1+1','=1+2']])[0],['7','4','3']);
assert.deepEqual(calculateTable([['','0','A label','=SUM(A1:C1)','=AVERAGE(A1:C1)','=COUNT(A1:C1)','=A1+3']])[0].slice(3),
 ['0','0','1','3']);
assert.deepEqual(calculateTable([['','Heading','=COUNT(A1:B1)','=AVERAGE(A1:B1)']])[0].slice(2),['0','#DIV/0!']);
assert.deepEqual(calculateTable([['=1/3','=A1*3','=A1+A1+A1']])[0],['0.3333333333','1','1']);
const wide=Array(28).fill('');
wide[26]='2';wide[27]='=AA1+1';
assert.equal(calculateTable([wide])[0][27],'3');
const calc=source=>calculateTable([[source]])[0][0];
for(const [source,value] of [
 ['= -2^2 + (3 + 4) * 2','10'],['=2^3^2','512'],['=2*3+8/2','10'],
 ['=100 × 25% + 8 ÷ 2','29'],['= 1.5e2 * .5','75'],['=MAX(-3, 1.5 + 2, SUM(2;3))','5'],
 ['=ROUND(-1.005,2)','-1.01'],['=round(12345,-2)','12,300'],['=round(10.075,2)','10.08'],
 ['=0.1+0.2','0.3'],['=0.1+0.2-0.3','0'],['=1e310','#NUM!'],['=ROUND(1,12)','#NUM!'],
 ['=A1','#CYCLE!'],['=SUM(A1:A1)','#CYCLE!'],['=B3','#REF!'],['=#REF!+2','#REF!'],
 ['=1/0','#DIV/0!'],['=SUM(A1:ZZ99999999999999999)','#REF!'],['=A0','#REF!'],
 ['=1+'+'1+'.repeat(1200)+'1','#LIMIT!'],['='+'('.repeat(120)+'1'+')'.repeat(120),'#LIMIT!']
])assert.equal(calc(source),value,source);
assert.deepEqual(calculateTable([['=B1','=A1','=A1+1','=1/0','=SUM(D1:D1)']])[0],
 ['#CYCLE!','#CYCLE!','#CYCLE!','#DIV/0!','#DIV/0!']);
for(const source of ['=','=1+','=SUM()','=MAX(1,)','=1 2','=A1:B1+1','=foo(1)','=Math.random()','=alert(1)','=1;2',
 '=1**5','=SUM(1 2)','=globalThis.pwned=true','=constructor.constructor("return 1")()']){
 assert.match(calc(source),/^#/,source);
}
assert.equal(copyFormula('Item B2',3),'Item B2');
assert.equal(copyFormula('=B2*C2',1),'=B3*C3');
assert.equal(copyFormula('=B2*C2',4),'=B6*C6');
assert.equal(copyFormula('=sum( $a$2 : aA4 ) + $B2 * c$1',3),'=sum( $a$2 : aA7 ) + $B5 * c$1');
assert.equal(copyFormula('=SUM(z5:B1)+$Y2+Z$3+$D$4',2,1),'=SUM(aa7:C3)+$Y4+AA$3+$D$4');
assert.equal(copyFormula('=1.e3 + 1e3 + 2.1E-4 + E3 + e$3',1),'=1.e3 + 1e3 + 2.1E-4 + E4 + e$3');
assert.equal(copyFormula('=A1+$A$1+B2+#REF!',-1,-1),'=#REF!+$A$1+A1+#REF!');
assert.equal(calc(copyFormula('=SUM(A1:A2)',-1)),'#REF!');
const filled=[['Qty','Price','Cost'],['2','3','=A2*B2'],['4','5',''],['6','7','']];
for(let i=2;i<filled.length;i++)filled[i][2]=copyFormula(filled[1][2],i-1);
assert.deepEqual(calculateTable(filled).map(r=>r[2]),['Cost','6','20','42']);
filled[2][0]='10';
assert.deepEqual(calculateTable(filled).map(r=>r[2]),['Cost','6','50','42']);

const shift=(src,ix,delta,axis='row')=>adjustFormula(src,axis,ix,delta);
assert.equal(shift('The location A1',0,1),'The location A1');
assert.equal(shift('=SUM(A1:A4)+b3+$D$8',1,1),'=SUM(A1:A5)+b4+$D$9');
assert.equal(shift('=A1+Z2+AA3+1e3',25,1,'column'),'=A1+AA2+AB3+1e3');
assert.equal(shift('=sum(a1 : b5)',0,1),'=sum(a2 : b6)');
assert.equal(shift('=SUM(A1:B5)',0,-1),'=SUM(A1:B4)');
assert.equal(shift('=SUM(A1:B5)',4,-1),'=SUM(A1:B4)');
assert.equal(shift('=SUM(A5:B1)',0,-1),'=SUM(A4:B1)');
assert.equal(shift('=SUM(A5:B1)',4,-1),'=SUM(A4:B1)');
assert.equal(shift('=SUM(B1:C2)',1,-1,'column'),'=SUM(B1:B2)');
assert.equal(shift('=SUM(B1:B2)',1,-1,'column'),'=SUM(#REF!)');
assert.equal(shift('=A2*B1+C3',1,-1),'=#REF!*B1+C2');
assert.equal(shift('=SUM(A1:A4)+B2',0,-1),'=SUM(A1:A3)+B1');
assert.equal(shift('=SUM(A1:A4)+B2',4,-1),'=SUM(A1:A4)+B2');
assert.equal(adjustFormula('=SUM(D2:D4)','row',4,1,4),'=SUM(D2:D5)');
assert.equal(adjustFormula('=SUM(D2:D4)','row',1,1,4),'=SUM(D2:D5)');
assert.equal(adjustFormula('=SUM(D2:D2)','row',1,1,2),'=SUM(D2:D3)');
assert.equal(adjustFormula('=SUM(D4:D2)','row',4,1,4),'=SUM(D5:D2)');
assert.equal(adjustFormula('=SUM(D2:D4)','row',4,1,6),'=SUM(D2:D4)');
assert.equal(adjustFormula('=SUM(B2:B2)','row',2,1,2),'=SUM(B2:B3)');
assert.equal(adjustFormula('=SUM(B2:D2)+D2','column',4,1,4),'=SUM(B2:E2)+D2');
const longChain=Array.from({length:200},(_,i)=>['=A'+(i+2)]);
assert.equal(calculateTable(longChain)[0][0],'#LIMIT!');
assert.throws(()=>calculateTable([Array(20001)]),RangeError);
console.log('Table formulas, fill references, recalculation, input limits, error handling and structural edits passed.');
