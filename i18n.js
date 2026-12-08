'use strict';
/* LookDrop 页面语言：中文 / English
   - 默认按访客浏览器的时区选：中国大陆、香港、澳门、台湾时区（UTC+8）显示中文，其他时区显示英文。
     浏览器读不到时区名时，按 UTC 偏移判断：+8 显示中文。
   - 地址加 ?lang=zh 或 ?lang=en 可强制指定；页眉的语言按钮会把选择记在本机，之后以访客的选择为准。
   - 静态文案（index.html）在这里按词典替换；动态文案在 app.js 里用 L('中文', 'English') 写两份。 */
const I18N = (() => {
  const KEY = 'lookdrop-lang';
  const ZH_ZONES = /^(Asia\/(Shanghai|Chongqing|Chungking|Harbin|Urumqi|Kashgar|Hong_Kong|Macau|Taipei)|PRC|ROC|Hongkong)$/;
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* 老浏览器 */ }
  function detect() {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'zh' || q === 'en') return { lang: q, why: 'url' };
    try { const s = localStorage.getItem(KEY); if (s === 'zh' || s === 'en') return { lang: s, why: 'choice' }; } catch (e) { /* 存储不可用 */ }
    if (tz) return { lang: ZH_ZONES.test(tz) ? 'zh' : 'en', why: 'timezone' };
    return { lang: new Date().getTimezoneOffset() === -480 ? 'zh' : 'en', why: 'offset' };
  }
  const { lang, why } = detect();

  /* index.html 里的静态文案（键是去掉首尾空白后的中文原文） */
  const EN = {
    'LookDrop｜给 3D 模特换一套，开个惊喜盒': 'LookDrop | Dress a 3D model, open a surprise box',
    '跳到换装工作台': 'Skip to the styling studio',
    'LookDrop 首页': 'LookDrop home',
    '你的剩余参与次数': 'Your remaining tries',
    '剩余次数': 'Tries left',
    '页面导航': 'Page navigation',
    '换装': 'Style',
    '开盒': 'Open a box',
    '我的衣橱': 'My closet',
    '活动规则': 'Rules',
    '正在读取活动状态': 'Loading event status',
    '一身穿搭，': 'One look.',
    '一份惊喜': 'One surprise.',
    '换一套，': 'Swap a look,',
    '转一圈，': 'spin it round,',
    '开个惊喜盒': 'open a surprise box',
    '按场景、风格和预算给 3D 模特换上整套穿搭，拖动转身看每个角度，再开一个惊喜盒，看看这次能带走什么。':
      'Dress a 3D model in a full look that fits your occasion, style and budget, drag to see it from every angle, then open a surprise box to see what you win.',
    '开始换装': 'Start styling',
    '本场最高': 'Top prize',
    '名额读取中': 'Loading',
    '穿搭灵感示意：米白衬衫、深棕阔腿裤、乐福鞋和手提包的平铺图': 'Outfit inspiration: flat lay of a cream shirt, dark brown wide-leg trousers, loafers and a handbag',
    '灵感示意图，非商品实拍': 'Inspiration image, not a product photo',
    '下拉看玩法': 'Scroll to see how it works',
    '怎么玩': 'How it works',
    '选一位 3D 模特': 'Pick a 3D model',
    '女士、男士都有，左右拖动就能转身，正面、侧面、背面都看得到。': 'Women and men models. Drag left or right to turn them and see the front, side and back.',
    '换上整套穿搭': 'Put on a full look',
    '选好场景、风格和预算，模特自动换上最合适的一套；不满意就点“换一套”。': 'Choose an occasion, style and budget and the model wears the best-matching look. Not quite right? Tap “Next look”.',
    '开一个惊喜盒': 'Open a surprise box',
    '每人有限次机会，各档概率和剩余名额全部公示；没开中也会得到一张穿搭卡。': 'Everyone gets a few tries. Odds and remaining prizes are all public, and if you don’t win you still get an outfit card.',
    '去换装工作台': 'Go to the studio',
    '本场活动奖品一览': 'Prizes in this event',
    '各档概率和剩余名额实时更新，抢光的档位会盖上“已抢光”。': 'Odds and remaining prizes update live. Tiers that run out get a “Sold out” stamp.',
    '换装工作台': 'Styling studio',
    '搭配可根据个人喜好修改，不影响中奖概率。': 'Style it however you like. It doesn’t change your odds.',
    '搭配与造型设置': 'Look settings',
    '搭配条件': 'Your brief',
    '去哪儿穿': 'Where to?',
    '场景': 'Occasion',
    '想要什么感觉': 'What vibe?',
    '风格': 'Style',
    '整套预算': 'Budget',
    '预算减少 5 美元': 'Lower budget by $5',
    '预算增加 5 美元': 'Raise budget by $5',
    '最便宜的一套': 'Cheapest look',
    '起搭': 'From',
    '台上这套的总价': 'Price of the look on stage',
    '当前': 'Now',
    '整套预算（美元）': 'Budget for the look (USD)',
    '预算快捷选择': 'Budget presets',
    '轻松入手': 'Easy pick',
    '日常刚好': 'Everyday',
    '犒劳自己': 'Treat yourself',
    '不设上限': 'No limit',
    '模拟价格，单位美元。': 'Demo prices in USD.',
    '转一圈': 'Spin',
    '换一套': 'Next look',
    '按你选的场景、风格和预算排好了，点一套模特就换上。': 'Sorted by your occasion, style and budget. Tap a look to put it on the model.',
    '模特': 'Model',
    '模特和衣服都由 AI 按商品示意图生成（Meshy 图生 3D），是虚构示意，颜色和版型以商品图为准。':
      'Models and clothes are AI-generated from the product images (Meshy image-to-3D). They are illustrations; the product images show the true colour and fit.',
    '你的搭配': 'Your look',
    '还没选穿搭': 'No look yet',
    '从舞台下方的“换一套”里挑一套就行。': 'Pick one from “Next look” under the stage.',
    '先挑一个盒子。每开一盒用掉 1 次机会，盒子里有什么由服务器按公示概率决定，挑哪一盒、穿什么都不影响结果。':
      'Pick a box. Each box uses 1 try. The server decides what’s inside using the published odds; which box you pick or what you wear doesn’t change the result.',
    '开这一盒': 'Open this box',
    '跳过动画': 'Skip animation',
    '选一个盒子': 'Pick a box',
    '每开一个惊喜盒，台上那一套的穿搭卡就会收进衣橱。四个场景都集齐，会点亮“全场景玩家”徽章（徽章只是收藏，不兑换奖励）。':
      'Each box you open saves the look on stage to your closet as an outfit card. Collect all four occasions to unlock the “All-occasion” badge (just for fun, no reward).',
    '场景收集进度': 'Occasions collected',
    '活动时间': 'When',
    '读取中': 'Loading',
    '参与次数': 'Tries',
    '奖品、概率和名额': 'Prizes, odds and stock',
    '奖品': 'Prize',
    '概率': 'Odds',
    '剩余名额': 'Left',
    '结果怎么定': 'How results are decided',
    '每次开奖由服务器按上面的概率独立抽取，搭配内容不影响结果。某档抢光后，抽中该档按未中奖处理，不会改发其他档。':
      'Each draw is made independently by the server using the odds above; your look doesn’t affect it. If a tier is sold out, drawing it counts as no prize and no other tier is given instead.',
    '网络出错时': 'If the network fails',
    '页面会记下这次开奖的编号。用同一编号重新查询，只会拿到同一个结果，不会多扣次数。':
      'The page saves this draw’s ID. Checking again with the same ID returns the same result and never uses an extra try.',
    '我的记录': 'My history',
    '本页的商品、价格、活动和奖励都是虚构演示，不能购买或兑换。': 'All products, prices, events and prizes on this page are fictional demos and can’t be bought or redeemed.',
    '虚构活动体验版。3D 模特与单品模型由 Meshy 图生 3D 生成（Private 授权）': 'Fictional demo event. 3D models and product models generated with Meshy image-to-3D (Private license)',
    '运营配置台': 'Ops console',
    '剩余 – 次': '– tries left',
    '开始搭配': 'Start styling',
    '关闭': 'Close',
    '单品详情': 'Item details'
  };
  const HAS_ZH = /[一-鿿]/;
  const ATTRS = ['aria-label', 'title', 'alt', 'placeholder'];
  function translateDom(root) {
    if (lang !== 'en') return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach(n => {
      const s = n.nodeValue; if (!HAS_ZH.test(s)) return;
      const k = s.trim(); if (EN[k] !== undefined) n.nodeValue = s.replace(k, EN[k]);
    });
    root.querySelectorAll('*').forEach(el => ATTRS.forEach(a => {
      const v = el.getAttribute(a); if (v && HAS_ZH.test(v) && EN[v.trim()] !== undefined) el.setAttribute(a, EN[v.trim()]);
    }));
  }
  function apply() {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.documentElement.dataset.lang = lang;
    if (lang === 'en') { document.title = EN[document.title] || document.title; translateDom(document.body); }
    const b = document.getElementById('lang-switch');
    if (b) {
      b.textContent = lang === 'en' ? '中文' : 'EN';
      b.setAttribute('lang', lang === 'en' ? 'zh-CN' : 'en');
      b.setAttribute('aria-label', lang === 'en' ? '切换到中文' : 'Switch to English');
      b.title = why === 'timezone' || why === 'offset'
        ? (lang === 'en' ? `Language picked from your time zone (${tz || 'UTC offset'})` : `已按你的时区（${tz || 'UTC+8'}）显示中文`)
        : '';
      b.onclick = () => {
        const next = lang === 'en' ? 'zh' : 'en'; let saved = false;
        try { localStorage.setItem(KEY, next); saved = true; } catch (e) { /* 存储不可用时改地址参数 */ }
        const u = new URL(location.href); u.searchParams.delete('lang'); if (!saved) u.searchParams.set('lang', next);
        location.href = u.toString();
      };
    }
  }
  return { lang, why, tz, EN, apply, translateDom };
})();
const LANG = I18N.lang;
const L = (zh, en) => (LANG === 'en' ? en : zh);
I18N.apply();
