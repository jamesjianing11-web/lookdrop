
/* Shareable demo: the draw API is simulated in this browser with the same rules as draw_server.py
   (published odds, 3 tries, 1 win max, per-tier stock, same result for a retried request_id).
   Records are kept in this browser only. */
(function () {
  const ACT = {"activity_id": "mena_yearend_wheel_2026", "start": "2026-01-01T00:00:00+03:00", "end": "2027-12-31T23:59:59+03:00", "timezone": "Asia/Riyadh", "per_user_draws": 3, "per_user_wins": 1, "reset_period": "none", "gameplay": "wheel", "region": "MENA", "no_prize_probability": 0.44, "tiers": [{"prize_id": "T1_COUPON_50", "label": "50 USD 优惠券（满 99 USD 可用）", "reward": {"type": "coupon", "value": 50, "currency": "USD", "min_spend": 99}, "probability": 0.01, "stock_total": 20}, {"prize_id": "T2_COUPON_15", "label": "15 USD 优惠券（满 49 USD 可用）", "reward": {"type": "coupon", "value": 15, "currency": "USD", "min_spend": 49}, "probability": 0.05, "stock_total": 150}, {"prize_id": "T3_FREESHIP", "label": "免邮一次", "reward": {"type": "free_shipping", "value": 1}, "probability": 0.2, "stock_total": 800}, {"prize_id": "T4_POINTS_100", "label": "100 积分", "reward": {"type": "points", "value": 100}, "probability": 0.3, "stock_total": 3000}]};
  const KEY = 'lookdrop-share-state-v1';
  const blank = () => ({ issued: {}, users: {}, req: {} });
  let mem = null;
  const load = () => { if (mem) return mem; try { mem = JSON.parse(localStorage.getItem(KEY)) || blank(); } catch (e) { mem = blank(); } return mem; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* storage unavailable: keep in memory */ } };
  const state = () => { const t = Date.now(); return t < Date.parse(ACT.start) ? 'upcoming' : t > Date.parse(ACT.end) ? 'ended' : 'open'; };
  const rand = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; };
  const user = (s, id) => s.users[id] || (s.users[id] = { used: 0, wins: 0, prizes: [] });
  const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
  function publicActivity() {
    const s = load();
    return { ...ACT, state: state(), server_time: new Date().toISOString(),
      tiers: ACT.tiers.map(t => { const n = s.issued[t.prize_id] || 0; return { ...t, issued: n, remaining: Math.max(0, t.stock_total - n) }; }) };
  }
  function me(id) {
    const u = user(load(), id);
    return { user_id: id, used: u.used, remaining_chances: Math.max(0, ACT.per_user_draws - u.used), wins: u.wins, prizes: u.prizes.slice() };
  }
  function draw(id, rid) {
    const s = load(), key = id + '|' + rid;
    if (rid && s.req[key]) return s.req[key];
    if (state() !== 'open') return [403, { error: 'activity_not_open' }];
    const u = user(s, id);
    if (u.used >= ACT.per_user_draws) return [429, { error: 'no_chances_left', remaining_chances: 0 }];
    let r = rand(), acc = 0, tier = null;
    for (const t of ACT.tiers) { acc += t.probability; if (r < acc) { tier = t; break; } }
    if (tier && ACT.per_user_wins != null && u.wins >= ACT.per_user_wins) tier = null;
    else if (tier && (s.issued[tier.prize_id] || 0) >= tier.stock_total) tier = null;
    u.used += 1;
    if (tier) { u.wins += 1; u.prizes.push(tier.prize_id); s.issued[tier.prize_id] = (s.issued[tier.prize_id] || 0) + 1; }
    const res = [200, { prize_id: tier ? tier.prize_id : null, remaining_chances: ACT.per_user_draws - u.used }];
    if (rid) s.req[key] = res;
    save();
    return res;
  }
  const realFetch = window.fetch.bind(window);
  window.fetch = async function (input, init = {}) {
    const raw = typeof input === 'string' ? input : input.url;
    const url = new URL(raw, location.href), p = url.pathname.replace(/^.*\/api\//, '/api/');
    if (!/^\/api\//.test(p)) return realFetch(input, init);
    await new Promise(r => setTimeout(r, 150));
    if (p === '/api/public/activity') return json(200, publicActivity());
    if (p === '/api/me') return json(200, me(url.searchParams.get('user_id') || ''));
    if (p === '/api/draw' && (init.method || 'GET').toUpperCase() === 'POST') {
      let body = {}; try { body = JSON.parse(init.body || '{}'); } catch (e) { return json(400, { error: 'bad_json' }); }
      if (typeof body.user_id !== 'string' || !body.user_id) return json(400, { error: 'user_id_required' });
      const rid = typeof body.request_id === 'string' && body.request_id.length <= 128 ? body.request_id : null;
      const [st, obj] = draw(body.user_id, rid);
      return json(st, obj);
    }
    return json(404, { error: 'not_found' });
  };
})();
