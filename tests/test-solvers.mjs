import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  createSolved3x3, createSolved2x2,
  applyMove3x3, applyMoves3x3, isSolved3x3,
  applyMove2x2, applyMoves2x2, isSolved2x2,
  generateScramble, validate3x3, validate2x2,
  CORNERS_3x3, EDGES_3x3, CORNERS_2x2,
} from '../js/cube-model.js';
import { flipCube, flipMove, applySolution, FLIP } from '../js/orientation.js';
import { LESSONS_2x2, LESSONS_3x3, lessonStartState, lessonStateAfter } from '../js/lessons-data.js';
import { diagnoseCube } from '../js/diagnostics.js';
import { createSolved, FACES, nextStickerColor, applyMove, applyMoves, validateCube, isSolved } from '../js/cube-model.js';
import { solve2x2Optimal, solve2x2Beginner } from '../js/solver-2x2.js';
import { solve3x3Beginner } from '../js/solver-3x3-beginner.js';

const require = createRequire(import.meta.url);
const Cube = require('../vendor/cube.js');
require('../vendor/solve.js');
Cube.initSolver();

let passed = 0;
function check(cond, msg) {
  assert.ok(cond, msg);
  passed++;
}


function checkFlip(N, start, stages) {
  const idx=stages.findIndex(st=>st.id==='flip');
  if(idx<0) {
    check(stages.every(st=>['white-cross','white-corners','first-layer'].includes(st.id)), 'Only first-layer work may omit the flip');
    return;
  }
  const before=applySolution(N,start,stages.slice(0,idx).flatMap(st=>st.moves));
  const after=applySolution(N,before,[FLIP]);
  const face=(st,f)=>st.slice(f*N*N,(f+1)*N*N);
  check(face(before,0).every(c=>c==='W'), N+'x'+N+' beginner builds white layer on top before flip');
  check(face(after,3).every(c=>c==='W'), N+'x'+N+' flip puts white on bottom');
}

console.log('1. Cross-checking 3x3 move definitions against cubejs...');
const allMoves = ['U',"U'",'U2','R',"R'",'R2','F',"F'",'F2','D',"D'",'D2','L',"L'",'L2','B',"B'",'B2'];
for (const mv of allMoves) {
  const s = applyMove3x3(createSolved3x3(), mv);
  const v = validate3x3(s);
  check(v.valid, `Move ${mv} should produce valid state`);
  const c = new Cube();
  c.move(mv);
  check(v.facelets === c.asString(), `Move ${mv} mismatch: ours=${v.facelets} vs cubejs=${c.asString()}`);
}

console.log('2. Testing 250 random 2x2 scrambles (Optimal <=11 + Beginner)...');
let max2x2Opt = 0;
let sum2x2Opt = 0;
let sum2x2Beg = 0;
const t2Start = Date.now();
for (let i = 0; i < 250; i++) {
  const scr = generateScramble(2, 14);
  // Also include full-face moves on half the tests to test non-standard DBL orientations!
  if (i % 2 === 1) {
    const extra = ['D', 'L', 'B'][i % 3];
    scr.push(extra);
  }
  const s = applyMoves2x2(createSolved2x2(), scr);
  const v = validate2x2(s);
  check(v.valid, `2x2 scramble #${i} should be valid: ${v.reason}`);

  const opt = solve2x2Optimal(s);
  check(opt.length <= 11, `2x2 optimal #${i} exceeded 11 moves: ${opt.length}`);
  check(isSolved2x2(applyMoves2x2(s, opt)), `2x2 optimal #${i} did not solve`);
  if (opt.length > max2x2Opt) max2x2Opt = opt.length;
  sum2x2Opt += opt.length;

  const begStages = solve2x2Beginner(s);
  const begMoves = begStages.flatMap(st => st.moves);
  checkFlip(2,s,begStages);
  check(isSolved2x2(applySolution(2, s, begMoves)), `2x2 beginner #${i} did not solve`);
  sum2x2Beg += begMoves.length;
}
console.log(`   2x2: 250/250 passed in ${Date.now() - t2Start}ms (opt max=${max2x2Opt}, avg=${(sum2x2Opt/250).toFixed(1)}; beginner avg=${(sum2x2Beg/250).toFixed(1)})`);

console.log('3. Testing 250 random 3x3 scrambles (Kociemba + Beginner)...');
let max3x3Koc = 0;
let sum3x3Koc = 0;
let sum3x3Beg = 0;
const t3Start = Date.now();
for (let i = 0; i < 250; i++) {
  const scr = generateScramble(3, 22);
  const s = applyMoves3x3(createSolved3x3(), scr);
  const v = validate3x3(s);
  check(v.valid, `3x3 scramble #${i} should be valid: ${v.reason}`);

  const c = Cube.fromString(v.facelets);
  const kocStr = c.isSolved() ? '' : c.solve();
  const kocMoves = kocStr ? kocStr.trim().split(/\s+/).filter(Boolean) : [];
  check(isSolved3x3(applyMoves3x3(s, kocMoves)), `3x3 Kociemba #${i} did not solve`);
  if (kocMoves.length > max3x3Koc) max3x3Koc = kocMoves.length;
  sum3x3Koc += kocMoves.length;

  const begStages = solve3x3Beginner(s);
  const begMoves = begStages.flatMap(st => st.moves);
  checkFlip(3,s,begStages);
  check(isSolved3x3(applySolution(3, s, begMoves)), `3x3 Beginner #${i} did not solve`);
  sum3x3Beg += begMoves.length;
}
console.log(`   3x3: 250/250 passed in ${Date.now() - t3Start}ms (Kociemba max=${max3x3Koc}, avg=${(sum3x3Koc/250).toFixed(1)}; beginner avg=${(sum3x3Beg/250).toFixed(1)})`);

console.log('4. Testing invalid state rejection (3x3 & 2x2)...');
// 3x3: blank sticker
{
  const s = createSolved3x3(); s[0] = '';
  check(!validate3x3(s).valid, '3x3 blank sticker must fail');
}
// 3x3: wrong color count
{
  const s = createSolved3x3(); s[0] = 'Y';
  check(!validate3x3(s).valid, '3x3 wrong color count must fail');
}
// 3x3: twisted corner (cycle 3 stickers of URF)
{
  const s = createSolved3x3();
  const [a, b, c] = CORNERS_3x3[0];
  [s[a], s[b], s[c]] = [s[b], s[c], s[a]];
  const v = validate3x3(s);
  check(!v.valid && /twisted/i.test(v.reason), '3x3 twisted corner must fail with friendly message: ' + v.reason);
}
// 3x3: flipped edge (swap 2 stickers of UR)
{
  const s = createSolved3x3();
  const [a, b] = EDGES_3x3[0];
  [s[a], s[b]] = [s[b], s[a]];
  const v = validate3x3(s);
  check(!v.valid && /flipped/i.test(v.reason), '3x3 flipped edge must fail with friendly message: ' + v.reason);
}
// 3x3: permutation parity (swap two corners URF and UFL)
{
  const s = createSolved3x3();
  const c0 = CORNERS_3x3[0], c1 = CORNERS_3x3[1];
  for (let k = 0; k < 3; k++) [s[c0[k]], s[c1[k]]] = [s[c1[k]], s[c0[k]]];
  const v = validate3x3(s);
  check(!v.valid && /swapped/i.test(v.reason), '3x3 swapped two corners must fail with friendly message: ' + v.reason);
}
// 3x3: permutation parity (swap two edges UR and UF)
{
  const s = createSolved3x3();
  const e0 = EDGES_3x3[0], e1 = EDGES_3x3[1];
  for (let k = 0; k < 2; k++) [s[e0[k]], s[e1[k]]] = [s[e1[k]], s[e0[k]]];
  const v = validate3x3(s);
  check(!v.valid && /swapped/i.test(v.reason), '3x3 swapped two edges must fail with friendly message: ' + v.reason);
}
// 2x2: blank sticker
{
  const s = createSolved2x2(); s[0] = '';
  check(!validate2x2(s).valid, '2x2 blank sticker must fail');
}
// 2x2: wrong count
{
  const s = createSolved2x2(); s[0] = 'Y';
  check(!validate2x2(s).valid, '2x2 wrong color count must fail');
}
// 2x2: twisted corner
{
  const s = createSolved2x2();
  const [a, b, c] = CORNERS_2x2[0];
  [s[a], s[b], s[c]] = [s[b], s[c], s[a]];
  const v = validate2x2(s);
  check(!v.valid && /twisted/i.test(v.reason), '2x2 twisted corner must fail with friendly message: ' + v.reason);
}
// 2x2: impossible mirrored corner (swap two stickers on one corner)
{
  const s = createSolved2x2();
  const [a, b] = CORNERS_2x2[0];
  [s[a], s[b]] = [s[b], s[a]];
  check(!validate2x2(s).valid, '2x2 mirrored corner must fail');
}


console.log('5. Testing white-on-top orientation, lessons, cycling, and diagnostics...');
for (const N of [2,3]) {
  const s=createSolved(N);
  const expected={U:'W',R:'R',F:'G',D:'Y',L:'O',B:'B'};
  check(FACES.every((f,i)=>s.slice(i*N*N,(i+1)*N*N).every(c=>c===expected[f])), N+'x'+N+' standard white-on-top colors');
  const scr=applyMoves(N,s,generateScramble(N));
  check(flipCube(N,flipCube(N,scr)).join('')===scr.join(''), 'Two flips restore the cube');
  check(flipCube(N,scr).slice(2*N*N,3*N*N).join('')===scr.slice(2*N*N,3*N*N).slice().reverse().join(''), 'Front stays in front after flip');
  for(const mv of allMoves) {
    check(flipCube(N,applyMove(N,scr,mv)).join('')===applyMove(N,flipCube(N,scr),flipMove(mv)).join(''), 'Flip preserves move '+mv);
  }
  const v=validateCube(N,scr);
  if(N===3) check(FACES.every((f,i)=>v.facelets[i*9+4]===f),'3x3 center-to-facelet mapping');

  const blank=new Array(6*N*N).fill('');
  if(N===3) FACES.forEach((f,i)=>blank[i*9+4]=expected[f]);
  FACES.forEach((f,i)=>check(nextStickerColor(N,blank,i*N*N)===expected[f], 'Blank sticker starts on face color '+f));

  let cur=s.slice();
  const seen=new Set();
  for(let k=0;k<6;k++){cur[0]=nextStickerColor(N,cur,0);seen.add(cur[0]);}
  check(seen.size===6,'All colors remain reachable when starting from a solved cube');

  const [a,b,c]=(N===3?CORNERS_3x3:CORNERS_2x2)[7];
  const twisted=s.slice(); [twisted[a],twisted[b],twisted[c]]=[twisted[b],twisted[c],twisted[a]];
  const diag=diagnoseCube(N,twisted);
  check(!diag.valid && /twisted/i.test(diag.reason) && !!diag.suspectFace && /re-check/i.test(diag.reason),'Twisted corner diagnosis names a face');

  for(const fi of [3,5,4]) {
    const rotated=scr.slice();
    for(let i=0;i<N*N;i++) rotated[fi*N*N+i]=scr[fi*N*N+N*N-1-i];
    if(!validateCube(N,rotated).valid) {
      const d=diagnoseCube(N,rotated);
      check(!!d.suspectFace && /re-check/i.test(d.reason),'Rotated face diagnosis names a face');
    }
  }
}
{
  const s=createSolved(3);
  const [a,b]=EDGES_3x3[0]; [s[a],s[b]]=[s[b],s[a]];
  const d=diagnoseCube(3,s);
  check(/flipped/i.test(d.reason)&&!!d.suspectFace,'Flipped edge diagnosis');
  const t=createSolved(3);
  const e0=EDGES_3x3[0],e1=EDGES_3x3[1];
  for(let k=0;k<2;k++)[t[e0[k]],t[e1[k]]]=[t[e1[k]],t[e0[k]]];
  const dp=diagnoseCube(3,t);
  check(/swapped/i.test(dp.reason)&&!!dp.suspectFace,'Parity diagnosis');
}
{
  const N=3, s=createSolved(3);
  for(let i=27;i<36;i++) if(i!==31) s[i]='';
  check(s[9]==='R','Red face starts on right');
  check(nextStickerColor(N,s,9)==='Y','Cycling skips colors that are already complete');

  const t=createSolved(3);
  // Move all white stickers away from the top: index 0 becomes blank,
  // and index 27 becomes white, so white is still complete.
  t[0]='';
  t[27]='W';
  check(nextStickerColor(3,t,0)==='Y','Blank sticker uses the color still most needed when its face color is complete');
}
for(const l of [...LESSONS_3x3,...LESSONS_2x2]) {
  const N=l.size;
  const start=lessonStartState(l);
  const end=lessonStateAfter(l,l.demoMoves.length);
  check(validateCube(N,start).valid && isSolved(N,end),l.id+' starts valid and ends solved');
  if(!l.yellowTop) check(end.slice(0,N*N).every(c=>c==='W'),l.id+' finishes with white on top');
  else check(end.slice(3*N*N,4*N*N).every(c=>c==='W'),l.id+' finishes with white on bottom');
}
for(const id of ['3x3-4-middle-layer','2x2-3-yellow-face']) {
  const l=[...LESSONS_3x3,...LESSONS_2x2].find(x=>x.id===id);
  const N=l.size, start=lessonStartState(l), after=lessonStateAfter(l,1);
  check(l.demoMoves[0]===FLIP && start.slice(0,N*N).every(c=>c==='W') && after.slice(3*N*N,4*N*N).every(c=>c==='W'),id+' shows flip after white layer');
}
check(LESSONS_3x3[5].algorithm.join(' ')==="R U R' U R U2 R'",'Sune algorithm preserved');
check(LESSONS_3x3[3].algorithm.join(' ')==="U R U' R' U' F' U F",'Middle layer algorithm preserved');

console.log(`ALL SOLVER TESTS PASSED! (${passed} assertions)`);
