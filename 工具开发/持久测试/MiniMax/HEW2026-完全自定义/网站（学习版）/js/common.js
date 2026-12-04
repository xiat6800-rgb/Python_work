/* ============================================================
   HEW — common.js
   設計書にもとづく画面横断の共通処理（静的プロトタイプ）
   ・モックデータ / 作品画像の生成 / ヘッダー・フッター / 締め切りカウント
   ・お気に入り / ポイント残高 / トースト / 入札ロジック
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 0. 小道具 ---------- */
  /* 小工具：选择器、时间格式化、哈希与伪随机数。mulberry32 用于按作品 ID 生成固定不动的画作 */
  const qs = (sel, root) => (root || document).querySelector(sel);
  const qsa = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const pad2 = (n) => String(n).padStart(2, '0');
  const yen = (n) => Number(n || 0).toLocaleString('ja-JP');

  function fmtCountdown(ms) {
    if (ms <= 0) return '終了';
    const total = Math.floor(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
  }
  function fmtDateTime(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function fmtDate(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
  }
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- 1. 保存領域 ---------- */
  /* 存储层：对 localStorage 的薄封装，读写都走 JSON，坏数据直接退回默认值 */
  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 容量超過は無視 */ }
    },
    del(key) { try { localStorage.removeItem(key); } catch (e) {} }
  };

  /* ---------- 2. モックデータ ---------- */
  /* 模拟数据：真实项目里这些来自数据库，这里写死成数组，但字段形状保持一致 */
  const TAGS = ['free', '乗り物', '動物', '昆虫', '植物', '食べ物', 'キャラクター', '風景', '機械'];
  const SEED_ARTWORKS = [
    { id: 101, title: '終点の午後', artist: 'saki_ysk', disp: '佐伯祐介', tags: ['風景', '乗り物'], start: 120, price: 340, mins: 28,  bids: 4, mine: true },
    { id: 102, title: '木の実と猫',     artist: 'komura_s',  disp: '小村世羅', tags: ['動物', '植物'],   start: 80,  price: 210, mins: 34, bids: 3 },
    { id: 103, title: '蝉の旋律',       artist: 'naufal',    disp: 'Naufal Abrisam', tags: ['昆虫'],        start: 50,  price: 50,  mins: 41, bids: 0 },
    { id: 104, title: 'ラーメン実',   artist: 'takimoto',  disp: '瀧本隆人', tags: ['食べ物'],        start: 200, price: 520, mins: 9,  bids: 6 },
    { id: 105, title: '未来の消防車',   artist: 'saki_ysk',  disp: '佐伯祐介', tags: ['機械', '乗り物'], start: 300, price: 300, mins: 45, bids: 1 },
    { id: 106, title: 'にわとりたちの朝', artist: 'komura_s',  disp: '小村世羅', tags: ['動物'],          start: 0,   price: 95,  mins: 22,  bids: 2 },
    { id: 107, title: '鉢植えの戦士',   artist: 'naufal',    disp: 'Naufal Abrisam', tags: ['植物', 'キャラクター'], start: 150, price: 150, mins: 31, bids: 1 },
    { id: 108, title: '夜の自販機',     artist: 'takimoto',  disp: '瀧本隆人', tags: ['風景', '機械'], start: 60,  price: 140, mins: 16,  bids: 3 },
    { id: 109, title: '蝶のゴーン・ホーム',  artist: 'saki_ysk',  disp: '佐伯祐介', tags: ['昆虫', 'free'],  start: 30,  price: 30,  mins: 38, bids: 0 },
    { id: 110, title: '名前はまだ無い',   artist: 'komura_s',  disp: '小村世羅', tags: ['free'],           start: 0,   price: 0,   mins: 29, bids: 0, ended: true },
    { id: 111, title: 'Mechanical Bird', artist: 'naufal',    disp: 'Naufal Abrisam', tags: ['機械', '動物'], start: 400, price: 1180, mins: 12, bids: 9 },
    { id: 112, title: '屋台のかき氷',   artist: 'takimoto',  disp: '瀧本隆人', tags: ['食べ物', '風景'], start: 90, price: 190, mins: 26, bids: 2 }
  ];

  // 表示用の基準時刻。20分経ったら更新し、稼動中の出品が尽きないようにする
  const SEED_TTL = 20 * 60 * 1000;
  let BASE_TIME = store.get('hew.seedTime', null);
  if (!BASE_TIME || !isFinite(BASE_TIME) || Date.now() - BASE_TIME > SEED_TTL) {
    BASE_TIME = Date.now();
    store.set('hew.seedTime', BASE_TIME);
  }

  /* 描画にかかった制限時間（秒） */
  const DRAW_SECONDS = { 101: 60, 102: 30, 103: 300, 104: 10, 105: 60, 106: 10, 107: 30, 108: 60, 109: 300, 110: 30, 111: 10, 112: 60 };

  /**
   * 作品ごとの締め切り時刻。ブラウザ内に保持し、期限を過ぎた分は
   * 同じ長さだけ先へ送り直す（デモが尽きないようにする）。
   * 恒久的に終了扱いにする作品（ended:true）は過去時刻を固定する。
   */
  function resolveEndAt(art) {
    const key = 'hew.end.' + art.id;
    const stored = store.get(key, null);
    if (art.ended) {
      const fixed = stored !== null ? stored : Date.now() - 5 * 60000;
      store.set(key, fixed);
      return fixed;
    }
    const dur = art.mins * 60000;
    if (!stored || stored <= Date.now()) {
      const next = Date.now() + dur;
      store.set(key, next);
      return next;
    }
    return stored;
  }

  const ARTWORKS = SEED_ARTWORKS.map((a) => ({
    ...a,
    sec: DRAW_SECONDS[a.id] || 60,
    endAt: resolveEndAt(a),
    status: a.ended ? 'ended' : 'active'
  }));

  /* 本站で新しく出品した作品を保存し、次回以降も一覧に出す */
  const CUSTOM_KEY = 'hew.customArtworks';
  store.get(CUSTOM_KEY, []).forEach((a) => {
    if (!ARTWORKS.some((x) => String(x.id) === String(a.id))) ARTWORKS.push(a);
  });
  function addArtwork(a) {
    ARTWORKS.push(a);
    const list = store.get(CUSTOM_KEY, []);
    list.push(a);
    store.set(CUSTOM_KEY, list);
  }

  const NOTIFICATIONS = [
    { id: 1, type: 'bid_received', title: '入札を受け付けました', body: '「木の実と猫」に対して 210pt で入札を受け付けました。', at: BASE_TIME - 1000 * 60 * 12, read: false, auctionId: 102 },
    { id: 2, type: 'auction_ending', title: '締め切りまであと少しです', body: '「終点の午後」は残り数分です。終了後に結果確定をお知らせします。', at: BASE_TIME - 1000 * 60 * 40, read: false, auctionId: 101 },
    { id: 3, type: 'auction_lost', title: '高値を更新されました', body: '「夜の自販機」の現在価格が 140pt になりました。前最高入札額 130pt を返還しました。', at: BASE_TIME - 1000 * 60 * 95, read: true, auctionId: 108 },
    { id: 4, type: 'auction_won', title: '落札が確定しました', body: '「Mechanical Bird」を 1,180pt で落札しました。原寸PNGとレイヤーZIPをダウンロードできます。', at: BASE_TIME - 1000 * 60 * 60 * 5, read: true, auctionId: 111 },
    { id: 5, type: 'auto_bid_stopped', title: '自動入札を停止しました', body: '残高不足のため自動入札を停止しました。上限額を変更すると再開できます。', at: BASE_TIME - 1000 * 60 * 60 * 26, read: true, auctionId: 105 }
  ];

  const TRANSACTIONS = [
    { id: 1, type: 'bonus',   label: 'ボーナス（ユーザー登録）', amount: 1000, at: BASE_TIME - 1000 * 60 * 60 * 72 },
    { id: 2, type: 'bonus',   label: 'ボーナス（初出品）',       amount: 300,  at: BASE_TIME - 1000 * 60 * 60 * 30 },
    { id: 3, type: 'bonus',   label: 'ボーナス（描画の正式保存）', amount: 100, at: BASE_TIME - 1000 * 60 * 60 * 28 },
    { id: 4, type: 'bonus',   label: 'ボーナス（描画の正式保存）', amount: 100, at: BASE_TIME - 1000 * 60 * 60 * 20 },
    { id: 5, type: 'bonus',   label: 'ボーナス（描画の正式保存）', amount: 100, at: BASE_TIME - 1000 * 60 * 60 * 12 },
    { id: 6, type: 'bonus',   label: 'ボーナス（描画の正式保存）', amount: 100, at: BASE_TIME - 1000 * 60 * 60 * 4 },
    { id: 7, type: 'bid',     label: '入札（終点の午後）',      amount: -120, at: BASE_TIME - 1000 * 60 * 60 * 6 },
    { id: 8, type: 'refund',  label: '返還（夜の自販機）',       amount: 130,  at: BASE_TIME - 1000 * 60 * 60 * 4 },
    { id: 9, type: 'bid',     label: '入札（Mechanical Bird）',   amount: -180, at: BASE_TIME - 1000 * 60 * 60 * 3 }
  ];

  const DRAFTS = [
    { id: 'd-1', title: '未題のスケッチ', tags: ['free'], createdAt: BASE_TIME - 1000 * 60 * 60 * 20, saved: true },
    { id: 'd-2', title: '制作中のイラスト', tags: [], createdAt: BASE_TIME - 1000 * 60 * 25, saved: false }
  ];

  /* ---------- 3. 作品画像（SVGを生成） ---------- */
  /* 作品图生成：按 ID 确定性地画一张 SVG，卡片因此有"手绘感"又不依赖外部图片 */
  const ART_PALETTE = ['#1b3a5f', '#c8342a', '#15705f', '#9a6b12', '#4b5b8c', '#d2694a', '#2f6f8f', '#7a4b8c', '#0f766e', '#b03a5b'];
  const ART_PAPER = ['#fdfdfb', '#f7f9fc', '#fffdf6', '#f4f8f7'];

  function artDataUri(seedStr) {
    // 用作品 ID 当种子 → 同一件作品每次刷新都长得一样，不会"换脸"
    const rnd = mulberry32(hash(seedStr));
    const W = 640, H = 640;
    const bg = ART_PAPER[Math.floor(rnd() * ART_PAPER.length)];
    const parts = [];

    // 下地の薄い塗り
    for (let i = 0; i < 3; i++) {
      const cx = 90 + rnd() * 460, cy = 90 + rnd() * 460, r = 70 + rnd() * 150;
      parts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${ART_PALETTE[Math.floor(rnd() * ART_PALETTE.length)]}" opacity="0.10"/>`);
    }
    // 主線
    const strokeCount = 7 + Math.floor(rnd() * 7);
    for (let i = 0; i < strokeCount; i++) {
      const x1 = 60 + rnd() * 520, y1 = 60 + rnd() * 520;
      const x2 = 60 + rnd() * 520, y2 = 60 + rnd() * 520;
      const cx = 60 + rnd() * 520, cy = 60 + rnd() * 520;
      const color = ART_PALETTE[Math.floor(rnd() * ART_PALETTE.length)];
      const w = 3 + rnd() * 22;
      const op = 0.55 + rnd() * 0.45;
      parts.push(`<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${w.toFixed(1)}" stroke-linecap="round" opacity="${op.toFixed(2)}"/>`);
    }
    // 点描
    for (let i = 0; i < 10 + Math.floor(rnd() * 14); i++) {
      const cx = 40 + rnd() * 560, cy = 40 + rnd() * 560, r = 2 + rnd() * 9;
      parts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${ART_PALETTE[Math.floor(rnd() * ART_PALETTE.length)]}" opacity="${(0.3 + rnd() * 0.5).toFixed(2)}"/>`);
    }
    // 線画の輪郭
    for (let i = 0; i < 2 + Math.floor(rnd() * 3); i++) {
      const x = 120 + rnd() * 400, y = 120 + rnd() * 400;
      const w = 70 + rnd() * 170, h = 60 + rnd() * 150;
      const color = ART_PALETTE[Math.floor(rnd() * ART_PALETTE.length)];
      parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${(1.5 + rnd() * 3).toFixed(1)}" opacity="0.7" rx="${(rnd() * 18).toFixed(1)}"/>`);
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${bg}"/>${parts.join('')}</svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  const artCache = {};
  function artOf(id) {
    const key = String(id);
    const art = ARTWORKS.find((a) => String(a.id) === key);
    // 保存済みの作品（正式保存した下書き）は実際の画像を使う
    if (art && art.preview) return art.preview;
    if (!artCache[key]) artCache[key] = artDataUri(key);
    return artCache[key];
  }

  /* ---------- 4. セッション・ポイント ---------- */
  /* 登录态与余额：session 决定"我是谁"，wallet 决定"我能花多少" */
  const DEFAULT_SESSION = { username: 'saki_ysk', disp: '佐伯祐介', admin: false, loggedIn: true };

  function session() {
    return store.get('hew.session', DEFAULT_SESSION);
  }
  function setSession(next) { store.set('hew.session', next); }

  const wallet = {
    all() {
      const w = store.get('hew.wallet', null);
      if (!w) {
        const balance = TRANSACTIONS.reduce((sum, t) => sum + t.amount, 0);
        store.set('hew.wallet', { balance, txs: TRANSACTIONS });
        return { balance, txs: TRANSACTIONS };
      }
      return w;
    },
    balance() { return this.all().balance; },
    txs() { return this.all().txs; },
    add(amount, label, meta) {
      const w = this.all();
      w.balance += amount;
      w.txs.unshift({
        id: Date.now(), type: amount >= 0 ? 'bonus' : 'bid',
        label, amount, at: Date.now(),
        auctionId: (meta && meta.auctionId) || null
      });
      store.set('hew.wallet', w);
      return w.balance;
    }
  };

  /* ---------- 5. オークション状態（入札のローカル管理） ---------- */
  /* 竞拍状态：把"当前价 + 入札履历 + 自动入札设置"收在一张表里，按竞拍 ID 存 */
  function auctionState(id) {
    const map = store.get('hew.auctions', {});
    if (!map[id]) {
      const art = ARTWORKS.find((a) => String(a.id) === String(id));
      if (!art) return null;
      const now = Date.now();
      const seeds = [];
      let price = art.price;
      for (let i = 0; i < art.bids; i++) {
        const bidder = ['komura_s', 'naufal', 'takimoto', 'saki_ysk', 'komura_s'][i % 5];
        const amount = price - (art.bids - i) * (10 + (i % 3) * 20);
        seeds.push({ id: 'b' + (art.id * 10 + i), bidder, amount: Math.max(art.start, amount), at: now - (art.bids - i) * 90000, auto: i === art.bids - 1 && art.bids > 2 });
      }
      map[id] = {
        currentPrice: art.price,
        startPrice: art.start,
        bids: seeds.reverse(),
        autoBids: {},          // bidder -> maxAmount
        status: art.status,
        winnerId: null,
        finalPrice: null,
        cancelled: false
      };
      store.set('hew.auctions', map);
    }
    return map[id];
  }
  function saveAuctionState(id, state) {
    const map = store.get('hew.auctions', {});
    map[id] = state;
    store.set('hew.auctions', map);
  }

  /* ---------- 6. お気に入り ---------- */
  /* 收藏：作品与竞拍用两个独立键分开保存，符合设计文档"分别登记"的要求 */
  function favKey(kind) { return kind === 'artwork' ? 'hew.fav.artwork' : 'hew.fav.auction'; }
  function favs(kind) { return store.get(favKey(kind), []); }
  function isFav(kind, id) { return favs(kind).indexOf(String(id)) !== -1; }
  function toggleFav(kind, id) {
    const list = favs(kind);
    const i = list.indexOf(String(id));
    if (i === -1) list.push(String(id)); else list.splice(i, 1);
    store.set(favKey(kind), list);
    return i === -1;
  }

  /* ---------- 7. トースト ---------- */
  /* 轻提示：操作结果的即时反馈，几秒后自动消失 */
  function toast(message, kind) {
    let stack = qs('.toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'toast-stack';
      document.body.appendChild(stack);
    }
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' toast--' + kind : '');
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity .3s ease, transform .3s ease';
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(() => el.remove(), 320);
    }, 3200);
  }

  /* ---------- 8. ヘッダー・フッター ---------- */
  /* 全站外壳：12 个页面共用同一套导航与页脚，由 JS 统一渲染，避免每个页面各写一遍 */
  const NAV_ITEMS = [
    { href: 'home.html',        label: 'ホーム',       page: 'home' },
    { href: 'draw.html',         label: '絵を描く',     page: 'draw' },
    { href: 'listing.html',      label: '出品設定',     page: 'listing' },
    { href: 'stream.html',       label: '配信',         page: 'stream' },
    { href: 'account.html',      label: 'アカウント',   page: 'account' },
    { href: 'notifications.html', label: '通知',        page: 'notifications' },
    { href: 'bonus.html',        label: 'ボーナス',     page: 'bonus' }
  ];

  function renderChrome() {
    const page = document.body.dataset.page || '';
    const s = session();
    const unread = store.get('hew.notifications', NOTIFICATIONS).filter((n) => !n.read).length;

    const header = document.createElement('header');
    header.className = 'site-header';
    header.innerHTML = `
      <div class="site-header__inner">
        <a class="brand" href="home.html">
          <span class="brand__mark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
          <span><span class="brand__word">HEW</span><span class="brand__tag">描いて・出して・競る</span></span>
        </a>
        <nav class="site-nav" aria-label="主メニュー">
          ${NAV_ITEMS.map((n) => `<a href="${n.href}"${n.page === page ? ' aria-current="page"' : ''}>${n.label}</a>`).join('')}
        </nav>
        <div class="header-tools">
          ${s.loggedIn
            ? `<a class="points-chip" href="account.html" title="ポイント残高">ポイント <b class="num" data-balance>${yen(wallet.balance())}</b> pt</a>`
            : ''}
          <a class="bell" href="notifications.html" aria-label="通知">通知${unread ? '<span class="bell__dot"></span>' : ''}</a>
          ${s.loggedIn
            ? `<a class="btn btn--sm btn--ghost" href="#" data-logout style="color:#fff;border-color:rgba(255,255,255,.4)">ログアウト</a>`
            : `<a class="btn btn--sm" href="login.html">ログイン</a>`}
        </div>
      </div>`;
    document.body.insertBefore(header, document.body.firstChild);

    const footer = document.createElement('footer');
    footer.className = 'site-footer';
    footer.innerHTML = `
      <div class="site-footer__inner">
        <div class="site-footer__note">
          HEW — サイト上で描いた絵を、ポイントを使うオークションに出品・入札するシステム<br>
          本ページは 設計・要件（要件定義書 Ver0.5 / 画面遷移図 / 仕様決定事項 2026-10-26）にもとづく静的プロトタイプです。実データ・決済・実課金は未実装です。
        </div>
        <nav>
          <a href="bonus.html">ボーナスポイント</a>
          <a href="charge.html">チャージ</a>
          <a href="payment.html">支払い</a>
          <a href="admin.html">管理者モード</a>
        </nav>
      </div>`;
    document.body.appendChild(footer);

    const logout = qs('[data-logout]');
    if (logout) {
      logout.addEventListener('click', (e) => {
        e.preventDefault();
        setSession({ ...session(), loggedIn: false });
        toast('ログアウトしました');
        setTimeout(() => location.reload(), 500);
      });
    }
  }

  /* ---------- 9. 締め切りカウント ---------- */
  /* 倒计时：统一一个 1 秒定时器批量刷新所有 [data-end]，避免每个组件各开一个定时器 */
  const tickers = [];
  function registerCountdown(el) {
    const endAt = Number(el.dataset.end);
    const fill = el.dataset.gauge ? qs(el.dataset.gauge) : null;
    const total = Number(el.dataset.total || 0);
    tickers.push({ el, endAt, fill, total });
  }
  function runTickers() {
    const now = Date.now();
    tickers.forEach((t) => {
      const left = t.endAt - now;
      t.el.textContent = left > 0 ? fmtCountdown(left) : '終了';
      const urgent = left <= 60000 && left > 0;
      const soon = left <= 300000 && left > 60000;
      t.el.classList.toggle('remain--urgent', urgent);
      if (t.fill && t.total > 0) {
        const ratio = Math.max(0, Math.min(1, left / t.total));
        t.fill.style.width = (ratio * 100).toFixed(2) + '%';
        t.fill.classList.toggle('gauge__fill--urgent', urgent);
        t.fill.classList.toggle('gauge__fill--soon', soon);
      }
    });
  }
  let tickerTimer = null;
  function startTickers() {
    tickers.length = 0;
    qsa('[data-end]').forEach(registerCountdown);
    runTickers();
    if (!tickerTimer) tickerTimer = setInterval(runTickers, 1000);
  }

  /* ---------- 10. お気に入りボタン ---------- */
  /* 收藏按钮：按 kind + id 切换状态并同步视觉 */
  function bindFavButtons(root) {
    qsa('[data-fav]', root || document).forEach((btn) => {
      const kind = btn.dataset.fav;
      const id = btn.dataset.id;
      const sync = () => btn.classList.toggle('is-on', isFav(kind, id));
      sync();
      btn.addEventListener('click', () => {
        if (!session().loggedIn) { toast('ログインが必要です', 'err'); return; }
        const on = toggleFav(kind, id);
        sync();
        toast(on ? 'お気に入りに登録しました' : 'お気に入りから解除しました', on ? 'ok' : '');
      });
    });
  }

  /* ---------- 11. 入札処理 ---------- */
  /* 入札：把设计文档里的校验规则逐条写成代码，任一条不满足就返回明确的原因 */
  /**
   * 入札を検証して受理する（同一トランザクション相当のローカル処理）
   * 条件: 開催中 / 期限前 / 本人出品禁止 / 現在価格+1以上 / 残高十分
   */
  function placeBid(artworkId, amount) {
    const s = session();
    if (!s.loggedIn) return { ok: false, error: 'login', message: '入札にはログインが必要です。' };

    const art = ARTWORKS.find((a) => String(a.id) === String(artworkId));
    if (!art) return { ok: false, message: '作品が見つかりません。' };
    if (art.artist === s.username) return { ok: false, message: '自分の出品には入札できません。' };

    const st = auctionState(artworkId);
    const now = Date.now();
    if (art.endAt <= now) return { ok: false, message: '締め切りのため入札を受け付けていません。' };
    if (st.cancelled) return { ok: false, message: 'この出品は取り消されています。' };

    const value = Math.floor(Number(amount));
    if (!isFinite(value) || value <= 0) return { ok: false, message: '入札額を入力してください。' };
    if (value <= st.currentPrice) {
      return { ok: false, message: `入札額は現在価格（${yen(st.currentPrice)}pt）を上回る必要があります。` };
    }

    const top = st.bids[0];
    const isTop = top && top.bidder === s.username;
    // 成本模型：自己加价只补差价，别人的出价才需要把全额先压出来
    const cost = isTop ? value - st.currentPrice : value;   // 最高入札者自身の増額は差額だけ消費
    const balance = wallet.balance();
    if (balance < cost) {
      return { ok: false, error: 'points', message: `残高が不足しています（必要 ${yen(cost)}pt / 残高 ${yen(balance)}pt）。` };
    }

    // 前最高入札者への返還（このプロトタイプでは自分の残高だけを管理する）
    let refunded = 0;
    if (top && !isTop) {
      if (top.bidder === s.username) {
        wallet.add(top.amount, `返還（${art.title}）`, { auctionId: art.id });
        refunded = top.amount;
      }
      top.refunded = true;
    }
    wallet.add(-cost, `入札（${art.title}）`, { auctionId: art.id });

    st.currentPrice = value;
    st.bids.unshift({ id: 'b' + Date.now(), bidder: s.username, amount: value, at: now, auto: false, me: true });
    saveAuctionState(art.id, st);

    pushNotification({
      type: 'bid_received', title: '入札を受け付けました',
      body: `「${art.title}」に ${yen(value)}pt で入札しました。`,
      auctionId: art.id
    });

    return { ok: true, amount: value, cost, refunded, state: st };
  }

  /* ---------- 12. 通知 ---------- */
  /* 应用内通知：只有列表与已读状态，不涉及邮件 */
  function allNotifications() {
    if (!store.get('hew.notifications', null)) store.set('hew.notifications', NOTIFICATIONS.slice());
    return store.get('hew.notifications', []);
  }
  function pushNotification(n) {
    const list = allNotifications();
    list.unshift({
      id: 'n' + Date.now(), type: n.type, title: n.title, body: n.body,
      at: Date.now(), read: false, auctionId: n.auctionId || null
    });
    store.set('hew.notifications', list);
  }
  function markRead(id) {
    const list = allNotifications().map((n) => (String(n.id) === String(id) ? { ...n, read: true } : n));
    store.set('hew.notifications', list);
  }
  function markAllRead() {
    store.set('hew.notifications', allNotifications().map((n) => ({ ...n, read: true })));
  }

  /* ---------- 13. 作品カード生成 ---------- */
  /* 作品卡片：首页与管理页复用的同一份 HTML 模板 */
  function artworkCardHTML(art) {
    const st = auctionState(art.id);
    const total = Math.max(1, art.endAt - BASE_TIME);
    const ended = art.endAt <= Date.now();
    const left = art.endAt - Date.now();
    const urgent = left <= 60000 && left > 0;
    const isFavArt = isFav('artwork', art.id);
    const isFavAuc = isFav('auction', art.id);
    return `
      <article class="art-card" data-art="${art.id}">
        <div class="art-card__frame">
          <img src="${artOf(art.id)}" alt="${art.title} の作品画像" loading="lazy">
          <div class="art-card__corner">
            <span class="art-card__badge">${ended ? '終了' : '出品中'}</span>
          </div>
          <div class="art-card__tag">
            <span class="badge ${ended ? 'badge--muted' : 'badge--live'}">${ended ? '終了' : '入札受付中'}</span>
          </div>
        </div>
        <div class="art-card__body">
          <h3 class="art-card__title"><a href="auction.html?id=${art.id}">${art.title}</a></h3>
          <div class="art-card__meta">
            <span>作者 ${art.disp}</span>
            <span>·</span>
            <span>入札 ${st.bids.length} 件</span>
          </div>
          <div class="art-card__tags">${art.tags.map((t) => `<span class="tag tag--navy">#${t}</span>`).join('')}</div>
          <div class="gauge"><div class="gauge__fill" data-gauge="${art.id}"></div></div>
          <div class="art-card__foot">
            <div>
              <div class="price-tag">
                <span class="price-tag__label">現在価格</span>
                <span class="price-tag__value">${yen(st.currentPrice)}<small>pt</small></span>
              </div>
            </div>
            <div class="remain ${urgent ? 'remain--urgent' : ''}">残り <b data-end="${art.endAt}" data-total="${total}">--:--</b></div>
          </div>
          <div class="fav-row">
            <button class="fav-btn ${isFavArt ? 'is-on' : ''}" data-fav="artwork" data-id="${art.id}">作品</button>
            <button class="fav-btn ${isFavAuc ? 'is-on' : ''}" data-fav="auction" data-id="${art.id}">オークション</button>
          </div>
        </div>
      </article>`;
  }

  /* ---------- 14. ZIP（無圧縮）とダウンロード ---------- */
  /* ZIP 写出器：本地文件头 + 中央目录 + EOCD，stored 不压缩，浏览器可直接解压 */
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  /** 圧縮なし(stored)の最小ZIPを生成する */
  function makeZip(entries) {
    const enc = new TextEncoder();
    const now = new Date();
    const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF;
    const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
    const parts = [];
    const central = [];
    let offset = 0;
    entries.forEach((entry) => {
      const nameBytes = enc.encode(entry.name);
      const data = entry.data;
      const crc = crc32(data);
      // 本地文件头：30 字节固定字段 + 文件名，之后紧跟文件内容
      const lh = new Uint8Array(30 + nameBytes.length);
      const dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true);
      dv.setUint16(10, dosTime, true);
      dv.setUint16(12, dosDate, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, nameBytes.length, true);
      lh.set(nameBytes, 30);
      parts.push(lh, data);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      central.push(ch);
      offset += lh.length + data.length;
    });
    let cdSize = 0;
    central.forEach((c) => { cdSize += c.length; });
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [eocd]), { type: 'application/zip' });
  }
  function saveBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function svgToPngBytes(dataUri, size) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const g = canvas.getContext('2d');
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, size, size);
        g.drawImage(img, 0, 0, size, size);
        canvas.toBlob(async (blob) => {
          resolve(new Uint8Array(await blob.arrayBuffer()));
        }, 'image/png');
      };
      img.onerror = reject;
      img.src = dataUri;
    });
  }
  /** 作者と落札確定済みの落札者にだけ渡す原寸PNG */
  async function downloadPng(id, title) {
    const bytes = await svgToPngBytes(artOf(id), 1024);
    saveBlob(new Blob([bytes], { type: 'image/png' }), `${title}_原寸.png`);
    toast('原寸PNGをダウンロードしました');
  }
  /** 全レイヤーPNGと構成情報を含むZIP（独自形式 hew-layers/1） */
  async function downloadZip(id, title) {
    const png = await svgToPngBytes(artOf(id), 1024);
    const manifest = {
      format: 'hew-layers/1',
      artworkId: String(id),
      title: title,
      canvas: { width: 1024, height: 1024 },
      createdAt: new Date().toISOString(),
      note: '編集履歴（元に戻す・やり直し）は含みません。非表示レイヤーも含みます。',
      layers: [{ index: 0, name: 'レイヤー 1', file: 'layers/01_レイヤー 1.png', visible: true, opacity: 1 }]
    };
    const zip = makeZip([
      { name: 'layers/01_レイヤー 1.png', data: png },
      { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(manifest, null, 2)) }
    ]);
    saveBlob(zip, `${title}_レイヤー.zip`);
    toast('レイヤーZIPをダウンロードしました');
  }

  /* ---------- 15. 補助：ページごとの入口 ---------- */
  /* 对外暴露的 API：页面脚本只通过 window.HEW.xxx 调用内部实现 */
  function goToAuction(id) { location.href = `auction.html?id=${id}`; }

  window.HEW = {
    qs, qsa, yen, pad2, fmtCountdown, fmtDate, fmtDateTime, store,    TAGS, ARTWORKS, NOTIFICATIONS, DRAFTS,
    artOf, session, setSession, wallet,
    auctionState, saveAuctionState,
    favs, isFav, toggleFav,
    toast, placeBid,
    allNotifications, pushNotification, markRead, markAllRead,
    artworkCardHTML, goToAuction,
    addArtwork,
    bindFavButtons, startTickers,
    renderChrome,
    makeZip, crc32, saveBlob, downloadPng, downloadZip
  };

  document.addEventListener('DOMContentLoaded', () => {
    renderChrome();
  });
})();
