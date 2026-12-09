(function (root) {
  'use strict';
  const lesson = {
    id: "pu2-u8-p100", book: 'PU2', title: 'Road Safety', label: "PU2 Unit 8 pp.100–101", assetBase: "pu2_u8_p100_assets/",
    pages: [
      { title: "A Safer Street · 更安全的街道", width: 1055, height: 1491, file: "poster-1.webp", hotspots: [
        {"clip":"title-01","rect":[255,5,550,60],"kind":"sentence"},
        {"clip":"vocab-01","rect":[387,287,224,260],"kind":"word"},
        {"clip":"sentence-01","rect":[16,287,359,260],"kind":"sentence"},
        {"clip":"sentence-01","rect":[623,287,415,260],"kind":"sentence"},
        {"clip":"vocab-02","rect":[387,595,223,79],"kind":"word"},
        {"clip":"vocab-03","rect":[387,674,223,79],"kind":"word"},
        {"clip":"sentence-02","rect":[16,579,359,252],"kind":"sentence"},
        {"clip":"sentence-02","rect":[623,579,415,252],"kind":"sentence"},
        {"clip":"vocab-04","rect":[387,864,224,284],"kind":"word"},
        {"clip":"sentence-03","rect":[16,864,359,284],"kind":"sentence"},
        {"clip":"sentence-03","rect":[623,864,415,284],"kind":"sentence"},
        {"clip":"vocab-05","rect":[387,1184,224,285],"kind":"word"},
        {"clip":"sentence-04","rect":[16,1184,359,285],"kind":"sentence"},
        {"clip":"sentence-04","rect":[623,1184,415,285],"kind":"sentence"}
      ] },
      { title: "Around the Street · 街道上的其他地方和物品", width: 1055, height: 1491, file: "poster-2.webp", hotspots: [
        {"clip":"title-02","rect":[175,5,700,60],"kind":"sentence"},
        {"clip":"vocab-06","rect":[388,288,199,265],"kind":"word"},
        {"clip":"sentence-05","rect":[16,288,360,265],"kind":"sentence"},
        {"clip":"sentence-05","rect":[599,288,439,265],"kind":"sentence"},
        {"clip":"vocab-07","rect":[388,587,199,253],"kind":"word"},
        {"clip":"sentence-06","rect":[16,587,360,253],"kind":"sentence"},
        {"clip":"sentence-06","rect":[599,587,439,253],"kind":"sentence"},
        {"clip":"vocab-08","rect":[388,872,199,249],"kind":"word"},
        {"clip":"sentence-07","rect":[16,872,360,249],"kind":"sentence"},
        {"clip":"sentence-07","rect":[599,872,439,249],"kind":"sentence"},
        {"clip":"vocab-09","rect":[388,1154,199,316],"kind":"word"},
        {"clip":"sentence-08","rect":[16,1154,360,316],"kind":"sentence"},
        {"clip":"sentence-08","rect":[599,1154,439,316],"kind":"sentence"}
      ] },
      { title: "Cross Safely · 安全过马路", width: 1055, height: 1491, file: "poster-3.webp", hotspots: [
        {"clip":"title-03","rect":[266,5,525,60],"kind":"sentence"},
        {"clip":"vocab-10","rect":[380,290,226,203],"kind":"word"},
        {"clip":"sentence-09","rect":[16,290,352,203],"kind":"sentence"},
        {"clip":"sentence-09","rect":[618,290,420,203],"kind":"sentence"},
        {"clip":"vocab-11","rect":[380,527,226,211],"kind":"word"},
        {"clip":"sentence-10","rect":[16,527,352,211],"kind":"sentence"},
        {"clip":"sentence-10","rect":[618,527,420,211],"kind":"sentence"},
        {"clip":"vocab-12","rect":[380,769,226,208],"kind":"word"},
        {"clip":"sentence-11","rect":[16,769,352,208],"kind":"sentence"},
        {"clip":"sentence-11","rect":[618,769,420,208],"kind":"sentence"},
        {"clip":"vocab-13","rect":[380,1008,226,196],"kind":"word"},
        {"clip":"sentence-12","rect":[16,1008,352,196],"kind":"sentence"},
        {"clip":"sentence-12","rect":[618,1008,420,196],"kind":"sentence"},
        {"clip":"vocab-14","rect":[380,1244,225,44],"kind":"word"},
        {"clip":"vocab-15","rect":[380,1288,225,66],"kind":"word"},
        {"clip":"sentence-13","rect":[16,1239,352,232],"kind":"sentence"},
        {"clip":"sentence-13","rect":[618,1239,420,232],"kind":"sentence"}
      ] }
    ],
    clips: {
      "title-01": {"text":"A Safer Street","translation":"更安全的街道","kind":"sentence","audio":"pu2_u8_p100_assets/audio/title-01.mp3"},
      "sentence-01": {"text":"We walk on the pavement.","translation":"我们在人行道上走。","kind":"sentence","audio":"pu2_u8_p100_assets/audio/sentence-01.mp3"},
      "vocab-01": {"text":"pavement","translation":"人行道","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-01.mp3"},
      "sentence-02": {"text":"We cross the road at the pedestrian crossing.","translation":"我们从人行横道过马路。","kind":"sentence","audio":"pu2_u8_p100_assets/audio/sentence-02.mp3"},
      "vocab-02": {"text":"pedestrian crossing","translation":"人行横道","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-02.mp3"},
      "vocab-03": {"text":"zebra crossing","translation":"人行横道","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-03.mp3"},
      "sentence-03": {"text":"We wait for the green light and check that it’s safe to cross.","translation":"我们等到绿灯亮起，确认安全后再过马路。","kind":"sentence","audio":"pu2_u8_p100_assets/audio/sentence-03.mp3"},
      "vocab-04": {"text":"traffic lights","translation":"交通信号灯","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-04.mp3"},
      "sentence-04": {"text":"Street lamps help us see at night.","translation":"路灯让我们在夜里看得清楚。","kind":"sentence","audio":"pu2_u8_p100_assets/audio/sentence-04.mp3"},
      "vocab-05": {"text":"street lamp","translation":"路灯","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-05.mp3"},
      "title-02": {"text":"Around the Street","translation":"街道上的其他地方和物品","kind":"sentence","audio":"pu2_u8_p100_assets/audio/title-02.mp3"},
      "sentence-05": {"text":"Cars drive on the road.","translation":"汽车在车行道上行驶。","kind":"sentence","audio":"pu2_u8_p100_assets/audio/sentence-05.mp3"},
      "vocab-06": {"text":"road","translation":"道路；这里指车行道","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-06.mp3"},
      "sentence-06": {"text":"This road sign tells drivers to slow down.","translation":"这个道路标志提醒司机减速。","kind":"sentence","audio":"pu2_u8_p100_assets/audio/sentence-06.mp3"},
      "vocab-07": {"text":"road sign","translation":"道路标志","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-07.mp3"},
      "sentence-07": {"text":"Put your rubbish in the litter bin.","translation":"把垃圾扔进垃圾桶。","kind":"sentence","audio":"pu2_u8_p100_assets/audio/sentence-07.mp3"},
      "vocab-08": {"text":"litter bin","translation":"垃圾桶","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-08.mp3"},
      "sentence-08": {"text":"We can sit on the bench while we wait for the bus.","translation":"我们可以坐在长椅上等公交车。","kind":"sentence","audio":"pu2_u8_p100_assets/audio/sentence-08.mp3"},
      "vocab-09": {"text":"bench","translation":"长椅","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-09.mp3"},
      "title-03": {"text":"Cross Safely","translation":"安全过马路","kind":"sentence","audio":"pu2_u8_p100_assets/audio/title-03.mp3"},
      "sentence-09": {"text":"We cross the road when it’s safe.","translation":"确认安全后，我们再过马路。","kind":"sentence","audio":"pu2_u8_p100_assets/audio/sentence-09.mp3"},
      "vocab-10": {"text":"cross the road","translation":"过马路","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-10.mp3"},
      "sentence-10": {"text":"Stop, look and listen before you cross.","translation":"过马路前，先停下来、看一看、听一听。","kind":"sentence","audio":"pu2_u8_p100_assets/audio/sentence-10.mp3"},
      "vocab-11": {"text":"stop, look and listen","translation":"停下来、看一看、听一听","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-11.mp3"},
      "sentence-11": {"text":"Hold a grown-up’s hand when you cross the road.","translation":"过马路时，要牵着大人的手。","kind":"sentence","audio":"pu2_u8_p100_assets/audio/sentence-11.mp3"},
      "vocab-12": {"text":"hold a grown-up’s hand","translation":"牵着大人的手","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-12.mp3"},
      "sentence-12": {"text":"You mustn’t run across the road.","translation":"不可以跑着过马路。","kind":"sentence","audio":"pu2_u8_p100_assets/audio/sentence-12.mp3"},
      "vocab-13": {"text":"run across the road","translation":"跑着过马路","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-13.mp3"},
      "sentence-13": {"text":"Carry your ball in the street. Don’t play with it there.","translation":"在街上要抱着球走，不要在街上玩球。","kind":"sentence","audio":"pu2_u8_p100_assets/audio/sentence-13.mp3"},
      "vocab-14": {"text":"carry a ball","translation":"抱着球走","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-14.mp3"},
      "vocab-15": {"text":"play with a ball","translation":"玩球","kind":"word","audio":"pu2_u8_p100_assets/audio/vocab-15.mp3"}
    }
  };
  if (typeof module === 'object' && module.exports) module.exports = lesson;
  if (root) root.InteractiveNotesData = lesson;
})(typeof window !== 'undefined' ? window : globalThis);
