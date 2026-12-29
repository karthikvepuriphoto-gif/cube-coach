// Instructions for looking at each face, starting with White on top and Green in front.
import { FACES, COLORS, SOLVED_FACE_COLOR } from './cube-model.js';

export const ENTRY_GUIDE = {
  F: {
    name: 'Front', above:'U', below:'D', left:'L', right:'R',
    how: 'Start with White on top and Green facing you. Copy the face looking at you.',
  },
  R: {
    name: 'Right', above:'U', below:'D', left:'F', right:'B',
    how: 'Keep White on top and turn the whole cube to the left once so Red faces you. Green should now be on your left.',
  },
  B: {
    name: 'Back', above:'U', below:'D', left:'R', right:'L',
    how: 'Keep White on top and turn the whole cube to the left twice (or to the right twice) so Blue faces you. Red should now be on your left and Orange on your right.',
  },
  L: {
    name: 'Left', above:'U', below:'D', left:'B', right:'F',
    how: 'Keep White on top and turn the whole cube to the right once so Orange faces you. Green should now be on your right.',
  },
  U: {
    name: 'Top', above:'B', below:'F', left:'L', right:'R',
    how: 'Start with White on top and Green facing you. Tip the top toward you until White faces you. Blue should be above White, and Green should be below it.',
  },
  D: {
    name: 'Bottom', above:'F', below:'B', left:'L', right:'R',
    how: 'Start with White on top and Green facing you. Turn the bottom to face you by tilting the top away from you, so the Green front goes up and over the top. Do not turn it sideways. Green should be right above Yellow, and Blue below it.',
  },
};

// Indices of the neighboring stickers touching each side, read in the same
// direction as the corresponding edge of the selected face.
export function neighborIndices(N, face) {
  const at=(f,r,c)=>FACES.indexOf(f)*N*N+r*N+c;
  const m=N-1;
  const range=Array.from({length:N},(_,i)=>i);
  switch(face) {
    case 'F': return {
      above:range.map(i=>at('U',m,i)), below:range.map(i=>at('D',0,i)),
      left:range.map(i=>at('L',i,m)), right:range.map(i=>at('R',i,0)) };
    case 'R': return {
      above:range.map(i=>at('U',m-i,m)), below:range.map(i=>at('D',i,m)),
      left:range.map(i=>at('F',i,m)), right:range.map(i=>at('B',i,0)) };
    case 'B': return {
      above:range.map(i=>at('U',0,m-i)), below:range.map(i=>at('D',m,m-i)),
      left:range.map(i=>at('R',i,m)), right:range.map(i=>at('L',i,0)) };
    case 'L': return {
      above:range.map(i=>at('U',i,0)), below:range.map(i=>at('D',m-i,0)),
      left:range.map(i=>at('B',i,m)), right:range.map(i=>at('F',i,0)) };
    case 'U': return {
      above:range.map(i=>at('B',0,m-i)), below:range.map(i=>at('F',0,i)),
      left:range.map(i=>at('L',0,i)), right:range.map(i=>at('R',0,m-i)) };
    case 'D': return {
      above:range.map(i=>at('F',m,i)), below:range.map(i=>at('B',m,m-i)),
      left:range.map(i=>at('L',m,m-i)), right:range.map(i=>at('R',m,i)) };
  }
}

export function faceName(face) {
  return `${ENTRY_GUIDE[face].name} (${COLORS[SOLVED_FACE_COLOR[face]].name})`;
}
