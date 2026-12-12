import {newStemmer} from "snowball-stemmers";
const russian=newStemmer("russian");
export function stemRussian(value:string):string {
 return value.split(/\s+/).filter(Boolean).map(token=>russian.stem(token)).join(" ");
}
