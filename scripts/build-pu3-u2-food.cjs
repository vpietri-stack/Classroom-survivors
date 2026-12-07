"use strict";
// The runtime gets one small deterministic data script, with no network fetch
// needed to register the preview or start its isolated study session.
const fs = require("node:fs"), path = require("node:path");
const root = path.resolve(__dirname,"..");
const base = "preview_notes_assets/pu3-u2-food/";
const read = name => JSON.parse(fs.readFileSync(path.join(root,base,name),"utf8").replace(/^\uFEFF/,""));
const source=read("authoring.json"), original=read("article-data.json"), raw=read("breakfast-data.json");
const rawChunks=fs.existsSync(path.join(root,base,"macro-chunks.json")) ? read("macro-chunks.json") : {};
const seen=new Set();
const search = [
"macronutrient[s]?", "protein", "carbohydrate[s]?|carbs", "fat[s]?", "energy", "muscles?",
"a meal", "sweet drinks?", "once in a while", "street stalls?", "(?:the most )?popular", "soya milk",
"youtiao", "fried doughnuts?", "dip\\s+them\\s+into", "prefer", "rice noodles", "buns with meat"
];
const words=source.vocab.map(([text,zh],i)=> {
 const n=String(i+1).padStart(2,"0");
 return {id:"vocab-"+n,text,zh,audio:base+"vocab-"+n+".mp3",image:base+"art-word-"+n+".webp",pattern:search[i]};
});
function qualify(item) {
 if(seen.has(item.id)) throw new Error("Duplicate audio cue: "+item.id);
 seen.add(item.id);
 return {...item,audio:base+item.audio,chunks:item.chunks||rawChunks[item.id]||[]};
}
for(const s of original){
 s.key=s.image.replace(/^article-|\.webp$/g,"");
 s.sentences=s.sentences.map(qualify);
}
const toPixels=([x,y,w,h])=>[x*raw.width,y*raw.height,w*raw.width,h*raw.height];
const breakfast={
 key:"breakfast",title:"Power Up 3, Pupil’s Book p. 25",image:raw.image,dimensions:[raw.width,raw.height],
 sentences:raw.sentences.map(s=>qualify({...s,hotspots:s.boxes.map(toPixels)})),
 gaps:raw.gaps.map(g=>g.parts.flatMap(part=>part.boxes.map((box,i)=>[...toPixels(box),part.fragments?.[i]||part.answer]))),
 answers:raw.gaps.map(g=>g.answer)
};
const foods=[
 ["Chicken breast",["Chicken","breast"],215,281],["Lean white fish",["Lean fish"],206,413],
 ["Cooked rice",["Cooked","rice"],785,281],["Banana",["Banana"],794,413],
 ["Olive oil",["Olive oil"],405,688],["Sunflower oil",["Sunflower oil"],595,688],
 ["Cooked beans",["Cooked beans"],500,151],["Lentils",["Lentils"],500,240],
 ["Salmon",["Salmon"],276,516],["Pork belly",["Pork","belly"],374,519],
 ["Potato chips",["Potato","chips"],626,519],["Doughnut",["Doughnut"],724,516],
 ["Whole milk",["Whole","milk"],443,390],["Plain full-fat yogurt",["Full-fat","yogurt"],557,390]
].map(([name,lines,x,y])=>({name,lines,x,y}));
const examples=[
 ["Chicken breast",["Protein"],["660 kJ","31 g","3.6 g","0 g","70 mg"],[8,52,6,0,4],"Chicken breast gives us a lot of protein and only a little fat."],
 ["Cooked rice",["Carbohydrate"],["519 kJ","2.5 g","0 g","28 g","0 mg"],[6,4,0,9,0],"Cooked rice gives us mostly carbs, with a little protein."],
 ["Olive oil",["Fat"],["3,700 kJ","0 g","100 g","0 g","0 mg"],[44,0,167,0,0],"Olive oil gives us fat. It has no protein or carbs."],
 ["Cooked beans",["Protein","Carbohydrate"],["498 kJ","8 g","0.6 g","20 g","5 mg"],[6,13,1,7,0],"Cooked beans give us carbs and protein, with very little fat."],
 ["Salmon",["Protein","Fat"],["784 kJ","20 g","12 g","0 g","300 mg"],[9,33,20,0,15],"This canned salmon gives us both protein and fat."],
 ["Potato chips",["Carbohydrate","Fat"],["2,244 kJ","6 g","34 g","52 g","500 mg"],[27,10,57,17,25],"In chips, the potato gives us carbs and the oil gives us fat."],
 ["Whole milk",["Protein","Carbohydrate","Fat"],["266 kJ","3.2 g","3.5 g","4.8 g","45 mg"],[3,5,6,2,2],"Whole milk gives us all three: protein, carbs, and fat."],
 // Rounded per-100-g teaching examples; real values vary with recipe and preparation.
 ["Lean white fish", ["Protein"], ["372 kJ", "19.9 g", "0.7 g", "0 g", "78 mg"], [4, 33, 1, 0, 4], "Lean white fish gives us protein for our muscles, with very little fat."],
 ["Banana", ["Carbohydrate"], ["372 kJ", "1.1 g", "0.3 g", "22.8 g", "1 mg"], [4, 2, 1, 8, 0], "A banana gives us mostly carbs, which give us energy."],
 ["Sunflower oil", ["Fat"], ["3,700 kJ", "0 g", "100 g", "0 g", "0 mg"], [44, 0, 167, 0, 0], "Sunflower oil gives us fat. Fat gives us energy, too."],
 ["Lentils", ["Protein", "Carbohydrate"], ["485 kJ", "9 g", "0.4 g", "20.1 g", "2 mg"], [6, 15, 1, 7, 0], "Lentils give us carbs for energy and protein for our muscles."],
 ["Pork belly", ["Protein", "Fat"], ["2,167 kJ", "9.3 g", "53 g", "0 g", "32 mg"], [26, 16, 88, 0, 2], "Pork belly gives us protein and a lot of fat."],
 ["Doughnut", ["Carbohydrate", "Fat"], ["1,782 kJ", "5.2 g", "22.9 g", "51 g", "402 mg"], [21, 9, 38, 17, 20], "A doughnut gives us carbs from flour and sugar, and fat from oil."],
 ["Plain full-fat yogurt", ["Protein", "Carbohydrate", "Fat"], ["255 kJ", "3.5 g", "3.3 g", "4.7 g", "46 mg"], [3, 6, 6, 2, 2], "Plain full-fat yogurt gives us protein, carbs, and fat."],
].map(([name,highlighted,amounts,pct,explanation])=>({name,highlighted,values:amounts.map((a,i)=>[a,pct[i]+"%"]),explanation}));
const tapAudio=fs.existsSync(path.join(root,base,"tap-audio.json")) ? read("tap-audio.json") : {};
const data={assets:base,words,original,breakfast,foods,examples,tapAudio};
const footer=`
PU3FoodLesson.words.forEach(w => { w.search = new RegExp("\\\\b(?:" + w.pattern + ")\\\\b", "i"); });
if (window.registerScannedArticleStudy) {
    const l=PU3FoodLesson;
    const words=l.words.map(w => [w.text,w.zh,w.id,w.image]);
    const audio=new Map(l.words.map(w => [w.text,w.audio]));
    window.registerScannedArticleStudy({
        words, wordAudio:text=>audio.get(text),
        sections:[...l.original.slice(0,4),l.breakfast],
    },{
        id:"pu3-u2-p24-food",context:{book:"PU3",unit:"2",page:"24"},
        assets:l.assets, scanLabel:"Power Up 3 Unit 2 · pp. 24–25",
        instructions:"把词放进合适的空格。确认后会检查这整段。"
    });
}
`;
fs.writeFileSync(path.join(root,"pu3_u2_food_lesson.js"),"// Generated by scripts/build-pu3-u2-food.cjs\nwindow.PU3FoodLesson = "+JSON.stringify(data,null,2)+";\n"+footer);
