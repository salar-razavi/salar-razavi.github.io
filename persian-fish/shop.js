(function () {
  'use strict';

  /* ================= settings: sample values, change these to the real ones ================= */
  var CFG = {
    cutoffHour: 12,            // orders for a delivery day close at this hour on the day before (Tehran time)
    weekday: 2,                // the usual delivery day of the week: 0 Sunday, 1 Monday, 2 Tuesday ... 6 Saturday
    weeksAhead: 4,             // how many delivery days the customer can pick from
    closed: [],                // usual delivery days with no delivery, as 'YYYY-MM-DD' (Gregorian), e.g. holidays
    // a stretch of time with its own delivery days instead of the usual weekday (Gregorian dates); remove it to go back to normal
    // until 30 Azar 1405 (2026-12-21) delivery is only on 25 Azar (2026-12-16) and 29 Azar (2026-12-20)
    special: { until: '2026-12-21', days: ['2026-12-16', '2026-12-20'],
      note: 'تا آخر آذر، ارسال‌ها فقط ۲۵ و ۲۹ آذره؛ از دی دوباره هر سه‌شنبه.', short: 'تا آخر آذر فقط ۲۵ و ۲۹ آذر' },
    shipFee: 90000,            // delivery fee for each delivery day
    freeOver: 2500000,         // a delivery day's items above this total ship free
    signupGift: 200000,        // wallet gift for a new account (0 to turn off)
    referralReward: 200000,    // wallet reward for the inviter when an invited friend pays a first order
    staffCodes: [],            // valid personnel codes; empty means any code of 3 to 12 letters or digits is accepted
    species: {
      // whole: price of one fish for each size in SIZES below (small, medium, large)
      trout: { name: 'قزل‌آلا', f600: 1190000, f1200: 2290000, whole: [790000, 1190000, 1590000] },
      salmon: { name: 'قزل‌سالمون', f600: 1490000, f1200: 2890000, whole: [990000, 1490000, 1990000] }
    },
    codes: {
      WELCOME: { type: 'amount', value: 100000, min: 1000000, first: true, label: '۱۰۰ هزار تومان تخفیف اولین خرید' },
      FISH10: { type: 'percent', value: 10, max: 250000, label: '۱۰٪ تخفیف تا سقف ۲۵۰ هزار تومان' }
    }
  };
  // whole fish sizes, no weighing: a fixed price per fish
  var SIZES = [{ name: 'کوچک', range: 'کمتر از ۱ کیلو' }, { name: 'متوسط', range: '۱ تا ۱٫۵ کیلو' }, { name: 'بزرگ', range: 'بیشتر از ۱٫۵ کیلو' }];
  var PRODUCTS = {
    f600: { id: 'f600', kind: 'fillet', grams: 600, title: 'فیله‌ی ۶۰۰ گرمی', img: 'img/pack.webp',
      lead: 'فیله‌ی بی‌استخوان و تازه، صید یک روز قبل از ارسال، با برچسب تاریخ صید.' },
    f1200: { id: 'f1200', kind: 'fillet', grams: 1200, title: 'فیله‌ی ۱۲۰۰ گرمی', img: 'img/pack.webp',
      lead: 'همون فیله‌ی بی‌استخوان، توی بسته‌ی بزرگ‌تر برای خانواده و مهمونی.' },
    // staff: ordered with a personnel code, no online payment
    whole: { id: 'whole', kind: 'whole', staff: true, title: 'ماهی کامل، عددی', img: 'img/trout.webp',
      lead: 'قزل‌آلا یا قزل‌سالمون کامل در سه دسته‌ی کوچک، متوسط و بزرگ، با قیمت ثابت برای هر عدد. سفارشش با کد پرسنلی ثبت می‌شه و پرداخت آنلاین نداره.' }
  };
  var ORDER_OF = ['f600', 'f1200', 'whole'];

  /* ================= helpers ================= */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var DIG = '۰۱۲۳۴۵۶۷۸۹';
  function fa(x) { return String(x).replace(/\d/g, function (d) { return DIG[d]; }); }
  function en(x) { return String(x).replace(/[۰-۹]/g, function (d) { return DIG.indexOf(d); }).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }); }
  function sep(n) { return fa(Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')).replace(/,/g, '٬'); }
  function money(n) { return n === 0 ? 'رایگان' : sep(n) + ' تومان'; }
  function kg(x) { return fa(String(+(+x).toFixed(2))).replace('.', '٫'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function r1000(n) { return Math.round(n / 1000) * 1000; }
  function uid(p) { return p + Math.floor(100000 + Math.random() * 900000); }
  var ICONS = {
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
    snow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9 4l3 2 3-2M9 20l3-2 3 2"/></svg>',
    scale: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14l-1.5 11h-11z"/><circle cx="12" cy="14" r="3"/><path d="M12 14l1.5-1.5M8 9V6h8v3"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
    gift: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="18" height="12" rx="2"/><path d="M12 9v12M3 13h18M12 9c-2-4-6-4-6-1.5S10 9 12 9zm0 0c2-4 6-4 6-1.5S14 9 12 9z"/></svg>',
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/><circle cx="16.5" cy="14.5" r="1.2"/></svg>',
    box: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5l9 4.5 9-4.5M12 12v9"/></svg>',
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>'
  };

  /* ================= store (this device only) ================= */
  var KEY = 'pf_shop_v2';
  var S = load();
  function blank() { return { v: 1, cart: [], code: null, user: null, users: {}, orders: {}, leads: [] }; }
  function load() { try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) { return s; } } catch (e) { } return blank(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  function me() { return S.user ? S.users[S.user] : null; }
  function balance(u) { u = u || me(); return u ? u.tx.reduce(function (a, t) { return a + t.amt; }, 0) : 0; }
  function addTx(u, amt, desc, at, ref) { u.tx.push({ id: uid('T'), amt: amt, desc: desc, at: at || Date.now(), ref: ref || '' }); }
  function myOrders() { var u = me(); if (!u) { return []; } return Object.keys(S.orders).map(function (k) { return S.orders[k]; }).filter(function (o) { return o.phone === u.phone && o.kind === 'order'; }).sort(function (a, b) { return b.created - a.created; }); }

  /* ================= dates: delivery days, Tehran time ================= */
  var DAY = 864e5;
  function tehranNow() {
    var g = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tehran', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
      .formatToParts(new Date()).forEach(function (x) { g[x.type] = x.value; });
    return { day: Date.UTC(+g.year, +g.month - 1, +g.day), h: +g.hour, m: +g.minute };
  }
  function iso(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function msOf(isoStr) { return Date.parse(isoStr + 'T00:00:00Z'); }
  function jp(ms) {
    var r = {};
    new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })
      .formatToParts(new Date(ms)).forEach(function (x) { r[x.type] = x.value; });
    return r;
  }
  function dm(ms) { var r = jp(ms); return r.day + ' ' + r.month; }
  function dmy(ms) { var r = jp(ms); return r.day + ' ' + r.month + ' ' + r.year; }
  var WD = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
  function wd(ms) { return WD[new Date(ms).getUTCDay()]; }
  function dayLabel(isoStr) { var ms = msOf(isoStr); return wd(ms) + ' ' + dm(ms); }
  function cutLabel(isoStr) { var ms = msOf(isoStr) - DAY; return wd(ms) + ' ' + dm(ms) + '، ساعت ' + fa(CFG.cutoffHour); }
  function cutShort(isoStr) { return wd(msOf(isoStr) - DAY) + ' ساعت ' + fa(CFG.cutoffHour); }
  // the special stretch, while it lasts
  function special() { var sp = CFG.special; return sp && tehranNow().day <= msOf(sp.until) ? sp : null; }
  // delivery days still open for orders: the special days first, then the usual weekday after the special stretch
  function shipDates() {
    var now = Date.now(), sp = CFG.special, out = [], d = tehranNow().day, guard = 0;
    if (sp) { sp.days.forEach(function (x) { if (cutoffAt(x) > now) { out.push(x); } }); }
    while (out.length < CFG.weeksAhead && guard++ < 200) {
      var x = iso(d);
      if (new Date(d).getUTCDay() === CFG.weekday && !(sp && x <= sp.until) && CFG.closed.indexOf(x) < 0 && cutoffAt(x) > now) { out.push(x); }
      d += DAY;
    }
    return out.sort().slice(0, CFG.weeksAhead);
  }
  function open(isoStr) { return shipDates().indexOf(isoStr) >= 0; }
  // the moment orders for this delivery day close, as a UTC timestamp (Tehran is UTC+3:30)
  function cutoffAt(isoStr) { return msOf(isoStr) - DAY + CFG.cutoffHour * 3600e3 - 3.5 * 3600e3; }
  function left(isoStr) {
    var ms = Math.max(0, cutoffAt(isoStr) - Date.now()), d = Math.floor(ms / DAY), h = Math.floor(ms % DAY / 3600e3), m = Math.floor(ms % 3600e3 / 60e3);
    var p = []; if (d) { p.push(fa(d) + ' روز'); } if (h) { p.push(fa(h) + ' ساعت'); } if (!d) { p.push(fa(m) + ' دقیقه'); }
    return p.join(' و ');
  }
  function calPage(isoStr, cls, note) {
    var r = jp(msOf(isoStr));
    return '<span class="cal ' + (cls || '') + '" aria-hidden="true"><i>' + r.month + '</i><b>' + r.day + '</b><span>' + (note || wd(msOf(isoStr))) + '</span></span>';
  }

  /* ================= pricing ================= */
  function unit(l) {
    var sp = CFG.species[l.sp];
    return l.pid === 'whole' ? sp.whole[l.size] : sp['f' + PRODUCTS[l.pid].grams];
  }
  function isStaff(l) { return !!PRODUCTS[l.pid].staff; }
  function lineTitle(l) { return l.pid === 'whole' ? CFG.species[l.sp].name + ' کامل' : 'فیله‌ی ' + CFG.species[l.sp].name + '، ' + fa(PRODUCTS[l.pid].grams) + ' گرمی'; }
  function lineMeta(l) {
    if (l.pid !== 'whole') { return 'بسته‌ی ' + fa(PRODUCTS[l.pid].grams) + ' گرمی، بی‌استخوان'; }
    var z = SIZES[l.size];
    return 'دسته‌ی ' + z.name + ' (' + z.range + ')، ' + (l.clean ? 'پاک‌شده، رایگان' : 'پاک‌نشده');
  }
  function keyOf(l) { return [l.pid, l.sp, l.size, l.clean ? 1 : 0, l.ship].join('|'); }
  function checkCode(code, sub) {
    var c = CFG.codes[code];
    if (!c) { return { err: 'این کد تخفیف معتبر نیست.' }; }
    if (c.first && myOrders().some(function (o) { return o.status === 'paid' && !o.sample; })) { return { err: 'این کد فقط برای اولین خرید است.' }; }
    if (c.min && sub < c.min) { return { err: 'این کد برای خرید بالای ' + money(c.min) + ' است.' }; }
    var off = c.type === 'percent' ? Math.min(r1000(sub * c.value / 100), c.max || Infinity) : c.value;
    return { off: Math.min(off, sub), label: c.label };
  }
  // staff orders: no delivery fee, no discount code, no wallet, no payment
  function calc(lines, useWallet, staff) {
    var map = {}, sub = 0, ship = 0;
    lines.forEach(function (l) {
      var g = map[l.ship] || (map[l.ship] = { ship: l.ship, lines: [], sub: 0 });
      var u = unit(l); g.lines.push(l); g.sub += u * l.qty; sub += u * l.qty;
    });
    var groups = Object.keys(map).sort().map(function (k) { var g = map[k]; g.fee = staff || g.sub >= CFG.freeOver ? 0 : CFG.shipFee; ship += g.fee; return g; });
    var cr = S.code && !staff ? checkCode(S.code, sub) : null, disc = cr && !cr.err ? cr.off : 0;
    var before = sub - disc + ship, w = useWallet && !staff ? Math.min(balance(), before) : 0;
    return { groups: groups, sub: sub, ship: ship, disc: disc, cr: cr, before: before, wallet: w, pay: staff ? 0 : before - w };
  }
  function cartCount() { return S.cart.reduce(function (a, l) { return a + l.qty; }, 0); }

  /* ================= small pieces ================= */
  function stepper(val, dec, inc, sm) {
    return '<span class="stepper' + (sm ? ' sm' : '') + '"><button type="button" ' + inc + ' aria-label="یکی بیشتر">+</button><output aria-live="polite">' + fa(val) + '</output><button type="button" ' + dec + ' aria-label="یکی کمتر"' + (val <= 1 && !sm ? ' disabled' : '') + '>−</button></span>';
  }
  function rows(t, payLabel) {
    var h = '<dl class="rows"><div><dt>جمع محصولات</dt><dd>' + money(t.sub || 0).replace('رایگان', '۰ تومان') + '</dd></div>';
    if (t.disc) { h += '<div class="minus"><dt>تخفیف</dt><dd>' + sep(t.disc) + '− تومان</dd></div>'; }
    h += '<div><dt>هزینه‌ی ارسال' + (t.groups && t.groups.length > 1 ? ' (' + fa(t.groups.length) + ' روز ارسال)' : '') + '</dt><dd>' + money(t.ship) + '</dd></div>';
    if (t.wallet) { h += '<div class="minus"><dt>از کیف پول</dt><dd>' + sep(t.wallet) + '− تومان</dd></div>'; }
    h += '<div class="total"><dt>' + (payLabel || 'قابل پرداخت') + '</dt><dd>' + sep(t.pay) + ' <small>تومان</small></dd></div></dl>';
    return h;
  }
  function staffRows(sub, pcode) {
    return '<dl class="rows"><div><dt>جمع محصولات</dt><dd>' + sep(sub) + ' تومان</dd></div>' + (pcode ? '<div><dt>کد پرسنلی</dt><dd><bdi dir="ltr">' + esc(fa(pcode)) + '</bdi></dd></div>' : '') +
      '<div><dt>پرداخت در سایت</dt><dd>نداره</dd></div><div class="total"><dt>مبلغ سفارش</dt><dd>' + sep(sub) + ' <small>تومان</small></dd></div></dl>';
  }
  function staffTag() { return '<span class="staff-tag">مخصوص پرسنل</span>'; }
  function giftBanner(small) {
    if (!CFG.signupGift) { return ''; }
    return '<section class="gift' + (small ? ' sm' : '') + '"><span class="gi">' + ICONS.gift + '</span><div><h2>' + sep(CFG.signupGift) + ' تومان هدیه‌ی عضویت</h2><p>' +
      (small ? 'عضو شو و همین سفارش رو با هدیه‌ات ارزون‌تر بخر.' : 'با شماره موبایلت عضو شو؛ هدیه همون لحظه به کیف پولت میاد و توی اولین خریدت ازش استفاده می‌کنی.') +
      '</p></div><a class="btn" href="#/login?next=' + (small ? '/checkout' : '/account/wallet') + '">' + (small ? 'عضو شو و ادامه بده' : 'عضو شو و هدیه بگیر') + '</a></section>';
  }
  function refBanner() {
    if (!CFG.referralReward) { return ''; }
    return '<section class="gift ref"><span class="gi">' + ICONS.gift + '</span><div><h2>دوستات رو دعوت کن، ' + sep(CFG.referralReward) + ' تومان بگیر</h2><p>برای هر دوستی که با لینک تو عضو بشه و اولین خریدش رو انجام بده، ' + sep(CFG.referralReward) + ' تومان به کیف پولت اضافه می‌شه.</p></div><a class="btn" href="#/account/invite">گرفتن لینک دعوت</a></section>';
  }
  function info(text, warn) { return '<div class="info' + (warn ? ' warn' : '') + '">' + ICONS.info + '<div>' + text + '</div></div>'; }
  function thumb(pid) { return '<span class="thumb"><img src="' + PRODUCTS[pid].img + '" alt=""></span>'; }

  /* ================= views ================= */
  function vHome() {
    var t = shipDates()[0], sp = special();
    var cards = ORDER_OF.map(function (id) {
      var p = PRODUCTS[id], from;
      if (p.kind === 'fillet') { from = Math.min(CFG.species.trout['f' + p.grams], CFG.species.salmon['f' + p.grams]); }
      else { from = Math.min(CFG.species.trout.whole[0], CFG.species.salmon.whole[0]); }
      var tag = p.staff ? 'مخصوص پرسنل' : fa(p.grams) + ' گرم';
      var ice = p.kind === 'fillet' ? '<img class="ice" src="img/ice3.webp" alt="" style="left:14px;bottom:12px"><img class="ice" src="img/ice5.webp" alt="" style="right:18px;bottom:22px;width:34px">' : '<img class="ice" src="img/ice1.webp" alt="" style="left:16px;top:16px;width:38px">';
      return '<a class="pcard" href="#/p/' + id + '"><div class="pimg' + (p.kind === 'whole' ? ' whole' : (p.grams === 1200 ? ' big' : '')) + '"><span class="ptag' + (p.staff ? ' staff' : '') + '">' + tag + '</span>' + ice + '<img src="' + p.img + '" alt="" loading="lazy"></div>' +
        '<div class="pbody"><h3>' + p.title + '</h3><p>' + p.lead + '</p><div class="pfoot"><span class="price"><small>از </small>' + sep(from) + ' <small>تومان</small></span><span class="go">انتخاب</span></div></div></a>';
    }).join('');
    // during the special stretch, show every special delivery day still open (e.g. 25 and 29 Azar)
    var spDays = sp ? shipDates().filter(function (d) { return d <= sp.until; }) : [];
    var multi = spDays.length > 1;
    var hero = multi
      ? '<section class="week multi"><div class="cals">' + spDays.map(function (d) { return calPage(d, 'lg'); }).join('') + '</div>' +
        '<div><h1>ماهی تازه برای ' + spDays.map(function (d) { return jp(msOf(d)).day; }).join(' و ') + ' ' + jp(msOf(spDays[0])).month + '</h1><p>' + spDays.map(dayLabel).join(' و ') + '، روی یخ به همه‌ی منطقه‌های تهران. از ماه بعد دوباره هر ' + WD[CFG.weekday] + '.</p>' +
        '<span class="cd">مهلت سفارش ' + dm(msOf(t)) + ': <b data-left="' + t + '">' + left(t) + '</b></span></div></section>'
      : '<section class="week">' + calPage(t, 'lg') +
        '<div><h1>ماهی تازه برای ' + dayLabel(t) + '</h1><p>' + (sp ? sp.note : 'صید یک روز قبل از ارسال، روی یخ به همه‌ی منطقه‌های تهران.') + '</p><span class="cd">مهلت سفارش: <b data-left="' + t + '">' + left(t) + '</b></span></div></section>';
    return hero +
      (me() ? refBanner() : giftBanner()) +
      '<div class="sec-h"><h2>محصولات</h2><p>قزل‌آلا و قزل‌سالمون</p></div><div class="pgrid">' + cards + '</div>' +
      '<div class="sec-h"><h2>سفارش چطور کار می‌کنه؟</h2></div><div class="steps">' +
      '<div class="step"><span class="n">۱</span><div><h3>محصول و روز ارسال</h3><p>فیله یا ماهی کامل رو انتخاب کن و یکی از روزهای ارسال رو بزن.</p></div></div>' +
      '<div class="step"><span class="n">۲</span><div><h3>صید، یک روز قبل</h3><p>سفارش هر روز ارسال تا ساعت ' + fa(CFG.cutoffHour) + ' روز قبلش باز است؛ بعد فقط به تعداد سفارش‌ها صید و بسته‌بندی می‌کنیم.</p></div></div>' +
      '<div class="step"><span class="n">۳</span><div><h3>روز ارسال، دم در</h3><p>روی یخ و توی جعبه‌ی یونولیتی به دستت می‌رسه. ماهی کامل رو اگه بخوای رایگان پاک می‌کنیم.</p></div></div></div>' +
      '<div class="sec-h"><h2>سوال‌های پرتکرار</h2><a class="link" href="#/faq">همه‌ی سوال‌ها</a></div>' + faqList(4) +
      '<section class="remind"><h2>هر هفته یادم بنداز</h2><p>شماره‌ت رو بذار، هر هفته قبل از بسته شدن سفارش‌ها یه پیامک یادآوری می‌گیری.</p>' +
      '<form data-form="remind"><input name="phone" inputmode="tel" autocomplete="tel" placeholder="۰۹۱۲۳۴۵۶۷۸۹" aria-label="شماره موبایل"><button class="btn ink" type="submit">ثبت شماره</button></form></section>';
  }

  var FAQ = [
    ['ماهی‌ها از کجا میان؟', 'از مزرعه‌های رودخانه‌ای خودمون بیرون از تهران. ماهی توی آب جاری و سرد بزرگ می‌شه، برای همین گوشتش سفت‌تره و بوی لجن نمی‌گیره.'],
    ['روزهای ارسال کی‌ان؟', 'ارسال معمولاً هر ' + WD[CFG.weekday] + '\u200cست و سفارش هر روز ارسال تا ساعت ' + fa(CFG.cutoffHour) + ' روز قبلش باز است. ماهی رو فقط به تعداد سفارش‌ها صید می‌کنیم.' + (special() ? ' ' + special().note : '')],
    ['ماهی کامل رو چطور سفارش بدم؟', 'ماهی کامل فعلاً مخصوص پرسنله. سه دسته داره: کوچک (کمتر از ۱ کیلو)، متوسط (۱ تا ۱٫۵ کیلو) و بزرگ (بیشتر از ۱٫۵ کیلو)، و قیمت قزل‌آلا و قزل‌سالمون فرق داره. قیمت هر عدد ثابته و وزن‌کشی نداره. سفارشش با کد پرسنلی ثبت می‌شه و به صفحه‌ی پرداخت نمی‌ره.'],
    ['هدیه‌ی عضویت چقدره؟', 'با عضویت در سایت، ' + sep(CFG.signupGift) + ' تومان هدیه به کیف پولت اضافه می‌شه و از همون اولین خرید می‌تونی ازش استفاده کنی.'],
    ['دعوت از دوستان چطوریه؟', 'از بخش «دعوت دوستان» توی حسابت، لینک دعوتت رو برای دوستات بفرست. هر دوستی که با لینک تو عضو بشه و اولین خریدش رو انجام بده، ' + sep(CFG.referralReward) + ' تومان به کیف پول تو اضافه می‌شه.'],
    ['پاک کردن ماهی هزینه داره؟', 'نه، رایگانه. موقع انتخاب ماهی کامل، گزینه‌ی پاک کردن رو بزن تا شکمش خالی و تمیز به دستت برسه.'],
    ['فیله‌ها چطور بسته‌بندی می‌شن؟', 'فیله‌ها بی‌استخوان‌اند و توی بسته‌های ۶۰۰ گرمی و ۱۲۰۰ گرمی بسته‌بندی می‌شن و برچسب تاریخ صید می‌خورن. تازه‌اند، نه منجمد.'],
    ['به کجاها ارسال دارید؟', 'به همه‌ی منطقه‌های تهران، از ۱ تا ۲۲. بسته‌ها با پیک و توی جعبه‌ی یونولیتی روی یخ می‌رسن.'],
    ['کیف پول به چه دردی می‌خوره؟', 'هدیه‌ی عضویت، پاداش دعوت دوستان و برگشت‌ها به کیف پولت میاد. موقع پرداخت می‌تونی تمام یا بخشی از مبلغ رو از کیف پول بدی.'],
    ['ماهی تازه رو چطور نگه دارم؟', 'بلافاصله بذارش توی سردترین قسمت یخچال و بهتره تا یکی دو روز مصرفش کنی. اگه دیرتر می‌خوای، همون روز فریزش کن.']
  ];
  function faqList(n) { return '<div class="faq">' + FAQ.slice(0, n || FAQ.length).map(function (q) { return '<details><summary>' + q[0] + '</summary><p>' + q[1] + '</p></details>'; }).join('') + '</div>'; }
  function vFaq() { return '<div class="page-h"><h1>سوال‌های پرتکرار</h1></div>' + faqList() + '<div class="actions"><a class="btn" href="#/">رفتن به محصولات</a></div>'; }

  /* product page */
  var SEL = {};
  function sel(pid) {
    var days = shipDates(), s = SEL[pid];
    if (!s) { s = SEL[pid] = { sp: 'trout', size: 1, qty: 1, clean: true, ship: days[0] }; }
    if (days.indexOf(s.ship) < 0) { s.ship = days[0]; }
    if (!(s.size >= 0 && s.size < SIZES.length)) { s.size = 1; }
    return s;
  }
  function vProduct(pid) {
    var p = PRODUCTS[pid]; if (!p) { return vHome(); }
    var s = sel(pid), days = shipDates(), sp0 = special(), l = { pid: pid, sp: s.sp, size: s.size, clean: s.clean, ship: s.ship, qty: s.qty };
    var spChips = Object.keys(CFG.species).map(function (k) {
      var sp = CFG.species[k], pr = p.kind === 'fillet' ? sep(sp['f' + p.grams]) + ' تومان' : 'از ' + sep(sp.whole[0]) + ' تومان';
      return '<button type="button" class="chip" data-a="sp" data-v="' + k + '" aria-pressed="' + (s.sp === k) + '"><b>' + sp.name + '</b><small>' + pr + '</small></button>';
    }).join('');
    var h = '<div class="pd"><div class="pd-media">' + (p.kind === 'fillet' ? '<img class="ice" src="img/ice0.webp" alt="" style="left:6%;top:10%"><img class="ice" src="img/ice4.webp" alt="" style="right:8%;bottom:16%;width:40px">' : '<img class="ice" src="img/ice2.webp" alt="" style="left:7%;bottom:14%">') +
      '<img class="main" src="' + p.img + '" alt="' + esc(p.title) + '">' + (p.kind === 'fillet' ? '<span class="note">بسته‌ی ' + fa(p.grams) + ' گرمی، بی‌استخوان، تازه</span>' : '') + '</div><div class="pd-info">' +
      '<nav class="crumb"><a href="#/">محصولات</a> / ' + p.title + '</nav>' + (p.staff ? staffTag() : '') + '<h1>' + p.title + '</h1><p class="lead">' + p.lead + '</p>' +
      '<fieldset class="opt"><legend>نوع ماهی</legend><div class="chips">' + spChips + '</div></fieldset>';
    if (p.kind === 'whole') {
      var sizes = SIZES.map(function (z, i) {
        return '<button type="button" class="chip" data-a="size" data-v="' + i + '" aria-pressed="' + (s.size === i) + '"><b>' + z.name + '</b><small>' + z.range + '</small><small class="cp">هر عدد ' + sep(CFG.species[s.sp].whole[i]) + ' تومان</small></button>';
      }).join('');
      h += '<fieldset class="opt"><legend>اندازه <small>بدون وزن‌کشی، قیمت هر عدد ثابته</small></legend><div class="chips sizes">' + sizes + '</div></fieldset>' +
        '<fieldset class="opt"><legend>پاک کردن</legend><label class="check' + (s.clean ? ' on' : '') + '"><input type="checkbox" data-a="clean"' + (s.clean ? ' checked' : '') + '><span><b>شکمش رو خالی و پاک کنید</b><small>رایگان؛ ماهی تمیز و آماده‌ی پخت می‌رسه.</small></span></label></fieldset>' +
        info('این محصول مخصوص پرسنله. سفارشش با <b>کد پرسنلی</b> ثبت می‌شه و به صفحه‌ی پرداخت نمی‌ره.');
    }
    h += '<fieldset class="opt"><legend>تعداد <small>' + (p.kind === 'whole' ? 'عدد ماهی' : 'بسته') + '</small></legend>' + stepper(s.qty, 'data-a="qty-"', 'data-a="qty+"') + '</fieldset>' +
      '<fieldset class="opt"><legend>روز ارسال <small>' + (sp0 ? sp0.short : 'ارسال هر ' + WD[CFG.weekday]) + '</small></legend><div class="days" role="radiogroup" aria-label="انتخاب روز ارسال">' +
      days.map(function (d, i) {
        return '<button type="button" class="day" role="radio" data-a="day" data-v="' + d + '" aria-checked="' + (s.ship === d) + '" aria-label="' + dayLabel(d) + '">' + calPage(d) + '<em>' + (i === 0 ? 'نزدیک‌ترین' : '&nbsp;') + '</em></button>';
      }).join('') + '</div>' +
      '<p class="small muted">سفارش برای ' + dayLabel(s.ship) + ' تا ' + cutLabel(s.ship) + ' باز است.</p></fieldset>' +
      '<details class="more"><summary>جزئیات و نگهداری</summary><div>' + (p.kind === 'fillet' ? 'فیله‌ی بی‌استخوان با پوست، از ماهی صید یک روز قبل از ارسال. هر بسته برچسب وزن و تاریخ صید داره. تازه است، نه منجمد؛ توی سردترین قسمت یخچال بذار و بهتره تا یکی دو روز مصرف بشه یا همون روز فریزش کن.' : 'ماهی کامل با سر و دم. اگه پاک کردن رو انتخاب کنی، شکمش خالی و تمیز می‌شه. دسته‌ها: کوچک کمتر از ۱ کیلو، متوسط ۱ تا ۱٫۵ کیلو، بزرگ بیشتر از ۱٫۵ کیلو. قیمت هر عدد ثابته و وزن‌کشی نداره.') + '</div></details>' +
      '<div class="buybar"><div class="buybar-in"><span class="sum"><small>' + fa(s.qty) + ' × ' + sep(unit(l)) + '</small><span class="price">' + sep(unit(l) * s.qty) + ' <small>تومان</small></span></span><button type="button" class="btn" data-a="add">افزودن به سبد</button></div></div></div></div>';
    return h;
  }

  /* cart */
  function tickets(lines, staff) {
    var days = shipDates(), t = calc(lines, false, staff), stale = false;
    var html = t.groups.map(function (g) {
      var ok = open(g.ship); if (!ok) { stale = true; }
      var opts = days.map(function (d) { return '<option value="' + d + '"' + (d === g.ship ? ' selected' : '') + '>' + dayLabel(d) + '</option>'; }).join('') + (ok ? '' : '<option value="' + g.ship + '" selected disabled>' + dayLabel(g.ship) + '، مهلتش گذشته</option>');
      return '<section class="ticket"><div class="ticket-h">' + calPage(g.ship, 'sm') + '<div><h2>ارسال ' + dayLabel(g.ship) + '</h2><p>' + (ok ? 'مهلت سفارش: ' + cutLabel(g.ship) : 'مهلت سفارش برای این روز تموم شده؛ یه روز دیگه انتخاب کن.') + '</p>' +
        '<label class="small"><span class="muted">تغییر روز: </span><select data-a="cship" data-from="' + g.ship + '" data-staff="' + (staff ? 1 : 0) + '" aria-label="تغییر روز ارسال">' + opts + '</select></label></div></div>' +
        g.lines.map(function (l) {
          var k = keyOf(l);
          return '<div class="line">' + thumb(l.pid) + '<div><h3>' + lineTitle(l) + '</h3><div class="meta">' + lineMeta(l) + '</div><div class="row">' + stepper(l.qty, 'data-a="cq-" data-k="' + k + '"', 'data-a="cq+" data-k="' + k + '"', true) +
            '<button type="button" class="rm" data-a="crm" data-k="' + k + '">' + ICONS.trash + 'حذف</button></div></div><div class="lp"><span class="price">' + sep(unit(l) * l.qty) + '</span><small class="muted">' + (l.qty > 1 ? 'هر عدد ' + sep(unit(l)) : 'تومان') + '</small></div></div>';
        }).join('') +
        (staff ? '<div class="ticket-f"><span>سفارش پرسنلی، بدون پرداخت در سایت</span></div>' : '<div class="ticket-f"><span>هزینه‌ی ارسال این روز' + (g.fee ? '، بالای ' + sep(CFG.freeOver) + ' تومان رایگانه' : '') + '</span><b>' + money(g.fee) + '</b></div>') + '</section>';
    }).join('');
    return { html: html, t: t, stale: stale };
  }
  function vCart() {
    if (!S.cart.length) {
      return '<div class="empty"><img src="img/box0.webp" alt=""><h1>سبدت خالیه</h1><p>یه فیله یا ماهی کامل انتخاب کن و روز ارسالش رو بزن.</p><a class="btn" href="#/">رفتن به محصولات</a></div>';
    }
    var reg = S.cart.filter(function (l) { return !isStaff(l); }), stf = S.cart.filter(isStaff), both = reg.length && stf.length;
    var h = '<div class="page-h"><h1>سبد خرید</h1><span class="muted">' + fa(cartCount()) + ' قلم</span></div>';
    if (reg.length) {
      var R = tickets(reg, false), t = R.t;
      var codeBox = S.code && t.cr && !t.cr.err
        ? '<div class="applied"><span>کد <b>' + esc(S.code) + '</b> اعمال شد<br><small>' + t.cr.label + '</small></span><button type="button" class="link red" data-a="code-rm">حذف</button></div>'
        : '<form class="code" data-form="code"><input name="code" autocomplete="off" placeholder="کد تخفیف" aria-label="کد تخفیف" value="' + esc(S.code || '') + '"><button class="btn ink" type="submit">اعمال</button></form>' +
          (t.cr && t.cr.err ? '<p class="msg err">' + t.cr.err + '</p>' : '<p class="small muted" style="margin:8px 0 0">کد آزمایشی: WELCOME یا FISH10</p>');
      h += (both ? '<div class="sec-h"><h2>خرید با پرداخت آنلاین</h2></div>' : '') + '<div class="two"><div>' + (R.stale ? info('مهلت سفارش یکی از روزهای ارسال تموم شده. روز ارسالش رو عوض کن تا بتونی ادامه بدی.', true) + '<br>' : '') + R.html + '</div>' +
        '<aside class="side">' + (me() ? '' : giftBanner(true)) + '<div class="box"><h2>کد تخفیف</h2>' + codeBox + '</div><div class="box"><h2>صورت‌حساب</h2>' + rows(t) +
        '<div style="margin-top:16px"><a class="btn wide" href="#/checkout"' + (R.stale ? ' aria-disabled="true" style="opacity:.45;pointer-events:none"' : '') + '>ادامه و ثبت سفارش</a></div>' +
        '<div class="trust"><div>' + ICONS.shield + 'پرداخت امن از درگاه بانکی</div><div>' + ICONS.snow + 'ارسال روی یخ، توی جعبه‌ی یونولیتی</div><div>' + ICONS.box + 'فقط به تعداد سفارش‌ها صید می‌کنیم</div></div></div></aside></div>';
    }
    if (stf.length) {
      var P2 = tickets(stf, true);
      h += (both ? '<div class="sec-h staff-h"><h2>سفارش پرسنلی</h2>' + staffTag() + '</div>' : '') + '<div class="two"><div>' + (P2.stale ? info('مهلت سفارش یکی از روزهای ارسال تموم شده. روز ارسالش رو عوض کن تا بتونی ادامه بدی.', true) + '<br>' : '') + P2.html + '</div>' +
        '<aside class="side"><div class="box">' + (both ? '' : staffTag()) + '<h2>سفارش پرسنلی</h2>' + staffRows(P2.t.sub) +
        info('این سفارش جدا ثبت می‌شه: کد پرسنلی می‌گیره و به صفحه‌ی پرداخت نمی‌ره.') +
        '<div style="margin-top:16px"><a class="btn wide" href="#/checkout/staff"' + (P2.stale ? ' aria-disabled="true" style="opacity:.45;pointer-events:none"' : '') + '>ادامه و ثبت سفارش پرسنلی</a></div></div></aside></div>';
    }
    return h;
  }

  /* login */
  var LOGIN = { step: 'phone', phone: '', code: '', err: '' };
  function giftMini(now) {
    if (!CFG.signupGift) { return ''; }
    return '<div class="gift-mini">' + ICONS.gift + '<span>' + (now ? 'با ساخت حساب، ' : 'عضو جدید؟ ') + '<b>' + sep(CFG.signupGift) + ' تومان</b> هدیه ' + (now ? 'همین الان' : '') + ' به کیف پولت اضافه می‌شه.</span></div>';
  }
  function vLogin(next) {
    var h = '<div class="auth"><span class="logo"><img src="img/logo.webp" alt=""></span>';
    if (LOGIN.step === 'phone') {
      h += '<h1>ورود یا ثبت‌نام</h1><p>با شماره موبایلت وارد شو؛ اگه حساب نداری، همین‌جا ساخته می‌شه.</p>' + giftMini() + '<form data-form="lphone" data-next="' + esc(next || '') + '"><div class="field"><label for="ph">شماره موبایل</label><input id="ph" name="phone" class="ltr" inputmode="tel" autocomplete="tel" placeholder="۰۹۱۲۳۴۵۶۷۸۹" value="' + esc(LOGIN.phone) + '">' + (LOGIN.err ? '<span class="err">' + LOGIN.err + '</span>' : '') + '</div><button class="btn wide" type="submit">دریافت کد</button></form>';
    } else if (LOGIN.step === 'code') {
      h += '<h1>کد ورود</h1><p>کد ۵ رقمی به شماره‌ی <b class="num">' + fa(LOGIN.phone) + '</b> فرستاده شد.</p><div class="demo-code">نسخه‌ی آزمایشی، پیامکی فرستاده نمی‌شه. کد: <b>' + fa(LOGIN.code) + '</b></div>' +
        '<form data-form="lcode" data-next="' + esc(next || '') + '"><div class="field"><label for="otp">کد</label><input id="otp" name="code" class="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="5">' + (LOGIN.err ? '<span class="err">' + LOGIN.err + '</span>' : '') + '</div><button class="btn wide" type="submit">ورود</button></form><p><button type="button" class="link" data-a="lback">عوض کردن شماره</button></p>';
    } else {
      h += '<h1>خوش اومدی</h1><p>اسمت رو بنویس تا روی سفارش‌ها و فاکتورها بیاد.</p>' + giftMini(true) + '<form data-form="lname" data-next="' + esc(next || '') + '"><div class="field"><label for="nm">نام و نام خانوادگی</label><input id="nm" name="name" autocomplete="name">' + (LOGIN.err ? '<span class="err">' + LOGIN.err + '</span>' : '') + '</div>' +
        '<div class="field"><label for="rf">کد معرف <span class="muted">(اختیاری)</span></label><input id="rf" name="ref" class="ltr" autocomplete="off" value="' + esc(S.ref || '') + '"><span class="hint">' + (S.ref ? 'با دعوت دوستت اومدی؛ کدش اینجا ثبت شده.' : 'اگه دوستت دعوتت کرده، کدش رو بنویس.') + '</span></div><button class="btn wide" type="submit">ساخت حساب و گرفتن هدیه</button></form>';
    }
    return h + '</div>';
  }

  /* checkout */
  var CO = { addr: null, newAddr: false, wallet: true, err: '', pcode: null, perr: '' };
  var DISTRICTS = Array.apply(null, Array(22)).map(function (_, i) { return 'منطقه‌ی ' + fa(i + 1); });
  function addrForm(a, formName) {
    a = a || {};
    return '<form data-form="' + formName + '" data-id="' + esc(a.id || '') + '" class="box" style="margin-top:10px"><div class="grid2"><div class="field"><label for="at">عنوان</label><input id="at" name="title" placeholder="خونه، محل کار" value="' + esc(a.title || '') + '"></div>' +
      '<div class="field"><label for="ad">منطقه</label><select id="ad" name="district">' + DISTRICTS.map(function (d, i) { return '<option value="' + (i + 1) + '"' + (+a.district === i + 1 ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="field"><label for="aa">نشانی</label><textarea id="aa" name="addr" placeholder="خیابان، کوچه، پلاک">' + esc(a.addr || '') + '</textarea></div>' +
      '<div class="grid2"><div class="field"><label for="au">واحد</label><input id="au" name="unit" value="' + esc(a.unit || '') + '"></div><div class="field"><label for="ap">کد پستی <span class="muted">(اختیاری)</span></label><input id="ap" name="post" class="ltr" inputmode="numeric" value="' + esc(a.post || '') + '"></div></div>' +
      '<div class="grid2"><div class="field"><label for="ar">تحویل‌گیرنده</label><input id="ar" name="recv" value="' + esc(a.recv || (me() ? me().name : '')) + '"></div><div class="field"><label for="am">موبایل تحویل‌گیرنده</label><input id="am" name="rphone" class="ltr" inputmode="tel" value="' + esc(a.rphone || (me() ? fa(me().phone) : '')) + '"></div></div>' +
      '<p class="msg err" data-err></p><div class="actions" style="justify-content:flex-start;margin-top:4px"><button class="btn sm" type="submit">ذخیره‌ی آدرس</button><button class="btn sm ghost" type="button" data-a="addr-cancel">انصراف</button></div></form>';
  }
  function addrLine(a) { return DISTRICTS[a.district - 1] + '، ' + esc(a.addr) + (a.unit ? '، واحد ' + esc(fa(a.unit)) : ''); }
  function vCheckout(staff) {
    var u = me(), lines = S.cart.filter(function (l) { return isStaff(l) === !!staff; });
    if (!lines.length) { return vCart(); }
    var bad = lines.some(function (l) { return !open(l.ship); });
    if (bad) { return vCart(); }
    if (!CO.addr || !u.addresses.some(function (a) { return a.id === CO.addr; })) { var d = u.addresses.filter(function (a) { return a.def; })[0] || u.addresses[0]; CO.addr = d ? d.id : null; }
    var bal = balance(), t = calc(lines, CO.wallet && bal > 0, staff);
    var addrs = u.addresses.map(function (a) {
      return '<label class="radio-card' + (CO.addr === a.id ? ' on' : '') + '"><input type="radio" name="addr" data-a="addr" value="' + a.id + '"' + (CO.addr === a.id ? ' checked' : '') + '><span><b>' + esc(a.title || 'آدرس') + '</b><small>' + addrLine(a) + '</small><small>تحویل‌گیرنده: ' + esc(a.recv) + '، ' + esc(a.rphone) + '</small></span></label>';
    }).join('');
    var h = '<div class="progress"><span class="done"><i>۱</i>سبد</span><hr><span class="on"><i>۲</i>' + (staff ? 'آدرس و کد پرسنلی' : 'آدرس و پرداخت') + '</span><hr><span><i>۳</i>رسید</span></div>' +
      '<div class="page-h"><h1>' + (staff ? 'ثبت سفارش پرسنلی' : 'تکمیل سفارش') + '</h1>' + (staff ? staffTag() : '') + '</div><div class="two"><div>' +
      '<section class="box"><h2>آدرس تحویل</h2>' + (addrs || '<p class="muted">هنوز آدرسی ثبت نکردی.</p>') +
      (CO.newAddr || !u.addresses.length ? addrForm(null, 'addr-co') : '<button type="button" class="btn sm soft" data-a="addr-new">+ آدرس جدید</button>') + '</section>' +
      '<section class="box"><h2>روزهای ارسال</h2>' + t.groups.map(function (g) {
        return '<div class="ticket-h" style="border-radius:16px;margin-bottom:10px;border:0">' + calPage(g.ship, 'sm') + '<div><h2 style="font-size:19px">' + dayLabel(g.ship) + '</h2><p>' + g.lines.map(function (l) { return fa(l.qty) + ' × ' + lineTitle(l); }).join('، ') + '</p></div></div>';
      }).join('') + '<a class="link" href="#/cart">ویرایش سبد</a></section>' +
      (staff ? '</div><aside class="side"><form class="box" data-form="staff" novalidate><h2>سفارش پرسنلی</h2>' + staffRows(t.sub) +
        '<div class="field" style="margin-top:14px"><label for="pc">کد پرسنلی</label><input id="pc" name="pcode" class="ltr" autocomplete="off" value="' + esc(CO.pcode != null ? CO.pcode : (u.pcode || '')) + '">' + (CO.perr ? '<span class="err">' + CO.perr + '</span>' : '<span class="hint">سفارش با این کد به اسم شما ثبت می‌شه.</span>') + '</div>' +
        (CO.err ? '<p class="msg err">' + CO.err + '</p>' : '') +
        '<button class="btn wide" type="submit">ثبت سفارش پرسنلی</button><p class="small muted" style="margin:10px 0 0">این سفارش پرداخت در سایت نداره؛ بعد از ثبت، رسیدش رو می‌بینی.</p></form></aside></div>' : '') +
      (staff ? '' : '<section class="box"><h2>پرداخت</h2>' + (bal > 0 ? '<div class="switch"><span><b>استفاده از کیف پول</b><small>موجودی: ' + money(bal) + '</small></span><span class="toggle"><input type="checkbox" data-a="usewallet" aria-label="استفاده از موجودی کیف پول"' + (CO.wallet ? ' checked' : '') + '><span></span></span></div>' : '<p class="muted small">موجودی کیف پولت صفره.</p>') +
      '<label class="radio-card on" style="margin-top:12px"><input type="radio" checked><span><b>پرداخت آنلاین</b><small>با همه‌ی کارت‌های بانکی عضو شتاب</small></span></label></section></div>' +
      '<aside class="side"><div class="box"><h2>صورت‌حساب</h2>' + rows(t) + (t.cr && t.cr.err ? '<p class="msg err">کد تخفیف: ' + t.cr.err + '</p>' : '') +
      (CO.err ? '<p class="msg err">' + CO.err + '</p>' : '') +
      '<div style="margin-top:16px"><button type="button" class="btn wide" data-a="pay">' + (t.pay ? 'پرداخت ' + sep(t.pay) + ' تومان' : 'ثبت سفارش با کیف پول') + '</button></div>' +
      '<p class="small muted" style="margin:10px 0 0">با ثبت سفارش، شرایط ارسال رو می‌پذیری.</p></div></aside></div>');
    return h;
  }

  /* gateway (test) */
  function vPay(id) {
    var o = S.orders[id];
    if (!o || o.status !== 'pending') { return vNotFound(); }
    return '<div class="gw"><div class="gw-card"><div class="gw-top"><b>درگاه پرداخت</b><span>پذیرنده: پرشین فیش</span></div><div class="gw-test">نسخه‌ی آزمایشی؛ هیچ پولی جابه‌جا نمی‌شه</div><div class="gw-body">' +
      '<div class="gw-amount"><small>مبلغ قابل پرداخت</small><span class="price">' + sep(o.pay) + ' <small>تومان</small></span></div>' +
      '<dl><div><dt>شماره‌ی سفارش</dt><dd class="ltr">' + fa(o.id) + '</dd></div><div><dt>بابت</dt><dd>' + (o.kind === 'topup' ? 'افزایش موجودی کیف پول' : 'خرید از پرشین فیش') + '</dd></div></dl>' +
      '<p class="timer">زمان باقی‌مونده: <span data-timer>۱۰:۰۰</span></p>' +
      '<button type="button" class="btn wide ok" data-a="gw-ok" data-id="' + o.id + '">پرداخت موفق</button><button type="button" class="btn wide ghost" data-a="gw-fail" data-id="' + o.id + '">انصراف یا پرداخت ناموفق</button>' +
      '<p class="tiny">در نسخه‌ی اصلی، اینجا صفحه‌ی درگاه بانکی خودتون باز می‌شه و اطلاعات کارت فقط اونجا وارد می‌شه.</p></div></div></div>';
  }

  /* invoice */
  function invoice(o, u) {
    var ln = 0, lines = o.lines.map(function (l) {
      ln++;
      return '<tr><td class="hide-s">' + fa(ln) + '</td><td>' + esc(l.title) + '<small>' + esc(l.meta) + '، ارسال ' + dayLabel(l.ship) + '</small></td><td class="n">' + fa(l.qty) + '</td><td class="n hide-s">' + sep(l.unit) + '</td><td class="n">' + sep(l.unit * l.qty) + '</td></tr>';
    }).join('');
    var a = o.addr || {};
    return '<article class="invoice" id="invoice"><div class="inv-h"><div class="brand"><img src="img/logo.webp" alt=""><div><h2>' + (o.staff ? 'رسید سفارش پرسنلی' : 'فاکتور فروش') + '</h2><span class="small muted">پرشین فیش</span></div></div>' +
      '<dl><div><dt>شماره</dt><dd class="ltr">' + fa(o.id) + '</dd></div><div><dt>تاریخ</dt><dd>' + dmy(o.paidAt || o.created) + '</dd></div>' + (o.ref ? '<div><dt>کد پیگیری</dt><dd class="ltr">' + fa(o.ref) + '</dd></div>' : '') + (o.staff ? '<div><dt>کد پرسنلی</dt><dd class="ltr">' + esc(fa(o.pcode)) + '</dd></div>' : '') + '</dl></div>' +
      '<div class="parties"><div><b>' + (o.staff ? 'سفارش‌دهنده' : 'خریدار') + '</b>' + esc(u ? u.name : '') + '<br><span class="ltr">' + fa(o.phone) + '</span></div><div><b>تحویل</b>' + (a.addr ? addrLine(a) + '<br>تحویل‌گیرنده: ' + esc(a.recv) + '، ' + esc(a.rphone) : '') + '</div></div>' +
      '<table class="inv-t"><thead><tr><th class="hide-s">#</th><th>شرح</th><th class="n">تعداد</th><th class="n hide-s">قیمت واحد</th><th class="n">مبلغ (تومان)</th></tr></thead><tbody>' + lines + '</tbody></table>' +
      '<div class="inv-sum">' + (o.staff ? staffRows(o.sub) : rows({ sub: o.sub, disc: o.disc, ship: o.ship, wallet: o.wallet, pay: o.pay, groups: o.ships.map(function (s) { return { ship: s }; }) }, 'پرداخت‌شده از درگاه')) + '</div>' +
      (o.code ? '<p class="inv-note">کد تخفیف: <span class="ltr">' + esc(o.code) + '</span></p>' : '') +
      (o.staff ? '<p class="inv-note">این سفارش با کد پرسنلی ثبت شده و پرداخت در سایت نداشته.</p>' : '') +
      (o.status === 'paid' ? '<span class="stamp">پرداخت شد</span>' : o.status === 'registered' ? '<span class="stamp">ثبت شد</span>' : '') + '</article>';
  }
  function vDone(id) {
    var o = S.orders[id], u = me();
    if (!o || (o.status !== 'paid' && o.status !== 'registered') || !u || o.phone !== u.phone) { return vNotFound(); }
    var when = o.ships.map(dayLabel).join(' و ');
    return '<div class="result ok"><span class="mark">' + ICONS.check + '</span><h1>' + (o.staff ? 'سفارشت ثبت شد' : 'پرداخت موفق بود') + '</h1><p>' +
      (o.staff ? 'سفارش پرسنلی با کد <bdi dir="ltr">' + esc(fa(o.pcode)) + '</bdi> ثبت شد و پرداخت در سایت نداره. ماهی‌ها یک روز قبل از ارسال صید می‌شن و ' + when + ' روی یخ به دستت می‌رسن.'
        : 'سفارشت ثبت شد. ماهی‌ها یک روز قبل از ارسال صید می‌شن و ' + when + ' روی یخ به دستت می‌رسن.') + '</p>' +
      '<div class="actions"><button type="button" class="btn" data-a="print">' + (o.staff ? 'چاپ یا ذخیره‌ی رسید' : 'چاپ یا ذخیره‌ی فاکتور') + '</button><a class="btn ghost" href="#/account/orders/' + o.id + '">پیگیری سفارش</a></div></div>' + invoice(o, u);
  }
  function vFail(id) {
    var o = S.orders[id];
    if (!o) { return vNotFound(); }
    var top = o.kind === 'topup';
    return '<div class="result fail"><span class="mark">' + ICONS.x + '</span><h1>پرداخت ناموفق بود</h1><p>پرداخت انجام نشد یا لغو شد. ' + (top ? 'موجودی کیف پولت تغییری نکرده.' : 'سبد خریدت سر جاشه و می‌تونی دوباره پرداخت کنی.') + ' اگه مبلغی از حسابت کم شده، بانک خودکار برش می‌گردونه.</p>' +
      '<p class="small">شماره‌ی سفارش: <span class="ltr">' + fa(o.id) + '</span></p>' +
      '<div class="actions">' + (top ? '<a class="btn" href="#/account/wallet">برگشت به کیف پول</a>' : '<a class="btn" href="#/checkout">دوباره پرداخت کن</a><a class="btn ghost" href="#/cart">برگشت به سبد</a>') + '</div></div>';
  }
  function vInvoice(id) {
    var o = S.orders[id], u = me();
    if (!o || !u || o.phone !== u.phone) { return vNotFound(); }
    return '<div class="actions no-print" style="justify-content:space-between;margin:0 auto 14px;max-width:760px"><a class="link" href="#/account/orders/' + o.id + '">برگشت به سفارش</a><button type="button" class="btn sm" data-a="print">چاپ یا ذخیره</button></div>' + invoice(o, u);
  }

  /* account */
  var ACC = [['', 'خلاصه', 'home'], ['wallet', 'کیف پول', 'wallet'], ['invite', 'دعوت دوستان', 'gift'], ['orders', 'سفارش‌ها', 'box'], ['addresses', 'آدرس‌ها', 'pin'], ['profile', 'اطلاعات حساب', 'user']];
  var ADDR = { edit: null };
  function statusOf(o) {
    if (o.status === 'failed') { return ['ناموفق', 'fail', 0]; }
    if (o.status === 'pending') { return ['در انتظار پرداخت', '', 0]; }
    var now = Date.now(), last = msOf(o.ships[o.ships.length - 1]) - 3.5 * 3600e3, mon = last - DAY;
    if (now >= last + DAY) { return ['تحویل شد', 'done', 4]; }
    if (now >= last) { return ['ارسال شد', 'ship', 3]; }
    if (now >= mon) { return ['صید و بسته‌بندی', 'ship', 2]; }
    return [o.staff ? 'ثبت شد، پرسنلی' : 'ثبت شد', 'paid', 1];
  }
  function vAccount(tab, id) {
    var u = me();
    var nav = '<nav class="acc-nav" aria-label="بخش‌های حساب">' + ACC.map(function (a) { return '<a href="#/account' + (a[0] ? '/' + a[0] : '') + '" class="' + (tab === a[0] ? 'on' : '') + '">' + ICONS[a[2]] + a[1] + '</a>'; }).join('') + '</nav>';
    var body = '';
    var sample = u.sample ? '<p class="sample">برای اینکه بخش‌ها رو ببینی، این حساب با چند سفارش و تراکنش نمونه پر شده.</p>' : '';
    if (tab === '') {
      var os = myOrders().filter(function (o) { return o.status === 'paid' || o.status === 'registered'; }), next = os.filter(function (o) { return statusOf(o)[2] < 4; })[0];
      body = '<div class="hello"><h1>سلام ' + esc(u.name.split(' ')[0]) + '</h1></div>' + sample + walletCard(u) +
        '<div class="tiles"><a class="tile" href="#/account/orders"><small>سفارش‌ها</small><b>' + fa(os.length) + '</b></a><a class="tile" href="#/account/addresses"><small>آدرس‌ها</small><b>' + fa(u.addresses.length) + '</b></a></div>' + refBanner() +
        (next ? '<div class="sec-h"><h2>سفارش در جریان</h2></div>' + orderCard(next) : '<div class="sec-h"><h2>ارسال بعدی</h2></div><a class="ocard" href="#/">' + calPage(shipDates()[0], 'sm') + '<div><h3>' + dayLabel(shipDates()[0]) + '</h3><small>مهلت سفارش: ' + cutLabel(shipDates()[0]) + '</small></div><span class="go btn sm">سفارش</span></a>');
    } else if (tab === 'wallet') {
      body = '<div class="page-h"><h1>کیف پول</h1></div>' + sample + walletCard(u, true) +
        '<div class="box" style="margin-top:14px" id="topup"><h2>افزایش موجودی</h2><div class="amounts">' + [200000, 500000, 1000000, 2000000].map(function (v) { return '<button type="button" class="chip" data-a="topup" data-v="' + v + '"><b>' + sep(v) + '</b><small>تومان</small></button>'; }).join('') + '</div><p class="small muted" style="margin:0">پرداخت از درگاه بانکی انجام می‌شه و موجودی فوراً اضافه می‌شه.</p></div>' +
        '<div class="box" style="margin-top:14px"><h2>کیف پول چطور کار می‌کنه؟</h2><div class="trust" style="margin-top:0;font-size:14.5px"><div>' + ICONS.gift + 'هدیه‌ی عضویت و برگشت‌ها اینجا جمع می‌شن.</div><div>' + ICONS.user + 'برای هر دوستی که دعوت کنی و اولین خریدش رو انجام بده، ' + sep(CFG.referralReward) + ' تومان می‌گیری.</div><div>' + ICONS.wallet + 'موقع پرداخت، تمام یا بخشی از مبلغ رو از کیف پول بده.</div></div></div>' +
        '<div class="sec-h"><h2>تراکنش‌ها</h2></div>' + txList(u);
    } else if (tab === 'invite') {
      var link = location.href.split('#')[0] + '#/r/' + myCode(u);
      var msg = 'ماهی تازه‌ی رودخونه‌ای از پرشین فیش؛ با این لینک عضو شو و ' + sep(CFG.signupGift) + ' تومان هدیه بگیر: ';
      var inv = (u.invites || []).map(function (i) { var f = S.users[i.phone]; return { name: i.name, phone: i.phone, at: i.at, bought: i.sample ? i.bought : !!(f && f.refDone), sample: i.sample }; });
      var got = inv.filter(function (i) { return i.bought; }).length;
      body = '<div class="page-h"><h1>دعوت دوستان</h1></div>' + sample +
        '<section class="gift ref"><span class="gi">' + ICONS.gift + '</span><div><h2>' + sep(CFG.referralReward) + ' تومان برای هر دوست</h2><p>دوستت با لینک تو عضو می‌شه و ' + sep(CFG.signupGift) + ' تومان هدیه می‌گیره. با اولین خریدش، ' + sep(CFG.referralReward) + ' تومان به کیف پول تو اضافه می‌شه.</p></div></section>' +
        '<div class="box" style="margin-top:14px"><h2>لینک دعوت تو</h2><div class="code"><input id="reflink" readonly class="ltr" value="' + esc(link) + '" aria-label="لینک دعوت"><button type="button" class="btn ink" data-a="copy-link">کپی</button></div>' +
        '<p class="small muted" style="margin:10px 0 0">کد معرف تو: <bdi dir="ltr" class="refcode">' + esc(myCode(u)) + '</bdi></p>' +
        '<div class="share">' + (navigator.share ? '<button type="button" class="btn sm" data-a="share">فرستادن لینک</button>' : '') +
        '<a class="btn sm soft" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(msg + link) + '">واتساپ</a>' +
        '<a class="btn sm soft" target="_blank" rel="noopener" href="https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(msg) + '">تلگرام</a></div></div>' +
        '<div class="sec-h"><h2>چطور کار می‌کنه؟</h2></div><div class="steps">' +
        '<div class="step"><span class="n">۱</span><div><h3>لینک رو بفرست</h3><p>لینک یا کد معرفت رو برای دوستات بفرست.</p></div></div>' +
        '<div class="step"><span class="n">۲</span><div><h3>دوستت عضو می‌شه</h3><p>با لینک تو عضو می‌شه و ' + sep(CFG.signupGift) + ' تومان هدیه‌ی عضویت می‌گیره.</p></div></div>' +
        '<div class="step"><span class="n">۳</span><div><h3>تو پاداش می‌گیری</h3><p>با اولین خرید دوستت، ' + sep(CFG.referralReward) + ' تومان به کیف پولت اضافه می‌شه.</p></div></div></div>' +
        '<div class="tiles"><div class="tile"><small>دوست‌های دعوت‌شده</small><b>' + fa(inv.length) + '</b></div><div class="tile"><small>پاداش گرفتی</small><b>' + sep(got * CFG.referralReward) + ' <small>تومان</small></b></div></div>' +
        '<div class="sec-h"><h2>دوست‌هایی که دعوت کردی</h2></div>' +
        (inv.length ? '<div class="txs">' + inv.map(function (i) {
          return '<div class="tx ' + (i.bought ? 'in' : 'wait') + '"><span class="ic">' + ICONS.user + '</span><div><b>' + esc(i.name) + '</b><small>عضو شد ' + dmy(i.at) + '، <bdi dir="ltr">' + fa(i.phone.slice(0, 4) + '***' + i.phone.slice(-4)) + '</bdi></small></div><span class="pill ' + (i.bought ? 'done' : '') + '">' + (i.bought ? sep(CFG.referralReward) + '+ تومان' : 'منتظر اولین خرید') + '</span></div>';
        }).join('') + '</div>' : '<p class="muted">هنوز کسی با لینک تو عضو نشده.</p>');
    } else if (tab === 'orders' && id) {
      var o = S.orders[id];
      if (!o || o.phone !== u.phone) { body = vNotFound(); } else {
        var st = statusOf(o);
        body = '<nav class="crumb"><a href="#/account/orders">سفارش‌ها</a> / <span class="ltr">' + fa(o.id) + '</span></nav><div class="page-h"><h1>سفارش <span class="ltr">' + fa(o.id) + '</span></h1><span class="pill ' + st[1] + '">' + st[0] + '</span></div>' +
          (o.status === 'paid' || o.status === 'registered' ? '<div class="box"><div class="timeline">' + ['ثبت شد', 'صید و بسته‌بندی', 'ارسال شد', 'تحویل شد'].map(function (s, i) { return '<div class="' + (i < st[2] ? 'on' : '') + '">' + s + '</div>'; }).join('') + '</div></div>' : '') +
          o.ships.map(function (sh) {
            return '<section class="ticket" style="margin-top:14px"><div class="ticket-h">' + calPage(sh, 'sm') + '<div><h2>ارسال ' + dayLabel(sh) + '</h2><p>' + addrLine(o.addr) + '</p></div></div>' + o.lines.filter(function (l) { return l.ship === sh; }).map(function (l) {
              return '<div class="line">' + thumb(l.pid) + '<div><h3>' + esc(l.title) + '</h3><div class="meta">' + fa(l.qty) + ' عدد، ' + esc(l.meta) + '</div></div><div class="lp"><span class="price">' + sep(l.unit * l.qty) + '</span></div></div>';
            }).join('') + '</section>';
          }).join('') +
          '<div class="box" style="margin-top:14px">' + (o.staff ? staffRows(o.sub, o.pcode) : rows(o, o.status === 'paid' ? 'پرداخت‌شده' : 'مبلغ')) + '<div class="actions" style="justify-content:flex-start">' + (o.status === 'paid' || o.status === 'registered' ? '<a class="btn sm" href="#/invoice/' + o.id + '">' + (o.staff ? 'رسید' : 'فاکتور') + '</a>' : '') + '</div></div>';
      }
    } else if (tab === 'orders') {
      var list = myOrders();
      body = '<div class="page-h"><h1>سفارش‌ها</h1></div>' + sample + (list.length ? '<div class="orders">' + list.map(orderCard).join('') + '</div>' : '<div class="empty"><img src="img/box0.webp" alt=""><h1>هنوز سفارشی نداری</h1><a class="btn" href="#/">رفتن به محصولات</a></div>');
    } else if (tab === 'addresses') {
      body = '<div class="page-h"><h1>آدرس‌ها</h1>' + (ADDR.edit ? '' : '<button type="button" class="btn sm soft" data-a="addr-add">+ آدرس جدید</button>') + '</div>' +
        (ADDR.edit === 'new' ? addrForm(null, 'addr-acc') : '') +
        u.addresses.map(function (a) {
          if (ADDR.edit === a.id) { return addrForm(a, 'addr-acc'); }
          return '<div class="addr"><h3>' + esc(a.title || 'آدرس') + (a.def ? '<span class="pill paid">پیش‌فرض</span>' : '') + '</h3><p>' + addrLine(a) + '</p><p>تحویل‌گیرنده: ' + esc(a.recv) + '، <span class="ltr">' + esc(a.rphone) + '</span></p><div class="acts">' +
            '<button type="button" class="link" data-a="addr-edit" data-id="' + a.id + '">ویرایش</button>' + (a.def ? '' : '<button type="button" class="link" data-a="addr-def" data-id="' + a.id + '">پیش‌فرض کن</button>') + '<button type="button" class="link red" data-a="addr-del" data-id="' + a.id + '">حذف</button></div></div>';
        }).join('') + (!u.addresses.length && !ADDR.edit ? '<p class="muted">هنوز آدرسی ثبت نکردی.</p>' : '');
    } else if (tab === 'profile') {
      body = '<div class="page-h"><h1>اطلاعات حساب</h1></div><form class="box" data-form="profile"><div class="field"><label for="pn">نام و نام خانوادگی</label><input id="pn" name="name" value="' + esc(u.name) + '"></div>' +
        '<div class="field"><label>شماره موبایل</label><input class="ltr" value="' + fa(u.phone) + '" disabled><span class="hint">ورود با همین شماره و کد پیامکی انجام می‌شه.</span></div>' +
        '<div class="switch" style="margin-bottom:14px"><span><b>یادآوری پیامکی هر هفته</b><small>قبل از بسته شدن سفارش‌های هر ارسال</small></span><span class="toggle"><input type="checkbox" name="sms" aria-label="یادآوری پیامکی"' + (u.sms ? ' checked' : '') + '><span></span></span></div>' +
        '<button class="btn sm" type="submit">ذخیره</button></form><div class="box"><button type="button" class="btn sm ghost" data-a="logout">خروج از حساب</button></div>';
    }
    return '<div class="acc">' + nav + '<div>' + body + '</div></div>';
  }
  function walletCard(u, noLink) {
    return '<div class="walletcard"><small>موجودی کیف پول</small><span class="price">' + sep(balance(u)) + ' <small>تومان</small></span><div class="row">' +
      (noLink ? '<a class="btn" href="#topup" data-a="scroll-topup">افزایش موجودی</a>' : '<a class="btn" href="#/account/wallet">جزئیات کیف پول</a>') + '<a class="btn ghost" href="#/">خرید</a></div></div>';
  }
  function txList(u) {
    var tx = u.tx.slice().sort(function (a, b) { return b.at - a.at; });
    if (!tx.length) { return '<p class="muted">هنوز تراکنشی نداری.</p>'; }
    return '<div class="txs">' + tx.map(function (t) {
      var inn = t.amt > 0;
      return '<div class="tx ' + (inn ? 'in' : 'out') + '"><span class="ic">' + (inn ? ICONS.plus : ICONS.minus) + '</span><div><b>' + esc(t.desc) + '</b><small>' + dmy(t.at) + (t.ref ? '، <span class="ltr">' + fa(t.ref) + '</span>' : '') + '</small></div><span class="amt">' + (inn ? '+' : '−') + sep(Math.abs(t.amt)) + '</span></div>';
    }).join('') + '</div>';
  }
  function orderCard(o) {
    var st = statusOf(o);
    return '<a class="ocard" href="#/account/orders/' + o.id + '">' + calPage(o.ships[0], 'sm') + '<div><h3>سفارش <span class="ltr">' + fa(o.id) + '</span></h3><small>' + o.lines.map(function (l) { return fa(l.qty) + ' × ' + l.title; }).join('، ') + '</small><span class="pill ' + st[1] + '">' + st[0] + '</span></div><span class="price">' + sep(o.before) + '</span></a>';
  }
  function vNotFound() { return '<div class="empty"><h1>اینجا چیزی پیدا نشد</h1><a class="btn" href="#/">برگشت به محصولات</a></div>'; }

  /* ================= actions ================= */
  function toast(html, ms) {
    var el = $('#toast'); el.innerHTML = html; el.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('show'); }, ms || 3200);
  }
  function addToCart(pid) {
    var s = sel(pid), l = { pid: pid, sp: s.sp, size: PRODUCTS[pid].kind === 'whole' ? s.size : 0, clean: PRODUCTS[pid].kind === 'whole' ? s.clean : false, ship: s.ship, qty: s.qty };
    var k = keyOf(l), ex = S.cart.filter(function (x) { return keyOf(x) === k; })[0];
    if (ex) { ex.qty += l.qty; } else { S.cart.push(l); }
    save(); chrome();
    toast('<span>' + lineTitle(l) + ' برای ' + dayLabel(l.ship) + ' به سبد اضافه شد' + (isStaff(l) ? '؛ سفارش پرسنلی جدا ثبت می‌شه' : '') + '.</span><a href="#/cart">دیدن سبد</a>');
  }
  function newCode() { var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', c = 'PF'; for (var i = 0; i < 5; i++) { c += a[Math.floor(Math.random() * a.length)]; } return c; }
  function byCode(c) { for (var k in S.users) { if (S.users[k].code === c) { return S.users[k]; } } return null; }
  function myCode(u) { if (!u.code) { u.code = newCode(); save(); } return u.code; }
  function cleanCode(c) { return en(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function login(phone, name, ref) {
    var u = S.users[phone];
    if (!u) {
      u = S.users[phone] = { phone: phone, name: name, addresses: [], tx: [], sms: true, created: Date.now(), code: newCode(), invites: [] };
      seed(u);
      var code = cleanCode(ref);
      if (code && code !== u.code) {
        u.refCode = code;
        var r = byCode(code);
        if (r) { u.ref = r.phone; (r.invites = r.invites || []).push({ phone: phone, name: name, at: Date.now() }); }
      }
      S.ref = null;
    }
    S.user = phone; save();
  }
  function seed(u) {
    var today = tehranNow().day, lastTue = today - (((new Date(today).getUTCDay() - 2 + 7) % 7) || 7) * DAY, ship1 = lastTue - 14 * DAY, ship2 = lastTue;
    u.sample = true;
    if (CFG.signupGift) { addTx(u, CFG.signupGift, 'هدیه‌ی عضویت', ship1 - 6 * DAY); }
    u.addresses.push({ id: uid('A'), title: 'خونه (نمونه)', district: 3, addr: 'خیابان ملاصدرا، کوچه‌ی نمونه، پلاک ۱۲', unit: '۴', post: '', recv: u.name, rphone: fa(u.phone), def: true });
    var a = u.addresses[0];
    var l1 = { pid: 'f600', sp: 'trout', size: 0, clean: false, ship: iso(ship1), qty: 2 };
    var l2 = { pid: 'f1200', sp: 'trout', size: 0, clean: false, ship: iso(ship1), qty: 1 };
    var o1 = mkOrder(u, [l1, l2], a, null, 0); o1.created = ship1 - 4 * DAY; o1.paidAt = o1.created; o1.status = 'paid'; o1.ref = '48213977';
    if (CFG.referralReward) {
      u.invites = [{ name: 'مریم رضایی', phone: '09121112233', at: ship1 - 3 * DAY, bought: true, sample: true }, { name: 'علی کریمی', phone: '09351234567', at: ship2 - DAY, bought: false, sample: true }];
      addTx(u, CFG.referralReward, 'پاداش دعوت از مریم', ship1 + DAY);
    }
    var l3 = { pid: 'f1200', sp: 'salmon', size: 0, clean: false, ship: iso(ship2), qty: 1 };
    var o2 = mkOrder(u, [l3], a, null, CFG.signupGift); o2.created = ship2 - 3 * DAY; o2.paidAt = o2.created; o2.status = 'paid'; o2.ref = '50771204';
    if (o2.wallet) { addTx(u, -o2.wallet, 'پرداخت سفارش', o2.created, o2.id); }
    o1.sample = o2.sample = true; S.orders[o1.id] = o1; S.orders[o2.id] = o2;
  }
  function mkOrder(u, lines, addr, code, walletWanted, staff) {
    var keep = S.code; S.code = code;
    var t = calc(lines, false, staff); S.code = keep;
    var w = Math.min(walletWanted || 0, t.before);
    return {
      id: uid('PF-'), kind: 'order', phone: u.phone, created: Date.now(), status: 'pending', code: code,
      lines: lines.map(function (l) { return { pid: l.pid, sp: l.sp, size: l.size, clean: l.clean, ship: l.ship, qty: l.qty, unit: unit(l), title: lineTitle(l), meta: lineMeta(l) }; }),
      ships: t.groups.map(function (g) { return g.ship; }), sub: t.sub, disc: t.disc, ship: t.ship, before: t.before, wallet: w, pay: t.before - w,
      addr: JSON.parse(JSON.stringify(addr))
    };
  }
  function pay() {
    var u = me(), a = u.addresses.filter(function (x) { return x.id === CO.addr; })[0];
    if (!a) { CO.err = 'اول یه آدرس تحویل انتخاب یا اضافه کن.'; render(true); return; }
    var lines = S.cart.filter(function (l) { return !isStaff(l); });
    var useW = CO.wallet && balance() > 0, t = calc(lines, useW);
    var code = S.code && t.cr && !t.cr.err ? S.code : null;
    var o = mkOrder(u, lines, a, code, useW ? t.wallet : 0);
    CO.err = ''; S.orders[o.id] = o; save();
    if (o.pay === 0) { complete(o.id); location.hash = '#/done/' + o.id; } else { location.hash = '#/pay/' + o.id; }
  }
  // staff order: personnel code, no payment
  function placeStaff(pcodeRaw) {
    var u = me(), a = u.addresses.filter(function (x) { return x.id === CO.addr; })[0], lines = S.cart.filter(isStaff);
    var pc = en(pcodeRaw || '').toUpperCase().replace(/\s/g, '');
    CO.pcode = pcodeRaw; CO.err = ''; CO.perr = '';
    if (!a) { CO.err = 'اول یه آدرس تحویل انتخاب یا اضافه کن.'; render(true); return; }
    if (!/^[A-Z0-9]{3,12}$/.test(pc)) { CO.perr = pc ? 'کد پرسنلی باید ۳ تا ۱۲ رقم یا حرف باشه.' : 'کد پرسنلی رو بنویس.'; render(true); setTimeout(function () { var i = $('#pc'); if (i) { i.focus(); } }, 30); return; }
    if (CFG.staffCodes.length && CFG.staffCodes.indexOf(pc) < 0) { CO.perr = 'این کد پرسنلی پیدا نشد.'; render(true); return; }
    var o = mkOrder(u, lines, a, null, 0, true);
    o.staff = true; o.pcode = pc; o.status = 'registered'; o.paidAt = Date.now(); o.pay = 0;
    u.pcode = pc; S.orders[o.id] = o; S.cart = S.cart.filter(function (l) { return !isStaff(l); }); CO.pcode = null; save();
    location.hash = '#/done/' + o.id;
  }
  function complete(id) {
    var o = S.orders[id], u = S.users[o.phone];
    o.status = 'paid'; o.paidAt = Date.now(); o.ref = String(Math.floor(10000000 + Math.random() * 89999999));
    if (o.kind === 'topup') { addTx(u, o.pay, 'افزایش موجودی', o.paidAt, o.ref); }
    else {
      if (o.wallet) { addTx(u, -o.wallet, 'پرداخت سفارش', o.paidAt, o.id); }
      if (u.ref && !u.refDone && CFG.referralReward) { var r = S.users[u.ref]; if (r) { addTx(r, CFG.referralReward, 'پاداش دعوت از ' + u.name.split(' ')[0], o.paidAt); } }
      u.refDone = true; S.cart = S.cart.filter(isStaff); S.code = null;
    }
    save();
  }

  /* ================= router ================= */
  var current = '';
  function parse() {
    var h = location.hash.replace(/^#\/?/, ''), qi = h.indexOf('?'), q = {};
    if (qi >= 0) { h.slice(qi + 1).split('&').forEach(function (kv) { var p = kv.split('='); q[p[0]] = decodeURIComponent(p[1] || ''); }); h = h.slice(0, qi); }
    return { parts: h.split('/').filter(Boolean), q: q, raw: location.hash };
  }
  function needLogin(next) { if (me()) { return false; } LOGIN.step = 'phone'; LOGIN.err = ''; location.replace('#/login?next=' + encodeURIComponent(next)); return true; }
  function render(keep) {
    var r = parse(), p = r.parts, html = '', nav = 'home', title = 'فروشگاه';
    document.body.classList.remove('has-buybar');
    switch (p[0]) {
      case undefined: html = vHome(); break;
      case 'p': html = vProduct(p[1]); nav = ''; title = PRODUCTS[p[1]] ? PRODUCTS[p[1]].title : title; document.body.classList.add('has-buybar'); break;
      case 'cart': html = vCart(); nav = 'cart'; title = 'سبد خرید'; break;
      case 'checkout': if (needLogin('/' + p.join('/'))) { return; } html = vCheckout(p[1] === 'staff'); nav = 'cart'; title = p[1] === 'staff' ? 'ثبت سفارش پرسنلی' : 'تکمیل سفارش'; break;
      case 'login': if (me()) { location.replace('#' + (r.q.next || '/account')); return; } html = vLogin(r.q.next); nav = 'account'; title = 'ورود'; break;
      case 'pay': html = vPay(p[1]); nav = ''; title = 'درگاه پرداخت'; break;
      case 'done': html = vDone(p[1]); nav = ''; title = S.orders[p[1]] && S.orders[p[1]].staff ? 'سفارش ثبت شد' : 'پرداخت موفق'; break;
      case 'fail': html = vFail(p[1]); nav = ''; title = 'پرداخت ناموفق'; break;
      case 'invoice': if (needLogin('/invoice/' + p[1])) { return; } html = vInvoice(p[1]); nav = 'account'; title = 'فاکتور'; break;
      case 'account': if (needLogin('/' + p.join('/'))) { return; } html = vAccount(p[1] || '', p[2]); nav = p[1] === 'wallet' ? 'wallet' : 'account'; title = 'حساب کاربری'; break;
      case 'faq': html = vFaq(); nav = 'faq'; title = 'سوال‌های پرتکرار'; break;
      case 'r':
        if (!me()) { S.ref = cleanCode(p[1]); save(); }
        location.replace('#/');
        setTimeout(function () { toast(me() ? 'تو قبلاً عضو شدی؛ لینک دعوت برای دوستای جدیده.' : 'دعوت دوستت فعال شد؛ عضو شو و ' + sep(CFG.signupGift) + ' تومان هدیه بگیر.', 4500); }, 80);
        return;
      default: html = vNotFound();
    }
    var view = $('#view');
    view.innerHTML = html;
    document.title = 'پرشین فیش | ' + title;
    [].forEach.call(document.querySelectorAll('[data-nav]'), function (a) { a.classList.toggle('on', a.getAttribute('data-nav') === nav); });
    chrome();
    if (!keep && r.raw !== current) { window.scrollTo(0, 0); view.focus({ preventScroll: true }); }
    current = r.raw;
    startTimer();
  }
  function chrome() {
    var n = cartCount();
    ['#cartCount', '#cartCount2'].forEach(function (s) { var el = $(s); el.textContent = fa(n); el.hidden = !n; });
    var u = me(); $('#who').textContent = u ? u.name.split(' ')[0] : 'ورود';
    var gt = !u && CFG.signupGift; $('#giftTag').hidden = !gt; $('#giftTag2').hidden = !gt;
    if (gt) { $('#giftTag').textContent = fa(CFG.signupGift / 1000) + ' هزار هدیه'; }
    var t = shipDates()[0];
    $('#strip').innerHTML = 'سفارش <b>' + dayLabel(t) + '</b><span class="strip-cut"> تا ' + cutShort(t) + '</span>؛ ' + left(t) + ' مونده';
  }
  var timerId = 0;
  function startTimer() {
    clearInterval(timerId);
    var el = $('[data-timer]'), end = Date.now() + 600e3;
    timerId = setInterval(function () {
      if (el && document.body.contains(el)) { var s = Math.max(0, Math.round((end - Date.now()) / 1000)); el.textContent = fa(Math.floor(s / 60)) + ':' + fa(String(s % 60).padStart(2, '0')); }
      if (Date.now() % 60000 < 1000) { chrome(); var c = $('[data-left]'); if (c) { c.textContent = left(c.getAttribute('data-left')); } }
    }, 1000);
  }

  /* ================= events ================= */
  document.addEventListener('click', function (e) {
    if (e.target.closest('.skip')) { e.preventDefault(); $('#view').focus(); return; }
    var b = e.target.closest('[data-a]'); if (!b) { return; }
    var a = b.getAttribute('data-a'), v = b.getAttribute('data-v'), k = b.getAttribute('data-k'), p = parse().parts, s;
    if (b.tagName === 'SELECT' || (b.tagName === 'INPUT' && b.type !== 'radio')) { return; }
    switch (a) {
      case 'sp': sel(p[1]).sp = v; render(true); break;
      case 'size': sel(p[1]).size = +v; render(true); break;
      case 'qty+': s = sel(p[1]); s.qty = Math.min(20, s.qty + 1); render(true); break;
      case 'qty-': s = sel(p[1]); s.qty = Math.max(1, s.qty - 1); render(true); break;
      case 'day': sel(p[1]).ship = v; render(true); break;
      case 'add': addToCart(p[1]); break;
      case 'cq+': case 'cq-':
        S.cart.forEach(function (l) { if (keyOf(l) === k) { l.qty = Math.max(0, Math.min(20, l.qty + (a === 'cq+' ? 1 : -1))); } });
        S.cart = S.cart.filter(function (l) { return l.qty > 0; }); save(); render(true); break;
      case 'crm': S.cart = S.cart.filter(function (l) { return keyOf(l) !== k; }); save(); render(true); toast('از سبد حذف شد.'); break;
      case 'code-rm': S.code = null; save(); render(true); break;
      case 'addr': CO.addr = b.value; render(true); break;
      case 'addr-new': CO.newAddr = true; render(true); break;
      case 'addr-cancel': CO.newAddr = false; ADDR.edit = null; render(true); break;
      case 'pay': pay(); break;
      case 'gw-ok': s = S.orders[b.getAttribute('data-id')]; complete(s.id); if (s.kind === 'topup') { location.hash = '#/account/wallet'; setTimeout(function () { toast(sep(s.pay) + ' تومان به کیف پولت اضافه شد.'); }, 50); } else { location.hash = '#/done/' + s.id; } break;
      case 'gw-fail': s = S.orders[b.getAttribute('data-id')]; s.status = 'failed'; save(); location.hash = '#/fail/' + s.id; break;
      case 'print': window.print(); break;
      case 'copy-link': (function () {
        var inp = $('#reflink'), txt = inp.value;
        var done = function () { toast('لینک دعوت کپی شد.'); };
        if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(done, function () { inp.select(); try { document.execCommand('copy'); done(); } catch (er) { } }); }
        else { inp.select(); try { document.execCommand('copy'); done(); } catch (er) { } }
      })(); break;
      case 'share': (function () {
        var link = $('#reflink').value;
        navigator.share({ title: 'پرشین فیش', text: 'ماهی تازه‌ی رودخونه‌ای از پرشین فیش؛ با این لینک عضو شو و ' + sep(CFG.signupGift) + ' تومان هدیه بگیر.', url: link }).catch(function () { });
      })(); break;
      case 'lback': LOGIN.step = 'phone'; LOGIN.err = ''; render(true); break;
      case 'logout': S.user = null; save(); location.hash = '#/'; toast('از حساب خارج شدی.'); break;
      case 'topup': s = { id: uid('TU-'), kind: 'topup', phone: me().phone, created: Date.now(), status: 'pending', pay: +v }; S.orders[s.id] = s; save(); location.hash = '#/pay/' + s.id; break;
      case 'scroll-topup': e.preventDefault(); $('#topup').scrollIntoView({ behavior: 'smooth' }); break;
      case 'addr-add': ADDR.edit = 'new'; render(true); break;
      case 'addr-edit': ADDR.edit = b.getAttribute('data-id'); render(true); break;
      case 'addr-def': me().addresses.forEach(function (x) { x.def = x.id === b.getAttribute('data-id'); }); save(); render(true); break;
      case 'addr-del': if (window.confirm('این آدرس حذف بشه؟')) { var u = me(); u.addresses = u.addresses.filter(function (x) { return x.id !== b.getAttribute('data-id'); }); if (u.addresses.length && !u.addresses.some(function (x) { return x.def; })) { u.addresses[0].def = true; } save(); render(true); } break;
    }
  });
  document.addEventListener('change', function (e) {
    var b = e.target, a = b.getAttribute('data-a'), p = parse().parts;
    if (a === 'clean') { sel(p[1]).clean = b.checked; render(true); }
    if (a === 'usewallet') { CO.wallet = b.checked; render(true); }
    if (a === 'addr') { CO.addr = b.value; render(true); }
    if (a === 'cship') {
      var from = b.getAttribute('data-from'), to = b.value;
      var onlyStaff = b.getAttribute('data-staff') === '1';
      S.cart.forEach(function (l) { if (l.ship === from && isStaff(l) === onlyStaff) { l.ship = to; } });
      var merged = {}; S.cart.forEach(function (l) { var kk = keyOf(l); if (merged[kk]) { merged[kk].qty += l.qty; } else { merged[kk] = l; } });
      S.cart = Object.keys(merged).map(function (kk) { return merged[kk]; }); save(); render(true); toast('روز ارسال به ' + dayLabel(to) + ' تغییر کرد.');
    }
  });
  function phoneOf(v) { v = en(v).replace(/\D/g, ''); if (v.indexOf('98') === 0 && v.length === 12) { v = '0' + v.slice(2); } if (v.length === 10 && v[0] === '9') { v = '0' + v; } return /^09\d{9}$/.test(v) ? v : null; }
  document.addEventListener('submit', function (e) {
    var f = e.target, kind = f.getAttribute('data-form'); if (!kind) { return; }
    e.preventDefault();
    var fd = {}; [].forEach.call(f.elements, function (el) { if (el.name) { fd[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim(); } });
    var next = f.getAttribute('data-next') || '/account';
    if (kind === 'remind') {
      var ph = phoneOf(fd.phone || '');
      if (!ph) { toast('شماره موبایل رو درست وارد کن، مثل ۰۹۱۲۳۴۵۶۷۸۹'); return; }
      if (S.leads.indexOf(ph) < 0) { S.leads.push(ph); save(); }
      f.reset(); toast('ثبت شد؛ هر هفته قبل از بسته شدن سفارش‌ها یادت می‌ندازیم.');
    } else if (kind === 'code') {
      var c = en(fd.code || '').toUpperCase().replace(/\s/g, '');
      if (!c) { return; }
      S.code = c; save(); render(true);
      var t = calc(S.cart, false); toast(t.cr && !t.cr.err ? 'کد تخفیف اعمال شد.' : 'کد تخفیف اعمال نشد.');
    } else if (kind === 'lphone') {
      var p2 = phoneOf(fd.phone || '');
      if (!p2) { LOGIN.err = 'شماره موبایل باید ۱۱ رقم و با ۰۹ شروع بشه.'; LOGIN.phone = fd.phone; render(true); return; }
      LOGIN.phone = p2; LOGIN.code = String(Math.floor(10000 + Math.random() * 89999)); LOGIN.step = 'code'; LOGIN.err = ''; render(true);
      setTimeout(function () { var i = $('#otp'); if (i) { i.focus(); } }, 50);
    } else if (kind === 'lcode') {
      if (en(fd.code || '') !== LOGIN.code) { LOGIN.err = 'کد درست نیست.'; render(true); return; }
      if (S.users[LOGIN.phone]) { login(LOGIN.phone); LOGIN.step = 'phone'; location.hash = '#' + next; toast('خوش برگشتی!'); }
      else { LOGIN.step = 'name'; LOGIN.err = ''; render(true); setTimeout(function () { var i = $('#nm'); if (i) { i.focus(); } }, 50); }
    } else if (kind === 'lname') {
      var fieldErr = function (id, msg) { var el = f.querySelector('#' + id), box = el.parentNode, e = box.querySelector('.err'); if (!e) { e = document.createElement('span'); e.className = 'err'; box.appendChild(e); } e.textContent = msg; el.focus(); };
      if ((fd.name || '').trim().length < 2) { fieldErr('nm', 'اسمت رو بنویس.'); return; }
      var rc = cleanCode(fd.ref);
      if (rc && !byCode(rc)) { fieldErr('rf', 'این کد معرف پیدا نشد؛ درستش کن یا خالی بذار.'); return; }
      login(LOGIN.phone, fd.name.trim(), rc); LOGIN.step = 'phone'; location.hash = '#' + next;
      toast(CFG.signupGift ? 'حسابت ساخته شد و ' + sep(CFG.signupGift) + ' تومان هدیه به کیف پولت اضافه شد.' : 'حسابت ساخته شد.');
    } else if (kind === 'addr-co' || kind === 'addr-acc') {
      var errEl = f.querySelector('[data-err]');
      var rp = phoneOf(fd.rphone || '');
      if (!fd.addr || fd.addr.length < 8) { errEl.textContent = 'نشانی رو کامل بنویس.'; return; }
      if (!fd.recv) { errEl.textContent = 'اسم تحویل‌گیرنده رو بنویس.'; return; }
      if (!rp) { errEl.textContent = 'موبایل تحویل‌گیرنده درست نیست.'; return; }
      var u = me(), id = f.getAttribute('data-id'), rec = { title: fd.title || 'آدرس', district: +fd.district, addr: fd.addr, unit: fd.unit, post: en(fd.post || ''), recv: fd.recv, rphone: fa(rp) };
      if (id) { u.addresses.forEach(function (x) { if (x.id === id) { Object.assign(x, rec); } }); }
      else { rec.id = uid('A'); rec.def = !u.addresses.length; u.addresses.push(rec); if (kind === 'addr-co') { CO.addr = rec.id; } }
      CO.newAddr = false; ADDR.edit = null; save(); render(true); toast('آدرس ذخیره شد.');
    } else if (kind === 'staff') {
      placeStaff(fd.pcode);
    } else if (kind === 'profile') {
      var me2 = me(); if ((fd.name || '').length >= 2) { me2.name = fd.name; } me2.sms = !!fd.sms; save(); render(true); toast('ذخیره شد.');
    }
  });
  addEventListener('hashchange', function () { render(false); });
  addEventListener('storage', function (e) { if (e.key === KEY) { S = load(); render(true); } });
  render(false);
})();
