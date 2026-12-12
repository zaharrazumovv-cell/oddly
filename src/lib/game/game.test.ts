import {describe,it,expect} from "vitest";
import {scoreFromKnown,rarityForScore,eloDelta,calculateMatchWinner} from "./scoring";
import {matchAnswer} from "./matching";
import {normalizeAnswer,switchKeyboardLayout} from "./normalize";
const answers=[
{id:"moscow",display:"Москва",normalized:"москва",aliases:["Москве","Москвой"],stemKey:"москв",known:99},
{id:"trav",display:"Травалатор",normalized:"травалатор",aliases:[],known:45},
{id:"oman",display:"Оман",normalized:"оман",aliases:[],known:65},
{id:"iran",display:"Иран",normalized:"иран",aliases:[],known:80}
];
describe("score and Elo",()=>{
 it("calculates rarity",()=>{expect(scoreFromKnown(91)).toBe(10);expect(scoreFromKnown(6)).toBe(95);expect(rarityForScore(100).label).toBe("Уникум");});
 it("calculates Elo",()=>expect(eloDelta(1000,1000,1)).toBe(16));
 it("resolves tiebreak",()=>expect(calculateMatchWinner([90,90],[20,30])).toBe(1));
});
describe("normalization and matching",()=>{
 it("normalizes ё and punctuation",()=>expect(normalizeAnswer("Ёлка!!!")).toBe("елка"));
 it("switches keyboard layout",()=>expect(switchKeyboardLayout("Vjcrdf")).toBe("москва"));
 it("accepts typo",()=>expect(matchAnswer("траалатор",answers).kind).toBe("typo"));
 it("does not confuse Oman and Iran",()=>{expect(matchAnswer("оман",[answers[3]]).kind).toBe("unknown");expect(matchAnswer("иран",[answers[2]]).kind).toBe("unknown");});
 it("detects repeated exact answer",()=>expect(matchAnswer("Москва",answers,{usedAnswerIds:new Set(["moscow"])}).kind).toBe("duplicate"));
 it("does not fuzzy-match short words",()=>expect(matchAnswer("омн",answers).kind).toBe("unknown"));
});
