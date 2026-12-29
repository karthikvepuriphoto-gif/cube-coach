import { FACES, COLOR_ORDER, CORNERS_3x3, CORNERS_2x2, EDGES_3x3, validateCube } from './cube-model.js';
import { faceName } from './entry-guide.js';

function transformed(state,N,fi,type) {
  const s=state.slice(), m=N-1;
  for(let r=0;r<N;r++) for(let c=0;c<N;c++) {
    let rr=r,cc=c;
    if(type==='clockwise'){rr=c;cc=m-r;}
    else if(type==='upside down'){rr=m-r;cc=m-c;}
    else if(type==='counter-clockwise'){rr=m-c;cc=r;}
    else if(type==='left-to-right mirror'){rr=r;cc=m-c;}
    else if(type==='top-to-bottom mirror'){rr=m-r;cc=c;}
    s[fi*N*N+rr*N+cc]=state[fi*N*N+r*N+c];
  }
  return s;
}

// Count pieces that cannot exist on a real cube. Used as a fallback to find
// the face shared by the most problematic pieces.
function pieceProblems(N,state,face) {
  const corners=N===3?CORNERS_3x3:CORNERS_2x2;
  const opposites={W:'Y',Y:'W',G:'B',B:'G',R:'O',O:'R'};
  const fi=FACES.indexOf(face);
  const pieces=N===3?[...corners,...EDGES_3x3]:corners;
  let bad=0;
  const seen=new Map();
  for(const p of pieces){
    const key=p.map(i=>state[i]).sort().join('');
    seen.set(key,(seen.get(key)||0)+1);
  }
  for(const p of pieces){
    if(!p.some(i=>Math.floor(i/(N*N))===fi))continue;
    const cs=p.map(i=>state[i]);
    let invalid=false;
    for(let a=0;a<cs.length;a++)for(let b=a+1;b<cs.length;b++)
      if(cs[a]===cs[b]||opposites[cs[a]]===cs[b])invalid=true;
    if(seen.get(cs.slice().sort().join(''))>1)invalid=true;
    if(invalid)bad++;
  }
  return bad;
}

export function diagnoseCube(N,state,validation=validateCube(N,state)) {
  if(validation.valid)return validation;
  if(!Array.isArray(state)||state.length!==6*N*N||state.some(c=>!COLOR_ORDER.includes(c)))return validation;
  if(COLOR_ORDER.some(c=>state.filter(x=>x===c).length!==N*N))return validation;

  const order=[3,5,4,1,0,2]; // Bottom, Back, Left, Right, Top, Front
  const candidates=[];
  for(const fi of order){
    for(const type of ['clockwise','upside down','counter-clockwise','left-to-right mirror','top-to-bottom mirror']){
      const s=transformed(state,N,fi,type);
      if(validateCube(N,s).valid)candidates.push({face:FACES[fi],type});
    }
  }

  // A single twisted corner or flipped edge: locate the exact piece.
  const local = [];
  const corners = N === 3 ? CORNERS_3x3 : CORNERS_2x2;
  for (const c of corners) {
    for (const reverse of [false, true]) {
      const t = state.slice();
      const [a,b,d] = c;
      if (!reverse) { t[a]=state[b]; t[b]=state[d]; t[d]=state[a]; }
      else { t[a]=state[d]; t[b]=state[a]; t[d]=state[b]; }
      if (validateCube(N,t).valid) local.push({piece:c,kind:'corner'});
    }
  }
  if (N === 3) {
    for (const e of EDGES_3x3) {
      const t=state.slice();
      [t[e[0]],t[e[1]]] = [t[e[1]],t[e[0]]];
      if(validateCube(N,t).valid) local.push({piece:e,kind:'edge'});
    }
  }

  let face=null, detail='';
  if(candidates.length){
    face=candidates[0].face;
    const t=candidates[0].type;
    detail=t.includes('mirror')
      ? 'Those stickers look like they may have been entered as a mirror image.'
      : `That face looks like it may have been entered turned ${t==='upside down'?'upside down':t}.`;
  } else {
    // Try correcting two stickers, giving priority to mistakes on the same face.
    const scores=new Array(6).fill(0);
    const pairScores=new Map();
    const s=state.slice();
    for(let a=0;a<s.length;a++)for(let b=a+1;b<s.length;b++){
      if(s[a]===s[b])continue;
      if(N===3&&(a%9===4||b%9===4))continue;
      [s[a],s[b]]=[s[b],s[a]];
      const valid=validateCube(N,s).valid;
      [s[a],s[b]]=[s[b],s[a]];
      if(valid){
        const fa=Math.floor(a/(N*N)),fb=Math.floor(b/(N*N));
        const w=fa===fb?3:1;
        scores[fa]+=w;
        if(fa!==fb)scores[fb]+=w;
        pairScores.set(fa,(pairScores.get(fa)||0)+1);
        if(fa!==fb)pairScores.set(fb,(pairScores.get(fb)||0)+1);
      }
    }
    let best=0;
    for(const fi of order)if(scores[fi]>best){best=scores[fi];face=FACES[fi];}
    if(face){
      const others=order.filter(fi=>FACES[fi]!==face&&scores[fi]>0).sort((a,b)=>scores[b]-scores[a]);
      detail='Two stickers here may be in the wrong places.';
      if(others.length)detail+=` Also compare it with ${faceName(FACES[others[0]])}.`;
    }
  }

  if(!face && local.length){
    const pick=local[0];
    const faces=pick.piece.map(i=>FACES[Math.floor(i/(N*N))]);
    face=order.map(fi=>FACES[fi]).find(f=>faces.includes(f));
    const names=faces.map(f=>faceName(f)).join(', ');
    detail = pick.kind === 'corner'
      ? 'Check the ' + pick.kind + ' where these faces meet: ' + names + '. One of them may have been copied in the wrong order.'
      : 'Check the edge where these faces meet: ' + names + '. One of them may have been copied in the wrong order.';
  }

  if(!face){
    let best=0;
    for(const fi of order){
      const n=pieceProblems(N,state,FACES[fi]);
      if(n>best){best=n;face=FACES[fi];}
    }
  }
  if(!face){
    face='D';
    detail='Check the Bottom and Back faces first, because they are the easiest to copy upside down.';
  }
  return {
    ...validation,
    suspectFace:face,
    reason:`${validation.reason.replace(/ (Check your|Double-check| Check).*$/,'')} Most likely face to re-check: ${faceName(face)}. ${detail} Follow the face guide and copy that face again.`.replace(/\s+/g,' ').trim(),
  };
}
