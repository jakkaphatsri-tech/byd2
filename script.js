/* ==========================================================
   Body Scent — script.js (ใช้ร่วมทุกหน้า)
   ตรวจจาก element ที่มีในหน้า แล้วรันเฉพาะฟังก์ชันที่เกี่ยวข้อง
   - #product-list  -> หน้า product.html
   - #orderForm     -> หน้า order.html
   - #ordersTable   -> หน้า admin.html
   ========================================================== */
(() => {
  'use strict';

  const STORAGE_KEY = 'bodyScentOrders';
  const MOODS = ['fresh', 'sweet', 'confident', 'romance'];
  const MOOD_LABELS = {
    all: 'ทั้งหมด',
    fresh: 'Fresh',
    sweet: 'Sweet',
    confident: 'Confident',
    romance: 'Romance'
  };
  const TYPE_LABELS = { spray: 'สเปรย์', rollon: 'โรลออน' };

  /* ---------- Helpers ---------- */
  const $ = (id) => document.getElementById(id);

  const formatBaht = (n) => `${Number(n).toLocaleString('th-TH')} บาท`;

  const escapeHtml = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));

  // อ่านรายการสั่งซื้อจาก localStorage (คืน [] ถ้าไม่มี/พัง)
  function loadOrders() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const data = raw ? JSON.parse(raw) : [];
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.error('อ่านคำสั่งซื้อไม่สำเร็จ:', err);
      return [];
    }
  }

  /* ==========================================================
     product.html
     ========================================================== */
  async function initProducts(listEl) {
    const filterBar = $('filter-bar');

    const showMessage = (text) => {
      const p = document.createElement('p');
      p.className = 'text-center';
      p.style.gridColumn = '1 / -1';
      p.textContent = text;
      listEl.replaceChildren(p);
    };

    let products = [];
    try {
      const res = await fetch('products.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      products = await res.json();
      if (!Array.isArray(products)) throw new Error('products.json ต้องเป็น array');
    } catch (err) {
      console.error('โหลด products.json ไม่สำเร็จ:', err);
      showMessage('โหลดข้อมูลสินค้าไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      return;
    }

    // mood เริ่มต้นจาก ?mood=xxx (ถ้าไม่ถูกต้องให้แสดงทั้งหมด)
    const urlMood = (new URLSearchParams(location.search).get('mood') || '').toLowerCase();
    let activeMood = MOODS.includes(urlMood) ? urlMood : 'all';

    const cardHtml = (p) => {
      const fullName = p.size ? `${p.name} ${p.size}` : p.name;
      const orderUrl = 'order.html?' + new URLSearchParams({ item: fullName, price: p.price });
      const meta = [TYPE_LABELS[p.type] || p.type, p.size].filter(Boolean).join(' ');

      return `
        <article class="product-card" data-mood="${escapeHtml(p.mood)}">
          <div class="product-card__image">
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy">
          </div>
          <div class="product-card__body">
            <h3 class="product-card__title">${escapeHtml(p.name)}</h3>
            <p class="product-card__meta">${escapeHtml(meta)}</p>
            <p class="product-card__desc">${escapeHtml(p.description)}</p>
          </div>
          <div class="product-card__foot">
            <span class="price">${escapeHtml(formatBaht(p.price))}</span>
            <a class="btn btn--small" href="${escapeHtml(orderUrl)}">สั่งซื้อ</a>
          </div>
        </article>`;
    };

    const renderList = () => {
      const items = activeMood === 'all'
        ? products
        : products.filter((p) => p.mood === activeMood);

      if (!items.length) {
        showMessage('ยังไม่มีสินค้าในหมวดนี้');
        return;
      }
      listEl.innerHTML = items.map(cardHtml).join('');

      // ถ้าไฟล์รูปหาย ให้ซ่อนรูป แล้วเหลือกรอบสีครีมไว้
      listEl.querySelectorAll('img').forEach((img) => {
        img.addEventListener('error', () => img.remove(), { once: true });
      });
    };

    const syncFilterBar = () => {
      if (!filterBar) return;
      filterBar.querySelectorAll('[data-filter]').forEach((btn) => {
        const isActive = btn.dataset.filter === activeMood;
        btn.setAttribute('aria-pressed', String(isActive));
        btn.classList.toggle('is-active', isActive);
      });
    };

    const syncUrl = () => {
      try {
        const url = new URL(location.href);
        if (activeMood === 'all') url.searchParams.delete('mood');
        else url.searchParams.set('mood', activeMood);
        history.replaceState(null, '', url);
      } catch (err) {
        /* บางสภาพแวดล้อม (เช่น file://) ไม่อนุญาต ข้ามได้ */
      }
    };

    if (filterBar) {
      filterBar.innerHTML = ['all', ...MOODS].map((m) => `
        <button type="button" class="chip" data-filter="${m}"${m === 'all' ? '' : ` data-mood="${m}"`} aria-pressed="false">
          ${m === 'all' ? '' : '<span class="mood-dot"></span>'}${MOOD_LABELS[m]}
        </button>`).join('');

      filterBar.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-filter]');
        if (!btn) return;
        activeMood = btn.dataset.filter;
        syncFilterBar();
        syncUrl();
        renderList();
      });
    }

    syncFilterBar();
    renderList();
  }

  /* ==========================================================
     order.html
     ========================================================== */
  // ใส่ค่าลงช่อง ไม่ว่าจะเป็น input/textarea หรือ element ธรรมดา
  function setField(el, value) {
    if (!el) return;
    if (el.matches('input, textarea, select')) el.value = value;
    else el.textContent = value;
  }

  function readField(form, key) {
    const el = form.elements[key] || $(key);
    if (!el) return '';
    const raw = el.matches('input, textarea, select') ? el.value : el.textContent;
    return String(raw).trim();
  }

  function initOrder(form) {
    const params = new URLSearchParams(location.search);
    const item = (params.get('item') || '').trim();
    const priceRaw = (params.get('price') || '').trim();
    const price = Number(priceRaw);
    const priceValid = priceRaw !== '' && Number.isFinite(price) && price >= 0;

    // เติมทั้งสองช่องพร้อมกันเสมอ
    const itemsEl = $('items');
    const totalEl = $('total');
    setField(itemsEl, item);
    if (totalEl) {
      if (!priceValid) setField(totalEl, '');
      else if (totalEl.matches('input, textarea, select')) setField(totalEl, String(price));
      else setField(totalEl, formatBaht(price));
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();

      const rawTotal = readField(form, 'total');
      const numericTotal = Number(rawTotal.replace(/[^\d.]/g, ''));

      const payload = {
        customerName: readField(form, 'customerName'),
        contact: readField(form, 'contact'),
        items: readField(form, 'items'),
        total: rawTotal !== '' && Number.isFinite(numericTotal) ? numericTotal : rawTotal,
        note: readField(form, 'note'),
        timestamp: new Date().toISOString()
      };

      if (!payload.customerName || !payload.contact) {
        alert('กรุณากรอกชื่อและช่องทางติดต่อ');
        return;
      }
      if (!payload.items) {
        alert('ไม่พบรายการสินค้า กรุณาเลือกสินค้าจากหน้าสินค้าอีกครั้ง');
        return;
      }

      try {
        const orders = loadOrders();
        orders.push(payload);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
      } catch (err) {
        console.error('บันทึกคำสั่งซื้อไม่สำเร็จ:', err);
        alert('บันทึกคำสั่งซื้อไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        return;
      }

      location.href = 'thankyou.html';
    });
  }

  /* ==========================================================
     admin.html
     ========================================================== */
  function initAdmin(table) {
    const tbody = table.tBodies[0] || table.createTBody();
    const columnCount = table.querySelectorAll('thead th').length || 6;

    const time = (o) => new Date(o && o.timestamp).getTime() || 0;
    const orders = loadOrders().sort((a, b) => time(b) - time(a));

    if (!orders.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = columnCount;
      td.className = 'text-center';
      td.textContent = 'ยังไม่มีคำสั่งซื้อ';
      tr.appendChild(td);
      tbody.replaceChildren(tr);
      return;
    }

    const rows = orders.map((o) => {
      const date = time(o) ? new Date(o.timestamp).toLocaleString('th-TH') : '-';
      const total = o.total === '' || o.total == null
        ? '-'
        : (typeof o.total === 'number' ? formatBaht(o.total) : String(o.total));

      const cells = [date, o.customerName, o.contact, o.items, total, o.note];
      const tr = document.createElement('tr');
      cells.forEach((value) => {
        const td = document.createElement('td');
        td.textContent = value || value === 0 ? value : '-'; // textContent กัน XSS จากข้อมูลลูกค้า
        tr.appendChild(td);
      });
      return tr;
    });

    tbody.replaceChildren(...rows);
  }

  /* ---------- Bootstrap: ตรวจว่าหน้านี้มี element อะไร ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    const productList = $('product-list');
    const orderForm = $('orderForm');
    const ordersTable = $('ordersTable');

    if (productList) initProducts(productList);
    if (orderForm) initOrder(orderForm);
    if (ordersTable) initAdmin(ordersTable);
  });
})();
