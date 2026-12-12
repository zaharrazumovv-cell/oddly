import {normalizeAnswer,switchKeyboardLayout} from "./normalize";
import {stemRussian} from "./stemmer";
export interface AnswerCandidate{id:string;display:string;normalized:string;aliases:string[];stemKey?:string|null;known:number}
export type MatchResult={kind:"exact"|"stem"|"layout"|"typo"|"prefix";candidate:AnswerCandidate;cost:number}|{kind:"ambiguous";candidates:AnswerCandidate[];cost:number}|{kind:"unknown"}|{kind:"duplicate";candidate:AnswerCandidate;cost:number};
const PHONETIC=new Set(["о:а","а:о","е:и","и:е","ы:и","и:ы","з:с","с:з","б:п","п:б","в:ф","ф:в","г:к","к:г","д:т","т:д","ж:ш","ш:ж","ь:ъ","ъ:ь"]);
const NEAR:Record<string,string>={й:"цф",ц:"йукы",у:"цкенг",к:"уеап",е:"кнгп",н:"егшр",г:"ншол",ш:"гщлд",щ:"шздж",з:"щхжэ",ф:"йывя",ы:"фвч",в:"ыафм",а:"впм",п:"аор",р:"полн",о:"рлд",л:"одж",д:"лжэ",я:"фыч",ч:"ясы",с:"чмит",м:"сить",и:"мтб",т:"имь",ь:"тб",б:"ь"};
function sub(a:string,b:string){if(a===b)return 0;if(NEAR[a]?.includes(b))return .6;if(PHONETIC.has(a+":"+b))return .5;return 1;}
export function weightedDamerauLevenshtein(a:string,b:string):number{
 const x=[...a],y=[...b],d=Array.from({length:x.length+1},()=>Array<number>(y.length+1).fill(0));
 for(let i=0;i<=x.length;i++)d[i][0]=i;for(let j=0;j<=y.length;j++)d[0][j]=j;
 for(let i=1;i<=x.length;i++)for(let j=1;j<=y.length;j++){
  d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+sub(x[i-1],y[j-1]));
  if(i>1&&j>1&&x[i-1]===y[j-2]&&x[i-2]===y[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+.5);
  if(i>1&&x[i-1]===x[i-2])d[i][j]=Math.min(d[i][j],d[i-1][j]+.4);
  if(j>1&&y[j-1]===y[j-2])d[i][j]=Math.min(d[i][j],d[i][j-1]+.4);
 }
 return d[x.length][y.length];
}
function threshold(n:number){return n<=3?0:n<=5?.6:n<=8?1.5:Math.min(2.5,n*.3);}
export function matchAnswer(raw:string,candidates:AnswerCandidate[],opts:{stopWords?:string[];usedAnswerIds?:Set<string>;stemmer?:(word:string)=>string}={}):MatchResult{
 const input=normalizeAnswer(raw,opts.stopWords);if(!input||input.length>80)return{kind:"unknown"};
 const exact=candidates.find(c=>[c.normalized,...c.aliases].some(v=>normalizeAnswer(v,opts.stopWords)===input));
 if(exact)return opts.usedAnswerIds?.has(exact.id)?{kind:"duplicate",candidate:exact,cost:0}:{kind:"exact",candidate:exact,cost:0};
 const layout=switchKeyboardLayout(input);
 if(layout){const c=candidates.find(x=>[x.normalized,...x.aliases].some(v=>normalizeAnswer(v,opts.stopWords)===normalizeAnswer(layout,opts.stopWords)));if(c)return opts.usedAnswerIds?.has(c.id)?{kind:"duplicate",candidate:c,cost:.1}:{kind:"layout",candidate:c,cost:.1};}
 if(input.length>3){
  const stemmer=opts.stemmer??stemRussian,stem=stemmer(input);
  const hits=candidates.filter(c=>[c.normalized,...c.aliases].some(v=>stemmer(normalizeAnswer(v,opts.stopWords))===stem)||c.stemKey===stem);
  if(hits.length===1)return opts.usedAnswerIds?.has(hits[0].id)?{kind:"duplicate",candidate:hits[0],cost:0}:{kind:"stem",candidate:hits[0],cost:0};
  if(hits.length>1)return{kind:"ambiguous",candidates:hits,cost:0};
 }
 const ranked=candidates.map(candidate=>({candidate,cost:Math.min(...[candidate.normalized,...candidate.aliases].map(v=>{const target=normalizeAnswer(v,opts.stopWords);if(input.length<=3||target.length<=3)return Infinity;if(input[0]!==target[0]&&sub(input[0],target[0])>=1)return Infinity;return weightedDamerauLevenshtein(input,target);}))})).filter(x=>x.cost<=threshold(x.candidate.normalized.length)).sort((a,b)=>a.cost-b.cost);
 if(ranked.length){const best=ranked[0],second=ranked[1];if(second&&second.cost-best.cost<.5)return{kind:"ambiguous",candidates:ranked.filter(x=>x.cost-best.cost<.5).map(x=>x.candidate),cost:best.cost};const used=opts.usedAnswerIds?.has(best.candidate.id)??false;if(used&&best.cost>threshold(best.candidate.normalized.length)/2)return{kind:"unknown"};return used?{kind:"duplicate",candidate:best.candidate,cost:best.cost}:{kind:"typo",candidate:best.candidate,cost:best.cost};}
 const prefix=candidates.filter(c=>c.normalized.length>=8&&c.normalized.startsWith(input)&&input.length/c.normalized.length>=.75);
 if(prefix.length===1)return{kind:"prefix",candidate:prefix[0],cost:.2};if(prefix.length>1)return{kind:"ambiguous",candidates:prefix,cost:.2};return{kind:"unknown"};
}
