(function () {
    'use strict';
    const core = window.PreviewNotesState;
    if (!core) return; // A missing optional note asset must not break login.
    let viewer = null, opening = null, pendingLogin = null, loginReady = false;
    const BOOK_LABELS = {
        Phonics1: 'Phonics 1',
        Act3: 'Act 3',
        PU1: 'Power Up 1',
        PU2: 'Power Up 2',
        PU3: 'Power Up 3',
        Think0: 'Think S',
        Think1: 'Think 1',
        Think2: 'Think 2'
    };
    const BOOK_ORDER = ['Phonics1', 'Act3', 'PU1', 'PU2', 'PU3', 'Think0', 'Think1', 'Think2'];
    const UNIT_TITLES = {
        Phonics1: { 1: { en: 'Letters and sounds', zh: '字母与发音' } },
        Act3: { 1: { en: 'Exploring My Town', zh: '探索我的城镇' }, 2: { en: 'Going to the Library', zh: '去图书馆' }, 3: { en: 'Going to the Playground', zh: '去游乐场' } },
        PU1: {
            0: { en: 'Hello', zh: '你好' },
            1: { en: 'Our new school', zh: '我们的新学校' },
            2: { en: 'All about us', zh: '关于我们' },
            3: { en: 'Fun on the farm', zh: '农场的乐趣' },
            4: { en: 'Food with friends', zh: '与朋友共享美食' },
            5: { en: 'Happy birthday!', zh: '生日快乐！' },
            6: { en: 'A day out', zh: '外出的一天' },
            7: { en: 'Let’s play!', zh: '一起来玩吧！' },
            8: { en: 'At home', zh: '在家里' },
            9: { en: 'Happy holidays', zh: '快乐假期' }
        },
        PU2: {
            0: { en: 'Meet the family', zh: '认识这一家' },
            1: { en: 'A day on the farm', zh: '农场的一天' },
            2: { en: 'My week', zh: '我的一周' },
            3: { en: 'Party time!', zh: '派对时间！' },
            4: { en: 'The family at home', zh: '在家的家人' },
            5: { en: 'Animal world', zh: '动物世界' },
            6: { en: 'Our weather', zh: '我们的天气' },
            7: { en: 'Let’s cook!', zh: '一起来做饭！' },
            8: { en: 'Around town', zh: '在城镇周围' },
            9: { en: 'A big change', zh: '大变化' }
        },
        PU3: {
            0: { en: 'Welcome to Diversicus', zh: '欢迎来到 Diversicus' },
            1: { en: 'Practice time', zh: '练习时间' },
            2: { en: 'What’s for breakfast?', zh: '早餐吃什么？' },
            3: { en: 'A healthy body', zh: '健康的身体' },
            4: { en: 'Fun in the jungle', zh: '丛林之乐' },
            5: { en: 'Behind the scenes', zh: '幕后故事' },
            6: { en: 'Classroom stars', zh: '课堂之星' },
            7: { en: 'When I grow up …', zh: '当我长大后……' },
            8: { en: 'City break', zh: '城市短途游' },
            9: { en: 'Let’s travel!', zh: '去旅行吧！' }
        },
        Think1: { 9: { en: 'Wild and Wonderful', zh: '奇妙的大自然' }, 10: { en: 'Out and About', zh: '走出家门' } },
        Think0: {
            1: { en: 'All together', zh: '欢聚一堂' },
            2: { en: 'I’m excited', zh: '我很兴奋' },
            3: { en: 'Family time', zh: '家庭时光' },
            4: { en: 'City life', zh: '城市生活' },
            5: { en: 'Free time', zh: '空闲时间' },
            6: { en: 'Best friends', zh: '最好的朋友' },
            7: { en: 'Living for sport', zh: '热爱运动' },
            8: { en: 'Feel the rhythm', zh: '感受节奏' },
            9: { en: 'Who’s hungry?', zh: '谁饿了？' },
            10: { en: 'Big successes', zh: '巨大的成功' },
            11: { en: 'The animal world', zh: '动物世界' },
            12: { en: 'Moving about', zh: '出行方式' }
        }
    };
    const NOTE_THUMBS = {
        'phonics1-u1-p1': [{ label: 'A a', src: 'media/phonics/p1-u1/letter-pictures.webp' }],
        'phonics1-u1-p2': [{ label: 'B b', src: 'media/phonics/p1-u1/b/letter-pictures.webp' }],
        'phonics1-u1-p3': [{ label: 'C c', src: 'media/phonics/p1-u1/c/letter-pictures.webp' }],
        'phonics1-u1-picture-book-p4': [{ label: 'The Big Bag', src: 'media/phonics/p1-u1-picture-book/page-01-master.webp' }],
        'phonics1-u2-p5': [{ label: 'D d', src: 'media/phonics/p1-u1/d/letter-pictures.webp' }],
        'pu1-u5-p59': [{ label: 'PB p.59', src: 'images/notes_thumbs/pu1-u5-p59-pb-p59.webp' }, { label: 'AB p.59', src: 'images/notes_thumbs/pu1-u5-p59-ab-p59.webp' }],
        'pu1-u5-p61': [{ label: 'PB p.60', src: 'images/notes_thumbs/pu1-u5-p61-pb-p60.webp' }, { label: 'PB p.61', src: 'images/notes_thumbs/pu1-u5-p61-pb-p61.webp' }, { label: 'AB p.60', src: 'images/notes_thumbs/pu1-u5-p61-ab-p60.webp' }, { label: 'AB p.61', src: 'images/notes_thumbs/pu1-u5-p61-ab-p61.webp' }],
        'pu1-u5-p63': [
            { label: 'PB p.62', src: 'images/notes_thumbs/pu1-u5-p63-pb-p62.webp' },
            { label: 'PB p.63', src: 'images/notes_thumbs/pu1-u5-p63-pb-p63.webp' },
            { label: 'AB p.62', src: 'images/notes_thumbs/pu1-u5-p63-ab-p62.webp' },
            { label: 'AB p.63', src: 'images/notes_thumbs/pu1-u5-p63-ab-p63.webp' }
        ],
        'pu1-u7-p85': [{ label: 'PB p.85', src: 'images/notes_thumbs/pu1-u7-p85-pb-p85.webp' }, { label: 'AB p.85', src: 'images/notes_thumbs/pu1-u7-p85-ab-p85.webp' }],
        'pu1-u7-p87': [{ label: 'PB p.86', src: 'images/notes_thumbs/pu1-u7-p87-pb-p86.webp' }, { label: 'PB p.87', src: 'images/notes_thumbs/pu1-u7-p87-pb-p87.webp' }, { label: 'AB p.86', src: 'images/notes_thumbs/pu1-u7-p87-ab-p86.webp' }, { label: 'AB p.87', src: 'images/notes_thumbs/pu1-u7-p87-ab-p87.webp' }],
        'pu2-u1-p14': [{ label: 'PB p.14', src: 'images/notes_thumbs/pu2-u1-p14-pb-p14.webp' }, { label: 'PB p.15', src: 'images/notes_thumbs/pu2-u1-p14-pb-p15.webp' }, { label: 'AB p.14', src: 'images/notes_thumbs/pu2-u1-p14-ab-p14.webp' }, { label: 'AB p.15', src: 'images/notes_thumbs/pu2-u1-p14-ab-p15.webp' }],
        'pu2-u2-p19': [{ label: 'PB p.19', src: 'images/notes_thumbs/pu2-u2-p19-pb-p19.webp' }, { label: 'AB p.19', src: 'images/notes_thumbs/pu2-u2-p19-ab-p19.webp' }],
        'pu2-u2-p21': [{ label: 'PB p.21', src: 'images/notes_thumbs/pu2-u2-p21-pb-p21.webp' }, { label: 'AB p.21', src: 'images/notes_thumbs/pu2-u2-p21-ab-p21.webp' }],
        'pu2-u2-p24': [{ label: 'pp.24–25', src: 'images/notes_thumbs/pu2-u2-p24-preview.webp' }],
        'pu2-u2-p22': [{ label: 'PB p.22', src: 'images/notes_thumbs/pu2-u2-p22-pb-p22.webp' }, { label: 'PB p.23', src: 'images/notes_thumbs/pu2-u2-p22-pb-p23.webp' }, { label: 'AB p.22', src: 'images/notes_thumbs/pu2-u2-p22-ab-p22.webp' }, { label: 'AB p.23', src: 'images/notes_thumbs/pu2-u2-p22-ab-p23.webp' }],
        'pu2-u5-p59': [{ label: 'PB p.59', src: 'images/notes_thumbs/pu2-u5-p59-pb-p59.webp' }, { label: 'AB p.59', src: 'images/notes_thumbs/pu2-u5-p59-ab-p59.webp' }],
        'pu2-u5-p60': [{ label: 'PB p.60', src: 'images/notes_thumbs/pu2-u5-p60-pb-p60.webp' }, { label: 'PB p.61', src: 'images/notes_thumbs/pu2-u5-p60-pb-p61.webp' }, { label: 'AB p.60', src: 'images/notes_thumbs/pu2-u5-p60-ab-p60.webp' }, { label: 'AB p.61', src: 'images/notes_thumbs/pu2-u5-p60-ab-p61.webp' }],
        'pu2-u5-p62': [{ label: 'PB p.62', src: 'images/notes_thumbs/pu2-u5-p62-pb-p62.webp' }, { label: 'PB p.63', src: 'images/notes_thumbs/pu2-u5-p62-pb-p63.webp' }, { label: 'AB p.62', src: 'images/notes_thumbs/pu2-u5-p62-ab-p62.webp' }, { label: 'AB p.63', src: 'images/notes_thumbs/pu2-u5-p62-ab-p63.webp' }],
        'pu2-u8-p95': [{ label: 'PB p.95', src: 'images/notes_thumbs/pu2-u8-p95-pb-p95.webp' }, { label: 'AB p.95', src: 'images/notes_thumbs/pu2-u8-p95-ab-p95.webp' }],
        'pu2-u8-p98': [{ label: 'PB p.98', src: 'images/notes_thumbs/pu2-u8-p98-pb-p98.webp' }, { label: 'PB p.99', src: 'images/notes_thumbs/pu2-u8-p98-pb-p99.webp' }],
        'pu2-u8-p97': [{ label: 'PB p.97', src: 'images/notes_thumbs/pu2-u8-p97-pb-p97.webp' }, { label: 'AB p.97', src: 'images/notes_thumbs/pu2-u8-p97-ab-p97.webp' }],
        'pu3-u1-p7': [{ label: 'PB p.7', src: 'images/notes_thumbs/pu3-u1-p7-pb-p7.webp' }, { label: 'AB p.7', src: 'images/notes_thumbs/pu3-u1-p7-ab-p7.webp' }],
        'pu3-u1-p9': [{ label: 'PB p.9', src: 'images/notes_thumbs/pu3-u1-p9-pb-p9.webp' }, { label: 'AB p.9', src: 'images/notes_thumbs/pu3-u1-p9-ab-p9.webp' }],
        'pu3-u1-p11': [{ label: 'PB p.10', src: 'images/notes_thumbs/pu3-u1-p11-pb-p10.webp' }, { label: 'PB p.11', src: 'images/notes_thumbs/pu3-u1-p11-pb-p11.webp' }, { label: 'AB p.10', src: 'images/notes_thumbs/pu3-u1-p11-ab-p10.webp' }, { label: 'AB p.11', src: 'images/notes_thumbs/pu3-u1-p11-ab-p11.webp' }],
        'pu3-u1-p14': [{ label: 'PB p.14', src: 'images/notes_thumbs/pu3-u1-p14-pb-p14.webp' }, { label: 'PB p.15', src: 'images/notes_thumbs/pu3-u1-p14-pb-p15.webp' }, { label: 'AB p.14', src: 'images/notes_thumbs/pu3-u1-p14-ab-p14.webp' }, { label: 'AB p.15', src: 'images/notes_thumbs/pu3-u1-p14-ab-p15.webp' }],
        'pu3-u2-p19': [{ label: 'PB p.19', src: 'images/notes_thumbs/pu3-u2-p19-pb-p19.webp' }, { label: 'AB p.19', src: 'images/notes_thumbs/pu3-u2-p19-ab-p19.webp' }],
        'pu3-u2-p23': [{ label: 'PB p.22', src: 'images/notes_thumbs/pu3-u2-p23-pb-p22.webp' }, { label: 'PB p.23', src: 'images/notes_thumbs/pu3-u2-p23-pb-p23.webp' }, { label: 'AB p.22', src: 'images/notes_thumbs/pu3-u2-p23-ab-p22.webp' }, { label: 'AB p.23', src: 'images/notes_thumbs/pu3-u2-p23-ab-p23.webp' }],
        'pu3-u2-p21': [{ label: 'PB p.21', src: 'images/notes_thumbs/pu3-u2-p21-pb-p21.webp' }, { label: 'AB p.21', src: 'images/notes_thumbs/pu3-u2-p21-ab-p21.webp' }],
        'pu3-u3-p31': [{ label: 'PB p.31', src: 'images/notes_thumbs/pu3-u3-p31-pb-p31.webp' }, { label: 'AB p.31', src: 'images/notes_thumbs/pu3-u3-p31-ab-p31.webp' }],
        'pu3-u3-p33': [{ label: 'PB p.33', src: 'images/notes_thumbs/pu3-u3-p33-pb-p33.webp' }, { label: 'AB p.33', src: 'images/notes_thumbs/pu3-u3-p33-ab-p33.webp' }],
        'pu3-u3-p35': [{ label: 'PB p.34', src: 'images/notes_thumbs/pu3-u3-p35-pb-p34.webp' }, { label: 'PB p.35', src: 'images/notes_thumbs/pu3-u3-p35-pb-p35.webp' }, { label: 'AB p.34', src: 'images/notes_thumbs/pu3-u3-p35-ab-p34.webp' }, { label: 'AB p.35', src: 'images/notes_thumbs/pu3-u3-p35-ab-p35.webp' }],
        'pu3-u4-p45': [{ label: 'PB p.45', src: 'images/notes_thumbs/pu3-u4-p45-pb-p45.webp' }, { label: 'AB p.45', src: 'images/notes_thumbs/pu3-u4-p45-ab-p45.webp' }],
        'pu3-u4-p47': [{ label: 'PB p.47', src: 'images/notes_thumbs/pu3-u4-p47-pb-p47.webp' }, { label: 'AB p.47', src: 'images/notes_thumbs/pu3-u4-p47-ab-p47.webp' }],
        'pu3-u4-p48': [{ label: 'PB p.48', src: 'images/notes_thumbs/pu3-u4-p48-pb-p48.webp' }, { label: 'PB p.49', src: 'images/notes_thumbs/pu3-u4-p48-pb-p49.webp' }, { label: 'AB p.48', src: 'images/notes_thumbs/pu3-u4-p48-ab-p48.webp' }, { label: 'AB p.49', src: 'images/notes_thumbs/pu3-u4-p48-ab-p49.webp' }],
        'pu3-u8-p100': [{ label: 'PB p.100', src: 'images/notes_thumbs/pu3-u8-p100-pb-p100.webp' }, { label: 'PB p.101', src: 'images/notes_thumbs/pu3-u8-p100-pb-p101.webp' }, { label: 'AB p.100', src: 'images/notes_thumbs/pu3-u8-p100-ab-p100.webp' }, { label: 'AB p.101', src: 'images/notes_thumbs/pu3-u8-p100-ab-p101.webp' }],
        'pu1-u7-p90': [{ label: 'PB p.90', src: 'images/notes_thumbs/pu1-u7-p90-pb-p90.webp' }, { label: 'PB p.91', src: 'images/notes_thumbs/pu1-u7-p90-pb-p91.webp' }, { label: 'AB p.90', src: 'images/notes_thumbs/pu1-u7-p90-ab-p90.webp' }, { label: 'AB p.91', src: 'images/notes_thumbs/pu1-u7-p90-ab-p91.webp' }],
        'pu1-u7-p88': [{ label: 'PB p.88', src: 'images/notes_thumbs/pu1-u7-p88-pb-p88.webp' }, { label: 'PB p.89', src: 'images/notes_thumbs/pu1-u7-p88-pb-p89.webp' }, { label: 'AB p.88', src: 'images/notes_thumbs/pu1-u7-p88-ab-p88.webp' }, { label: 'AB p.89', src: 'images/notes_thumbs/pu1-u7-p88-ab-p89.webp' }],
        'pu3-u3-p36': [{ label: 'PB p.36', src: 'images/notes_thumbs/pu3-u3-p36-pb-p36.webp' }, { label: 'AB p.36', src: 'images/notes_thumbs/pu3-u3-p36-ab-p36.webp' }],
        'pu3-u3-p38': [{ label: 'PB p.38', src: 'images/notes_thumbs/pu3-u3-p38-pb-p38.webp' }, { label: 'PB p.39', src: 'images/notes_thumbs/pu3-u3-p38-pb-p39.webp' }, { label: 'AB p.38', src: 'images/notes_thumbs/pu3-u3-p38-ab-p38.webp' }, { label: 'AB p.39', src: 'images/notes_thumbs/pu3-u3-p38-ab-p39.webp' }],
        'pu3-u8-p97': [{ label: 'PB p.97', src: 'images/notes_thumbs/pu3-u8-p97-pb-p97.webp' }, { label: 'AB p.97', src: 'images/notes_thumbs/pu3-u8-p97-ab-p97.webp' }],
        'pu3-u8-p99': [{ label: 'PB p.98', src: 'images/notes_thumbs/pu3-u8-p99-pb-p98.webp' }, { label: 'PB p.99', src: 'images/notes_thumbs/pu3-u8-p99-pb-p99.webp' }, { label: 'AB p.98', src: 'images/notes_thumbs/pu3-u8-p99-ab-p98.webp' }, { label: 'AB p.99', src: 'images/notes_thumbs/pu3-u8-p99-ab-p99.webp' }],
        'pu3-u9-p111': [{ label: 'PB p.111', src: 'images/notes_thumbs/pu3-u9-p111-pb-p111.webp' }, { label: 'AB p.111', src: 'images/notes_thumbs/pu3-u9-p111-ab-p111.webp' }],
        'pu3-u9-p112': [{ label: 'PB p.112', src: 'images/notes_thumbs/pu3-u9-p112-pb-p112.webp' }, { label: 'PB p.113', src: 'images/notes_thumbs/pu3-u9-p112-pb-p113.webp' }, { label: 'AB p.112', src: 'images/notes_thumbs/pu3-u9-p112-ab-p112.webp' }, { label: 'AB p.113', src: 'images/notes_thumbs/pu3-u9-p112-ab-p113.webp' }],
        'pu3-u9-p114': [{ label: 'PB p.114', src: 'images/notes_thumbs/pu3-u9-p114-pb-p114.webp' }, { label: 'PB p.115', src: 'images/notes_thumbs/pu3-u9-p114-pb-p115.webp' }, { label: 'AB p.114', src: 'images/notes_thumbs/pu3-u9-p114-ab-p114.webp' }, { label: 'AB p.115', src: 'images/notes_thumbs/pu3-u9-p114-ab-p115.webp' }],
        'think0-u4-p44': [{ label: 'SB p.44', src: 'images/notes_thumbs/think0-u4-p44-sb-p44.webp' }],
        'think0-u4-wb41': [{ label: 'WB p.41', src: 'images/notes_thumbs/think0-u4-wb41-wb-p41.webp' }],
        'pu1-u0-p5': [{ label: 'PB p.5', src: 'images/notes_thumbs/pu1-u0-p5-pb-p5.webp' }],
        'pu1-u1-p8': [{ label: 'PB p.8', src: 'images/notes_thumbs/pu1-u1-p8-pb-p8.webp' }],
        'pu1-u2-p20': [{ label: 'PB p.20', src: 'images/notes_thumbs/pu1-u2-p20-pb-p20.webp' }],
        'pu1-u3-p32': [{ label: 'PB p.32', src: 'images/notes_thumbs/pu1-u3-p32-pb-p32.webp' }],
        'pu1-u4-p46': [{ label: 'PB p.46', src: 'images/notes_thumbs/pu1-u4-p46-pb-p46.webp' }],
        'pu1-u5-p58': [{ label: 'PB p.58', src: 'images/notes_thumbs/pu1-u5-p58-pb-p58.webp' }],
        'pu1-u6-p70': [{ label: 'PB p.70', src: 'images/notes_thumbs/pu1-u6-p70-pb-p70.webp' }],
        'pu1-u7-p84': [{ label: 'PB p.84', src: 'images/notes_thumbs/pu1-u7-p84-pb-p84.webp' }],
        'pu1-u8-p96': [{ label: 'PB p.96', src: 'images/notes_thumbs/pu1-u8-p96-pb-p96.webp' }],
        'pu1-u9-p108': [{ label: 'PB p.108', src: 'images/notes_thumbs/pu1-u9-p108-pb-p108.webp' }],
        'pu2-u0-p5': [{ label: 'PB p.5', src: 'images/notes_thumbs/pu2-u0-p5-pb-p5.webp' }],
        'pu2-u1-p8': [{ label: 'PB p.8', src: 'images/notes_thumbs/pu2-u1-p8-pb-p8.webp' }],
        'pu2-u2-p20': [{ label: 'PB p.20', src: 'images/notes_thumbs/pu2-u2-p20-pb-p20.webp' }],
        'pu2-u3-p32': [{ label: 'PB p.32', src: 'images/notes_thumbs/pu2-u3-p32-pb-p32.webp' }],
        'pu2-u4-p46': [{ label: 'PB p.46', src: 'images/notes_thumbs/pu2-u4-p46-pb-p46.webp' }],
        'pu2-u5-p58': [{ label: 'PB p.58', src: 'images/notes_thumbs/pu2-u5-p58-pb-p58.webp' }],
        'pu2-u6-p70': [{ label: 'PB p.70', src: 'images/notes_thumbs/pu2-u6-p70-pb-p70.webp' }],
        'pu2-u7-p84': [{ label: 'PB p.84', src: 'images/notes_thumbs/pu2-u7-p84-pb-p84.webp' }],
        'pu2-u8-p96': [{ label: 'PB p.96', src: 'images/notes_thumbs/pu2-u8-p96-pb-p96.webp' }],
        'pu2-u9-p108': [{ label: 'PB p.108', src: 'images/notes_thumbs/pu2-u9-p108-pb-p108.webp' }],
        'pu3-u0-p5': [{ label: 'PB p.5', src: 'images/notes_thumbs/pu3-u0-p5-pb-p5.webp' }],
        'pu3-u1-p8': [{ label: 'PB p.8', src: 'images/notes_thumbs/pu3-u1-p8-pb-p8.webp' }],
        'pu3-u2-p20': [{ label: 'PB p.20', src: 'images/notes_thumbs/pu3-u2-p20-pb-p20.webp' }],
        'pu3-u3-p32': [{ label: 'PB p.32', src: 'images/notes_thumbs/pu3-u3-p32-pb-p32.webp' }],
        'pu3-u4-p46': [{ label: 'PB p.46', src: 'images/notes_thumbs/pu3-u4-p46-pb-p46.webp' }],
        'pu3-u5-p58': [{ label: 'PB p.58', src: 'images/notes_thumbs/pu3-u5-p58-pb-p58.webp' }],
        'pu3-u5-p57': [{ label: 'PB p.57', src: 'images/notes_thumbs/pu3-u5-p57-pb-p57.webp' }, { label: 'AB p.57', src: 'images/notes_thumbs/pu3-u5-p57-ab-p57.webp' }],
        'pu3-u5-p59': [{ label: 'PB p.59', src: 'images/notes_thumbs/pu3-u5-p59-pb-p59.webp' }, { label: 'AB p.59', src: 'images/notes_thumbs/pu3-u5-p59-ab-p59.webp' }],
        'pu3-u5-p60': [{ label: 'PB p.60', src: 'images/notes_thumbs/pu3-u5-p60-pb-p60.webp' }, { label: 'PB p.61', src: 'images/notes_thumbs/pu3-u5-p60-pb-p61.webp' }, { label: 'AB p.60', src: 'images/notes_thumbs/pu3-u5-p60-ab-p60.webp' }, { label: 'AB p.61', src: 'images/notes_thumbs/pu3-u5-p60-ab-p61.webp' }],
        'pu3-u6-p70': [{ label: 'PB p.70', src: 'images/notes_thumbs/pu3-u6-p70-pb-p70.webp' }],
        'pu3-u7-p84': [{ label: 'PB p.84', src: 'images/notes_thumbs/pu3-u7-p84-pb-p84.webp' }],
        'pu3-u8-p96': [{ label: 'PB p.96', src: 'images/notes_thumbs/pu3-u8-p96-pb-p96.webp' }],
        'pu3-u9-p108': [{ label: 'PB p.108', src: 'images/notes_thumbs/pu3-u9-p108-pb-p108.webp' }],
        'think1-u9-wild': [{ label: 'SB p.85', src: 'images/notes_thumbs/think1-u9-wild.webp' }],
        'think1-u9-extreme': [{ label: 'SB p.88', src: 'images/notes_thumbs/think1-u9-extreme.webp' }],
        'think1-u9-dialogue': [{ label: 'SB p.90', src: 'images/notes_thumbs/think1-u9-dialogue.webp' }],
        'think1-u9-community': [{ label: 'SB p.91', src: 'images/notes_thumbs/think1-u9-community.webp' }],
        'think1-u9-pole': [{ label: 'WB p.86', src: 'images/notes_thumbs/think1-u9-pole.webp' }],
        'think1-u9-email': [{ label: 'WB p.87', src: 'images/notes_thumbs/think1-u9-email.webp' }],
        'think1-u10-travel-emails': [{ label: 'SB p.93', src: 'images/notes_thumbs/think1-u10-travel-emails.webp' }],
        'think1-u10-town-forum': [{ label: 'SB p.96', src: 'images/notes_thumbs/think1-u10-town-forum.webp' }],
        'think1-u10-mythical-places': [{ label: 'SB p.98', src: 'images/notes_thumbs/think1-u10-mythical-places.webp' }],
        'think1-u10-cape-town-email': [{ label: 'SB p.99', src: 'images/notes_thumbs/think1-u10-cape-town-email.webp' }],
        'think1-u10-unusual-towns': [{ label: 'WB p.94', src: 'images/notes_thumbs/think1-u10-unusual-towns.webp' }],
        'think1-u10-informal-email': [{ label: 'WB p.95', src: 'images/notes_thumbs/think1-u10-informal-email.webp' }]
    };

    const isBanbanProduction = () => location.hostname === 'banban.quest';
    function enabled() {
        const host = location.hostname;
        return isBanbanProduction() || /^\/Classroom-survivors(?:-preview)?(?:\/|$)/i.test(location.pathname)
            || location.protocol === 'file:' || host === 'localhost' || host === '127.0.0.1';
    }
    const user = () => typeof authActiveUser === 'undefined' ? null : authActiveUser;
    function remapPlacement(placement) {
        if (!enabled() || !placement) return placement;
        // Preserve access to the moved protective-gear practice for existing assignments.
        if (placement.book === 'PU2' && String(placement.unit) === '2'
            && String(placement.page) === '25') placement.page = '24';
        if (placement.book === 'PU1' && String(placement.unit) === '7'
            && String(placement.page) === '84') placement.page = '85';
        if (placement.book === 'PU1' && String(placement.unit) === '5'
            && String(placement.page) === '60') placement.page = '61';
        if (placement.book === 'PU3' && String(placement.unit) === '8'
            && String(placement.page) === '98') placement.page = '99';
        // Page 66 no longer has its own Unit 5 content. Keep existing learners
        // at the end of the unit in the client without changing saved rosters.
        if (placement.book === 'PU3' && String(placement.unit) === '5'
            && String(placement.page) === '66') placement.page = '62';
        if (placement.book === 'PU3' && String(placement.unit) === '6'
            && String(placement.page) === '73') placement.page = '72';
        // The former PU3 Unit 7 p87 bank is now the combined pp86-87 checkpoint.
        if (placement.book === 'PU3' && String(placement.unit) === '7'
            && String(placement.page) === '87') placement.page = '86';
        return placement;
    }
    const isStudent = student => student && !['teacher', 'BM', 'admin'].includes(student.role);
    function key(student) {
        let environment = 'local';
        if (isBanbanProduction()) environment = 'production';
        else if (/Classroom-survivors-preview/i.test(location.pathname)) environment = 'preview';
        else if (/^\/Classroom-survivors(?:\/|$)/i.test(location.pathname)) environment = 'production';
        return 'csPreviewNotes:' + environment + ':' + student.id;
    }
    function bookLabel(book) {
        const raw = String(book || '');
        if (BOOK_LABELS[raw]) return BOOK_LABELS[raw];
        const pu = raw.match(/^PU(\d+)$/i);
        if (pu) return 'Power Up ' + pu[1];
        const think = raw.match(/^Think(\d+)$/i);
        if (think) return think[1] === '0' ? 'Think S' : 'Think ' + think[1];
        return raw;
    }
    function unitMeta(book, unit) {
        return (UNIT_TITLES[String(book || '')] || {})[String(unit || '')] || null;
    }
    function unitHeadingText(book, unit) {
        const meta = unitMeta(book, unit);
        return meta ? 'Unit ' + unit + ' · ' + meta.en : 'Unit ' + unit;
    }
    function noteThumbs(note) {
        return Array.isArray(note.thumbs) ? note.thumbs : (NOTE_THUMBS[note.id] || []);
    }
    function compareBooks(a, b) {
        const ia = BOOK_ORDER.indexOf(a), ib = BOOK_ORDER.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return String(a).localeCompare(String(b), undefined, { numeric: true });
    }
    function compareUnits(a, b) {
        return String(a).localeCompare(String(b), undefined, { numeric: true });
    }
    function pageSortKey(page) {
        const raw = String(page || '');
        const num = raw.match(/^(\d+)/);
        if (num) return [0, parseInt(num[1], 10), raw];
        const anyNum = raw.match(/(\d+)/);
        return [1, anyNum ? parseInt(anyNum[1], 10) : 0, raw];
    }
    function compareNotes(a, b) {
        const ka = pageSortKey(a.page), kb = pageSortKey(b.page);
        if (ka[0] !== kb[0]) return ka[0] - kb[0];
        if (ka[1] !== kb[1]) return ka[1] - kb[1];
        return ka[2].localeCompare(kb[2], undefined, { numeric: true }) || a.id.localeCompare(b.id);
    }
    function buildCatalogTree() {
        const bookMap = new Map();
        for (const note of core.catalog) {
            let bookEntry = bookMap.get(note.book);
            if (!bookEntry) {
                bookEntry = { book: note.book, label: bookLabel(note.book), unitMap: new Map() };
                bookMap.set(note.book, bookEntry);
            }
            const unitKey = String(note.unit);
            let unitNotes = bookEntry.unitMap.get(unitKey);
            if (!unitNotes) {
                unitNotes = [];
                bookEntry.unitMap.set(unitKey, unitNotes);
            }
            unitNotes.push(note);
        }
        const books = Array.from(bookMap.values())
            .sort((a, b) => compareBooks(a.book, b.book))
            .map(entry => {
                const units = Array.from(entry.unitMap.entries())
                    .sort(([ua], [ub]) => compareUnits(ua, ub))
                    .map(([unit, notes]) => ({
                        unit,
                        notes: notes.slice().sort(compareNotes)
                    }));
                const noteCount = units.reduce((sum, u) => sum + u.notes.length, 0);
                return { book: entry.book, label: entry.label, units, noteCount };
            });
        return { books };
    }
    function currentAssignment(student) {
        const fallback = typeof selectedClassContent !== 'undefined' ? selectedClassContent : null;
        const source = (student && student.book && student.unit)
            ? student
            : (fallback && fallback.book && fallback.unit ? fallback : null);
        if (!source) return null;
        const placement = remapPlacement({
            book: String(source.book),
            unit: String(source.unit),
            page: source.page != null ? String(source.page) : ''
        });
        return { ...placement, note: placement.page ? core.atPage(placement) || null : null };
    }
    function progress(student) {
        if (!student || !core) return {};
        let cached = {};
        try { cached = JSON.parse(localStorage.getItem(key(student)) || '{}'); } catch (_) {}
        return core.merge(student.previewNotes, cached, core.fromEvents(student.analytics));
    }
    function pictureBooks(student) {
        let cached = {};
        if (!student) return cached;
        try { cached = JSON.parse(localStorage.getItem(key(student) + ':pictureBooks') || '{}'); } catch (_) {}
        return core.mergePictureBooks(student.pictureBooks, cached, core.pictureBooksFromEvents(student.analytics), progress(student));
    }
    function refreshPictureBooksButton() {
        const student = user(), button = document.getElementById('picture-books-button');
        const visible = enabled() && isStudent(student) && !(typeof isTestMode !== 'undefined' && isTestMode)
            && Object.keys(pictureBooks(student)).length > 0;
        if (button) button.classList.toggle('hidden', !visible);
    }
    function rememberPictureBook(student, note) {
        if (user()?.id !== student.id || note.kind !== 'picture-book' || (typeof isTestMode !== 'undefined' && isTestMode)) return;
        const accessed = pictureBooks(student), firstVisit = !accessed[note.id];
        student.pictureBooks = core.mergePictureBooks(accessed, { [note.id]: { firstOpenedAt: new Date().toISOString() } });
        try { localStorage.setItem(key(student) + ':pictureBooks', JSON.stringify(student.pictureBooks)); } catch (_) {}
        if (firstVisit && typeof queuePictureBookAccessEvent === 'function') queuePictureBookAccessEvent(note.id);
        if (typeof saveActiveUserToCache === 'function') saveActiveUserToCache();
        refreshPictureBooksButton();
    }
    function openPictureBooks({ forceList = false } = {}) {
        const student = user();
        if (!enabled() || !isStudent(student) || (typeof isTestMode !== 'undefined' && isTestMode)) return;
        const accessed = pictureBooks(student);
        const notes = core.catalog.filter(note => note.kind === 'picture-book' && accessed[note.id]);
        if (notes.length === 1 && !forceList) { openNote(notes[0].id, true, { pictureBooks: true }); return; }
        const overlay = shell('故事书'), scroll = el('div', 'preview-notes-scroll'), grid = el('div', 'picture-books-grid');
        if (!notes.length) grid.append(el('p', 'preview-notes-empty', '打开一本故事书后，就可以在这里找到它。'));
        notes.forEach(note => {
            const button = el('button', 'picture-book-cover'); button.type = 'button';
            const cover = noteThumbs(note)[0];
            if (cover) { const image = el('img'); image.src = cover.src; image.alt = note.storyTitle || note.title; image.loading = 'lazy'; button.append(image); }
            button.append(el('span', 'picture-book-title', note.storyTitle || note.title));
            button.onclick = () => openNote(note.id, true, { pictureBooks: true }); grid.append(button);
        });
        scroll.append(grid); overlay.append(scroll);
    }

    function complete(student,id) { return !!progress(student)[id]; }
    function assignedNotes(student) { return core.assigned(student); }
    function isAssigned(student,id) { return assignedNotes(student).some(note=>note.id===id); }
    function refreshAssignedButton() {
        const student=user(),button=document.getElementById('preview-notes-button');if(!button)return;
        const n=enabled()&&isStudent(student)&&!isTestMode?assignedNotes(student).filter(note=>!complete(student,note.id)).length:0;
        button.classList.toggle('preview-due',n>0);button.replaceChildren(document.createTextNode('\u9884\u4e60\u7b14\u8bb0'));
        if(n)button.append(el('span','preview-due-badge',n+' \u7bc7\u5f85\u9884\u4e60'));
    }
    // A physical preview page may use a deliberately paired curriculum bank.
    // The note ID/page still identifies its own completion marker.
    const regularStudyPage = note => note?.regularStudyPage || note?.page;
    function pageHasPractice(note) {
        const page = regularStudyPage(note);
        return !!note?.scopedStudy || (!!TEACHING_CONTENT[note?.book]?.[note?.unit]?.[page]?.vocab?.length
            && !!NonSpellingContent.selectPage(note.book,note.unit,page,1).length);
    }
    function markRead(note) {
        const event=typeof queuePreviewReadEvent==='function'&&queuePreviewReadEvent(note),student=user();if(!student||!event)return;
        student.previewNotes=core.merge(progress(student),core.fromEvents([event]));
        try{localStorage.setItem(key(student),JSON.stringify(student.previewNotes));}catch(_){}
        if(typeof saveActiveUserToCache==='function')saveActiveUserToCache();
        refreshAssignedButton();openLibrary();
    }
    function blocksAdvance(student, page) {
        if (!enabled() || typeof isTestMode !== 'undefined' && isTestMode || !isStudent(student)) return false;
        const note = core.atPage(page);
        return !!note && !note.listenOnly && !complete(student, note.id);
    }
    function close() {
        opening?.releaseMedia?.();
        opening = null;
        if (viewer) {
            try { viewer.querySelector('iframe')?.contentWindow?.NotesSpeech?.dispose(); } catch (_) {} viewer.remove(); viewer = null;
        }
        document.body.classList.remove('preview-notes-open');
    }
    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }
    function shell(title, actions = [], libraryNavigation = null) {
        close();
        const overlay = el('section'); overlay.id = 'preview-notes-overlay';
        overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', title);
        const header = el('header'), heading = el('h2', '', title), controls = el('div', 'preview-notes-header-actions');
        actions.forEach(item => {
            const btn = el('button', item.className || '', item.label);
            btn.type = 'button'; btn.onclick = item.onClick;
            controls.append(btn);
        });
        const back = el('button', 'preview-notes-close-btn', '返回主界面'); back.type = 'button'; back.onclick = close;
        controls.append(back);
        header.append(heading);
        if (libraryNavigation) {
            header.classList.add('preview-notes-library-header');
            header.append(libraryNavigation);
        }
        header.append(controls);
        overlay.append(header); document.body.append(overlay);
        document.body.classList.add('preview-notes-open'); viewer = overlay;
        (libraryNavigation?.querySelector('button') || back).focus();
        return overlay;
    }
    function allowsRegularStudy(note, student) {
        if (note?.startRegularStudy !== true) return false;
        if (note.regularStudyAssignedOnly !== true) return true;
        return isAssigned(student,note.id);
    }
    function openNote(id, review, returnView) {
        const student = user(), note = core.find(id);
        // Direct reader links can arrive in the same task as sign-in. Let
        // onLogin clear the previous viewer before opening this student's note.
        const ready = window.studentBoot?.lessonRequest;
        if (ready) {
            ready.then(() => {
                if (user() === student && !window.studentBoot.lessonRequest) openNote(id, review, returnView);
            }, () => {});
            return;
        }
        if (!enabled() || !isStudent(student) || !note) return;
        if (!review && (note.libraryOnly || !isAssigned(student,id))) return;
        if (note.listenOnly) review = true;
        const actions = returnView
            ? [{ label: returnView.pictureBooks ? '← 故事书' : '← 返回目录', className: 'preview-notes-back-btn', onClick: () => returnView.pictureBooks ? openPictureBooks({ forceList: true }) : openLibrary(returnView) }]
            : [];
        if(note.listenOnly&&isAssigned(student,id)&&!complete(student,id)&&(!note.startRegularStudy||!pageHasPractice(note))) actions.unshift({label:'\u5b8c\u6210\u9884\u4e60',className:'preview-notes-back-btn',onClick:()=>markRead(note)});
        const overlay = shell(note.title + ' · 预习笔记', actions);
        if (note.book === 'Phonics1' && note.page !== '4') window.PhonicsContent?.warm(PhonicsContent.page(note.page).letter).catch(() => {});
        const request = 'note-' + Date.now() + '-' + Math.random().toString(36).slice(2);
        const frame = document.createElement('iframe'); frame.title = note.title + ' 点读预习'; frame.allow = 'autoplay; microphone';
        const releaseMedia = window.SpeechStatus?.holdForMedia?.(15000);
        opening = { id, review: !!review, owner: student.id, request, frame, releaseMedia };
        const url = new URL(note.reader, location.href);
        url.searchParams.set('embed', '1'); url.searchParams.set('mode', review ? 'review' : 'intro'); url.searchParams.set('request', request);
        if (allowsRegularStudy(note, student)) url.searchParams.set('study', 'regular');
        if (note.replayAssignedStudy === true && isAssigned(student,note.id)) url.searchParams.set('study', 'assignment');
        url.searchParams.set('v', note.startRegularStudy === true ? 'regular-study-1' : '2026-11-05m');
        frame.addEventListener('load', () => {
            releaseMedia?.();
            if (opening?.frame === frame && opening.owner === user()?.id) rememberPictureBook(student, note);
        }, { once: true });
        frame.src = url.href; overlay.append(frame);
    }
    function makeShortcutButton(assignment, unitNotes) {
        const btn = el('button', 'preview-notes-shortcut-btn');
        btn.type = 'button';
        const top = el('span', 'preview-notes-shortcut-top');
        top.append(el('span', 'preview-notes-badge badge-current', '当前单元'));
        const meta = unitMeta(assignment.book, assignment.unit);
        const unitDesc = meta ? ' · ' + meta.en + '（' + meta.zh + '）' : '';
        top.append(el('span', 'preview-notes-shortcut-title', '回到当前单元：' + bookLabel(assignment.book) + ' · Unit ' + assignment.unit + unitDesc));
        const sub = el('span', 'preview-notes-shortcut-sub', '一键直达正在学习的单元（共 ' + unitNotes.length + ' 篇笔记）');
        btn.append(top, sub);
        btn.onclick = () => openLibrary({ view: 'unit', book: assignment.book, unit: assignment.unit });
        return btn;
    }
    function openLibrary(options) {
        const student = user();
        if (!enabled() || !isStudent(student)) return;
        const tree = buildCatalogTree();
        const done = progress(student);
        const current = core.atPage(student);
        const assignment = currentAssignment(student);
        const assignedBookEntry = assignment ? tree.books.find(b => b.book === assignment.book) : null;
        const assignedUnitEntry = assignedBookEntry ? assignedBookEntry.units.find(u => u.unit === assignment.unit) : null;
        const hasAssignedUnit = !!(assignedUnitEntry && assignedUnitEntry.notes.length);

        let view = options && options.view;
        let book = options && options.book;
        let unit = options && options.unit != null ? String(options.unit) : undefined;
        if (!view) {
            if (hasAssignedUnit) { view = 'unit'; book = assignedBookEntry.book; unit = assignedUnitEntry.unit; }
            else { view = 'books'; }
        }
        const selectedBook = book ? tree.books.find(b => b.book === book) : null;
        if ((view === 'book' || view === 'unit') && !selectedBook) view = 'books';
        const selectedUnit = view === 'unit' && selectedBook ? selectedBook.units.find(u => u.unit === unit) : null;
        if (view === 'unit' && !selectedUnit) view = selectedBook ? 'book' : 'books';

        const headerTitle = view === 'unit'
            ? '预习笔记 · ' + selectedBook.label + ' · Unit ' + selectedUnit.unit
            : view === 'book'
                ? '预习笔记 · ' + selectedBook.label
                : '预习笔记 · 全部教材';
        const nav = tree.books.length && view !== 'books' ? el('nav', 'preview-notes-nav') : null;
        if (nav) {
            nav.setAttribute('aria-label', '预习笔记目录导航');
            const addNavButton = (label, go, extraClass = '') => {
                const btn = el('button', 'preview-notes-nav-btn' + extraClass, label);
                btn.type = 'button';
                btn.onclick = go;
                nav.append(btn);
            };
            if (view === 'unit') {
                addNavButton('← 本教材其他单元', () => openLibrary({ view: 'book', book: selectedBook.book }));
            }
            addNavButton(view === 'book' ? '← 全部教材' : '📚 全部教材', () => openLibrary({ view: 'books' }));
            const viewingAssignment = assignment && selectedBook.book === assignment.book
                && (view === 'book' || selectedUnit.unit === assignment.unit);
            if (hasAssignedUnit && !viewingAssignment) {
                addNavButton('回到当前单元', () => openLibrary({ view: 'unit', book: assignment.book, unit: assignment.unit }),
                    ' preview-notes-nav-jump');
            }
        }
        const overlay = shell(headerTitle, [], nav);
        const scroll = el('div', 'preview-notes-scroll');
        const list = el('div', 'preview-notes-library');
        const required=assignedNotes(student);
        if(required.length && (!options || options.view==='unit'&&options.book===assignment?.book&&String(options.unit)===String(assignment?.unit))){
            const section=el('section','preview-assigned-list');
            section.append(el('h3','','\u672c\u6b21\u9884\u4e60 '+required.filter(n=>done[n.id]).length+'/'+required.length+' \u5df2\u5b8c\u6210'));
            for(const note of required){const button=el('button','preview-notes-card preview-assigned-note-card');button.type='button';button.dataset.assignedNoteId=note.id;button.append(el('span','preview-notes-note-title',note.title),el('span','preview-notes-badge '+(done[note.id]?'badge-done':'badge-current'),done[note.id]?'\u2713 \u5df2\u5b8c\u6210':'\u5f85\u9884\u4e60'));button.onclick=()=>openNote(note.id,!!done[note.id],{view,book,unit});section.append(button);}
            list.append(section);
        }

        if (!tree.books.length) {
            list.append(el('p', 'preview-notes-empty', '暂时还没有可查看的预习笔记。'));
            scroll.append(list); overlay.append(scroll);
            return;
        }

        if (view === 'books') {
            if (hasAssignedUnit) list.append(makeShortcutButton(assignment, assignedUnitEntry.notes));
            const intro = el('div', 'preview-notes-section-head');
            intro.append(el('h3', '', '请选择教材'));
            intro.append(el('p', '', '先选教材，再选单元，就能查看全部预习笔记。'));
            list.append(intro);

            const grid = el('div', 'preview-notes-grid');
            tree.books.forEach(entry => {
                const isCurrentBook = !!(assignment && assignment.book === entry.book);
                const doneCount = entry.units.reduce((sum, u) => sum + u.notes.filter(n => !n.libraryOnly && done[n.id]).length, 0);
                const btn = el('button', 'preview-notes-card preview-notes-book-card' + (isCurrentBook ? ' is-current' : ''));
                btn.type = 'button';
                btn.dataset.book = entry.book;
                const main = el('div', 'preview-notes-card-main');
                const titleRow = el('div', 'preview-notes-card-title-row');
                titleRow.append(el('span', 'preview-notes-card-title', entry.label));
                if (isCurrentBook) titleRow.append(el('span', 'preview-notes-badge badge-current', '当前教材'));
                const metaText = entry.units.length + ' 个单元 · ' + entry.noteCount + ' 篇笔记'
                    + (doneCount ? ' · 已预习 ' + doneCount + ' 篇' : '');
                main.append(titleRow, el('span', 'preview-notes-card-meta', metaText));
                btn.append(main, el('span', 'preview-notes-chevron', '›'));
                btn.onclick = () => openLibrary({ view: 'book', book: entry.book });
                grid.append(btn);
            });
            list.append(grid);
        } else if (view === 'book') {
            const intro = el('div', 'preview-notes-section-head');
            intro.append(el('h3', '', selectedBook.label + ' · 请选择单元'));
            intro.append(el('p', '', '点击对应单元，查看该单元的预习笔记。'));
            list.append(intro);

            const grid = el('div', 'preview-notes-grid');
            selectedBook.units.forEach(u => {
                const isCurrentUnit = !!(assignment && assignment.book === selectedBook.book && assignment.unit === u.unit);
                const studyNotes = u.notes.filter(n => !n.libraryOnly);
                const doneCount = studyNotes.filter(n => done[n.id]).length;
                const uMeta = unitMeta(selectedBook.book, u.unit);
                const btn = el('button', 'preview-notes-card preview-notes-unit-card' + (isCurrentUnit ? ' is-current' : ''));
                btn.type = 'button';
                btn.dataset.unit = u.unit;
                const main = el('div', 'preview-notes-card-main');
                const titleRow = el('div', 'preview-notes-card-title-row');
                titleRow.append(el('span', 'preview-notes-card-title', unitHeadingText(selectedBook.book, u.unit)));
                if (isCurrentUnit) titleRow.append(el('span', 'preview-notes-badge badge-current', '当前单元'));
                const unitZh = uMeta ? '第 ' + u.unit + ' 单元：' + uMeta.zh + ' · ' : '第 ' + u.unit + ' 单元 · ';
                const metaText = unitZh + u.notes.length + ' 篇笔记' + (doneCount ? ' · 已预习 ' + doneCount + '/' + studyNotes.length : '');
                main.append(titleRow, el('span', 'preview-notes-card-meta', metaText));
                btn.append(main, el('span', 'preview-notes-chevron', '›'));
                btn.onclick = () => openLibrary({ view: 'unit', book: selectedBook.book, unit: u.unit });
                grid.append(btn);
            });
            list.append(grid);
        } else {
            const isAssignedUnitView = !!(assignment && assignment.book === selectedBook.book && assignment.unit === selectedUnit.unit);
            const intro = el('div', 'preview-notes-section-head');
            const titleLine = el('div', 'preview-notes-card-title-row');
            const uMeta = unitMeta(selectedBook.book, selectedUnit.unit);
            const unitTitleFull = uMeta
                ? selectedBook.label + ' · Unit ' + selectedUnit.unit + ' · ' + uMeta.en + '（第 ' + selectedUnit.unit + ' 单元：' + uMeta.zh + '）'
                : selectedBook.label + ' · 第 ' + selectedUnit.unit + ' 单元 (Unit ' + selectedUnit.unit + ')';
            titleLine.append(el('h3', '', unitTitleFull));
            if (isAssignedUnitView) titleLine.append(el('span', 'preview-notes-badge badge-current', '当前单元'));
            intro.append(titleLine);
            intro.append(el('p', '', '共 ' + selectedUnit.notes.length + ' 篇预习笔记，对照课本页码和缩略图点击即可点读。'));
            list.append(intro);

            const noteList = el('div', 'preview-notes-note-list');
            selectedUnit.notes.forEach(note => {
                const isDone = !!done[note.id];
                const isCurrentPage = !!(current && current.id === note.id);
                const canStartStudy = isAssigned(student,note.id) && !isDone;
                const thumbs = noteThumbs(note);
                const button = el('button', 'preview-notes-card preview-notes-note-card'
                    + (isCurrentPage ? ' is-current' : '')
                    + (isDone ? ' is-done' : ''));
                button.type = 'button';
                button.dataset.noteId = note.id;

                const topRow = el('div', 'preview-notes-note-top');
                const main = el('div', 'preview-notes-card-main');
                main.append(el('span', 'preview-notes-note-title', note.title));
                const badges = el('div', 'preview-notes-badges');
                if (isCurrentPage) badges.append(el('span', 'preview-notes-badge badge-current', '当前学习'));
                if (isDone) {
                    badges.append(el('span', 'preview-notes-badge badge-done', '✓ 已预习'));
                    badges.append(el('span', 'preview-notes-action', '再看一遍'));
                } else if (canStartStudy) {
                    badges.append(el('span', 'preview-notes-action action-primary', '开始预习'));
                } else {
                    badges.append(el('span', 'preview-notes-action', '点读查看'));
                }
                topRow.append(main, badges);
                button.append(topRow);

                if (thumbs.length) {
                    const strip = el('div', 'preview-notes-thumbs');
                    let prevPrefix = null;
                    thumbs.forEach(item => {
                        const prefix = String(item.label || '').split(/\s+/)[0];
                        if (prevPrefix && prefix && prefix !== prevPrefix) {
                            strip.append(el('span', 'preview-notes-thumb-sep', ''));
                        }
                        prevPrefix = prefix;
                        const fig = el('div', 'preview-notes-thumb');
                        const img = document.createElement('img');
                        img.src = item.src;
                        img.alt = item.label;
                        img.loading = 'lazy';
                        img.decoding = 'async';
                        fig.append(img, el('span', 'preview-notes-thumb-label', item.label));
                        strip.append(fig);
                    });
                    button.append(strip);
                }

                button.onclick = () => openNote(note.id, !canStartStudy, { view: 'unit', book: selectedBook.book, unit: selectedUnit.unit });
                noteList.append(button);
            });
            list.append(noteList);
        }

        scroll.append(list);
        overlay.append(scroll);
    }
    function continueLogin() {
        loginReady = true;
        onMainMenu();
    }
    function onMainMenu() {
        refreshPictureBooksButton(); refreshAssignedButton();
        if (!loginReady || !pendingLogin || user() !== pendingLogin) return;
        if (document.getElementById('startScreen')?.classList.contains('hidden')
            || document.getElementById('step-greeting')?.classList.contains('hidden')
            || document.getElementById('study-resume-dialog') || document.getElementById('game-resume-dialog')
            || window.StudyRecovery?.active() || window.GameRecovery?.active()) return;
        const student = pendingLogin;
        pendingLogin = null;
        const note = core.atPage(student);
        const requestedUrl = new URL(location.href);
        const requestedStudy = core.find(requestedUrl.searchParams.get('previewStudy'));
        if (requestedStudy?.book === 'Act3' && requestedStudy.replayAssignedStudy === true) {
            requestedUrl.searchParams.delete('previewStudy');
            history.replaceState(history.state, '', requestedUrl);
            if (note?.id === requestedStudy.id) {
                if (initStudyMode({ previewNoteId: note.id })) { close(); return; }
            } else {
                showStudyNotice('只有被分配到这节 Act 3 课程的学生才能开始练习。');
                return;
            }
        }
        // Quiet reminder only: do not open a preview automatically.
        refreshAssignedButton();
    }
    function onLogin({ defer = false } = {}) {
        close(); const student = user(), button = document.getElementById('preview-notes-button');
        const active = enabled() && isStudent(student) && !(typeof isTestMode !== 'undefined' && isTestMode);
        if (button) button.classList.toggle('hidden', !active);
        refreshAssignedButton();
        refreshPictureBooksButton();
        pendingLogin = active ? student : null; loginReady = !defer;
        if (!active) return;
        student.previewNotes = progress(student);
        student.pictureBooks = pictureBooks(student);
        refreshPictureBooksButton();
        const note = core.atPage(student);
        if (note?.id === 'think0-u4-p44' && window.ThinkParks) ThinkParks.prefetchAudio('words');
        onMainMenu();
    }
    function prepareStudy(id) {
        const student = user(), note = core.find(id);
        if (!enabled() || !isStudent(student) || !note || note.libraryOnly || (note.listenOnly && !note.startRegularStudy && !note.scopedStudy) || !isAssigned(student,id)) return null;
        const context = { id: note.id, owner: student.id, book: note.book, unit: note.unit, page: note.page, version: note.version };
        if (note.scopedStudy) {
            const scope = note.scopedStudy;
            const words = shuffleArray(Object.keys(scope.words)).slice(0, 5);
            const pairScopeKey = pair => itemKey(pair).replace(/\u2019/g, "'");
            const allowedPairs = new Set(scope.pairs.map(pairScopeKey));
            const exercises = NonSpellingContent.selectPage(note.book, note.unit, note.page, 5, {
                acceptItem: item => scope.typedIds.includes(item.id)
                    || (item.type === 'sentence-scramble' && (scope.scrambles || []).some(sentence => itemKey(sentence) === itemKey(item.sentence))),
                acceptPair: pair => allowedPairs.has(pairScopeKey(pair))
            });
            if (!words.length || !exercises.length) return null;
            return { words, exercises, context: { ...context, scoped: true } };
        }
        if (note.book === 'Act3') {
            const page=TEACHING_CONTENT[note.book]?.[note.unit]?.[note.page];
            const current=note.strictPageStudy!==true && core.atPage(student)?.id===id;
            // Preserve the existing current-page Act3 selection; detached assigned previews stay page-only.
            const words=current?getStudyContentSR(note.book,note.unit,note.page,'vocab',5):shuffleArray(Array.from(new Set(page?.vocab||[]))).slice(0,5);
            const sentences=current?getStudyContentSR(note.book,note.unit,note.page,'sentences',5):shuffleArray(Array.from(new Set(page?.sentences||[]))).slice(0,5);
            if (!window.Act3Study || words.length === 0 || sentences.length === 0) {
                showStudyNotice('这一页的学习内容暂时没有准备好，请稍后再试。');
                return null;
            }
            return { words, sentences, exercises: null, context };
        }
        const article = window.ArticleStudy?.get(id);
        if (article) {
            return { words: article.words.slice(0, 5).map(word => word[0]), exercises: null, context };
        }
        const practicePage = regularStudyPage(note);
        const content = TEACHING_CONTENT[note.book]?.[note.unit]?.[practicePage];
        const words = shuffleArray(Array.from(new Set(content?.vocab || []))).slice(0, 5);
        const exercises = NonSpellingContent.selectPage(note.book, note.unit, practicePage, 5);
        if ((!note.listenOnly && (words.length !== 5 || exercises.length !== 5)) || !words.length || !exercises.length) { showStudyNotice('这一页的学习内容暂时没有准备好，请稍后再试。'); return null; }
        return { words, exercises, context };
    }
    function scopedStudyWord(text) {
        const state = typeof STUDY_STATE === 'undefined' ? null : STUDY_STATE;
        if (!state?.active || state.srFinalized || !state.previewNote?.scoped || !state.words.includes(text)) return null;
        const scope = core.find(state.previewNote.id)?.scopedStudy;
        const word = scope?.words[text];
        return word ? { translation: word[0], audio: scope.audioRoot + word[1] + '.mp3' } : null;
    }
    function completeStudy() {
        const student = user(), state = typeof STUDY_STATE === 'undefined' ? null : STUDY_STATE, context = state && state.previewNote;
        if (context?.id === window.PhonicsPictureBookContent?.id && student && context.owner === student.id && state.active && state.pictureBook?.completed) {
            const { owner, ...marker } = context;
            return { ...marker, wordCount: 14, exerciseCount: 10 };
        }
        if (context?.book === 'Phonics1' && student && context.owner === student.id && state.active && state.phonics?.completed && state.words.length === 4) {
            const { owner, ...marker } = context;
            return { ...marker, wordCount: 4, exerciseCount: 4 };
        }
        if (context?.book === 'Act3') {
            if (!student || context.owner !== student.id || !state.active || state.act3?.stage !== 'E'
                || !state.words.length || !state.sentences.length || state.currentSentenceIndex !== state.sentences.length) return null;
            const { owner, ...marker } = context;
            return { ...marker, wordCount: state.words.length, exerciseCount: state.sentences.length };
        }
        const article = window.ArticleStudy?.get(context?.id);
        if (article) {
            if (!student || context.owner !== student.id || !state.active
                || !state.parks || state.currentSentenceIndex !== article.exerciseCount) return null;
            const gapOnly = article.context?.book === 'Think1';
            if (gapOnly ? state.parks.gapOnly !== true : state.parks.set !== article.setCount - 1) return null;
            const { owner, ...marker } = context;
            return { ...marker, wordCount: gapOnly ? 0 : article.words.length, exerciseCount: article.exerciseCount };
        }
        const note=core.find(context?.id);
        if (!context || !student || context.owner !== student.id || !state.active || !state.words.length || !state.nonSpellingExercises?.length || state.currentNonSpellingIndex !== state.nonSpellingExercises.length) return null;
        if(!note?.listenOnly && (state.words.length !== 5 || state.nonSpellingExercises.length !== 5))return null;
        const { owner, ...marker } = context;
        return { ...marker, wordCount: state.words.length, exerciseCount: state.nonSpellingExercises.length };
    }
    function markComplete(marker) {
        const student = user(); if (!student || !marker) return;
        const event = { type: 'session', sessionType: 'study', timestamp: new Date().toISOString(), data: { previewNote: marker } };
        student.previewNotes = core.merge(progress(student), core.fromEvents([event]));
        const button = document.getElementById('preview-notes-button');
        if (button) button.classList.remove('hidden');
        try { localStorage.setItem(key(student), JSON.stringify(student.previewNotes)); } catch (_) {}
        if (typeof saveActiveUserToCache === 'function') saveActiveUserToCache();
        refreshAssignedButton();
        if(core.atPage(student)?.id===marker.id && typeof checkAndAdvancePageIfAllOnCooldown==='function')checkAndAdvancePageIfAllOnCooldown();
    }

    function startAssignedStudy(current,note,regular=false){
        const student=user();if(!current||!note||current.owner!==student?.id)return;
        const start=()=>{
            if(opening!==current||user()?.id!==current.owner)return false;
            const scoped=isAssigned(student,note.id)&&(!regular||pageHasPractice(note));
            const backup=typeof selectedClassContent!=='undefined'?selectedClassContent:null;
            if(scoped)selectedClassContent={...(backup||{}),book:note.book,unit:note.unit,page:regularStudyPage(note)};
            const ok=initStudyMode(scoped?{previewNoteId:note.id}:{});
            if(ok){close();return true;}if(scoped)selectedClassContent=backup;
            current.frame.contentWindow?.postMessage({action:'note-study-error',request:current.request},location.origin);return false;
        };
        // A page advance may have made another article available since login.
        const enter = () => {
            if (opening !== current || user() !== student) return;
            if (window.StudyRecovery) StudyRecovery.requestNew(start, viewer?.querySelector('header'));
            else start();
        };
        const loading = isAssigned(student,note.id) && window.LessonLoader?.article(note.id);
        if (loading) loading.then(enter, () => {
            if (opening === current && user() === student)
                current.frame.contentWindow?.postMessage({action:'note-study-error',request:current.request},location.origin);
        });
        else enter();
    }
    window.addEventListener('message', event => {
        const current = opening, student = user();
        if (!current || !student || current.owner !== student.id || event.source !== current.frame.contentWindow
            || event.origin !== location.origin || event.data?.request !== current.request) return;
        if (event.data.action === 'close-note') close();
        if (event.data.action === 'start-regular-study' && allowsRegularStudy(core.find(current.id), student)) {
            const note = core.find(current.id);
            startAssignedStudy(current,note,true);
        }
        const canReplay = core.find(current.id)?.replayAssignedStudy === true && isAssigned(student,current.id);
        if (event.data.action === 'start-note-study' && (!current.review || canReplay)) {
            startAssignedStudy(current,core.find(current.id));
        }
    });
    window.PreviewNotes = { isReader: frame => !!opening && opening.frame.contentWindow === frame && user()?.id === opening.owner, onLogin, continueLogin, onMainMenu, close, openLibrary, openPictureBooks, openNote, blocksAdvance, prepareStudy, scopedStudyWord, completeStudy, markComplete, enabled, remapPlacement, bookLabel, unitMeta, buildCatalogTree };
})();
