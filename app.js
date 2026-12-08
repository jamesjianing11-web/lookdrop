'use strict';
/* LookDrop 消费者页面
   - 搭配：选模特（女士 / 男士）、场景、风格、预算，按条件给 3D 模特换上最合适的整套穿搭；也可以直接挑一套
   - 开奖：撕开吊牌 → POST /api/draw（带 request_id，出错可用同一编号重查，不重复扣次）→ 刮开涂层看结果
   - 公示：/api/public/activity 的概率、名额、时间；/api/me 的剩余次数与中奖记录
   中奖结果只由服务端决定；页面文案不承诺任何未抽中的奖品。 */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const THEMES = ['cream', 'rose', 'denim', 'mint', 'lilac'];
(() => { const t = new URLSearchParams(location.search).get('theme'); if (THEMES.includes(t)) document.documentElement.dataset.theme = t; })();
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

/* ---------- 本地存储（浏览器禁用存储时退回内存） ---------- */
const mem = {};
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] ?? null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } },
  json(k, d) { try { return JSON.parse(this.get(k)) ?? d; } catch (e) { return d; } }
};
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'r-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
const USER_KEY = 'lookdrop-user', PENDING_KEY = 'lookdrop-pending', CLOSET_KEY = 'lookdrop-closet';
let user = store.get(USER_KEY) || store.get('stylelab-user');   // 兼容旧版本存下的身份
if (!user) user = 'demo-' + uuid();
store.set(USER_KEY, user);

/* ---------- 字典 ---------- */
const SCENES = [
  { v: '通勤', icon: '<path d="M7 9h14v11H7z M11 9V6h6v3 M7 14h14"/>' },
  { v: '周末', icon: '<circle cx="14" cy="14" r="5"/><path d="M14 4v3M14 21v3M4 14h3M21 14h3M7 7l2 2M19 19l2 2M7 21l2-2M19 9l2-2"/>' },
  { v: '派对', icon: '<path d="M9 5h10l-5 8z M14 13v8 M10 21h8"/><path d="M20 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>' },
  { v: '运动', icon: '<path d="M4 18c0-3 2-4 5-4l4-5 4 3c2 1 4 1 6 2v4z M4 18v2h19v-2"/>' }
];
const STYLES = [
  { v: '简约', sub: '干净利落', color: '#dccbb0' },
  { v: '浪漫', sub: '柔和温柔', color: '#f2c4c9' },
  { v: '活力', sub: '明亮跳色', color: '#d4a62a' }
];
const ROLE_ZH = LANG === 'en'
  ? { top: 'Top', bottom: 'Bottom', dress: 'Dress', outer: 'Outerwear', shoes: 'Shoes', accessory: 'Accessory', inner: 'Sports layer' }
  : { top: '上装', bottom: '下装', dress: '连衣裙', outer: '外套', shoes: '鞋', accessory: '包与配饰', inner: '运动内搭' };
/* 内部仍用中文值（场景、风格、颜色、标签）做键，显示时按语言换成对应文字 */
const SCENE_EN = { '通勤': 'Commute', '周末': 'Weekend', '派对': 'Party', '运动': 'Sport' };
const STYLE_EN = { '简约': 'Minimal', '浪漫': 'Romantic', '活力': 'Vibrant' };
const STYLE_SUB_EN = { '干净利落': 'Clean lines', '柔和温柔': 'Soft and gentle', '明亮跳色': 'Bright pops' };
const COLOR_EN = { '墨绿': 'Forest green', '浅灰': 'Light grey', '浅粉': 'Blush pink', '焦糖': 'Caramel', '燕麦色': 'Oatmeal', '芥末黄': 'Mustard',
  '薰衣草紫': 'Lavender', '藏青': 'Navy', '象牙白': 'Ivory', '酒红': 'Burgundy', '雾霾蓝': 'Dusty blue' };
const TAG_EN = { '保暖': 'warm', '健身': 'gym', '出行': 'travel', '叠穿': 'layering', '可机洗': 'machine washable', '商务休闲': 'smart casual', '四季': 'all seasons',
  '基础款': 'basic', '增高': 'height boost', '夜晚': 'night out', '大促爆款': 'sale bestseller', '大容量': 'roomy', '宽松': 'relaxed fit', '小众设计': 'niche design',
  '居家': 'loungewear', '度假': 'holiday', '户外': 'outdoor', '新品': 'new in', '春夏': 'spring/summer', '春秋': 'spring/autumn', '显瘦': 'slimming', '派对': 'party',
  '海边': 'beach', '点缀': 'accent', '热卖': 'hot seller', '百搭': 'goes with everything', '秋冬': 'autumn/winter', '约会': 'date', '舒适': 'comfy', '节日': 'festive',
  '街头': 'streetwear', '质感': 'premium feel', '运动': 'sport', '送礼': 'gift', '送礼推荐': 'gift pick', '透气': 'breathable', '通勤': 'commute', '长款': 'long',
  '防晒': 'sun protection', '限时低价': 'limited-time deal', '高评分': 'top rated' };
const sceneName = v => L(v, SCENE_EN[v] || v);
const styleName = v => L(v, STYLE_EN[v] || v);
const colorName = v => L(v, COLOR_EN[v] || v);
const itemName = x => L(x.name_zh, x.name_en || x.name_zh);
const LIST_SEP = L('、', ', ');
const COLOR_HEX = { '墨绿': '#2f5d50', '浅灰': '#c9cbcf', '浅粉': '#f2c4c9', '焦糖': '#b5733a', '燕麦色': '#dccbb0', '芥末黄': '#d4a62a',
  '薰衣草紫': '#b9a6d6', '藏青': '#22305a', '象牙白': '#f4eedf', '酒红': '#7a1f2e', '雾霾蓝': '#8fa6bf' };
const SHAPES = {
  top: '<path d="M30 10 42 5q8 9 16 0l12 5 20 20-10 12-8-6v74H28V36l-8 6-10-12Z"/><path d="M42 5 50 20 58 5" fill="none"/>',
  inner: '<path d="M35 8h9q6 14 12 0h9l2 22q8 10 6 80H27q-2-70 6-80Z"/>',
  outer: '<path d="M30 8 44 4l6 26 6-26 14 4 22 26-8 78H16L8 34Z"/><path d="M44 4 50 30 56 4M50 30v82" fill="none"/><circle cx="54" cy="52" r="2"/><circle cx="54" cy="70" r="2"/>',
  bottom: '<path d="M27 6h46l6 108H56L50 40l-6 74H21Z"/><path d="M27 16h46" fill="none"/>',
  dress: '<path d="M38 6h8q4 8 8 0h8l2 26-6 6 26 74H16l26-74-6-6Z"/><path d="M38 38h24" fill="none"/>',
  shoes: '<path d="M8 74q2-18 20-16l24 4q14 2 26 14 14 2 14 14v6H8Z"/><path d="M8 86h84" fill="none"/>',
  accessory: '<path d="M34 46q0-28 16-28t16 28" fill="none"/><path d="M20 46h60l6 58H14Z"/>'
};
const PRODUCT_IMAGES = new Set(['C001','C002','C003','C004','C005','C006','C007','C008','C009','C010','C011','C012','C013','C014','C015','C016','C017','C018','C025','C026','C027','C028','C029','C030','C031','C032','C033','C034','C035','C036','C038','C039','C040','C041','C042']);
/* 商品图加载后取图片左上角的底色填满容器，左右留白和图片背景无缝衔接 */
function photoLoaded(img) {
  img.classList.add('loaded');
  try { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 3, 3, 0, 0, 1, 1);
    const d = g.getImageData(0, 0, 1, 1).data; img.parentElement.style.backgroundColor = `rgb(${d[0]} ${d[1]} ${d[2]})`; } catch (e) { /* 取色失败就用默认浅色底 */ }
}
function art(item, cls = 'art') {
  // 商品图是 AI 生成的虚构示意图（WebP）；加载完成后从模糊过渡到清晰
  if (PRODUCT_IMAGES.has(item.item_id)) return `<div class="${cls} product-photo"><img src="products/${esc(item.item_id)}.webp" alt="${esc(L(`${item.name_zh}，AI 生成的虚构商品示意图`, `${itemName(item)}, AI-generated illustration of a fictional product`))}" loading="lazy" decoding="async" onload="photoLoaded(this)" onerror="this.classList.add('loaded')"></div>`;
  const fill = COLOR_HEX[item.color] || '#ddd';
  const vb = item.role === 'shoes' ? '0 30 100 80' : '0 0 100 120';
  return `<div class="${cls}" role="img" aria-label="${esc(L(`${item.color}${ROLE_ZH[item.role]}示意图形，非商品图片`, `${colorName(item.color)} ${ROLE_ZH[item.role].toLowerCase()} shape, not a product photo`))}"><svg viewBox="${vb}" fill="${fill}" stroke-width="2.5" stroke-linejoin="round">${SHAPES[item.role] || SHAPES.top}</svg></div>`;
}
const money = n => '$' + n.toFixed(2);
/* 数字从旧值平滑过渡到新值（价格、匹配度） */
function tweenNum(el, to, fmt, dur = 520) {
  if (!el) return;
  const from = el.dataset.v === undefined ? to : parseFloat(el.dataset.v);
  el.dataset.v = to;
  cancelAnimationFrame(el._raf);
  if (reduceMotion || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (to - from) * e); if (k < 1) el._raf = requestAnimationFrame(step); };
  el._raf = requestAnimationFrame(step);
}
function replay(el, cls) { if (!el || reduceMotion) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

/* ---------- 状态 ---------- */
const S = {
  catalog: [], scene: '通勤', style: '简约', budget: 120,
  gender: null, lookId: null, outfit: null,
  activity: null, me: null,
  phase: 'ready', result: null, requestId: null,
  demoDropNext: false,
  box: 1, openTimers: []
};
const GENDER_KEY = 'lookdrop-gender';
S.gender = store.get(GENDER_KEY) === 'male' ? 'male' : 'female';
const ROLE_ORDER = ['dress', 'top', 'inner', 'bottom', 'outer', 'shoes', 'accessory'];
const sortOutfit = list => list.slice().sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));

/* ---------- 搭配算法（沿用原型的启发式标签） ---------- */
function score(x) { return (x.scenes.includes(S.scene) ? 4 : 0) + (x.styles.includes(S.style) ? 3 : 0) + (x.color_group === '中性浅色' ? 1 : 0); }
const cents = x => Math.round(x.price * 100);
const matchPct = items => Math.round(items.reduce((s, x) => s + score(x), 0) / (8 * items.length) * 100);
const total = items => items.reduce((s, x) => s + cents(x), 0) / 100;

/* ---------- 控件 ---------- */
function renderControls(refresh) {
  $('#scenes').innerHTML = SCENES.map(s => `<button type="button" role="radio" aria-checked="${s.v === S.scene}" data-scene="${s.v}"><svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${s.icon}</svg>${sceneName(s.v)}</button>`).join('');
  $('#styles').innerHTML = STYLES.map(s => `<button type="button" role="radio" aria-checked="${s.v === S.style}" data-style="${s.v}"><i style="background:${s.color}"></i>${styleName(s.v)}<small>${L(s.sub, STYLE_SUB_EN[s.sub])}</small></button>`).join('');
  if (refresh) replay($('#wlist'), 'refresh');
}
function bindControls() {
  $('#scenes').addEventListener('click', e => { const b = e.target.closest('[data-scene]'); if (!b) return; S.scene = b.dataset.scene; renderControls(true); pickBest(true); });
  $('#styles').addEventListener('click', e => { const b = e.target.closest('[data-style]'); if (!b) return; S.style = b.dataset.style; renderControls(true); pickBest(true); });
  // 单选组的方向键
  ['#scenes', '#styles'].forEach(sel => $(sel).addEventListener('keydown', e => {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const btns = $$('[role=radio]', $(sel)); const i = btns.indexOf(document.activeElement); if (i < 0) return;
    e.preventDefault(); const n = btns[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length];
    n.click(); const again = $$('[role=radio]', $(sel)).find(b => b.dataset.scene === n.dataset.scene && b.dataset.style === n.dataset.style); (again || n).focus();
  }));
  // 预算：拖动轨道、点 −/+、点快捷档位，三种方式都会实时重搭（每帧最多算一次）
  const range = $('#budget'), dial = $('#dial');
  let budgetRaf = 0;
  range.addEventListener('input', () => {
    S.budget = Number(range.value); paintBudget();
    if (!budgetRaf) budgetRaf = requestAnimationFrame(() => { budgetRaf = 0; pickBest(false); });
  });
  ['pointerdown', 'focus'].forEach(t => range.addEventListener(t, () => dial.classList.add('active')));
  ['pointerup', 'pointercancel', 'blur'].forEach(t => range.addEventListener(t, () => dial.classList.remove('active')));
  $$('.step').forEach(b => b.addEventListener('click', () => glideBudget(S.budget + Number(b.dataset.step))));
  $('#presets').addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (b) glideBudget(Number(b.dataset.b)); });
  S.budget = Number(range.value); paintBudget();
}

/* ---------- 预算控件 ---------- */
const budgetPct = v => { const r = $('#budget'); return Math.max(0, Math.min(100, (v - r.min) / (r.max - r.min) * 100)); };
function paintBudget() {
  $('#dial').style.setProperty('--v', budgetPct(S.budget));
  $('#budget-out').textContent = '$' + S.budget;
  $('#dial-bubble').textContent = '$' + S.budget;
  $$('#presets [data-b]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.b) === S.budget)));
}
/* 点 −/+ 或快捷档位时，滑块平滑滑到目标值，搭配跟着连续变化 */
function glideBudget(to) {
  const range = $('#budget');
  to = Math.max(+range.min, Math.min(+range.max, Math.round(to / 5) * 5));
  const from = S.budget; if (to === from) return;
  cancelAnimationFrame(glideBudget.raf);
  const set = v => { range.value = v; range.dispatchEvent(new Event('input')); };
  if (reduceMotion) { set(to); return; }
  const dial = $('#dial'); dial.classList.add('active');
  const t0 = performance.now(), dur = 460;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    set(Math.round((from + (to - from) * e) / 5) * 5);
    if (k < 1) glideBudget.raf = requestAnimationFrame(step); else { set(to); setTimeout(() => dial.classList.remove('active'), 500); }
  };
  glideBudget.raf = requestAnimationFrame(step);
}
/* 轨道上的两个刻度（最便宜的一套、台上这套）和下面那句提示 */
function paintBudgetMarks(l) {
  const minEl = $('#dial-min'), lookEl = $('#dial-look'), hint = $('#budget-hint');
  if (!l) { minEl.hidden = lookEl.hidden = true; hint.textContent = ''; return; }
  const prices = LOOKS.filter(x => x.g === S.gender).map(lookPrice), min = Math.min(...prices), p = lookPrice(l);
  minEl.hidden = false; minEl.style.left = budgetPct(min) + '%'; minEl.title = L(`最便宜的一套 $${Math.ceil(min)}`, `Cheapest look $${Math.ceil(min)}`);
  lookEl.hidden = false; lookEl.style.left = budgetPct(p) + '%';
  minEl.classList.toggle('quiet', Math.abs(budgetPct(min) - budgetPct(p)) < 10);
  const n = prices.filter(x => x <= S.budget).length, who = S.gender === 'male' ? '男士' : '女士', whoEn = S.gender === 'male' ? 'men’s' : 'women’s';
  hint.innerHTML = n
    ? L(`这个预算内有 <b>${n}</b> 套${who}整套可选，台上这套 <b>${money(p)}</b>。`, `<b>${n}</b> ${whoEn} ${n === 1 ? 'look fits' : 'looks fit'} this budget. The one on stage is <b>${money(p)}</b>.`)
    : L(`预算 $${S.budget} 内还没有${who}整套，最便宜的一套要 <b>$${Math.ceil(min)}</b>。点“+”或选一个档位试试。`, `No ${whoEn} look fits $${S.budget} yet. The cheapest is <b>$${Math.ceil(min)}</b>. Tap “+” or pick a preset.`);
}

/* ---------- 搭配展板 ---------- */
/* ---------- 整套穿搭：每套对应一个穿好整套衣服的 3D 模特（models/looks/<id>.glb，预览图 <id>.webp） ---------- */
const LOOKS = [
  { id: 'F1', g: 'female', name: '墨绿缎面通勤', en: 'Green Satin Office', scene: '通勤', style: '简约', items: ['C004', 'C002', 'C026', 'C032'] },
  { id: 'F2', g: 'female', name: '浅粉大衣配长裙', en: 'Blush Coat & Midi Skirt', scene: '通勤', style: '浪漫', items: ['C010', 'C018', 'C006', 'C028'] },
  { id: 'F3', g: 'female', name: '碎花裙出门逛', en: 'Floral Day Out', scene: '周末', style: '浪漫', items: ['C001', 'C029', 'C031'] },
  { id: 'F4', g: 'female', name: '亮片派对', en: 'Sequin Party', scene: '派对', style: '浪漫', items: ['C008', 'C002', 'C026', 'C036'] },
  { id: 'F5', g: 'female', name: '芥末黄晨跑', en: 'Mustard Morning Run', scene: '运动', style: '活力', items: ['C042', 'C041', 'C039', 'C030'] },
  { id: 'F6', g: 'female', name: '开衫配牛仔', en: 'Cardigan & Denim', scene: '周末', style: '简约', items: ['C003', 'C011', 'C016', 'C025'] },
  { id: 'M1', g: 'male', name: '白 Polo 通勤', en: 'Ivory Polo Office', scene: '通勤', style: '简约', items: ['C018', 'C002', 'C025', 'C031'] },
  { id: 'M2', g: 'male', name: '藏青卫衣', en: 'Navy Hoodie', scene: '周末', style: '活力', items: ['C014', 'C012', 'C030', 'C038'] },
  { id: 'M3', g: 'male', name: '夹克配牛仔', en: 'Bomber & Denim', scene: '周末', style: '简约', items: ['C015', 'C011', 'C016', 'C025'] },
  { id: 'M4', g: 'male', name: '短羽绒工装', en: 'Puffer & Cargo', scene: '周末', style: '活力', items: ['C007', 'C013', 'C012', 'C025'] },
  { id: 'F7', g: 'female', name: '蓝衬衫工装裤', en: 'Blue Shirt & Cargo', scene: '通勤', style: '活力', items: ['C013', 'C012', 'C028', 'C032'] },
  { id: 'F8', g: 'female', name: '藏青度假套装', en: 'Navy Linen Set', scene: '周末', style: '活力', items: ['C009', 'C029', 'C036'] },
  { id: 'F9', g: 'female', name: '薰衣草针织裙', en: 'Lavender Knit Dress', scene: '派对', style: '简约', items: ['C005', 'C026', 'C035'] },
  { id: 'F10', g: 'female', name: '亮片配牛仔', en: 'Sequins & Denim', scene: '派对', style: '活力', items: ['C008', 'C016', 'C025', 'C032'] },
  { id: 'M5', g: 'male', name: '浅粉衬衫通勤', en: 'Blush Shirt Office', scene: '通勤', style: '浪漫', items: ['C017', 'C002', 'C025', 'C035'] },
  { id: 'M6', g: 'male', name: '蓝衬衫工装通勤', en: 'Blue Shirt Commute', scene: '通勤', style: '活力', items: ['C013', 'C012', 'C030'] },
  { id: 'M7', g: 'male', name: '浅粉亚麻周末', en: 'Blush Linen Weekend', scene: '周末', style: '浪漫', items: ['C017', 'C016', 'C030'] },
  { id: 'M8', g: 'male', name: '缎面衬衫配牛仔', en: 'Satin Shirt & Denim', scene: '派对', style: '简约', items: ['C004', 'C016', 'C025'] },
  { id: 'M9', g: 'male', name: '缎面衬衫配方巾', en: 'Satin Shirt & Scarf', scene: '派对', style: '浪漫', items: ['C004', 'C002', 'C025', 'C033'] },
  { id: 'M10', g: 'male', name: '缎面衬衫毛线帽', en: 'Satin Shirt & Beanie', scene: '派对', style: '活力', items: ['C004', 'C012', 'C030', 'C038'] },
  { id: 'M11', g: 'male', name: '芥末黄运动', en: 'Mustard Sport', scene: '运动', style: '活力', items: ['C040', 'C041', 'C012', 'C030'] }
];
const GENDER_ZH = LANG === 'en' ? { female: 'Women', male: 'Men' } : { female: '女士', male: '男士' };
const MODEL_OF = { female: L('女士模特', 'Female model'), male: L('男士模特', 'Male model') };
const lookName = l => L(l.name, l.en || l.name);
const lookById = id => LOOKS.find(l => l.id === id);
const lookItemsOf = l => sortOutfit(l.items.map(id => S.catalog.find(x => x.item_id === id)).filter(Boolean));
const lookPrice = l => total(lookItemsOf(l));
const lookFit = l => (l.scene === S.scene ? 4 : 0) + (l.style === S.style ? 3 : 0);
function lookImg(l, alt) {
  return `<img src="models/looks/${esc(l.id)}.webp" alt="${esc(alt ?? L(`${GENDER_ZH[l.g]} 3D 模特穿着「${l.name}」`, `${MODEL_OF[l.g]} wearing “${lookName(l)}”`))}" width="360" height="540" loading="lazy" decoding="async">`;
}
/* 排序：预算内的在前，再按场景、风格贴合度，最后按价格从低到高；都超预算时按价格从低到高 */
function rankedLooks() {
  return LOOKS.filter(l => l.g === S.gender).sort((a, b) => {
    const ia = lookPrice(a) <= S.budget, ib = lookPrice(b) <= S.budget;
    if (ia !== ib) return ib - ia;
    // 都超预算时先看谁离预算最近
    return (ia ? lookFit(b) - lookFit(a) || lookPrice(a) - lookPrice(b) : lookPrice(a) - lookPrice(b) || lookFit(b) - lookFit(a)) || a.id.localeCompare(b.id);
  });
}
/* 条件一变就换上排第一的那套 */
function pickBest(animate) {
  const best = rankedLooks()[0]; if (!best) return;
  const changed = best.id !== S.lookId;
  S.lookId = best.id; applyLook(animate && changed);
}
function applyLook(animate) {
  const l = lookById(S.lookId); if (!l) return;
  S.outfit = lookItemsOf(l);
  $('#form-error').textContent = '';
  renderBoard(animate); renderLooks();
  const r = rankedLooks(), i = r.findIndex(x => x.id === l.id);
  if (window.Stage3D && Stage3D.supported && r[i + 1]) Stage3D.preloadLook(r[i + 1].id);   // 预加载下一套，“换一套”更快
}
/* 按场景换：当前模特没有这个场景的整套时，换到有的那一位 */
function restyleTo(scene) {
  S.scene = scene;
  if (!LOOKS.some(l => l.g === S.gender && l.scene === scene)) { S.gender = S.gender === 'male' ? 'female' : 'male'; store.set(GENDER_KEY, S.gender); }
  renderControls(true); pickBest(true);
}

let BOARD_EMPTY = '';
function renderBoard(animate) {
  const board = $('#board'), l = lookById(S.lookId);
  if (!l || !S.outfit || !S.outfit.length) {
    S.outfit = []; board.innerHTML = BOARD_EMPTY; paintBudgetMarks(null);
    renderFigure(animate); updateDock(); return;
  }
  const items = S.outfit, sum = total(items), pct = matchPct(items), used = Math.min(100, sum / S.budget * 100), over = sum > S.budget;
  if (!$('#look-items', board)) {
    board.innerHTML = `
    <div class="look-head">
      <div><h3 id="look-title"></h3><p id="look-sub"></p></div>
      <div class="look-score"><div class="ring" id="look-ring" style="--p:0"><span id="look-pct" data-v="0">0%</span></div><div><b>${L('风格匹配度', 'Style match')}</b><small>${L('和你选的场景、风格比', 'Against your occasion and style')}</small></div></div>
    </div>
    <div class="spend">
      <div class="spend-row"><span>${L('整套', 'Total')} <b id="look-sum" data-v="0">$0.00</b></span><span id="look-left"></span></div>
      <div class="meter" aria-hidden="true"><i id="look-meter" style="width:0%"></i></div>
    </div>
    <div class="items" id="look-items"></div>
    <div class="board-actions">
      <button class="btn btn-ghost" type="button" id="share-look">${L('分享这套搭配', 'Share this look')}</button>
      <a class="btn btn-ink" href="#drop" id="go-drop">${L('去开惊喜盒', 'Open a surprise box')}</a>
    </div>`;
  }
  // 标题与说明：内容变了才淡出再淡入
  const title = lookName(l), sub = L(`${GENDER_ZH[l.g]}模特，${l.scene}场景、${l.style}风格，共 ${items.length} 件。点“详情”还能单独看每一件的 3D 款。`,
    `${MODEL_OF[l.g]}, ${sceneName(l.scene).toLowerCase()} occasion, ${styleName(l.style).toLowerCase()} style, ${items.length} items. Tap “Details” to see each item in 3D.`);
  const head = $('.look-head', board), tEl = $('#look-title'), sEl = $('#look-sub');
  const setHead = () => { tEl.textContent = title; sEl.textContent = sub; head.classList.remove('fading'); };
  if (tEl.textContent !== title || sEl.textContent !== sub) {
    if (tEl.textContent && !reduceMotion) { head.classList.add('fading'); clearTimeout(head._t); head._t = setTimeout(setHead, 180); } else setHead();
  }
  // 圆环、价格、进度条：平滑过渡到新值
  requestAnimationFrame(() => $('#look-ring').style.setProperty('--p', pct));
  tweenNum($('#look-pct'), pct, v => Math.round(v) + '%');
  tweenNum($('#look-sum'), sum, v => money(v));
  const left = $('#look-left'); left.classList.toggle('over', over);
  left.textContent = over ? L(`超出预算 ${money(sum - S.budget)}`, `${money(sum - S.budget)} over budget`) : L(`预算 $${S.budget}，还剩 ${money(S.budget - sum)}`, `Budget $${S.budget}, ${money(S.budget - sum)} left`);
  $('#look-meter').classList.toggle('over', over);
  requestAnimationFrame(() => { $('#look-meter').style.width = used + '%'; });
  // 单品：逐件比对，只替换变了的那几件，换上来的从模糊中浮现
  const box = $('#look-items'), cur = $$('.item', box);
  if (cur.length !== items.length) box.innerHTML = items.map((x, i) => itemCard(x, i)).join('');
  else items.forEach((x, i) => {
    if (cur[i].dataset.id === x.item_id) return;
    const t = document.createElement('div'); t.innerHTML = itemCard(x, i); const n = t.firstElementChild;
    n.classList.add('swapping'); cur[i].replaceWith(n);
  });
  paintBudgetMarks(l);
  renderFigure(animate);
  updateDock();
}
function itemCard(x, i) {
  const orig = Number(x.orig_price_usd);
  return `<article class="item" style="--i:${i}" data-idx="${i}" data-id="${esc(x.item_id)}">
    ${art(x)}<span class="item-role">${ROLE_ZH[x.role]}</span>
    <div class="item-body"><strong>${esc(itemName(x))}</strong><span class="price">${money(x.price)}${orig > x.price ? `<s>$${orig.toFixed(2)}</s>` : ''}</span>
      <span class="fine">${esc(colorName(x.color))}${L('，评分 ', ', rated ')}${esc(x.rating)}</span>
      <div class="item-actions"><button class="chip" type="button" data-detail="${x.item_id}">${L('详情', 'Details')}</button></div>
    </div></article>`;
}

/* ---------- 3D 模特舞台 ---------- */
let shown3D = null;
function renderFigure(bounce) {
  const l = lookById(S.lookId), items = S.outfit || [], f = $('#figure');
  $('#stage-price').innerHTML = items.length ? `<b>${money(total(items))}</b><span>${L(`${items.length} 件`, `${items.length} items`)}</span>` : '';
  if (!l) { f.innerHTML = ''; shown3D = null; return; }
  if (window.Stage3D && Stage3D.supported) { show3D(l); return; }
  // 没有 WebGL（或 3D 模块加载不了）：显示同一套模特的正面预览图
  if (window.Stage3D) Stage3D.hide();
  shown3D = null;
  $('#stage').dataset.mode = 'img';
  f.innerHTML = `<div class="stage-still">${lookImg(l)}</div>`;
  $('#stage-cap').textContent = window.Stage3D
    ? L(`「${l.name}」正面预览图。当前浏览器不支持 WebGL，不能拖动转身。`, `Front view of “${lookName(l)}”. This browser doesn’t support WebGL, so the model can’t be turned.`)
    : L(`「${l.name}」正面预览图。3D 模块没有加载成功，这里先显示预览图。`, `Front view of “${lookName(l)}”. The 3D viewer didn’t load, so this is a preview image.`);
  if (bounce) replay(f, 'pop');
}
function show3D(l) {
  const f = $('#figure'), ld = $('#stage-load');
  $('#stage').dataset.mode = '3d';
  if (shown3D === l.id && f.querySelector('canvas')) return;
  if (!f.querySelector('canvas')) f.innerHTML = '';
  shown3D = l.id;
  const label = L(`${GENDER_ZH[l.g]}模特穿着「${l.name}」`, `${MODEL_OF[l.g]} wearing “${lookName(l)}”`);
  ld.hidden = false; ld.textContent = L('正在换上这一套…', 'Putting on this look…');
  Stage3D.showLook(f, l.id, { label, onProgress: p => { if (shown3D === l.id) ld.textContent = L(`正在换上这一套 ${Math.round(p * 100)}%`, `Putting on this look ${Math.round(p * 100)}%`); } }).then(() => {
    if (shown3D !== l.id) return;
    ld.hidden = true;
    $('#stage-cap').textContent = L(`${label}。左右拖动转身，看看背面和侧面。`, `${label}. Drag left or right to see the back and sides.`);
  }).catch(() => {
    if (shown3D !== l.id) return;
    ld.hidden = true; shown3D = null; Stage3D.hide();
    $('#stage').dataset.mode = 'img';
    f.innerHTML = `<div class="stage-still">${lookImg(l)}</div>`;
    $('#stage-cap').textContent = L('3D 模特没有加载成功（可能是网络中断），先显示正面预览图。再选一次这一套可以重试。', 'The 3D model didn’t load (the network may have dropped), so this is the front view. Pick the look again to retry.');
  });
}
window.addEventListener('stage3d-ready', () => { if (S.lookId) renderFigure(false); });
// 3D 模块（ES module）在老浏览器里可能不执行：4 秒后仍没有就显示预览图
setTimeout(() => { if (!window.Stage3D && S.lookId) renderFigure(false); }, 4000);

/* ---------- 换一套：按条件排好序的整套穿搭 ---------- */
function renderLooks() {
  const n = g => LOOKS.filter(l => l.g === g).length;
  $('#wtabs').innerHTML = ['female', 'male'].map(g => `<button type="button" role="tab" aria-selected="${g === S.gender}" data-g="${g}">${GENDER_ZH[g]}<small>${L(`${n(g)} 套`, `${n(g)} looks`)}</small></button>`).join('');
  const list = rankedLooks(), best = list[0] && list[0].id;
  $('#wlist').innerHTML = list.map(l => {
    const p = lookPrice(l), over = p > S.budget, on = l.id === S.lookId;
    const flag = over ? `<i class="lflag over">${L('超预算', 'Over')}</i>` : l.id === best && lookFit(l) ? `<i class="lflag">${L('最合适', 'Best')}</i>` : lookFit(l) >= 4 ? `<i class="lflag soft">${L('合适', 'Good')}</i>` : '';
    const aria = L(`${on ? '台上这套：' : '换上'}「${l.name}」，${l.scene}、${l.style}，${money(p)}${over ? '，超出预算' : ''}`,
      `${on ? 'On stage: ' : 'Wear '}“${lookName(l)}”, ${sceneName(l.scene)}, ${styleName(l.style)}, ${money(p)}${over ? ', over budget' : ''}`);
    return `<button type="button" class="wcard lcard" role="listitem" data-look="${l.id}" aria-pressed="${on}" aria-label="${esc(aria)}">
      <span class="lthumb">${lookImg(l, '')}</span>${flag}<i class="worn">${L('台上', 'Wearing')}</i>
      <span class="wname">${esc(lookName(l))}</span><span class="ltags">${sceneName(l.scene)}${L('，', ', ')}${styleName(l.style)}</span><b>${money(p)}</b></button>`;
  }).join('');
}
function bindStudio() {
  BOARD_EMPTY = $('#board').innerHTML;
  const setGender = g => { if (g === S.gender) return; S.gender = g; store.set(GENDER_KEY, g); pickBest(true); };
  $('#wtabs').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) setGender(b.dataset.g); });
  $('#wtabs').addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault(); setGender(S.gender === 'male' ? 'female' : 'male'); $(`#wtabs [data-g="${S.gender}"]`)?.focus();
  });
  $('#wlist').addEventListener('click', e => {
    const b = e.target.closest('[data-look]'); if (!b || b.dataset.look === S.lookId) return;
    S.lookId = b.dataset.look; applyLook(true); $(`#wlist [data-look="${S.lookId}"]`)?.focus();
  });
  $('#spin').onclick = () => { if (reduceMotion) return toast(L('系统开启了“减少动态效果”，已跳过旋转动画。', 'Reduce motion is on in your system, so the spin animation was skipped.')); if ($('#figure canvas')) Stage3D.spin(); else replay($('#figure'), 'spin'); };
  $('#next-look').onclick = () => {
    const r = rankedLooks(), i = r.findIndex(l => l.id === S.lookId);
    S.lookId = r[(i + 1) % r.length].id; applyLook(true);
  };
}

function showDetail(id) {
  const x = S.catalog.find(v => v.item_id === id); if (!x) return;
  const orig = Number(x.orig_price_usd);
  const has3d = !!(window.Stage3D && Stage3D.hasProduct && Stage3D.hasProduct(id));
  $('#detail-body').innerHTML = `<div class="sheet-inner"><div class="detail-media" id="detail-media">${art(x, 'art detail-art')}</div>
    ${has3d ? `<div class="detail-views" role="tablist" aria-label="${L('看款方式', 'View')}"><button type="button" role="tab" data-dview="img" aria-selected="true">${L('商品图', 'Photo')}</button><button type="button" role="tab" data-dview="3d" aria-selected="false">${L('3D 看款', '3D view')}</button></div>` : ''}
    <h2>${esc(itemName(x))}</h2>${LANG === 'en' ? '' : `<p>${esc(x.name_en)}</p>`}
    <dl class="kv"><dt>${L('价格', 'Price')}</dt><dd><b>${money(x.price)}</b>${orig > x.price ? L(`，原价 $${orig.toFixed(2)}`, `, was $${orig.toFixed(2)}`) : ''}${L('（USD，模拟）', ' (USD, demo)')}</dd>
      <dt>${L('颜色', 'Colour')}</dt><dd>${esc(colorName(x.color))}</dd><dt>${L('类型', 'Type')}</dt><dd>${ROLE_ZH[x.role]}</dd>
      <dt>${L('标签', 'Tags')}</dt><dd>${esc(x.tags.split('|').map(t => L(t, TAG_EN[t] || t)).join(LIST_SEP))}</dd><dt>${L('评分', 'Rating')}</dt><dd>${esc(x.rating)}</dd></dl>
    <p class="fine">${L('虚构商品，没有实物图、尺码和购买链接。图形只示意颜色和品类。', 'Fictional product with no real photos, sizes or shop link. The image only shows colour and category.')}${has3d ? L('单品 3D 模型由商品图生成（Meshy），只用于看款。', ' The 3D model is generated from the product image (Meshy) and is for viewing only.') : ''}</p></div>`;
  if (has3d) $$('#detail-body [data-dview]').forEach(b => b.onclick = () => detailView(x, b.dataset.dview));
  $('#detail').showModal();
}
function detailView(x, mode) {
  $$('#detail-body [data-dview]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.dview === mode)));
  const m = $('#detail-media');
  if (mode !== '3d') { Stage3D.hideProduct(); m.classList.remove('is-3d'); m.innerHTML = art(x, 'art detail-art'); return; }
  m.classList.add('is-3d');
  m.innerHTML = `<div class="detail-3d"><div class="stage-load" id="detail-load">${L('正在载入 3D 模型…', 'Loading 3D model…')}</div><p class="detail-3d-tip">${L('左右拖动转动', 'Drag to turn')}</p></div>`;
  const box = m.querySelector('.detail-3d');
  Stage3D.showProduct(box, x.item_id, { onProgress: p => { const l = $('#detail-load'); if (l) l.textContent = L(`正在载入 3D 模型… ${Math.round(p * 100)}%`, `Loading 3D model… ${Math.round(p * 100)}%`); } })
    .then(v => { const l = $('#detail-load'); if (l) l.remove(); v.canvas.setAttribute('aria-label', L(`可拖动旋转的 3D 模型：${x.name_zh}。按左右方向键也可以转动。`, `3D model of ${itemName(x)} you can drag to turn. Left and right arrow keys also turn it.`)); })
    .catch(() => { toast(L('3D 模型没载入，先看商品图', 'The 3D model didn’t load, showing the photo instead')); detailView(x, 'img'); });
}

/* ---------- 活动公示与个人状态 ---------- */
async function loadActivity() {
  try {
    const r = await fetch('/api/public/activity', { cache: 'no-store' });
    if (!r.ok) throw Error(r.status);
    S.activity = await r.json();
    renderActivity();
  } catch (e) {
    $('#status-text').textContent = L('活动信息暂时读不到，请确认服务已启动后刷新。', 'Can’t load the event right now. Check the server is running, then refresh.');
  }
}
async function loadMe() {
  try {
    const r = await fetch('/api/me?user_id=' + encodeURIComponent(user), { cache: 'no-store' });
    if (!r.ok) throw Error(r.status);
    S.me = await r.json();
    renderMe();
  } catch (e) { /* 读不到时保留上一次的显示 */ }
}
const fmtTime = s => s.slice(0, 16).replace('T', ' ');
function shortName(t) {
  const rw = t.reward || {};
  if (rw.type === 'coupon') return L(`${rw.value} ${rw.currency || ''} 优惠券`, `${rw.currency || ''} ${rw.value} coupon`.trim());
  if (rw.type === 'points') return L(`${rw.value} 积分`, `${rw.value} points`);
  if (rw.type === 'free_shipping') return L('免邮一次', 'Free shipping');
  if (rw.type === 'product') return L(`${rw.value} ${rw.currency || ''} 优惠购`, `Deal at ${rw.currency || ''} ${rw.value}`);
  if (rw.type === 'gift') return L('小礼品', 'Small gift');
  return t.label;
}
function rewardInfo(t) {
  const rw = t.reward || {}, cur = rw.currency || '';
  switch (rw.type) {
    case 'coupon': return LANG === 'en'
      ? { big: rw.value, unit: cur, kind: 'Coupon', cond: rw.min_spend ? `On orders over ${rw.min_spend} ${cur}` : 'No minimum spend', use: `Pick this coupon at checkout to take ${rw.value} ${cur} off${rw.min_spend ? ` (orders over ${rw.min_spend} ${cur})` : ''}.` }
      : { big: rw.value, unit: cur, kind: '优惠券', cond: rw.min_spend ? `满 ${rw.min_spend} ${cur} 可用` : '无门槛', use: `下单结算时选择这张券，直接抵扣 ${rw.value} ${cur}${rw.min_spend ? `（订单满 ${rw.min_spend} ${cur}）` : ''}。` };
    case 'free_shipping': return LANG === 'en'
      ? { big: 'Free', unit: '', kind: 'Free shipping', cond: 'Covers one delivery', use: 'Shipping is taken off your next order automatically.' }
      : { big: '免邮', unit: '', kind: '免邮券', cond: '抵一次运费', use: '下一笔订单结算时自动免去运费。' };
    case 'points': return LANG === 'en'
      ? { big: rw.value, unit: 'pts', kind: 'Points', cond: 'Added to your account', use: `${rw.value} points go into your account and can be used at checkout.` }
      : { big: rw.value, unit: '积分', kind: '平台积分', cond: '直接计入账户', use: `${rw.value} 积分会计入你的账户，结算时可以抵扣。` };
    case 'product': return LANG === 'en'
      ? { big: rw.value, unit: cur, kind: 'Special-price item', cond: `Final price ${rw.value} ${cur}`, use: `Buy the featured item for ${rw.value} ${cur} on the event page.` }
      : { big: rw.value, unit: cur, kind: '指定商品优惠购', cond: `到手价 ${rw.value} ${cur}`, use: `在活动商品页以 ${rw.value} ${cur} 购买指定商品。` };
    case 'gift': return LANG === 'en'
      ? { big: 'Gift', unit: '', kind: 'Small gift', cond: 'Ships with your next order', use: 'The gift ships together with your next order.' }
      : { big: '礼品', unit: '', kind: '小礼品', cond: '随下一单寄出', use: '礼品会随你的下一笔订单一起寄出。' };
    default: return { big: '', unit: '', kind: t.label, cond: '', use: '' };
  }
}
/* 奖品全称：中文用服务端给的 label，英文按奖励类型自己拼 */
function tierLabel(t) { if (LANG !== 'en') return t.label; const c = rewardInfo(t).cond; return shortName(t) + (c ? ` (${c})` : ''); }
function renderActivity() {
  const a = S.activity; if (!a) return;
  const chip = $('#status-chip'); chip.dataset.state = a.state;
  const stateZh = L({ open: '活动进行中', upcoming: '活动还没开始', ended: '活动已结束' }, { open: 'Live now', upcoming: 'Not started yet', ended: 'Event ended' })[a.state] || '';
  $('#status-text').textContent = LANG === 'en'
    ? `${stateZh}, ${a.state === 'upcoming' ? 'starts ' + fmtTime(a.start) : (a.state === 'ended' ? 'ended ' : 'ends ') + fmtTime(a.end)}${a.timezone ? ` (${a.timezone})` : ''}`
    : `${stateZh}，${a.state === 'upcoming' ? fmtTime(a.start) + ' 开始' : fmtTime(a.end) + ' 结束'}${a.timezone ? `（${a.timezone}）` : ''}`;
  // 首屏：最高一档
  const top = a.tiers[0];
  if (top) { const ri = rewardInfo(top); $('#hero-top-prize').textContent = shortName(top).replace(' 优惠券', ' 券'); $('#hero-top-left').textContent = top.remaining > 0 ? L(`还剩 ${top.remaining} 份`, `${top.remaining} left`) : L('已抢光', 'Sold out'); }
  $('#intro-draw').textContent = L(`每人 ${a.per_user_draws} 次机会，各档概率和剩余名额全部公示；没开中也会得到一张穿搭卡。`,
    `Everyone gets ${a.per_user_draws} ${a.per_user_draws === 1 ? 'try' : 'tries'}. Odds and remaining prizes are all public, and if you don’t win you still get an outfit card.`);
  // 奖品衣杆
  const rail = $('#rail'), olds = $$('.prize', rail);
  const same = olds.length === a.tiers.length && olds.every((el, i) => el.dataset.prize === a.tiers[i].prize_id && el.dataset.label === a.tiers[i].label && el.dataset.p === String(a.tiers[i].probability));
  if (same) {
    a.tiers.forEach((t, i) => {
      const el = olds[i], left = t.remaining, out = left <= 0;
      el.classList.toggle('out', out);
      $('.meter i', el).style.width = (t.stock_total ? left / t.stock_total * 100 : 0) + '%';
      $('.prize-left', el).textContent = out ? L(`${t.stock_total} 份已全部发完`, `All ${t.stock_total} given out`) : L(`还剩 ${left} / ${t.stock_total} 份`, `${left} / ${t.stock_total} left`);
      const st = $('.stamp', el); if (out && !st) el.insertAdjacentHTML('beforeend', `<span class="stamp">${L('已抢光', 'Sold out')}</span>`); if (!out && st) st.remove();
    });
  } else rail.innerHTML = a.tiers.map((t, i) => {
    const ri = rewardInfo(t), left = t.remaining, out = left <= 0, pct = t.stock_total ? left / t.stock_total * 100 : 0;
    return `<article class="prize ${out ? 'out' : ''}" role="listitem" data-prize="${esc(t.prize_id)}" data-label="${esc(t.label)}" data-p="${t.probability}">
      <span class="hole" aria-hidden="true"></span>
      <p class="prize-rank">${i === 0 ? L('最高一档', 'Top tier') : L(`第 ${i + 1} 档`, `Tier ${i + 1}`)}</p>
      <p class="prize-name">${esc(shortName(t))}</p><p class="prize-cond">${esc(ri.cond)}</p>
      <div class="prize-odds"><span>${L('每次概率', 'Odds per try')}</span><b>${+(t.probability * 100).toFixed(4)}%</b></div>
      <div class="meter" aria-hidden="true"><i style="width:${pct}%"></i></div>
      <p class="prize-left">${out ? L(`${t.stock_total} 份已全部发完`, `All ${t.stock_total} given out`) : L(`还剩 ${left} / ${t.stock_total} 份`, `${left} / ${t.stock_total} left`)}</p>
      ${out ? `<span class="stamp">${L('已抢光', 'Sold out')}</span>` : ''}</article>`;
  }).join('');
  if (!same && olds.length) replay(rail, 'refresh');
  const allOut = a.tiers.every(t => t.remaining <= 0);
  $('#rail-note').textContent = L(`未中奖概率 ${+(a.no_prize_probability * 100).toFixed(4)}%。` + (allOut ? '奖品已全部抢光，现在开盒只会得到穿搭卡。' : '概率和名额实时更新，抢光的档位会盖章。'),
    `Chance of no prize: ${+(a.no_prize_probability * 100).toFixed(4)}%. ` + (allOut ? 'All prizes are gone, so opening a box now only gives an outfit card.' : 'Odds and stock update live; sold-out tiers get stamped.'));
  // 规则卡片
  $('#r-time').textContent = L(`${fmtTime(a.start)} 至 ${fmtTime(a.end)}${a.timezone ? `，${a.timezone} 时间` : ''}`, `${fmtTime(a.start)} to ${fmtTime(a.end)}${a.timezone ? `, ${a.timezone} time` : ''}`);
  $('#r-draws').textContent = L(`${a.reset_period === 'daily' ? '每天' : '整场'} ${a.per_user_draws} 次`, `${a.per_user_draws} ${a.per_user_draws === 1 ? 'try' : 'tries'} ${a.reset_period === 'daily' ? 'per day' : 'for the whole event'}`);
  $('#r-limit').textContent = a.per_user_wins === null ? L('每人中奖次数不限。', 'No limit on wins per person.')
    : L(`每人整场最多中奖 ${a.per_user_wins} 次，达到后再参与不会中奖，但仍会用掉次数。`, `Up to ${a.per_user_wins} ${a.per_user_wins === 1 ? 'win' : 'wins'} per person for the whole event. After that, tries still count but can’t win.`);
  $('#r-odds tbody').innerHTML = a.tiers.map(t => `<tr class="${t.remaining <= 0 ? 'out' : ''}"><td>${esc(tierLabel(t))}</td><td>${+(t.probability * 100).toFixed(4)}%</td><td>${t.remaining > 0 ? `${t.remaining} / ${t.stock_total}` : `<span class="tag-out">${L('已抢光', 'Sold out')}</span>`}</td></tr>`).join('')
    + `<tr><td>${L('未中奖', 'No prize')}</td><td>${+(a.no_prize_probability * 100).toFixed(4)}%</td><td>—</td></tr>`;
  tickCountdown();
  renderMe();
  applyPhaseGuards();
}
function tickCountdown() {
  const a = S.activity; if (!a) return;
  const now = Date.now(), start = Date.parse(a.start), end = Date.parse(a.end);
  const span = ms => { const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
    return LANG === 'en' ? (d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${Math.max(m, 1)} min`) : (d ? `${d} 天 ${h} 小时` : h ? `${h} 小时 ${m} 分` : `${Math.max(m, 1)} 分钟`); };
  const st = now < start ? 'upcoming' : now > end ? 'ended' : 'open';
  $('#r-countdown').textContent = st === 'upcoming' ? L(`${span(start - now)}后开始`, `Starts in ${span(start - now)}`) : st === 'open' ? L(`还有 ${span(end - now)}`, `${span(end - now)} to go`) : L('已结束', 'Ended');
  if (st !== a.state) { a.state = st; renderActivity(); }
}
function renderMe() {
  const a = S.activity, me = S.me;
  const max = a ? a.per_user_draws : null;
  const left = me ? me.remaining_chances : null;
  $('#chances-num').textContent = left === null || max === null ? '–' : `${left}/${max}`;
  $('#chances-pips').innerHTML = max && max <= 8 && left !== null ? Array.from({ length: max }, (_, i) => `<i class="pip ${i < left ? '' : 'used'}"></i>`).join('') : '';
  if (me && a) {
    const names = Object.fromEntries(a.tiers.map(t => [t.prize_id, tierLabel(t)]));
    $('#r-me').textContent = L(`已用 ${me.used} 次，还剩 ${me.remaining_chances} 次；中奖 ${me.wins} 次。`, `Used ${me.used}, ${me.remaining_chances} left, ${me.wins} ${me.wins === 1 ? 'win' : 'wins'}.`);
    $('#r-prizes').innerHTML = me.prizes.length ? me.prizes.map(p => `<li>${esc(names[p] || p)}${L('（虚构演示奖励）', ' (fictional demo prize)')}</li>`).join('') : `<li>${L('还没有中奖记录', 'No wins yet')}</li>`;
  }
  updateDock();
  applyPhaseGuards();
}
function bumpChances() { const c = $('#chances'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }

/* ---------- 惊喜盒开奖 ---------- */
function setPhase(p, opts = {}) {
  S.phase = p;
  const stage = $('#box-stage'), btn = $('#draw-btn'), skip = $('#skip-anim'), st = $('#drop-status');
  stage.dataset.state = p;
  btn.classList.toggle('loading', p === 'pending');
  btn.disabled = ['pending', 'opening', 'nochance', 'closed'].includes(p);
  skip.hidden = p !== 'opening';
  $$('.gbox').forEach(b => { b.disabled = !['ready', 'revealed'].includes(p); });
  st.classList.toggle('err', p === 'error'); st.dataset.state = p;
  const left = S.me ? S.me.remaining_chances : null;
  switch (p) {
    case 'ready':
      btn.textContent = S.result ? L(`再开一盒${left !== null ? `（剩 ${left} 次）` : ''}`, `Open another${left !== null ? ` (${left} left)` : ''}`) : L('开这一盒', 'Open this box');
      st.textContent = opts.msg || ''; break;
    case 'pending':
      btn.textContent = L('正在开盒', 'Opening…'); st.textContent = L('已发出开盒请求，结果返回前按钮不可再点。', 'Request sent. The button stays locked until the result comes back.'); break;
    case 'opening':
      btn.textContent = L('正在开盒', 'Opening…'); st.textContent = L(`结果已经确定，正在拆盒。本次之后还剩 ${S.result.remaining} 次。`, `The result is in, unwrapping now. ${S.result.remaining} ${S.result.remaining === 1 ? 'try' : 'tries'} left after this.`); break;
    case 'revealed':
      btn.disabled = !(S.result && S.result.remaining > 0) || (S.activity && S.activity.state !== 'open');
      btn.textContent = S.result && S.result.remaining > 0 ? L(`再开一盒（剩 ${S.result.remaining} 次）`, `Open another (${S.result.remaining} left)`) : L('次数已用完', 'No tries left');
      st.textContent = S.result && S.result.remaining > 0 ? L('想再试一次，可以直接再开一盒，也可以先给模特换一套。', 'Want another go? Open another box, or change the model’s look first.') : nochanceText(); break;
    case 'error':
      btn.textContent = L('用同一编号重新查询', 'Check again with the same ID');
      st.innerHTML = L(`结果还没确认：可能是网络断了或服务暂时出错。这次开盒的编号（${esc(String(S.requestId).slice(0, 8))}）已经保存在本机，重新查询会拿到同一个结果，不会多扣次数。`,
        `The result isn’t confirmed yet: the network may have dropped or the server hit an error. This draw’s ID (${esc(String(S.requestId).slice(0, 8))}) is saved on this device. Checking again returns the same result and won’t use another try.`); break;
    case 'nochance':
      btn.textContent = L('次数已用完', 'No tries left'); st.textContent = nochanceText(); break;
    case 'closed': {
      const up = S.activity && S.activity.state === 'upcoming';
      btn.textContent = up ? L('活动还没开始', 'Not started yet') : L('活动已结束', 'Event ended');
      st.textContent = up ? L(`活动在 ${fmtTime(S.activity.start)} 开始，到时就能开盒。现在可以先给模特挑好一套。`, `The event starts ${fmtTime(S.activity.start)}. You can pick a look for the model now.`)
        : L('这场活动已经结束，不能再开盒了。你的衣橱和中奖记录都还在。', 'This event has ended, so boxes can’t be opened. Your closet and wins are still here.');
      break; }
  }
  updateDock();
}
const BOX_TONES = LANG === 'en' ? [['brown', 'dark brown'], ['caramel', 'caramel'], ['berry', 'berry']] : [['brown', '深咖色'], ['caramel', '焦糖色'], ['berry', '莓果色']];
function giftBoxInner() {
  return `<span class="gbox-in"><span class="gbox-shadow"></span><span class="gbox-beam"></span>
      <span class="gbox-body"><span class="gbox-rib-h"></span><span class="gbox-rib-v"></span></span><span class="gbox-mouth"></span><span class="gbox-lid-shadow"></span>
      <span class="gbox-lid"><span class="gbox-rib-v"></span></span><span class="gbox-bow"><i></i><i></i><span class="gbox-knot"></span></span><span class="gbox-tag">LookDrop</span></span>`;
}
function renderBoxes() {
  $('#boxes').innerHTML = BOX_TONES.map(([tone, zh], i) => `<button type="button" class="gbox gbox-${tone}" role="radio" aria-checked="${i === S.box}" data-box="${i}" aria-label="${L(`第 ${i + 1} 个盒子（${zh}）`, `Box ${i + 1} (${zh})`)}">
      ${giftBoxInner()}</button>`).join('');
  $$('.gbox').forEach(b => { b.disabled = !['ready', 'revealed'].includes(S.phase); });
}
function resetBoxes() {
  S.openTimers.forEach(clearTimeout); S.openTimers = [];
  const stage = $('#box-stage'); stage.classList.remove(...OPEN_STEPS, 'done'); delete stage.dataset.tier;
  $('#drop').classList.remove('is-opening'); stopMotes();
  $('#card-out').innerHTML = ''; renderBoxes();
  if (S.phase === 'revealed') { setPhase('ready'); applyPhaseGuards(); }
}
function nochanceText() {
  const daily = S.activity && S.activity.reset_period === 'daily';
  return daily ? L('今天的次数用完了，明天零点（活动时区）会恢复。搭配和衣橱照常可用。', 'You’ve used today’s tries. They reset at midnight in the event’s time zone. Styling and your closet still work.')
    : L('这场活动你的次数已经用完。搭配和衣橱照常可用，中奖记录在下面的“我的记录”里。', 'You’ve used all your tries for this event. Styling and your closet still work; your wins are under “My history” below.');
}
function applyPhaseGuards() {
  if (['pending', 'opening'].includes(S.phase)) return;
  const a = S.activity;
  if (store.get(PENDING_KEY) && S.phase !== 'error') { const p = store.json(PENDING_KEY, {}); S.requestId = p.id; setPhase('error'); $('#drop-status').innerHTML = L('上次开盒还没确认结果。点“用同一编号重新查询”，服务器会返回那一次的真实结果，不会多扣次数。', 'Your last box isn’t confirmed yet. Tap “Check again with the same ID” and the server returns that draw’s real result without using another try.'); return; }
  if (S.phase === 'error') return;
  if (a && a.state !== 'open') { if (S.phase !== 'closed') setPhase('closed'); return; }
  if (S.me && S.me.remaining_chances <= 0) { if (S.phase !== 'revealed' && S.phase !== 'nochance') setPhase('nochance'); return; }
  if (S.phase === 'closed' || S.phase === 'nochance') setPhase('ready');
}

async function startDraw() {
  if (S.phase === 'pending' || S.phase === 'opening') return;
  if (!S.outfit || !S.outfit.length) { toast(L('先挑一套穿搭，再来开盒。', 'Pick a look first, then open a box.')); $('#studio').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }); return; }
  if (S.phase === 'revealed') resetBoxes();
  let pending = store.json(PENDING_KEY, null);
  if (!pending) { pending = { id: uuid(), look: snapshotLook() }; store.set(PENDING_KEY, JSON.stringify(pending)); }
  S.requestId = pending.id;
  setPhase('pending');
  const t0 = Date.now();
  let res, data = {};
  try {
    res = await fetch('/api/draw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_id: user, request_id: pending.id }) });
    try { data = await res.json(); } catch (e) { data = {}; }
    if (S.demoDropNext) { S.demoDropNext = false; syncDemo(); throw Error('demo: 响应在传输中丢失'); }
    if (res.status >= 500) throw Error('server ' + res.status);
  } catch (e) {
    setPhase('error');
    loadMe();
    return;
  }
  // 留一点开奖的仪式感，但不超过 0.6 秒
  const wait = 600 - (Date.now() - t0); if (wait > 0 && !reduceMotion) await new Promise(r => setTimeout(r, wait));
  store.del(PENDING_KEY);
  if (res.status === 200) {
    const tier = S.activity && S.activity.tiers.find(t => t.prize_id === data.prize_id);
    S.result = { prize: data.prize_id || null, tier: tier || null, remaining: data.remaining_chances, look: pending.look };
    S.me = S.me ? { ...S.me, remaining_chances: data.remaining_chances } : S.me; renderMe(); bumpChances();
    setPhase('opening'); playOpening();
  } else if (res.status === 429) {
    S.me = S.me ? { ...S.me, remaining_chances: 0 } : S.me; setPhase('nochance'); renderMe();
    openSheet(sheetNoChance());
  } else if (res.status === 403) {
    await loadActivity(); setPhase('closed');
  } else {
    setPhase('ready', { msg: L('请求没有被受理：' + (data.message || data.error || res.status) + '。没有扣次数，可以再试一次。', 'The request wasn’t accepted (' + (data.error || res.status) + '). No try was used, so you can try again.') });
  }
  loadMe(); loadActivity();
}
function snapshotLook() { const l = lookById(S.lookId) || {}; return { lookId: l.id, name: l.name, scene: l.scene || S.scene, style: l.style || S.style, ids: S.outfit.map(x => x.item_id), total: total(S.outfit), pct: matchPct(S.outfit) }; }
/* 盲盒式的稀有度称呼：第 1 档“隐藏款”，三档以上时第 2 档“稀有款”，其余“常规款”（只是叫法，概率见公示） */
function rarity(t) {
  const tiers = S.activity ? S.activity.tiers : [], i = tiers.findIndex(x => x.prize_id === t.prize_id);
  return i === 0 ? ['hidden', L('隐藏款', 'Secret')] : (i === 1 && tiers.length >= 3) ? ['rare', L('稀有款', 'Rare')] : ['common', L('常规款', 'Regular')];
}
function resultCard() {
  const r = S.result;
  if (r.prize) {
    const t = r.tier || { label: r.prize, prize_id: r.prize }, ri = rewardInfo(t), [cls, rz] = rarity(t);
    return `<div class="pcard win r-${cls}"><span class="pcard-tag">${rz}</span><small class="pcard-verdict">${L('★ 开中了', '★ You won')}</small>
      <b class="pcard-name">${esc(shortName(t))}</b><span class="pcard-cond">${esc(ri.cond)}</span><span class="pcard-foot">${L('已记入“我的记录”', 'Saved to “My history”')}</span></div>`;
  }
  const l = lookById(r.look.lookId);
  return `<div class="pcard lose"><span class="pcard-tag">${L('穿搭卡', 'Outfit card')}</span>
    <div class="pcard-fig">${l ? lookImg(l, L(`穿搭卡：「${l.name}」`, `Outfit card: “${lookName(l)}”`)) : ''}</div>
    <small class="pcard-verdict">${L('○ 这次没有奖品', '○ No prize this time')}</small><b class="pcard-name">${L('穿搭卡收进衣橱', 'Card saved to your closet')}</b><span class="pcard-foot">${L('收藏用，不兑换', 'Just for keeps, not redeemable')}</span></div>`;
}
/* 开盒的五个步骤（类名依次加在 #box-stage 上），以及每一步开始的时间（毫秒） */
const OPEN_STEPS = ['opening', 'focus', 'untie', 'lid', 'glow', 'rise', 'flip'];
const OPEN_AT = { focus: 0, untie: 650, lid: 1150, glow: 1300, rise: 1750, flip: 2750, end: 3700 };
function tierKey() { const r = S.result; return r && r.prize ? rarity(r.tier || { prize_id: r.prize })[0] : 'none'; }
function placeStage(box) {
  const stage = $('#box-stage'), drop = $('#drop'), a = stage.getBoundingClientRect(), d = drop.getBoundingClientRect();
  if (!box) return;
  const b = box.getBoundingClientRect(), half = 115, cx = b.left - a.left + b.width / 2;
  stage.style.setProperty('--bx', Math.min(Math.max(cx, half + 4), a.width - half - 4) + 'px');
  drop.style.setProperty('--spx', (b.left - d.left + b.width / 2) + 'px');
  drop.style.setProperty('--spy', (b.top - d.top + b.height * .2) + 'px');
  const body = box.querySelector('.gbox-body');
  if (body) stage.style.setProperty('--mouth', Math.round(a.bottom - body.getBoundingClientRect().top - 2) + 'px');
}
function playOpening() {
  const stage = $('#box-stage'), box = $(`.gbox[data-box="${S.box}"]`) || $('.gbox');
  $('#card-out').innerHTML = `<div class="pflip"><div class="pflip-card"><div class="pback" aria-hidden="true"><span class="pback-mono">LD</span><span class="pback-word">LookDrop</span></div>${resultCard()}</div></div>`;
  stage.dataset.tier = tierKey();
  $$('.gbox').forEach(b => b.style.setProperty('--side', Math.sign(+b.dataset.box - S.box)));
  placeStage(box);
  if (reduceMotion) return finishOpening();
  stage.classList.add('opening', 'focus'); $('#drop').classList.add('is-opening');
  const at = (ms, fn) => S.openTimers.push(setTimeout(fn, ms));
  S.openTimers = [];
  at(OPEN_AT.untie, () => stage.classList.add('untie'));
  at(OPEN_AT.lid, () => stage.classList.add('lid'));
  at(OPEN_AT.glow, () => { stage.classList.add('glow'); motes(box); });
  at(OPEN_AT.rise, () => { placeStage(box); stage.classList.add('rise'); });
  at(OPEN_AT.flip, () => stage.classList.add('flip'));
  at(OPEN_AT.end, finishOpening);
}
function finishOpening() {
  if (S.phase !== 'opening') return;
  S.openTimers.forEach(clearTimeout); S.openTimers = [];
  const stage = $('#box-stage'), skipped = !stage.classList.contains('flip');
  placeStage($(`.gbox[data-box="${S.box}"]`));
  stage.classList.add(...OPEN_STEPS, 'done');
  $('#drop').classList.remove('is-opening');
  if (skipped) stopMotes();
  setPhase('revealed');
  saveToCloset();
  if (S.result.prize) { celebrate(tierKey()); const el = $(`.prize[data-prize="${CSS.escape(S.result.prize)}"]`); el && el.classList.add('hit'); }
  setTimeout(() => openSheet(S.result.prize ? sheetWin() : sheetLose()), reduceMotion ? 0 : (skipped ? 500 : 1100));
}
/* 盒口飘出的细光点：慢慢上升、左右漂，颜色跟着这次结果的档位走 */
let moteRAF = 0;
function stopMotes() { cancelAnimationFrame(moteRAF); moteRAF = 0; const c = $('#confetti'); c.getContext('2d').clearRect(0, 0, c.width, c.height); }
function dotSprite(col) {
  const s = document.createElement('canvas'); s.width = s.height = 32; const g = s.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, '#fffdf6'); gr.addColorStop(.25, col); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return s;
}
function motes(box) {
  if (reduceMotion || !box) return;
  stopMotes();
  const c = $('#confetti'), g = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  const t = tierKey(), glow = getComputedStyle($('#box-stage')).getPropertyValue('--glow').trim() || '#f7e2b8';
  const sprite = dotSprite(glow), rich = t === 'hidden' ? 1.7 : t === 'rare' ? 1.3 : t === 'none' ? .55 : 1;
  const ps = []; let f = 0;
  (function step() {
    const body = box.querySelector('.gbox-body'), r = (body || box).getBoundingClientRect();
    if (f < 150) for (let k = 0; k < 2 * rich; k++) if (Math.random() < .8) ps.push({ x: r.left + r.width * (.15 + Math.random() * .7), y: r.top + 2, vx: (Math.random() - .5) * .5, vy: -(Math.random() * 1.1 + .45), s: Math.random() * 7 + 4, ph: Math.random() * 6.28, l: 0, max: Math.random() * 90 + 80 });
    g.clearRect(0, 0, c.width, c.height);
    for (const p of ps) {
      p.l++; p.ph += .05; p.x += p.vx + Math.sin(p.ph) * .35; p.y += p.vy; p.vy *= .995;
      const life = p.l / p.max; g.globalAlpha = Math.max(0, life < .2 ? life / .2 : 1 - (life - .2) / .8) * .95;
      g.drawImage(sprite, p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    g.globalAlpha = 1;
    for (let i = ps.length - 1; i >= 0; i--) if (ps[i].l > ps[i].max) ps.splice(i, 1);
    if (++f < 330 && (ps.length || f < 150)) moteRAF = requestAnimationFrame(step); else stopMotes();
  })();
}

/* ---------- 结果弹层 ---------- */
function lookMini(ids) { return `<div class="look-mini">${ids.map(id => S.catalog.find(x => x.item_id === id)).filter(Boolean).map(x => art(x)).join('')}</div>`; }
function figMini(look) { const l = lookById(look.lookId); return l ? `<div class="fig-mini">${lookImg(l)}</div>` : ''; }
function againBtn() {
  const r = S.result, open = !S.activity || S.activity.state === 'open';
  return r && r.remaining > 0 && open ? `<button class="btn btn-tape" type="button" data-act="again">${L(`再开一盒（剩 ${r.remaining} 次）`, `Open another (${r.remaining} left)`)}</button>` : '';
}
function sheetWin() {
  const r = S.result, t = r.tier || { label: r.prize, reward: {} }, ri = rewardInfo(t);
  const val = typeof ri.big === 'number' ? `${ri.big}<small>${esc(ri.unit)}</small>` : esc(ri.big || L('奖', 'Prize'));
  const capped = S.activity && S.activity.per_user_wins !== null && S.me && S.me.wins >= S.activity.per_user_wins;
  return `<div class="sheet-inner"><span class="verdict win">${L('开中了', 'You won')} · ${esc(rarity(t)[1])}</span><h2 id="sheet-title">${esc(shortName(t))}</h2>
    <div class="coupon"><div class="coupon-val">${val}</div><div><div class="coupon-name">${esc(ri.kind)}</div><div class="coupon-cond">${esc(ri.cond)}</div></div></div>
    <ul class="howto"><li>${L('怎么用：', 'How to use: ')}${esc(ri.use)}</li><li>${L('已记在本页“我的记录”里，刷新后也能看到。', 'Saved under “My history” on this page, and still there after a refresh.')}</li><li>${L('这是虚构演示奖励，不能实际使用或兑换。', 'This is a fictional demo prize and can’t be used or redeemed.')}</li></ul>
    <p style="margin-top:12px">${L(`本次之后还剩 ${r.remaining} 次。`, `${r.remaining} ${r.remaining === 1 ? 'try' : 'tries'} left after this.`)}${capped ? L(`你已达到本场中奖上限（${S.activity.per_user_wins} 次），之后再参与不会中奖。`, ` You’ve reached this event’s win limit (${S.activity.per_user_wins}), so further tries can’t win.`) : ''}</p>
    <div class="btns">${againBtn()}<button class="btn btn-ghost" type="button" data-act="share">${L('分享这套搭配', 'Share this look')}</button></div></div>`;
}
function sheetLose() {
  const r = S.result, closet = store.json(CLOSET_KEY, []), scenes = new Set(closet.map(l => l.scene));
  const missing = SCENES.map(s => s.v).filter(v => !scenes.has(v));
  const lk = lookById(r.look.lookId), nameZh = r.look.name || r.look.scene + '，' + r.look.style, nameEn = lk ? lookName(lk) : `${sceneName(r.look.scene)}, ${styleName(r.look.style)}`;
  return `<div class="sheet-inner"><span class="verdict lose">${L('这次没开中', 'No prize this time')}</span><h2 id="sheet-title">${esc(L(`「${nameZh}」穿搭卡收进衣橱了`, `“${nameEn}” is now in your closet`))}</h2>
    <div class="sheet-look">${figMini(r.look)}${lookMini(r.look.ids)}</div>
    <p>${L(`这是你衣橱里的第 ${closet.length} 套。`, `That’s look number ${closet.length} in your closet. `)}${missing.length
      ? L(`再搭 ${missing.map(v => '「' + v + '」').join('')} 场景，就能点亮“全场景玩家”徽章。`, `Style ${missing.map(sceneName).join(', ')} too to unlock the “All-occasion” badge.`)
      : L('四个场景都集齐了，“全场景玩家”徽章已点亮。', 'All four occasions collected: the “All-occasion” badge is yours.')}</p>
    <div class="progress-scenes" aria-label="${L(`已收集 ${scenes.size} / 4 个场景`, `${scenes.size} of 4 occasions collected`)}">${SCENES.map(s => `<span class="${scenes.has(s.v) ? 'on' : ''}"></span>`).join('')}</div>
    <p style="margin-top:12px">${r.remaining > 0 ? L(`你还有 ${r.remaining} 次机会，中奖概率每次都一样。`, `You have ${r.remaining} ${r.remaining === 1 ? 'try' : 'tries'} left, with the same odds each time.`) : nochanceText()}</p>
    <div class="btns">${againBtn()}<button class="btn ${againBtn() ? 'btn-ghost' : 'btn-ink'}" type="button" data-act="restyle">${missing.length ? L(`换成「${missing[0]}」再搭一套`, `Style a ${sceneName(missing[0]).toLowerCase()} look`) : L('换个风格再搭一套', 'Try another style')}</button></div></div>`;
}
function sheetNoChance() {
  return `<div class="sheet-inner"><span class="verdict nochance">${L('次数用完了', 'Out of tries')}</span><h2 id="sheet-title">${L('这次不能再开了', 'No more boxes this time')}</h2><p>${nochanceText()}</p>
    <div class="btns"><a class="btn btn-ink" href="#closet" data-act="close">${L('看看我的衣橱', 'See my closet')}</a></div></div>`;
}
function openSheet(html) { const d = $('#sheet'); d.classList.remove('closing'); clearTimeout(d._t); $('#sheet-body').innerHTML = html; if (!d.open) d.showModal(); }
function closeDialog(d) {
  if (!d || !d.open || d.classList.contains('closing')) return;
  if (d.id === 'detail' && window.Stage3D && Stage3D.hideProduct) Stage3D.hideProduct();
  if (reduceMotion) { d.close(); return; }
  d.classList.add('closing');
  d._t = setTimeout(() => { d.classList.remove('closing'); d.close(); }, 250);
}
function bindSheets() {
  $('#sheet-close').onclick = () => closeDialog($('#sheet'));
  $$('[data-close]').forEach(b => b.onclick = () => closeDialog(b.closest('dialog')));
  $$('dialog').forEach(d => {
    d.addEventListener('click', e => { if (e.target === d) closeDialog(d); });
    d.addEventListener('cancel', e => { e.preventDefault(); closeDialog(d); });
  });
  $('#sheet').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act; closeDialog($('#sheet'));
    if (act === 'again') { resetBoxes(); startDraw(); }
    if (act === 'share') shareLook();
    if (act === 'restyle') {
      const scenes = new Set(store.json(CLOSET_KEY, []).map(l => l.scene)); const next = SCENES.map(s => s.v).find(v => !scenes.has(v));
      if (next) restyleTo(next); else { S.style = STYLES[(STYLES.findIndex(s => s.v === S.style) + 1) % STYLES.length].v; renderControls(true); pickBest(true); }
      resetBoxes(); $('#studio').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  });
}

/* ---------- 衣橱 ---------- */
function saveToCloset() {
  const r = S.result, list = store.json(CLOSET_KEY, []);
  list.unshift({ ...r.look, prize: r.prize, label: r.tier ? shortName(r.tier) : null, at: new Date().toISOString() });
  store.set(CLOSET_KEY, JSON.stringify(list.slice(0, 24)));
  renderCloset();
}
function renderCloset() {
  const list = store.json(CLOSET_KEY, []), scenes = new Set(list.map(l => l.scene));
  $('#badges').innerHTML = SCENES.map(s => `<span class="badge ${scenes.has(s.v) ? 'got' : ''}"><svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${s.icon}</svg>${sceneName(s.v)}</span>`).join('')
    + `<span class="badge ${scenes.size === 4 ? 'all' : ''}">${scenes.size === 4 ? L('全场景玩家', 'All-occasion') : L(`全场景玩家 ${scenes.size}/4`, `All-occasion ${scenes.size}/4`)}</span>`;
  const tierOf = id => S.activity && S.activity.tiers.find(t => t.prize_id === id);
  $('#closet-list').innerHTML = list.length ? list.map((l, i) => { const lk = lookById(l.lookId), tr = l.prize && tierOf(l.prize);
    const nm = lk ? lookName(lk) : l.name, prize = tr ? shortName(tr) : (l.label || l.prize);
    return `<article class="look-card"><h3>${esc(sceneName(l.scene))}${L('，', ', ')}${esc(styleName(l.style))}</h3>
      ${lk ? `<div class="look-fig">${lookImg(lk, L(`衣橱里的穿搭卡：「${lk.name}」`, `Outfit card in your closet: “${lookName(lk)}”`))}</div>` : `<div class="look-fig look-fig-items">${lookMini(l.ids)}</div>`}
      <p>${nm ? esc(L(`「${nm}」`, `“${nm}” `)) : ''}${L(`整套 $${Number(l.total).toFixed(2)}，匹配度 ${l.pct}%`, `$${Number(l.total).toFixed(2)}, ${l.pct}% match`)}</p><span class="res ${l.prize ? 'win' : ''}">${l.prize ? L('★ 开中 ', '★ Won ') + esc(prize) : L('○ 穿搭卡', '○ Outfit card')}</span></article>`; }).join('')
    : `<p class="closet-empty">${L('衣橱还是空的。给 3D 模特换上一套、开一个惊喜盒，这套穿搭卡就会出现在这里。', 'Your closet is empty. Dress the 3D model, open a surprise box, and the look shows up here as an outfit card.')}</p>`;
}

/* ---------- 分享 / 提示 / 彩纸 ---------- */
async function shareLook() {
  if (!S.outfit || !S.outfit.length) return;
  const l = lookById(S.lookId);
  const text = L(`我在 LookDrop 给 3D 模特换上了「${l ? l.name : S.scene + '，' + S.style}」，整套 ${money(total(S.outfit))}，风格匹配度 ${matchPct(S.outfit)}%。你也来搭一套？`,
    `I dressed a 3D model in “${l ? lookName(l) : sceneName(S.scene) + ', ' + styleName(S.style)}” on LookDrop: ${money(total(S.outfit))} for the look, ${matchPct(S.outfit)}% style match. Want to style one?`);
  try {
    if (navigator.share) { await navigator.share({ title: 'LookDrop', text, url: location.origin }); return; }
    await navigator.clipboard.writeText(text + ' ' + location.origin); toast(L('分享文案已复制，粘贴给朋友就行。', 'Share text copied. Paste it to a friend.'));
  } catch (e) { if (e && e.name !== 'AbortError') toast(L('没能复制，可以手动复制浏览器地址分享。', 'Couldn’t copy. You can share the page address instead.')); }
}
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600); }
function celebrate(tier) {
  if (reduceMotion) return;
  stopMotes();
  const c = $('#confetti'), g = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  const card = $('#card-out .pflip-card'), r = card ? card.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight * .4, width: 0, height: 0 };
  const cx = r.left + r.width / 2, cy = r.top - 6;
  /* 金箔：每片有明暗两色，翻转时在两色之间过渡，看起来像金属片在光下转 */
  const pal = { hidden: [['#f6dc95', '#b88a2e'], ['#fff3cf', '#c99d45'], ['#eccb7a', '#9c7124']], rare: [['#f5c9bd', '#b9766a'], ['#fbe3d8', '#c98d7c'], ['#f6dc95', '#b88a2e']] }[tier] || [['#f8e7c4', '#bf9b62'], ['#fff6e2', '#cfae7a'], ['#efd9b0', '#a88252']];
  const n = tier === 'hidden' ? 120 : tier === 'rare' ? 95 : 70;
  const ps = Array.from({ length: n }, () => { const a = -Math.PI / 2 + (Math.random() - .5) * 2.0, v = Math.random() * 6 + 3, p = pal[Math.random() * pal.length | 0];
    return { x: cx + (Math.random() - .5) * r.width * .8, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: Math.random() * 7 + 5, h: Math.random() * 4 + 3, rot: Math.random() * 6.28, vr: (Math.random() - .5) * .2, fl: Math.random() * 6.28, vf: Math.random() * .18 + .08, c: p }; });
  let f = 0; (function step() {
    g.clearRect(0, 0, c.width, c.height);
    for (const p of ps) {
      p.vy += .09; p.vx *= .985; p.vy *= .985; p.x += p.vx + Math.sin(p.fl) * .6; p.y += p.vy; p.rot += p.vr; p.fl += p.vf;
      const k = Math.cos(p.fl); g.globalAlpha = f > 150 ? Math.max(0, 1 - (f - 150) / 60) : 1;
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.max(.08, Math.abs(k)));
      g.fillStyle = k > 0 ? p.c[0] : p.c[1]; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
    }
    g.globalAlpha = 1; if (++f < 210) requestAnimationFrame(step); else g.clearRect(0, 0, c.width, c.height);
  })();
}

/* ---------- 移动端底部操作条 ---------- */
function updateDock() {
  const left = S.me ? S.me.remaining_chances : null;
  $('#dock-text').textContent = left === null ? L('剩余 – 次', '– tries left') : L(`剩余 ${left} 次`, `${left} ${left === 1 ? 'try' : 'tries'} left`);
  const b = $('#dock-btn');
  if (!S.outfit || !S.outfit.length) { b.textContent = L('去换装', 'Start styling'); b.href = '#studio'; }
  else { b.textContent = S.phase === 'opening' ? L('正在开盒', 'Opening…') : L('去开惊喜盒', 'Open a box'); b.href = '#drop'; }
}

/* ---------- 演示工具（地址加 ?demo=1 才出现，用于录制“出错”片段） ---------- */
function syncDemo() { const cb = $('#demo-drop'); if (cb) cb.checked = S.demoDropNext; }
function mountDemo() {
  if (!new URLSearchParams(location.search).has('demo')) return;
  const p = document.createElement('div'); p.className = 'demo-panel';
  p.innerHTML = L(`<b>演示工具</b>（只在 ?demo=1 时出现）
    <label><input type="checkbox" id="demo-drop"> 下一次开奖：服务器照常处理，但让浏览器收不到响应（模拟断网）</label>
    <label><button class="chip" type="button" id="demo-new">换一个新用户身份</button></label>`, `<b>Demo tools</b> (only with ?demo=1)
    <label><input type="checkbox" id="demo-drop"> Next draw: the server processes it but the browser never gets the response (simulated network drop)</label>
    <label><button class="chip" type="button" id="demo-new">Switch to a new user</button></label>`);
  document.body.appendChild(p);
  $('#demo-drop').onchange = e => { S.demoDropNext = e.target.checked; };
  $('#demo-new').onclick = () => { store.del(USER_KEY); store.del(PENDING_KEY); store.del(CLOSET_KEY); store.del('stylelab-user'); location.reload(); };
}

/* ---------- 首屏幕布：滚动进度驱动封面收起、玩法展开 ---------- */
function mountCurtain() {
  const cur = $('#curtain');
  // 玩法介绍：两张 3D 模特的正面预览图（一位女士、一位男士）
  $('#intro-fig-1').innerHTML = ['F2', 'M3'].map(id => lookImg(lookById(id))).join('');
  $('#intro-fig-2').innerHTML = ['F3', 'F4', 'F6'].map(id => lookImg(lookById(id))).join('');
  const still = reduceMotion || matchMedia('(max-width: 820px)').matches;
  document.documentElement.classList.toggle('curtain-still', still);
  if (still) return;
  let raf = 0;
  const ease = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const paint = () => {
    raf = 0;
    const r = cur.getBoundingClientRect(), span = cur.offsetHeight - innerHeight, p = Math.max(0, Math.min(1, -r.top / (span || 1)));
    cur.style.setProperty('--out', ease(.02, .42, p).toFixed(3));
    cur.style.setProperty('--in', ease(.22, .62, p).toFixed(3));
    cur.classList.toggle('opened', p > .35);
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(paint); }, { passive: true });
  addEventListener('resize', paint); paint();
  $('#pull').addEventListener('click', e => { e.preventDefault(); scrollTo({ top: cur.offsetTop + (cur.offsetHeight - innerHeight) * .66, behavior: 'smooth' }); });
}

/* ---------- 区块浮现 ---------- */
function mountReveal() {
  const els = $$('.reveal');
  if (reduceMotion || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
  const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
  els.forEach(e => io.observe(e));
}

/* ---------- 启动 ---------- */
async function boot() {
  mountReveal(); bindControls(); bindSheets(); bindStudio(); mountDemo();
  renderBoxes();
  $('#board').addEventListener('click', e => {
    const d = e.target.closest('[data-detail]'); if (d) return showDetail(d.dataset.detail);
    if (e.target.closest('#share-look')) return shareLook();
  });
  $('#draw-btn').onclick = () => startDraw();
  $('#skip-anim').onclick = finishOpening;
  $('#boxes').addEventListener('click', e => {
    const b = e.target.closest('[data-box]'); if (!b || b.disabled) return;
    if (S.phase === 'revealed') resetBoxes();
    S.box = +b.dataset.box; $$('.gbox').forEach(x => x.setAttribute('aria-checked', String(+x.dataset.box === S.box)));
  });
  renderCloset();
  loadActivity(); loadMe();
  setInterval(() => { tickCountdown(); }, 30000);
  setInterval(() => { if (document.visibilityState === 'visible' && S.phase !== 'pending') loadActivity(); }, 15000);
  try {
    const r = await fetch('catalog.json'); if (!r.ok) throw Error(r.status);
    S.catalog = await r.json();
  } catch (e) { $('#form-error').textContent = L('商品库读不到，请确认本地服务已启动后刷新页面。', 'Can’t load the product list. Check the local server is running, then refresh.'); return; }
  renderControls(); pickBest(true); renderCloset(); mountCurtain();
  setPhase('ready'); applyPhaseGuards();
}
boot();
