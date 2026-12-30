(function (root) {
    'use strict';
    const phonicsNotes = ['a', 'b', 'c', 'd'].map((letter, index) => ({
        id: letter === 'd' ? 'phonics1-u2-p5' : `phonics1-u1-p${index + 1}`, book: 'Phonics1', unit: letter === 'd' ? '2' : '1', page: letter === 'd' ? '5' : String(index + 1), version: 1,
        title: `Phonics 1 · Unit ${letter === 'd' ? 2 : 1} · Page ${letter === 'd' ? 5 : index + 1} - ${letter.toUpperCase()} ${letter}`,
        reader: `phonics1_letter_notes.html?letter=${letter}`, wordCount: 4, exerciseCount: 4
    }));
    const think1Unit9Notes = [
        ['wild', '85', 'SB p.85', 'The Wild Side of Life（生活在荒野）'],
        ['extreme', '88', 'SB p.88', 'Extreme Nature!（大自然的极端现象）'],
        ['dialogue', '90', 'SB p.90', 'James, Gill and Alice（帮爱丽丝搬桌椅）'],
        ['community', '91', 'SB p.91', 'Life Competencies（社区互助）'],
        ['pole', 'WB-86', 'WB p.86', 'Pole to Pole（从北极到南极）'],
        ['email', 'WB-87', 'WB p.87', 'An email about a place（介绍一个地方的邮件）']
    ].map(([slug, page, label, title]) => ({
        id: 'think1-u9-' + slug, book: 'Think1', unit: '9', page, version: 1, libraryOnly: true,
        title: label + ' · ' + title, reader: 'think1_u9_reader.html?page=' + slug,
        thumbs: [{ label, src: 'images/notes_thumbs/think1-u9-' + slug + '.webp' }]
    }));
    const think1Unit10Notes = [
        ['travel-emails', '93', 'SB p.93', 'Ryan and Bettina’s travel emails（旅行邮件）'],
        ['town-forum', '96', 'SB p.96', 'The town forum（小镇论坛）'],
        ['mythical-places', '98', 'SB p.98', 'Mythical places around the world（世界各地的传说之地）'],
        ['cape-town-email', '99', 'SB p.99', 'An informal email: Cape Town（非正式邮件：开普敦）'],
        ['unusual-towns', 'WB-94', 'WB p.94', 'Unusual towns（不寻常的小镇）'],
        ['informal-email', 'WB-95', 'WB p.95', 'An informal email: Bristol（非正式邮件：布里斯托尔）']
    ].map(([slug, page, label, title]) => ({
        id: 'think1-u10-' + slug, book: 'Think1', unit: '10', page,
        ...(slug === 'town-forum' ? {version:2, wordCount:0, exerciseCount:7} : {version:1, libraryOnly:true}),
        title: label + ' · ' + title, reader: slug === 'town-forum' ? 'think1_u10_p96.html' : 'think1_u10_reader.html?page=' + slug,
        thumbs: [{ label, src: 'images/notes_thumbs/think1-u10-' + slug + '.webp' }]
    }));
    const catalog = [...phonicsNotes, ...think1Unit9Notes, ...think1Unit10Notes,
        { id: 'think1-u10-p97', book: 'Think1', unit: '10', page: '97', version: 1,
          listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true, regularStudyPage: '96',
          title: 'SB p.97 · Compound Nouns and Adverbs（复合名词与副词）',
          reader: 'think1_u10_p97_notes.html', thumbs: [
              {label:'SB p.97',src:'images/notes_thumbs/think1-u10-p97-sb-p97.webp'},
              {label:'WB p.91',src:'images/notes_thumbs/think1-u10-p97-wb-p91.webp'},
              {label:'WB p.92',src:'images/notes_thumbs/think1-u10-p97-wb-p92.webp'},
              {label:'WB p.93',src:'images/notes_thumbs/think1-u10-p97-wb-p93.webp'}
          ] },
        { id: 'think1-u10-p94', book: 'Think1', unit: '10', page: '94', version: 1, listenOnly: true,
          startRegularStudy: true, regularStudyAssignedOnly: true,
          title: 'SB pp.94–95 · Places in Town, Plans and Invitations (城镇、计划与邀请)',
          reader: 'think1_u10_p94_notes.html', thumbs: [
              {label:'SB p.94',src:'think1_u10_p94_assets/textbook-p94.webp'},
              {label:'SB p.95',src:'think1_u10_p94_assets/textbook-p95.webp'}
          ] }, { id: 'phonics1-u1-picture-book-p4', kind: 'picture-book', storyTitle: 'The Big Bag', book: 'Phonics1', unit: '1', page: '4', version: 1, title: 'Phonics 1 · Unit 1 · Page 4 · The Big Bag（大包）', reader: 'phonics1_u1_picture_book_review.html', wordCount: 14, exerciseCount: 10 }, { id: 'pu1-u7-p88', book: 'PU1', unit: '7', page: '88', version: 1,
        title: 'Power Up 1 · Unit 7 · 第88页 · Body Power（身体的力量）', reader: 'pu1_u7_p88.html', wordCount: 21, exerciseCount: 3 },
        { id: 'pu3-u8-p100', book: 'PU3', unit: '8', page: '100', version: 1,
            title: 'Power Up 3 · Unit 8 · 第100–101页 · Home, sweet home（还是家里好）', reader: 'pu3_u8_p100.html', wordCount: 39, exerciseCount: 3 },
        { id: 'pu3-u4-p52-story', book: 'PU3', unit: '4', page: '52', version: 1, wordCount: 23, exerciseCount: 8, title: 'Power Up 3 · Unit 4 · pp.52–53 · The Story of Rama and Sita（罗摩和悉多的故事）', reader: 'pu3_u4_p52.html', thumbs: [{label:'PB p.52',src:'images/notes_thumbs/pu3-u4-p52-pb-p52.webp'},{label:'PB p.53',src:'images/notes_thumbs/pu3-u4-p52-pb-p53.webp'}] },
        { id: 'pu3-u4-p50-plants', book: 'PU3', unit: '4', page: '50', version: 1, wordCount: 37, exerciseCount: 6,
            title: 'Power Up 3 · Unit 4 · pp.50–51 · Plants（植物）',
            reader: 'pu3_u4_p50_plants.html',
            thumbs: [{label:'PB p.50',src:'images/notes_thumbs/pu3-u4-p50-pb-p50.webp'},
                     {label:'PB p.51',src:'images/notes_thumbs/pu3-u4-p50-pb-p51.webp'},
                     {label:'AB p.50',src:'images/notes_thumbs/pu3-u4-p50-ab-p50.webp'},
                     {label:'AB p.51',src:'images/notes_thumbs/pu3-u4-p50-ab-p51.webp'}] },
        { id: 'pu3-u2-p24-food', book: 'PU3', unit: '2', page: '24', version: 1,
            title: 'Power Up 3 · Unit 2 · pp.24–25 · Food and Breakfast (食物与早餐)',
            reader: 'pu3_u2_food.html', wordCount: 18, exerciseCount: 5,
            thumbs: [{label:'PB p.24',src:'images/notes_thumbs/pu3-u2-p24-pb-p24.webp'},
                     {label:'PB p.25',src:'images/notes_thumbs/pu3-u2-p24-pb-p25.webp'},
                     {label:'AB p.25',src:'images/notes_thumbs/pu3-u2-p24-ab-p25.webp'}] },
        { id: 'pu3-u8-p102-story', book: 'PU3', unit: '8', page: '102', version: 1,
            title: 'Power Up 3 · Unit 8 · 第102–103页 · The Road to Hope（去霍普镇的路）',
            reader: 'pu3_u8_p102.html', wordCount: 37, exerciseCount: 4,
            thumbs: [{ label: 'PB p.102', src: 'pu3_u8_p102_assets/textbook-p102.webp' }] },
        { id: 'pu1-u5-p64-story', book: 'PU1', unit: '5', page: '64', version: 1,
            title: 'Power Up 1 · Unit 5 · 第64–65页 · The twins and their robots（双胞胎和她们的机器人）',
            reader: 'pu1_u5_p64.html', wordCount: 15, exerciseCount: 5,
            thumbs: [{ label: 'PB p.64', src: 'pu1_u5_p64_assets/textbook-p64.webp' }] },
        { id: 'pu2-u5-p64-story', book: 'PU2', unit: '5', page: '64', version: 1,
            title: 'Power Up 2 · Unit 5 · 第64–65页 · Why the kangaroo has a pouch（袋鼠为什么有育儿袋）',
            reader: 'pu2_u5_p64.html', wordCount: 19, exerciseCount: 4,
            thumbs: [{ label: 'PB p.64', src: 'pu2_u5_p64_assets/textbook-p64.webp' }] },
        { id: 'pu1-u7-p90', book: 'PU1', unit: '7', page: '90', version: 1,
            title: 'Power Up 1 · Unit 7 · 第90–91页 · A good friend（一个好朋友）', reader: 'pu1_u7_p90.html', wordCount: 19, exerciseCount: 6 },
        {"id": "pu3-u9-p114", "book": "PU3", "unit": "9", "page": "114", "version": 1, "title": "Power Up 3 · Unit 9 · 第114–115页 · The Story of Popocatepetl and Iztaccihuatl（火山传说故事）", "reader": "pu3_u9_p114_story.html", "wordCount": 21, "exerciseCount": 3},
        { id: 'pu3-u9-p111', book: 'PU3', unit: '9', page: '111', version: 1,
        title: 'Power Up 3 · Unit 9 · 第111页 · -ed / -ing adjective endings（以 -ed 和 -ing 结尾的形容词）', reader: 'interactive_notes_poc.html' },
        { id: 'pu1-u5-p59', book: 'PU1', unit: '5', page: '59', version: 1,
        title: 'Power Up 1 · Unit 5 · 第59页 · Whose …?, possessive ’s & my/your/his/her/their（物主代词与名词所有格）', reader: 'pu1_u5_p59_notes.html' },
        { id: 'pu1-u5-p61', book: 'PU1', unit: '5', page: '61', version: 1,
        title: 'Power Up 1 · Unit 5 · 第60–61页 · Extension of toys & want/wants（玩具词汇拓展与 want/wants 用法）', reader: 'pu1_u5_p61_notes.html' },
        { id: 'pu1-u5-p63', book: 'PU1', unit: '5', page: '63', version: 1,
        title: 'Power Up 1 · Unit 5 · 第62–63页 · Shapes Around Us（形状词汇与机器人描述）', reader: 'pu1_u5_p63_notes.html' },
        { id: 'act3-u3-p20', book: 'Act3', unit: '3', page: '20', version: 1, replayAssignedStudy: true, strictPageStudy: true,
            title: 'Act 3 · Unit 3 · Page 20 · Counting at the playground（游乐场数量）',
            reader: 'act3_u3_p20_notes.html', thumbs: [{ src: 'images/notes_thumbs/act3-u3-p20-pb-p20.webp', label: '第20页' }] },
        { id: 'act3-u3-p19', book: 'Act3', unit: '3', page: '19', version: 1, replayAssignedStudy: true,
            title: 'Act 3 · Unit 3 · Page 19 Part 2 · Going to the Playground（去游乐场）',
            reader: 'act3_u3_p19_notes.html', thumbs: [{ src: 'act3_u3_p18_assets/textbook-p19.webp', label: '第19页' }] },
        { id: 'act3-u3-p18', book: 'Act3', unit: '3', page: '18', version: 1, replayAssignedStudy: true,
            title: 'Act 3 · Unit 3 · Page 19 Part 1 · Going to the Playground（去游乐场）',
            reader: 'act3_u3_p18_notes.html', thumbs: [{ src: 'act3_u3_p18_assets/textbook-p19.webp', label: '第19页' }] },
        { id: 'act3-u2-p14', book: 'Act3', unit: '2', page: '14', version: 1,
            title: 'Act 3 · Unit 2 · 第14页 · A new classmate（欢迎新同学）',
            reader: 'act3_u2_p14_notes.html', thumbs: [{ src: 'act3_u2_p14_assets/textbook-p14.webp', label: '第14页' }] },
        { id: 'act3-u2-p13', book: 'Act3', unit: '2', page: '13', version: 1,
            title: 'Act 3 · Unit 2 · 第13页 · School supplies（文具、颜色和大小）',
            reader: 'act3_u2_p13_notes.html', thumbs: [{ src: 'act3_u2_p13_assets/textbook-p13.webp', label: '第13页' }] },
        { id: 'act3-u2-p12', book: 'Act3', unit: '2', page: '12', version: 1,
            title: 'Act 3 · Unit 2 · 第12页 · Classroom instructions（课堂指令）',
            reader: 'act3_u2_p12_notes.html', thumbs: [{ src: 'act3_u2_p12_assets/textbook-p12.webp', label: '第12页' }] },
        { id: 'act3-u2-p11', book: 'Act3', unit: '2', page: '11', version: 1,
            title: 'Act 3 · Unit 2 · 第11页 · My or our?（认识我们的学校）',
            reader: 'act3_u2_p11_notes.html', thumbs: [{ src: 'act3_u2_p11_assets/textbook-p11.webp', label: '第11页' }] },
        { id: 'act3-u1-p6', book: 'Act3', unit: '1', page: '6', version: 1,
            title: 'Act 3 · Unit 1 · 第6页 · Places and people（去哪里，去见谁）',
            reader: 'act3_u1_p6_notes.html', thumbs: [{ src: 'act3_u1_p6_assets/textbook-p6.webp', label: '第6页' }] },
        { id: 'act3-u1-p5', book: 'Act3', unit: '1', page: '5', version: 1,
            title: 'Act 3 · Unit 1 · 第5页 · Jobs in town（城镇里的职业）',
            reader: 'act3_u1_p5_notes.html', thumbs: [{ src: 'act3_u1_p5_assets/textbook-p5.webp', label: '第5页' }] },
        { id: 'act3-u1-p4', book: 'Act3', unit: '1', page: '4', version: 1,
            title: 'Act 3 · Unit 1 · 第4页 · Where is it?（城镇地点与方位）',
            reader: 'act3_u1_p4_notes.html', thumbs: [{ src: 'act3_u1_p4_assets/textbook-p4.webp', label: '第4页' }] },
        { id: 'act3-u1-p3', book: 'Act3', unit: '1', page: '3', version: 1,
            title: 'Act 3 · Unit 1 · 第3页 · Where are you going?（问候与城镇里的地点）',
            reader: 'act3_u1_p3_notes.html', thumbs: [{ src: 'act3_u1_p3_assets/textbook-p3.webp', label: '第3页' }] },
        { id: 'pu1-u5-p66', book: 'PU1', unit: '5', page: '66', version: 1, listenOnly: true, startRegularStudy: true,
            title: 'Power Up 1 · Unit 5 · 第66页 · Streets, Spelling and Names（街道、拼写和姓名）',
            reader: 'pu1_u5_p66_notes.html',
            thumbs: [{ label: 'PB p.66', src: 'images/notes_thumbs/pu1-u5-p66-pb-p66.webp' },
                { label: 'AB p.66', src: 'images/notes_thumbs/pu1-u5-p66-ab-p66.webp' }] },
        { id: 'pu1-u8-p95', book: 'PU1', unit: '8', page: '95', version: 1, listenOnly: true,
            title: 'Power Up 1 · Unit 8 · 第95页 · At home（家里的房间与物品）', reader: 'pu1_u8_p95_notes.html', thumbs: [{ label: 'PB p.95', src: 'images/notes_thumbs/pu1-u8-p95-pb-p95.webp' }, { label: 'AB p.95', src: 'images/notes_thumbs/pu1-u8-p95-ab-p95.webp' }] },
        { id: 'pu1-u7-p87', book: 'PU1', unit: '7', page: '87', version: 1,
        title: 'Power Up 1 · Unit 7 · 第86–87页 · Sports verbs & can for permission（运动动词与 can 表示请求许可）', reader: 'pu1_u7_p87_notes.html' },
        { id: 'pu1-u6-p69', book: 'PU1', unit: '6', page: '69', version: 1,
            listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            title: 'Power Up 1 · Unit 6 · 第69页 · A Day Out（出游）', reader: 'pu1_u6_p69_notes.html',
            thumbs: [{ label: 'PB p.69', src: 'images/notes_thumbs/pu1-u6-p69-pb-p69.webp' },
                { label: 'AB p.69', src: 'images/notes_thumbs/pu1-u6-p69-ab-p69.webp' }] },
        { id: 'pu1-u6-p71', book: 'PU1', unit: '6', page: '71', version: 1,
            listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            title: 'Power Up 1 · Unit 6 · 第71页 · There is / There are (有……、没有……)', reader: 'pu1_u6_p71_notes.html',
            thumbs: [{ label: 'PB p.71', src: 'images/notes_thumbs/pu1-u6-p71-pb-p71.webp' },
                { label: 'AB p.71', src: 'images/notes_thumbs/pu1-u6-p71-ab-p71.webp' }] },
        { id: 'pu1-u6-p72', book: 'PU1', unit: '6', page: '72', version: 1,
            listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            title: 'Power Up 1 · Unit 6 · p.72 · Zoo Animals (动物园里的动物)', reader: 'pu1_u6_p72_notes.html',
            thumbs: [{ label: 'PB p.72', src: 'images/notes_thumbs/pu1-u6-p72-pb-p72.webp' },
                { label: 'AB p.72', src: 'images/notes_thumbs/pu1-u6-p72-ab-p72.webp' }] },
        { id: 'pu1-u6-p73', book: 'PU1', unit: '6', page: '73', version: 1,
            listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            title: 'Power Up 1 · Unit 6 · p.73 · Let\'s! (一起……吧！)', reader: 'pu1_u6_p73_notes.html',
            thumbs: [{ label: 'PB p.73', src: 'images/notes_thumbs/pu1-u6-p73-pb-p73.webp' },
                { label: 'AB p.73', src: 'images/notes_thumbs/pu1-u6-p73-ab-p73.webp' }] },
        { id: 'pu1-u7-p83', book: 'PU1', unit: '7', page: '83', version: 1,
            title: 'Power Up 1 · Unit 7 · 第83页 · Sports and Hobbies（运动与爱好）',
            reader: 'pu1_u7_p83_notes.html', thumbs: [{ src: 'pu1_u7_p83_assets/textbook-p83.webp', label: 'PB p.83' }] },
        { id: 'pu1-u7-p85', book: 'PU1', unit: '7', page: '85', version: 1,
        title: 'Power Up 1 · Unit 7 · 第85页 · Present continuous（现在进行时）', reader: 'pu1_u7_p85_notes.html' },
        { id: 'pu2-u2-p19', book: 'PU2', unit: '2', page: '19', version: 1,
        title: 'Power Up 2 · Unit 2 · 第19页 · Days of the week · before, between, after（星期名称与先后介词）', reader: 'pu2_u2_p19_notes.html' },
        { id: 'pu2-u2-p21', book: 'PU2', unit: '2', page: '21', version: 1,
        title: 'Power Up 2 · Unit 2 · 第21页 · How often? & Adverbs of frequency（频率问句与频率副词）', reader: 'pu2_u2_p21_notes.html' },
        { id: 'pu2-u2-p22', book: 'PU2', unit: '2', page: '22', version: 1,
        title: 'Power Up 2 · Unit 2 · 第22页 · Free-time activities & must / mustn’t（课余活动与规则）', reader: 'pu2_u2_p22_notes.html' },
        { id: 'pu2-u2-p24', book: 'PU2', unit: '2', page: '24', version: 1,
        title: 'Power Up 2 · Unit 2 · 第24–25页 · Protect your body（保护身体）', reader: 'pu2_u2_p24_notes.html' },
        { id: 'pu2-u5-p59', book: 'PU2', unit: '5', page: '59', version: 1,
        title: 'Power Up 2 · Unit 5 · 第59页 · Superlative adjectives（形容词最高级）', reader: 'pu2_u5_p59_notes.html' },
        { id: 'pu2-u5-p60', book: 'PU2', unit: '5', page: '60', version: 1,
        title: 'Power Up 2 · Unit 5 · 第60–61页 · Action verbs & Prepositions: above, below, near, opposite（动作动词与方位介词）', reader: 'pu2_u5_p60_notes.html' },
        { id: 'pu2-u5-p62', book: 'PU2', unit: '5', page: '62', version: 1,
        title: 'Power Up 2 · Unit 5 · 第62–63页 · Animal diets, groups and continents（动物的食物、种类和分布）', reader: 'pu2_u5_p62_notes.html' },
        { id: 'pu2-u5-p66', book: 'PU2', unit: '5', page: '66', version: 1,
        title: 'Power Up 2 · Unit 5 · 第66页 · Asking why and making suggestions（问原因与提建议）',
        reader: 'pu2_u5_p66_notes.html',
        thumbs: [{ label: 'PB p.66', src: 'images/notes_thumbs/pu2-u5-p66-pb-p66.webp' }, { label: 'AB p.66', src: 'images/notes_thumbs/pu2-u5-p66-ab-p66.webp' }] },
        { id: 'pu2-u8-p95', book: 'PU2', unit: '8', page: '95', version: 1,
        title: 'Power Up 2 · Unit 8 · 第95页 · A day trip（一日游词汇）', reader: 'pu2_u8_p95_notes.html' },
        { id: 'pu2-u8-p97', book: 'PU2', unit: '8', page: '97', version: 1,
        title: 'Power Up 2 · Unit 8 · 第97页 · Past simple & irregular verbs（一般过去时与不规则动词）', reader: 'pu2_u8_p97_notes.html' },
        { id: 'pu2-u8-p98', book: 'PU2', unit: '8', page: '98', version: 1,
        title: 'Power Up 2 · Unit 8 · 第98–99页 · Places in town & Have to（城镇地点与义务表达）', reader: 'pu2_u8_p98_notes.html' },
        { id: 'pu2-u8-p100', book: 'PU2', unit: '8', page: '100', version: 1,
            title: 'Power Up 2 · Unit 8 · 第100–101页 · Road Safety（道路安全）', reader: 'pu2_u8_p100_notes.html',
            thumbs: [{ label: 'PB p.100', src: 'images/notes_thumbs/pu2-u8-p100-pb-p100.webp' },
                     { label: 'PB p.101', src: 'images/notes_thumbs/pu2-u8-p100-pb-p101.webp' }] },
        { id: 'pu3-u1-p7', book: 'PU3', unit: '1', page: '7', version: 1,
        title: 'Power Up 3 · Unit 1 · 第7页 · Telling the time（时间表达与三餐）', reader: 'pu3_u1_p7_notes.html' },
        { id: 'pu3-u2-p19', book: 'PU3', unit: '2', page: '19', version: 1,
        title: 'Power Up 3 · Unit 2 · 第19页 · What’s for breakfast?（食物与饮品）', reader: 'pu3_u2_p19_notes.html' },
        { id: 'pu3-u2-p23', book: 'PU3', unit: '2', page: '23', version: 1,
        title: 'Power Up 3 · Unit 2 · 第22–23页 · Irregular past verbs & past simple with when（不规则动词过去式与 when）', reader: 'pu3_u2_p23_notes.html' },
        { id: 'pu3-u2-p21', book: 'PU3', unit: '2', page: '21', version: 1,
        title: 'Power Up 3 · Unit 2 · 第21页 · Who, which and where（用 who、which、where 描述人、事物和地点）', reader: 'pu3_u2_p21_notes.html' },
        { id: 'pu3-u8-p97', book: 'PU3', unit: '8', page: '97', version: 1,
        title: 'Power Up 3 · Unit 8 · 第97页 · Future with be going to（be going to 将来时）', reader: 'pu3_u8_p97_notes.html' },
        { id: 'pu3-u8-p99', book: 'PU3', unit: '8', page: '99', version: 1,
        title: 'Power Up 3 · Unit 8 · 第98–99页 · Places in town & Prepositions of movement（城镇地点与移动方向介词）', reader: 'pu3_u8_p99_notes.html' },
        { id: 'pu3-u3-p31', book: 'PU3', unit: '3', page: '31', version: 1,
        title: 'Power Up 3 · Unit 3 · 第31页 · A healthy body（身体部位词汇）', reader: 'pu3_u3_p31_notes.html' },
        { id: 'pu3-u3-p33', book: 'PU3', unit: '3', page: '33', version: 1,
        title: 'Power Up 3 · Unit 3 · 第33页 · Comparatives, superlatives & as … as（比较级、最高级与同级比较）', reader: 'pu3_u3_p33_notes.html' },
        { id: 'pu3-u4-p45', book: 'PU3', unit: '4', page: '45', version: 1,
        title: 'Power Up 3 · Unit 4 · 第45页 · Fun in the jungle（自然景物词汇）', reader: 'pu3_u4_p45_notes.html' },
        { id: 'pu3-u4-p47', book: 'PU3', unit: '4', page: '47', version: 1,
            title: 'Power Up 3 · Unit 4 · 第47页 · Adverbs of manner（方式副词）', reader: 'pu3_u4_p47_notes.html' },
        { id: 'pu3-u4-p48', book: 'PU3', unit: '4', page: '48', version: 1,
            title: 'Power Up 3 · Unit 4 · 第48–49页 · Comparative adverbs & irregular past verbs（副词比较级与不规则动词过去式）', reader: 'pu3_u4_p48_notes.html' },
        { id: 'pu3-u3-p35', book: 'PU3', unit: '3', page: '35', version: 1,
        title: 'Power Up 3 · Unit 3 · 第34–35页 · Health problems & want/need + infinitive（健康问题与 want/need to do）', reader: 'pu3_u3_p35_notes.html' },
        { id: 'pu3-u3-p36', book: 'PU3', unit: '3', page: '36', version: 2,
        title: 'Power Up 3 · Unit 3 · 第36页 · Work your body（跨学科阅读：骨骼、关节与运动保护）', reader: 'pu3_u3_p36_story.html', wordCount: 55, exerciseCount: 5 },
        { id: 'pu3-u3-p38', book: 'PU3', unit: '3', page: '38', version: 1,
        title: 'Power Up 3 · Unit 3 · 第38–39页 · Too-too-moo and the Komodo Dragon（图图姆和科莫多巨蜥）', reader: 'pu3_u3_p38_story.html', wordCount: 18, exerciseCount: 4 },
        { id: 'think0-u4-wb41', book: 'Think0', unit: '4', page: 'WB-41', version: 1, wordCount: 32, exerciseCount: 3, title: 'Think Starter · Unit 4 · WB-41 · A weekend in my town（写作：我的小镇周末）', reader: 'think0_wb41.html' },
        { id: 'pu2-u8-p102-story', book: 'PU2', unit: '8', page: '102', version: 1,
            title: 'Power Up 2 · Unit 8 · 第102–103页 · Tom’s First Day on the School Bus（汤姆第一次坐校车）',
            reader: 'pu2_u8_p102.html', wordCount: 10, exerciseCount: 4,
            thumbs: [{ label: 'PB p.102', src: 'pu2_u8_p102_assets/textbook-p102.webp' },
                { label: 'PB p.103', src: 'pu2_u8_p102_assets/textbook-p103.webp' }] },
        { id: 'pu2-u2-p26-story', book: 'PU2', unit: '2', page: '26', version: 1,
            title: 'Power Up 2 · Unit 2 · 第26–27页 · A bad, bad Monday morning（糟糕透了的星期一早晨）',
            reader: 'pu2_u2_p26.html', wordCount: 17, exerciseCount: 5,
            thumbs: [{ label: 'PB p.26', src: 'pu2_u2_p26_assets/textbook-p26.webp' },
                { label: 'PB p.27', src: 'pu2_u2_p26_assets/textbook-p27.webp' }] },
        { id: 'pu3-u2-p26-story', book: 'PU3', unit: '2', page: '26', version: 1,
            title: 'Power Up 3 · Unit 2 · 第26–27页 · The old man and the small fish（老人和小鱼）',
            reader: 'pu3_u2_p26.html', wordCount: 10, exerciseCount: 5,
            thumbs: [{ label: 'PB p.26', src: 'pu3_u2_p26_assets/textbook-p26.webp' },
                { label: 'PB p.27', src: 'pu3_u2_p26_assets/textbook-p27.webp' }] },
        { id: 'pu1-u8-p97', book: 'PU1', unit: '8', page: '97', version: 1,
            title: 'Power Up 1 · Unit 8 · 第97页 · Can and can’t for ability（会不会？）',
            reader: 'pu1_u8_p97_notes.html', wordCount: 5, exerciseCount: 5,
            thumbs: [{ label: 'PB p.97', src: 'images/notes_thumbs/pu1-u8-p97-pb-p97.webp' },
                { label: 'AB p.97', src: 'images/notes_thumbs/pu1-u8-p97-ab-p97.webp' }] },
        { id: 'pu1-u8-p98', book: 'PU1', unit: '8', page: '98', version: 1,
            listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            title: 'Power Up 1 · Unit 8 · 第98–99页 · At home（家里的物品和方位词）',
            reader: 'pu1_u8_p98_notes.html',
            thumbs: [{ label: '预习海报', src: 'pu1_u8_p98_assets/preview-thumb.webp' }] },
        { id: 'pu1-u8-p100', book: 'PU1', unit: '8', page: '100', version: 1,
            listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            scopedStudy: {
                audioRoot: 'pu1_u8_p100_assets/audio/',
                words: {
                    hut: ['小屋', 'p1-r1-word'],
                    ranch: ['牧场', 'p1-r2-word'],
                    flats: ['公寓', 'p1-r3-word'],
                    houseboat: ['船屋', 'p2-r1-word'],
                    treehouse: ['树屋', 'p2-r3-word'],
                    village: ['村庄', 'p3-r1-word'],
                    'live in': ['住在', 'p3-r2-word'],
                    'at night': ['在晚上', 'p3-r3-word'],
                    'the same': ['一样的', 'p3-r4-word'],
                    different: ['不一样的', 'p3-r5-word']
                },
                typedIds: ["M28","M29","M30","M31","M32","M33","F37","F38","F39","F40","F41","F42","F43","F44"],
                scrambles: [
                    "David lives in a houseboat.",
                    "He lives with his mum, dad and sister.",
                    "His house has got two bedrooms.",
                    "It hasn't got a garden.",
                    "We can play board games at his house.",
                    "We can't play football there.",
                    "At night, he can hear the ducks.",
                    "I live in a flat with my family.",
                    "My house has got a kitchen and a living room.",
                    "I like my house because I can hear the birds."
                ],
                pairs: [
                    {"a":"Which home is up in a tree?","b":"A treehouse."},
                    {"a":"Which home is very small and has just one room?","b":"A hut."},
                    {"a":"Which place is a big farm with horses?","b":"A ranch."},
                    {"a":"Which home is on water and can move?","b":"A houseboat."},
                    {"a":"Which home is over the water but can't move?","b":"A stilt-house."},
                    {"a":"Which place is smaller than a town and has only a few shops?","b":"A village."},
                    {"a":"This house doesn’t touch another house.","b":"A detached house."}
                ]
            },
            title: 'Power Up 1 · Unit 8 · 第100–101页 · Homes and places to live（不同的住处）',
            reader: 'pu1_u8_p100_notes.html',
            thumbs: [{ label: '预习海报', src: 'pu1_u8_p100_assets/preview-thumb.webp' }] },
        { id: 'think0-u5-p48-robotics', book: 'Think0', unit: '5', page: '48', version: 1,
      title: 'Think Starter · Unit 5 · 第48–49页 · Robotics Club is cool!（机器人社团太酷了！）',
      reader: 'think0_u5_p48.html', wordCount: 8, exerciseCount: 3,
      thumbs: [{label:'SB p.48',src:'think0_u5_p48_assets/textbook-p48.webp'},{label:'SB p.49',src:'think0_u5_p48_assets/textbook-p49.webp'}] },
    { id: 'think0-u5-p50', book: 'Think0', unit: '5', page: '50', version: 1, listenOnly: true,
      startRegularStudy: true, regularStudyAssignedOnly: true,
      title: 'Think Starter · Unit 5 · 第50页 · Free-Time Activities & Habits（课余活动与日常习惯）',
      reader: 'think0_u5_p50_notes.html', thumbs: [{label:'SB p.50',src:'think0_u5_p50_assets/textbook-p50.webp'}] },
    { id: 'think0-u5-p51', book: 'Think0', unit: '5', page: '51', version: 1, listenOnly: true,
      startRegularStudy: true, regularStudyAssignedOnly: true,
      title: 'Think Starter · Unit 5 · 第51页 · Technology and present simple negatives (科技与一般现在时否定句)',
      reader: 'think0_u5_p51_notes.html', thumbs: [{label:'SB p.51',src:'think0_u5_p51_assets/textbook-p51.webp'}] },
    { id: 'think0-u5-p52', book: 'Think0', unit: '5', page: '52', version: 1, listenOnly: true,
      startRegularStudy: true, regularStudyAssignedOnly: true,
      title: 'Think Starter · Unit 5 · 第52页 · Technology habits and present simple questions (电子设备使用习惯与一般现在时疑问句)',
      reader: 'think0_u5_p52_notes.html', thumbs: [{label:'SB p.52',src:'think0_u5_p52_assets/textbook-p52.webp'}] },
    { id: 'think0-u4-p44', book: 'Think0', unit: '4', page: '44', version: 1,
        title: 'Think Starter · Unit 4 · 第44页 · Parks around the world（世界各地的公园）', reader: 'think_parks.html', wordCount: 25, exerciseCount: 6 },
        { id: 'pu3-u9-p112', book: 'PU3', unit: '9', page: '112', version: 1,
        title: 'Power Up 3 · Unit 9 · 第112–113页 · North, south, east and west · Jasmin’s diary（方向、野外出行与 Jasmin 的日记）', reader: 'jasmins_diary.html', wordCount: 18, exerciseCount: 4 },
        { id: 'pu2-u1-p14', book: 'PU2', unit: '1', page: '14', version: 1,
        title: 'Power Up 2 · Unit 1 · 第14–15页 · The Race（诗歌故事：赛跑）', reader: 'pu2_race.html', wordCount: 14, exerciseCount: 5 },
        { id: 'pu3-u1-p9', book: 'PU3', unit: '1', page: '9', version: 1,
        title: 'Power Up 3 · Unit 1 · 第9页 · Question words（疑问词）', reader: 'pu3_u1_p9_notes.html' },
        { id: 'pu3-u1-p11', book: 'PU3', unit: '1', page: '11', version: 1,
        title: 'Power Up 3 · Unit 1 · 第10–11页 · Circus action verbs & can / could（马戏团动作与现在、过去的能力）', reader: 'pu3_u1_p11_notes.html' },
        { id: 'pu3-u1-p14', book: 'PU3', unit: '1', page: '14', version: 1,
        title: 'Power Up 3 · Unit 1 · 第14–15页 · The Circus Child（故事阅读：马戏团的孩子）', reader: 'pu3_circus.html', wordCount: 27, exerciseCount: 4 },
        { id: 'pu1-u0-p5', book: 'PU1', unit: '0', page: '5', version: 1, libraryOnly: true,
        title: 'Power Up 1 · Unit 0 · 第5页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu1-u0-p5' },
        { id: 'pu1-u1-p8', book: 'PU1', unit: '1', page: '8', version: 1, libraryOnly: true,
        title: 'Power Up 1 · Unit 1 · 第8页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu1-u1-p8' },
        { id: 'pu1-u2-p20', book: 'PU1', unit: '2', page: '20', version: 1, libraryOnly: true,
        title: 'Power Up 1 · Unit 2 · 第20页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu1-u2-p20' },
        { id: 'pu1-u3-p32', book: 'PU1', unit: '3', page: '32', version: 1, libraryOnly: true,
        title: 'Power Up 1 · Unit 3 · 第32页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu1-u3-p32' },
        { id: 'pu1-u4-p46', book: 'PU1', unit: '4', page: '46', version: 1, libraryOnly: true,
        title: 'Power Up 1 · Unit 4 · 第46页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu1-u4-p46' },
        { id: 'pu1-u5-p58', book: 'PU1', unit: '5', page: '58', version: 1, libraryOnly: true,
        title: 'Power Up 1 · Unit 5 · 第58页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu1-u5-p58' },
        { id: 'pu1-u6-p70', book: 'PU1', unit: '6', page: '70', version: 1, libraryOnly: true,
        title: 'Power Up 1 · Unit 6 · 第70页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu1-u6-p70' },
        { id: 'pu1-u7-p84', book: 'PU1', unit: '7', page: '84', version: 1, libraryOnly: true,
        title: 'Power Up 1 · Unit 7 · 第84页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu1-u7-p84' },
        { id: 'pu1-u8-p96', book: 'PU1', unit: '8', page: '96', version: 1, libraryOnly: true,
        title: 'Power Up 1 · Unit 8 · 第96页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu1-u8-p96' },
        { id: 'pu1-u9-p108', book: 'PU1', unit: '9', page: '108', version: 1, libraryOnly: true,
        title: 'Power Up 1 · Unit 9 · 第108页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu1-u9-p108' },
        { id: 'pu2-u0-p5', book: 'PU2', unit: '0', page: '5', version: 1, libraryOnly: true,
        title: 'Power Up 2 · Unit 0 · 第5页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu2-u0-p5' },
        { id: 'pu2-u1-p8', book: 'PU2', unit: '1', page: '8', version: 1, libraryOnly: true,
        title: 'Power Up 2 · Unit 1 · 第8页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu2-u1-p8' },
        { id: 'pu2-u2-p20', book: 'PU2', unit: '2', page: '20', version: 1, libraryOnly: true,
        title: 'Power Up 2 · Unit 2 · 第20页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu2-u2-p20' },
        { id: 'pu2-u3-p32', book: 'PU2', unit: '3', page: '32', version: 1, libraryOnly: true,
        title: 'Power Up 2 · Unit 3 · 第32页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu2-u3-p32' },
        { id: 'pu2-u4-p46', book: 'PU2', unit: '4', page: '46', version: 1, libraryOnly: true,
        title: 'Power Up 2 · Unit 4 · 第46页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu2-u4-p46' },
        { id: 'pu2-u5-p58', book: 'PU2', unit: '5', page: '58', version: 1, libraryOnly: true,
        title: 'Power Up 2 · Unit 5 · 第58页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu2-u5-p58' },
        { id: 'pu2-u6-p69', book: 'PU2', unit: '6', page: '69', version: 1,
            title: 'Power Up 2 | Unit 6 | p.69 | Our Weather (我们的天气)', reader: 'pu2_u6_p69_notes.html',
            thumbs: [{ label: 'PB p.69', src: 'images/notes_thumbs/pu2-u6-p69-pb-p69.webp' }, { label: 'AB p.69', src: 'images/notes_thumbs/pu2-u6-p69-ab-p69.webp' }] },
        { id: 'pu2-u6-p70', book: 'PU2', unit: '6', page: '70', version: 1, libraryOnly: true,
        title: 'Power Up 2 · Unit 6 · 第70页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu2-u6-p70' },
        { id: 'pu2-u6-p71', book: 'PU2', unit: '6', page: '71', version: 1,
            title: 'Power Up 2 | Unit 6 | p.71 | Was and Were (一般过去时)', reader: 'pu2_u6_p71_notes.html',
            thumbs: [{ label: 'PB p.71', src: 'images/notes_thumbs/pu2-u6-p71-pb-p71.webp' }, { label: 'AB p.71', src: 'images/notes_thumbs/pu2-u6-p71-ab-p71.webp' }] },
        { id: 'pu2-u6-p72', book: 'PU2', unit: '6', page: '72', version: 1,
            title: 'Power Up 2 | Unit 6 | pp.72–73 | Clothes / There Was and There Were (衣服与一般过去时)', reader: 'pu2_u6_p72_notes.html',
            thumbs: [{ label: 'PB p.72', src: 'images/notes_thumbs/pu2-u6-p72-pb-p72.webp' }, { label: 'PB p.73', src: 'images/notes_thumbs/pu2-u6-p72-pb-p73.webp' }, { label: 'AB p.72', src: 'images/notes_thumbs/pu2-u6-p72-ab-p72.webp' }, { label: 'AB p.73', src: 'images/notes_thumbs/pu2-u6-p72-ab-p73.webp' }] },
        { id: 'pu2-u6-p74', book: 'PU2', unit: '6', page: '74', version: 1, listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            title: 'Power Up 2 | Unit 6 | pp.74-75 | Weather Today and in the Past (今天和过去的天气)', reader: 'pu2_u6_p74_notes.html',
            thumbs: [{ label: 'PB p.74', src: 'images/notes_thumbs/pu2-u6-p74-pb-p74.webp' }, { label: 'PB p.75', src: 'images/notes_thumbs/pu2-u6-p74-pb-p75.webp' }, { label: 'AB p.74', src: 'images/notes_thumbs/pu2-u6-p74-ab-p74.webp' }, { label: 'AB p.75', src: 'images/notes_thumbs/pu2-u6-p74-ab-p75.webp' }] },
        { id: 'pu2-u7-p84', book: 'PU2', unit: '7', page: '84', version: 1, libraryOnly: true,
        title: 'Power Up 2 · Unit 7 · 第84页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu2-u7-p84' },
        { id: 'pu2-u8-p96', book: 'PU2', unit: '8', page: '96', version: 1, libraryOnly: true,
        title: 'Power Up 2 · Unit 8 · 第96页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu2-u8-p96' },
        { id: 'pu2-u9-p107', book: 'PU2', unit: '9', page: '107', version: 1,
            listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            title: 'Power Up 2 · Unit 9 · 第107页 · A Big Change（感受和看法）',
            reader: 'pu2_u9_p107_notes.html',
            thumbs: [{ label: 'PB p.107', src: 'images/notes_thumbs/pu2-u9-p107-pb-p107.webp' },
                { label: 'AB p.107', src: 'images/notes_thumbs/pu2-u9-p107-ab-p107.webp' }] },
        { id: 'pu2-u9-p109', book: 'PU2', unit: '9', page: '109', version: 2,
            listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            title: 'Power Up 2 · Unit 9 · 第109页 · Comparative adjectives（比较级）',
            reader: 'pu2_u9_p109_notes.html',
            thumbs: [{ label: 'PB p.109', src: 'images/notes_thumbs/pu2-u9-p109-pb-p109.webp' },
                { label: 'AB p.109', src: 'images/notes_thumbs/pu2-u9-p109-ab-p109.webp' }] },
        { id: 'pu2-u9-p108', book: 'PU2', unit: '9', page: '108', version: 1, libraryOnly: true,
        title: 'Power Up 2 · Unit 9 · 第108页 · The Friendly Farm（友好农场故事）', reader: 'friendly_farm_notes.html?id=pu2-u9-p108' },
        { id: 'pu3-u0-p5', book: 'PU3', unit: '0', page: '5', version: 1, libraryOnly: true,
        title: 'Power Up 3 · Unit 0 · 第5页 · Diversicus（马戏团故事）', reader: 'friendly_farm_notes.html?id=pu3-u0-p5' },
        { id: 'pu3-u1-p8', book: 'PU3', unit: '1', page: '8', version: 1, libraryOnly: true,
        title: 'Power Up 3 · Unit 1 · 第8页 · Diversicus（马戏团故事）', reader: 'friendly_farm_notes.html?id=pu3-u1-p8' },
        { id: 'pu3-u2-p20', book: 'PU3', unit: '2', page: '20', version: 1, libraryOnly: true,
        title: 'Power Up 3 · Unit 2 · 第20页 · Diversicus（马戏团故事）', reader: 'friendly_farm_notes.html?id=pu3-u2-p20' },
        { id: 'pu3-u3-p32', book: 'PU3', unit: '3', page: '32', version: 1, libraryOnly: true,
        title: 'Power Up 3 · Unit 3 · 第32页 · Diversicus（马戏团故事）', reader: 'friendly_farm_notes.html?id=pu3-u3-p32' },
        { id: 'pu3-u4-p46', book: 'PU3', unit: '4', page: '46', version: 1, libraryOnly: true,
        title: 'Power Up 3 · Unit 4 · 第46页 · Diversicus（马戏团故事）', reader: 'friendly_farm_notes.html?id=pu3-u4-p46' },
        { id: 'pu3-u5-p57', book: 'PU3', unit: '5', page: '57', version: 1,
            title: 'Power Up 3 · Unit 5 · 第57页 · Behind the Scenes（颜色、花纹与服装）', reader: 'pu3_u5_p57_notes.html' },
        { id: 'pu3-u5-p59', book: 'PU3', unit: '5', page: '59', version: 1,
            title: 'Power Up 3 · Unit 5 · 第59页 · What’s it made of?（语法预习）', reader: 'pu3_u5_p59_notes.html' },
        { id: 'pu3-u5-p60', book: 'PU3', unit: '5', page: '60', version: 1,
            title: 'Power Up 3 · Unit 5 · 第60–61页 · Materials and Suggestions（词汇与语法）', reader: 'pu3_u5_p60_notes.html' },
        { id: 'pu3-u5-p58', book: 'PU3', unit: '5', page: '58', version: 1, libraryOnly: true,
        title: 'Power Up 3 · Unit 5 · 第58页 · Diversicus（马戏团故事）', reader: 'friendly_farm_notes.html?id=pu3-u5-p58' },
        { id: 'pu3-u6-p69', book: 'PU3', unit: '6', page: '69', version: 1,
            title: 'Power Up 3 | Unit 6 | p.69 | School Subjects (学校科目)', reader: 'pu3_u6_p69_notes.html',
            thumbs: [{ label: 'PB p.69', src: 'images/notes_thumbs/pu3-u6-p69-pb-p69.webp' }, { label: 'AB p.69', src: 'images/notes_thumbs/pu3-u6-p69-ab-p69.webp' }] },
        { id: 'pu3-u6-p70', book: 'PU3', unit: '6', page: '70', version: 1, libraryOnly: true,
        title: 'Power Up 3 · Unit 6 · 第70页 · Diversicus（马戏团故事）', reader: 'friendly_farm_notes.html?id=pu3-u6-p70' },
        { id: 'pu3-u6-p71', book: 'PU3', unit: '6', page: '71', version: 1,
            title: 'Power Up 3 | Unit 6 | p.71 | Giving Advice (提建议)', reader: 'pu3_u6_p71_notes.html',
            thumbs: [{ label: 'PB p.71', src: 'images/notes_thumbs/pu3-u6-p71-pb-p71.webp' }, { label: 'AB p.71', src: 'images/notes_thumbs/pu3-u6-p71-ab-p71.webp' }] },
        { id: 'pu3-u6-p72', book: 'PU3', unit: '6', page: '72', version: 1,
            title: 'Power Up 3 | Unit 6 | pp.72–73 | Technology and Skills (电脑和特长)', reader: 'pu3_u6_p72_notes.html',
            thumbs: [{ label: 'PB p.72', src: 'images/notes_thumbs/pu3-u6-p72-pb-p72.webp' }, { label: 'PB p.73', src: 'images/notes_thumbs/pu3-u6-p72-pb-p73.webp' }, { label: 'AB p.72', src: 'images/notes_thumbs/pu3-u6-p72-ab-p72.webp' }, { label: 'AB p.73', src: 'images/notes_thumbs/pu3-u6-p72-ab-p73.webp' }] },
        { id: 'pu3-u7-p83', book: 'PU3', unit: '7', page: '83', version: 1,
            listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            title: 'Power Up 3 · Unit 7 · 第83页 · Jobs（职业）',
            reader: 'pu3_u7_p83_notes.html',
            thumbs: [{ label: 'PB p.83', src: 'images/notes_thumbs/pu3-u7-p83-pb-p83.webp' },
                { label: 'AB p.83', src: 'images/notes_thumbs/pu3-u7-p83-ab-p83.webp' }] },
        { id: 'pu3-u7-p85', book: 'PU3', unit: '7', page: '85', version: 1,
            listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            title: 'Power Up 3 · Unit 7 · 第85页 · If / When（如果 / 当……时）',
            reader: 'pu3_u7_p85_notes.html',
            thumbs: [{ label: 'PB p.85', src: 'images/notes_thumbs/pu3-u7-p85-pb-p85.webp' },
                { label: 'AB p.85', src: 'images/notes_thumbs/pu3-u7-p85-ab-p85.webp' }] },
        { id: 'pu3-u7-p86', book: 'PU3', unit: '7', page: '86', version: 2,
            listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            title: 'Power Up 3 · Unit 7 · pp.86–87 · Personality and Appearance（性格与外貌）',
            reader: 'pu3_u7_p86_notes.html',
            thumbs: [{ label: 'PB p.86', src: 'images/notes_thumbs/pu3-u7-p86-pb-p86.webp' },
                { label: 'PB p.87', src: 'images/notes_thumbs/pu3-u7-p86-pb-p87.webp' },
                { label: 'AB p.86', src: 'images/notes_thumbs/pu3-u7-p86-ab-p86.webp' },
                { label: 'AB p.87', src: 'images/notes_thumbs/pu3-u7-p86-ab-p87.webp' }] },
        { id: 'pu3-u7-p84', book: 'PU3', unit: '7', page: '84', version: 1, libraryOnly: true,
        title: 'Power Up 3 · Unit 7 · 第84页 · Diversicus（马戏团故事）', reader: 'friendly_farm_notes.html?id=pu3-u7-p84' },
        { id: 'pu3-u8-p96', book: 'PU3', unit: '8', page: '96', version: 1, libraryOnly: true,
        title: 'Power Up 3 · Unit 8 · 第96页 · Diversicus（马戏团故事）', reader: 'friendly_farm_notes.html?id=pu3-u8-p96' },
        { id: 'pu3-u8-p95', book: 'PU3', unit: '8', page: '95', version: 1,
            title: 'Power Up 3 · Unit 8 · 第95页 · Directions（方向）', reader: 'pu3_u8_p95_notes.html',
            thumbs: [{ label: 'PB p.95', src: 'images/notes_thumbs/pu3-u8-p95-pb-p95.webp' }, { label: 'AB p.95', src: 'images/notes_thumbs/pu3-u8-p95-ab-p95.webp' }] },
        { id: 'pu3-u9-p107', book: 'PU3', unit: '9', page: '107', version: 1,
            title: 'Power Up 3 · Unit 9 · 第107页 · Adjectives（形容词）', reader: 'pu3_u9_p107_notes.html',
            thumbs: [{ label: 'PB p.107', src: 'images/notes_thumbs/pu3-u9-p107-pb-p107.webp' }, { label: 'AB p.107', src: 'images/notes_thumbs/pu3-u9-p107-ab-p107.webp' }] },
        { id: 'pu3-u9-p109', book: 'PU3', unit: '9', page: '109', version: 1,
            listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            title: 'Power Up 3 · Unit 9 · 第109页 · Before, After & When（时间从句）',
            reader: 'pu3_u9_p109_notes.html',
            thumbs: [{ label: 'PB p.109', src: 'images/notes_thumbs/pu3-u9-p109-pb-p109.webp' },
                { label: 'AB p.109', src: 'images/notes_thumbs/pu3-u9-p109-ab-p109.webp' }] },
        { id: 'pu3-u9-p110', book: 'PU3', unit: '9', page: '110', version: 1,
            listenOnly: true, startRegularStudy: true, regularStudyAssignedOnly: true,
            title: 'Power Up 3 · Unit 9 · 第110页 · On Holiday（度假词汇）',
            reader: 'pu3_u9_p110_notes.html',
            thumbs: [{ label: 'PB p.110', src: 'images/notes_thumbs/pu3-u9-p110-pb-p110.webp' },
                { label: 'AB p.110', src: 'images/notes_thumbs/pu3-u9-p110-ab-p110.webp' }] },
        { id: 'pu3-u9-p108', book: 'PU3', unit: '9', page: '108', version: 1, libraryOnly: true,
        title: 'Power Up 3 · Unit 9 · 第108页 · Diversicus（马戏团故事）', reader: 'friendly_farm_notes.html?id=pu3-u9-p108' }];
    const find = id => catalog.find(note => note.id === id);
    const atPage = page => page && catalog.find(note => !note.libraryOnly && note.book === page.book && note.unit === String(page.unit) && note.page === String(page.page));

    // Manual assignments are stable catalog IDs, independent of regular placement.
    // Phonics picture-book progression remains on its existing current-page route.
    const assignable = note => !!note && !note.libraryOnly && note.book !== 'Phonics1';
    function normalizeAssignments(value) {
        if (!Array.isArray(value)) return [];
        return Array.from(new Set(value.filter(id => typeof id === 'string' && assignable(find(id))))).slice(0,20);
    }
    function assigned(student) {
        const ids = normalizeAssignments(student && student.previewAssignments);
        const current = atPage(student);
        if (current) { const index=ids.indexOf(current.id); if(index>=0)ids.splice(index,1); ids.unshift(current.id); }
        return ids.map(find).filter(Boolean);
    }
    function normalize(value) {
        const result = {};
        for (const note of catalog) {
            if (note.libraryOnly) continue;
            const entry = value && (value[note.id] || (note.id === 'phonics1-u2-p5' ? value['phonics1-u1-p4'] : null));
            if (entry && entry.version === note.version && Number.isFinite(Date.parse(entry.completedAt)))
                result[note.id] = { version: note.version, completedAt: new Date(entry.completedAt).toISOString() };
        }
        return result;
    }
    function fromEvents(events) {
        const result = {};
        for (const event of Array.isArray(events) ? events : []) {
            const marker = event && event.data && event.data.previewNote, note = marker && find(marker.id);
            if (note && note.listenOnly && !note.libraryOnly && event.type === 'preview-note-read' && marker.version === note.version && marker.book === note.book && String(marker.unit) === note.unit && String(marker.page) === note.page && Number.isFinite(Date.parse(event.timestamp))) { const completedAt=new Date(event.timestamp).toISOString(); if(!result[note.id]||completedAt<result[note.id].completedAt)result[note.id]={version:note.version,completedAt}; continue; }
            if (!note || note.libraryOnly || event.type !== 'session' || event.sessionType !== 'study' || marker.version !== note.version
                || marker.book !== note.book || String(marker.unit) !== note.unit || String(marker.page) !== note.page
                || (note.listenOnly ? (!note.startRegularStudy || !Number.isInteger(marker.wordCount) || marker.wordCount < 1 || marker.wordCount > 5 || !Number.isInteger(marker.exerciseCount) || marker.exerciseCount < 1 || marker.exerciseCount > 5) : (note.book==='Act3' ? (!Number.isInteger(marker.wordCount)||marker.wordCount<1||marker.wordCount>5||!Number.isInteger(marker.exerciseCount)||marker.exerciseCount<1||marker.exerciseCount>5) : (marker.wordCount !== (note.wordCount ?? 5) || marker.exerciseCount !== (note.exerciseCount || 5)))) || !Number.isFinite(Date.parse(event.timestamp))) continue;
            const completedAt = new Date(event.timestamp).toISOString();
            if (!result[note.id] || completedAt < result[note.id].completedAt) result[note.id] = { version: note.version, completedAt };
        }
        return result;
    }
    function merge(...sources) {
        const result = {};
        for (const source of sources) for (const [id, entry] of Object.entries(normalize(source)))
            if (!result[id] || entry.completedAt < result[id].completedAt) result[id] = entry;
        return result;
    }
    // Access is independent of completion/version: a child keeps a familiar
    // story even if its exercises or preview notes are revised later.
    function mergePictureBooks(...sources) {
        const result = {};
        for (const source of sources) for (const note of catalog) {
            if (note.kind !== 'picture-book') continue;
            const entry = source && source[note.id];
            const when = entry && (entry.firstOpenedAt || entry.completedAt);
            if (!Number.isFinite(Date.parse(when))) continue;
            const firstOpenedAt = new Date(when).toISOString();
            if (!result[note.id] || firstOpenedAt < result[note.id].firstOpenedAt) result[note.id] = { firstOpenedAt };
        }
        return result;
    }
    function pictureBooksFromEvents(events) {
        const accessed = {};
        for (const event of Array.isArray(events) ? events : []) {
            if (event?.type !== 'picture-book-access' || find(event.data?.id)?.kind !== 'picture-book'
                || !Number.isFinite(Date.parse(event.timestamp))) continue;
            const firstOpenedAt = new Date(event.timestamp).toISOString();
            if (!accessed[event.data.id] || firstOpenedAt < accessed[event.data.id].firstOpenedAt) accessed[event.data.id] = { firstOpenedAt };
        }
        return mergePictureBooks(accessed, fromEvents(events));
    }
    function apply(user, events) {
        const progress = merge(user.previewNotes, fromEvents(events));
        if (Object.keys(progress).length) user.previewNotes = progress;
        const pictureBooks = mergePictureBooks(user.pictureBooks, pictureBooksFromEvents(events), progress);
        if (Object.keys(pictureBooks).length) user.pictureBooks = pictureBooks;
        return progress;
    }
    const api = { catalog, find, atPage, assignable, normalizeAssignments, assigned, normalize, fromEvents, merge, apply, mergePictureBooks, pictureBooksFromEvents };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.PreviewNotesState = api;
})(typeof window !== 'undefined' ? window : globalThis);
