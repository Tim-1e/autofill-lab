(function () {
  'use strict';

  /* ---------- Theme Management (with View Transitions) ---------- */
  const THEME_KEY = 'autofill-lab-theme';
  const AUTOFOCUS_KEY = 'autofill-lab-autofocus-cc';
  const mediaDark = window.matchMedia('(prefers-color-scheme: dark)');

  function resolveTheme(mode) {
    return mode === 'system' ? (mediaDark.matches ? 'dark' : 'light') : mode;
  }

  function applyTheme(mode, useTransition) {
    const update = () => {
      const resolved = resolveTheme(mode);
      document.documentElement.setAttribute('data-theme-mode', mode);
      document.documentElement.setAttribute('data-theme', resolved);
      try { localStorage.setItem(THEME_KEY, mode); } catch (e) {}
      document.querySelectorAll('[data-theme-set]').forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.getAttribute('data-theme-set') === mode));
      });
    };

    if (useTransition && typeof document.startViewTransition === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(update);
    } else {
      update();
    }
  }

  document.querySelectorAll('[data-theme-set]').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.getAttribute('data-theme-set'), true));
  });

  mediaDark.addEventListener('change', () => {
    if ((document.documentElement.getAttribute('data-theme-mode') || 'system') === 'system') {
      applyTheme('system', false);
    }
  });

  /* ---------- Context & Real External Request Monitoring ---------- */
  const extReqCountEl = document.getElementById('extReqCount');
  const heroExtReqEl = document.getElementById('heroExtReq');
  let externalReqCount = 0;

  function updateExternalReqUI() {
    extReqCountEl.textContent = String(externalReqCount);
    heroExtReqEl.textContent = String(externalReqCount);
    extReqCountEl.classList.toggle('safe', externalReqCount === 0);
  }

  if ('PerformanceObserver' in window) {
    try {
      const po = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          try {
            const url = new URL(entry.name, window.location.href);
            if (url.origin !== window.location.origin && url.protocol !== 'data:') {
              externalReqCount += 1;
            }
          } catch (e) {}
        }
        updateExternalReqUI();
      });
      po.observe({ type: 'resource', buffered: true });
    } catch (e) {}
  }

  function updateContextBadge() {
    const badge = document.getElementById('contextBadge');
    const text = document.getElementById('contextText');
    const alertBox = document.getElementById('protocolAlert');
    const heroProto = document.getElementById('heroProto');
    const heroSecure = document.getElementById('heroSecure');

    const proto = window.location.protocol;
    const isSecure = Boolean(window.isSecureContext);
    heroProto.textContent = proto;
    heroSecure.textContent = isSecure ? '是' : '否';

    if (proto === 'https:') {
      badge.setAttribute('data-tone', 'success');
      badge.removeAttribute('data-live');
      text.textContent = 'HTTPS · Secure Context';
      alertBox.hidden = true;
    } else if (isSecure) {
      badge.setAttribute('data-tone', 'warn');
      badge.setAttribute('data-live', '');
      text.textContent = `${proto}// 本地安全上下文（支付填充可能受限）`;
      alertBox.hidden = false;
      alertBox.textContent =
        '当前通过本地安全上下文访问，但 Chrome / Edge 对银行卡自动填充通常强制要求正式 https:// 连接；其余地址与密码表单仍可正常测试。';
    } else {
      badge.setAttribute('data-tone', 'warn');
      badge.setAttribute('data-live', '');
      text.textContent = `${proto}// 非安全上下文`;
      alertBox.hidden = false;
      alertBox.textContent =
        '当前并非安全上下文（window.isSecureContext = false），浏览器会停用银行卡自动填充及部分凭据功能。请通过 GitHub Pages（https://）打开以完整测试。';
    }
  }

  /* ---------- Unified Masking & Telemetry ---------- */
  const eventLogEl = document.getElementById('eventLog');
  const autofillCountEl = document.getElementById('autofillCount');
  const logBadgeCountEl = document.getElementById('logBadgeCount');
  const mobileLogHintEl = document.getElementById('mobileLogHint');
  const autofilledSet = new WeakSet();
  let autofillUniqueCount = 0;

  function nowStamp() {
    const d = new Date();
    return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
  }

  function getSensitivity(el) {
    if (!el) return 'none';
    const explicit = el.getAttribute('data-sensitivity');
    if (explicit) return explicit;
    const type = (el.getAttribute('type') || '').toLowerCase();
    const ac = (el.getAttribute('autocomplete') || '').toLowerCase();
    const nm = (el.getAttribute('name') || '').toLowerCase();
    if (type === 'password' || ac.includes('password') || ac.includes('cc-csc') || ac.includes('one-time-code') || nm.includes('cvc') || nm.includes('otp')) return 'secret';
    if (ac.includes('cc-number') || nm.includes('ccno') || nm.includes('card')) return 'card';
    if (nm.includes('iban') || nm.includes('loyalty')) return 'account';
    return 'none';
  }

  function maskForLog(el, raw) {
    const val = raw == null ? '' : String(raw);
    if (!val) return '(空)';
    const level = getSensitivity(el);
    if (level === 'secret') {
      return `已填写（${val.length} 位，已脱敏）`;
    }
    if (level === 'card') {
      const digits = val.replace(/\D/g, '');
      if (digits.length >= 4) {
        return `•••• ${digits.slice(-4)}（共 ${digits.length} 位，已脱敏）`;
      }
      return `已填写（${digits.length} 位，已脱敏）`;
    }
    if (level === 'account') {
      const compact = val.replace(/\s+/g, '');
      if (compact.length > 4) {
        return `•••• ${compact.slice(-4)}（共 ${compact.length} 字符，已脱敏）`;
      }
      return `已填写（${compact.length} 字符，已脱敏）`;
    }
    if (level === 'pii') {
      return `已填写（${val.length} 字符）`;
    }
    return val.length > 36 ? `${val.slice(0, 36)}…` : val;
  }

  function updateAutofillCounters() {
    autofillCountEl.textContent = String(autofillUniqueCount);
    logBadgeCountEl.textContent = String(autofillUniqueCount);
    mobileLogHintEl.textContent = `已探测 ${autofillUniqueCount}`;
    autofillCountEl.classList.remove('bump');
    void autofillCountEl.offsetWidth;
    autofillCountEl.classList.add('bump');
  }

  function appendLog(kind, title, detail, targetEl) {
    const empty = eventLogEl.querySelector('.log-empty');
    if (empty) empty.remove();

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'log-row is-new';
    if (kind) btn.setAttribute('data-kind', kind);

    const time = document.createElement('span');
    time.className = 'log-time';
    time.textContent = nowStamp();

    const body = document.createElement('span');
    body.className = 'log-body';

    const t = document.createElement('span');
    t.className = 'log-title';
    t.textContent = title;

    const d = document.createElement('span');
    d.className = 'log-detail';
    d.textContent = detail;

    body.appendChild(t);
    body.appendChild(d);
    btn.appendChild(time);
    btn.appendChild(body);

    if (targetEl) {
      btn.title = '点击定位并高亮对应字段';
      btn.addEventListener('click', () => {
        if (!targetEl.isConnected) return;
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetEl.focus({ preventScroll: true });
        targetEl.classList.remove('flash-target');
        void targetEl.offsetWidth;
        targetEl.classList.add('flash-target');
        setDrawerOpen(false);
      });
    }

    eventLogEl.prepend(btn);
    while (eventLogEl.children.length > 60) {
      eventLogEl.lastElementChild.remove();
    }
  }

  function resetEmptyLog() {
    eventLogEl.innerHTML = `
      <div class="log-empty">
        <svg viewBox="0 0 64 40" width="56" height="36" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <rect x="4" y="6" width="38" height="4" rx="2" opacity="0.45"></rect>
          <rect x="4" y="17" width="52" height="4" rx="2" opacity="0.3"></rect>
          <rect x="4" y="28" width="28" height="4" rx="2" opacity="0.2"></rect>
        </svg>
        <p class="t">日志已清空</p>
        <p class="h">等待新的表单交互或自动填充事件</p>
      </div>
    `;
  }

  document.getElementById('clearLogBtn').addEventListener('click', () => {
    resetEmptyLog();
    autofillUniqueCount = 0;
    updateAutofillCounters();
    document.querySelectorAll('.nav-link[data-autofilled]').forEach((a) => a.removeAttribute('data-autofilled'));
  });

  /* ---------- Drawer (<= 1360px & Mobile) ---------- */
  const telemetryPanel = document.getElementById('telemetryPanel');
  const drawerBackdrop = document.getElementById('drawerBackdrop');
  const logToggleBtn = document.getElementById('logToggleBtn');

  const closeDrawerBtn = document.getElementById('closeDrawerBtn');
  function setDrawerOpen(open) {
    telemetryPanel.setAttribute('data-open', open ? 'true' : 'false');
    logToggleBtn.setAttribute('aria-expanded', String(open));
    closeDrawerBtn.textContent = open ? '收起' : '展开';
    drawerBackdrop.hidden = !open;
  }

  logToggleBtn.addEventListener('click', () => {
    const isOpen = telemetryPanel.getAttribute('data-open') === 'true';
    setDrawerOpen(!isOpen);
  });

  closeDrawerBtn.addEventListener('click', () => {
    const isOpen = telemetryPanel.getAttribute('data-open') === 'true';
    setDrawerOpen(!isOpen);
  });
  drawerBackdrop.addEventListener('click', () => setDrawerOpen(false));

  document.getElementById('telemetryHandle').addEventListener('click', (e) => {
    if (window.innerWidth > 900) return;
    if (e.target.closest('button')) return;
    const isOpen = telemetryPanel.getAttribute('data-open') === 'true';
    setDrawerOpen(!isOpen);
  });

  /* ---------- Attribute Inspector ---------- */
  function syncFieldAttributes(root) {
    root.querySelectorAll('.field').forEach((wrap) => {
      const ctrl = wrap.querySelector('input, select, textarea');
      if (!ctrl) return;
      const ac = ctrl.getAttribute('autocomplete');
      const expected = wrap.getAttribute('data-expected-ac');
      wrap.removeAttribute('data-ac-state');

      if (ac === null || ac === '') {
        wrap.setAttribute('data-ac', '');
        wrap.setAttribute('data-ac-state', 'missing');
      } else if (ac === 'off') {
        wrap.setAttribute('data-ac', 'off');
        wrap.setAttribute('data-ac-state', 'off');
      } else if (expected && ac !== expected) {
        wrap.setAttribute('data-ac', `${ac} ⚠`);
        wrap.setAttribute('data-ac-state', 'mismatch');
      } else {
        wrap.setAttribute('data-ac', ac);
      }
    });
  }

  const inspectToggle = document.getElementById('inspectToggle');
  inspectToggle.addEventListener('change', () => {
    document.body.classList.toggle('inspect-on', inspectToggle.checked);
    appendLog('', '属性透视', inspectToggle.checked ? '已开启表单边界与 token 标注' : '已关闭属性透视');
  });

  const labAfToggle = document.getElementById('labAfToggle');
  labAfToggle.addEventListener('change', () => {
    document.body.classList.toggle('lab-af', labAfToggle.checked);
    shadowRoot.host.classList.toggle('lab-af', labAfToggle.checked);
    appendLog('', '高亮模式', labAfToggle.checked ? '已切换为统一 Lab 高亮' : '已恢复保留浏览器原生高亮');
  });

  /* ---------- RTL Toggle ---------- */
  const rtlBtn = document.getElementById('rtlBtn');
  const rtlLabel = document.getElementById('rtlLabel');
  function setDir(dir) {
    document.documentElement.setAttribute('dir', dir);
    rtlLabel.textContent = dir.toUpperCase();
    rtlBtn.setAttribute('aria-pressed', String(dir === 'rtl'));
  }
  rtlBtn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('dir') === 'rtl' ? 'ltr' : 'rtl';
    setDir(next);
    appendLog('', '文字方向', `已切换为 ${next.toUpperCase()}`);
  });
  document.getElementById('rtlMenuBtn').addEventListener('click', () => {
    document.getElementById('moreMenu').removeAttribute('open');
    rtlBtn.click();
  });

  /* ---------- Credit Card Local Analyzer (Strict Formatting + Luhn + Mini Card) ---------- */
  const binCardEl = document.getElementById('binCard');
  const mcNetworkEl = document.getElementById('mcNetwork');
  const mcPanEl = document.getElementById('mcPan');
  const mcDigitsFootEl = document.getElementById('mcDigitsFoot');
  const ccBrandEl = document.getElementById('ccBrand');
  const ccDigitsEl = document.getElementById('ccDigits');
  const ccMeterEl = document.getElementById('ccMeter');
  const ccBin6El = document.getElementById('ccBin6');
  const ccBin8El = document.getElementById('ccBin8');
  const ccLast4El = document.getElementById('ccLast4');
  const ccLuhnEl = document.getElementById('ccLuhn');
  let latestBin6 = '';
  let activeBinSourceEl = null;

  function detectNetwork(d) {
    if (!d) return { key: 'unknown', label: '—', cardTitle: 'CARD PREVIEW', expectedLen: 16 };
    if (/^4/.test(d)) return { key: 'visa', label: 'Visa', cardTitle: 'VISA', expectedLen: 16 };
    if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(d)) return { key: 'mastercard', label: 'Mastercard', cardTitle: 'MASTERCARD', expectedLen: 16 };
    if (/^3[47]/.test(d)) return { key: 'amex', label: 'American Express', cardTitle: 'AMEX', expectedLen: 15 };
    if (/^62/.test(d)) return { key: 'unionpay', label: 'UnionPay (银联)', cardTitle: 'UNIONPAY', expectedLen: 16 };
    if (/^35(2[89]|[3-8]\d)/.test(d)) return { key: 'jcb', label: 'JCB', cardTitle: 'JCB', expectedLen: 16 };
    if (/^(6011|65|64[4-9])/.test(d)) return { key: 'discover', label: 'Discover', cardTitle: 'DISCOVER', expectedLen: 16 };
    return { key: 'unknown', label: '未知网络前缀', cardTitle: 'UNKNOWN', expectedLen: 16 };
  }

  function luhnCheck(d) {
    if (!d || d.length < 12 || d.length > 19) return { status: 'short' };
    if (/^0+$/.test(d)) return { status: 'fail', reason: '全零无效' };
    let sum = 0;
    let dbl = false;
    for (let i = d.length - 1; i >= 0; i--) {
      let n = d.charCodeAt(i) - 48;
      if (dbl) {
        n *= 2;
        if (n > 9) n -= 9;
      }
      sum += n;
      dbl = !dbl;
    }
    return { status: sum % 10 === 0 ? 'pass' : 'fail' };
  }

  function renderPanPreview(digits) {
    const padded = digits.padEnd(16, '•');
    const b6 = `${padded.slice(0, 4)} ${padded.slice(4, 6)}`;
    const b8 = padded.slice(6, 8);
    const l4 = digits.length >= 4 ? digits.slice(-4) : '••••';
    mcPanEl.innerHTML = '';
    const s1 = document.createElement('span'); s1.className = 'seg bin6'; s1.textContent = b6;
    const s2 = document.createElement('span'); s2.className = 'seg bin8'; s2.textContent = b8;
    const s3 = document.createElement('span'); s3.className = 'seg masked'; s3.textContent = ' •••• ';
    const s4 = document.createElement('span'); s4.className = 'seg last4'; s4.textContent = l4;
    mcPanEl.append(s1, s2, s3, s4);
  }

  function setLuhnBadge(tone, label) {
    ccLuhnEl.innerHTML = '';
    const span = document.createElement('span');
    span.className = 'badge';
    span.setAttribute('data-tone', tone);
    span.textContent = label;
    ccLuhnEl.appendChild(span);
  }

  function updateCardInspector(raw, sourceEl) {
    if (sourceEl !== undefined) activeBinSourceEl = sourceEl;
    const text = raw || '';
    const hasIllegalChars = /[^0-9\s-]/.test(text);
    const digits = text.replace(/[\s-]/g, '');
    const cleanDigits = digits.replace(/\D/g, '');
    const net = detectNetwork(cleanDigits);

    latestBin6 = !hasIllegalChars && cleanDigits.length >= 6 ? cleanDigits.slice(0, 6) : '';
    binCardEl.setAttribute('data-network', net.key);
    mcNetworkEl.textContent = net.cardTitle;
    mcDigitsFootEl.textContent = `${cleanDigits.length} DIGITS`;
    ccBrandEl.textContent = hasIllegalChars ? '含非法字符' : net.label;
    ccDigitsEl.textContent = `${cleanDigits.length} / ${net.expectedLen}`;
    ccMeterEl.max = net.expectedLen;
    ccMeterEl.value = Math.min(cleanDigits.length, net.expectedLen);
    ccBin6El.textContent = latestBin6 || '—';
    ccBin8El.textContent = !hasIllegalChars && cleanDigits.length >= 8 ? cleanDigits.slice(0, 8) : '—';
    ccLast4El.textContent = !hasIllegalChars && cleanDigits.length >= 4 ? cleanDigits.slice(-4) : '—';
    renderPanPreview(hasIllegalChars ? '' : cleanDigits);

    if (!text) {
      binCardEl.setAttribute('data-luhn', 'idle');
      setLuhnBadge('neutral', '待输入');
    } else if (hasIllegalChars) {
      binCardEl.setAttribute('data-luhn', 'fail');
      setLuhnBadge('danger', '含非法字符');
    } else {
      const res = luhnCheck(cleanDigits);
      if (res.status === 'short') {
        binCardEl.setAttribute('data-luhn', 'idle');
        setLuhnBadge('neutral', '长度不足');
      } else if (res.status === 'pass') {
        binCardEl.setAttribute('data-luhn', 'pass');
        setLuhnBadge('success', 'Luhn 通过');
      } else {
        binCardEl.setAttribute('data-luhn', 'fail');
        setLuhnBadge('danger', res.reason || 'Luhn 未通过');
      }
    }
  }

  document.getElementById('copyBinBtn').addEventListener('click', async () => {
    if (!latestBin6) {
      appendLog('warn', '复制 BIN', '尚未输入至少 6 位合法卡号');
      return;
    }
    try {
      await navigator.clipboard.writeText(latestBin6);
      appendLog('', '复制前 6 位 BIN', `已复制 BIN：${latestBin6}`);
    } catch (e) {
      appendLog('', '前 6 位 BIN', `当前 BIN：${latestBin6}`);
    }
  });

  /* ---------- Accessible Tabs for Standard / Split Card Layout ---------- */
  const ccTabs = Array.from(document.querySelectorAll('[data-cc-mode]'));
  const panelCcStd = document.getElementById('panel-cc-std');
  const panelCcSpl = document.getElementById('panel-cc-spl');

  function activateCcTab(tab) {
    const mode = tab.getAttribute('data-cc-mode');
    ccTabs.forEach((t) => {
      const active = t === tab;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', String(active));
      t.setAttribute('tabindex', active ? '0' : '-1');
    });
    panelCcStd.hidden = mode !== 'standard';
    panelCcSpl.hidden = mode !== 'split';
    const numEl = mode === 'standard' ? document.getElementById('cc-std-number') : document.getElementById('cc-spl-number');
    updateCardInspector(numEl.value, numEl);
  }

  ccTabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => activateCcTab(tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const next = ccTabs[(idx + (e.key === 'ArrowRight' ? 1 : -1) + ccTabs.length) % ccTabs.length];
        activateCcTab(next);
        next.focus();
      }
    });
  });

  const CC_PRESETS = {
    simpsons:   { name: 'Homer Simpson', number: '4408-0412-3456-7893', month: '06', year: '2029', exp: '06/29', cvc: '123' },
    mastercard: { name: 'Ada Lovelace',  number: '5555-5555-5555-4444', month: '08', year: '2030', exp: '08/30', cvc: '456' },
    amex:       { name: 'Alan Turing',   number: '3782-822463-10005',   month: '11', year: '2031', exp: '11/31', cvc: '1234' },
  };

  document.querySelectorAll('[data-cc-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = CC_PRESETS[btn.getAttribute('data-cc-preset')];
      if (!p) return;
      const isStd = !panelCcStd.hidden;
      if (isStd) {
        document.getElementById('cc-std-name').value = p.name;
        document.getElementById('cc-std-number').value = p.number;
        document.getElementById('cc-std-exp').value = p.exp;
        document.getElementById('cc-std-csc').value = p.cvc;
        updateCardInspector(p.number, document.getElementById('cc-std-number'));
      } else {
        document.getElementById('cc-spl-name').value = p.name;
        document.getElementById('cc-spl-number').value = p.number;
        document.getElementById('cc-spl-month').value = p.month;
        document.getElementById('cc-spl-year').value = p.year;
        document.getElementById('cc-spl-csc').value = p.cvc;
        updateCardInspector(p.number, document.getElementById('cc-spl-number'));
      }
      appendLog('', '填入虚拟测试卡', `${p.name} · 末 4 位 ${p.number.slice(-4)}`, isStd ? document.getElementById('cc-std-number') : document.getElementById('cc-spl-number'));
    });
  });

  /* ---------- Edge Cases: Dynamic MaxLength, JS Focus & Mutator ---------- */
  const dynCcNum = document.getElementById('dyn-cc-number');
  const dynCvc = document.getElementById('dyn-cc-cvc');
  const dynBadge = document.getElementById('dynMaxlenBadge');
  const jsFocusBtn = document.getElementById('jsFocusBtn');
  const autoFocusCheck = document.getElementById('autoFocusOnLoadCheck');
  let focusTimer = null;

  function setDynamicMaxlen(len) {
    dynCvc.setAttribute('maxlength', String(len));
    dynBadge.textContent = String(len);
  }

  function cancelFocusTimer() {
    if (focusTimer) {
      clearInterval(focusTimer);
      focusTimer = null;
      jsFocusBtn.textContent = '3 秒后 JS 聚焦';
    }
  }

  function startFocusCountdown(reason) {
    cancelFocusTimer();
    let sec = 3;
    jsFocusBtn.textContent = `倒计时 ${sec} 秒…`;
    focusTimer = setInterval(() => {
      sec -= 1;
      if (sec <= 0) {
        cancelFocusTimer();
        dynCcNum.focus();
        const activeId = document.activeElement ? document.activeElement.id || document.activeElement.tagName : 'none';
        appendLog('', `JS 聚焦完成（${reason}）`, `activeElement: #${activeId}`, dynCcNum);
      } else {
        jsFocusBtn.textContent = `倒计时 ${sec} 秒…`;
      }
    }, 1000);
  }

  dynCcNum.addEventListener('change', () => {
    setDynamicMaxlen(4);
    appendLog('', '动态 MaxLength', '卡号变更已将 CVC maxlength 由 2 改为 4', dynCvc);
  });

  document.getElementById('resetMaxlenBtn').addEventListener('click', () => {
    setDynamicMaxlen(2);
    appendLog('', '动态 MaxLength', '已恢复 CVC maxlength=2', dynCvc);
  });

  jsFocusBtn.addEventListener('click', () => startFocusCountdown('手动触发'));

  try {
    autoFocusCheck.checked = localStorage.getItem(AUTOFOCUS_KEY) === '1';
  } catch (e) {}

  autoFocusCheck.addEventListener('change', () => {
    try { localStorage.setItem(AUTOFOCUS_KEY, autoFocusCheck.checked ? '1' : '0'); } catch (e) {}
    appendLog('', 'cc_js_focus 设置', autoFocusCheck.checked ? '已开启下次载入 3 秒后自动聚焦' : '已关闭载入自动聚焦');
  });

  const mutatorSelect = document.getElementById('mutatorSelect');
  const mutCcNumber = document.getElementById('mut-cc-number');
  mutatorSelect.addEventListener('change', () => {
    const val = mutatorSelect.value;
    if (val === '') mutCcNumber.removeAttribute('autocomplete');
    else mutCcNumber.setAttribute('autocomplete', val);
    syncFieldAttributes(document.getElementById('form-cc-mutator'));
    appendLog('', '动态属性改写', `卡号框 autocomplete 已更新为 ${val === '' ? '(已移除)' : '"' + val + '"'}`, mutCcNumber);
  });

  /* ---------- Profile Presets & Dynamic Phone ---------- */
  const PROFILE_PRESETS = {
    simpsons: { given: 'Homer', family: 'Simpson', org: 'Springfield Nuclear', a1: '742 Evergreen Terrace', a2: 'Apt 2B', city: 'Springfield', state: 'IL', zip: '62704', country: 'United States', email: 'hjs@example.com', phone: '310-310-6000', dir: 'ltr' },
    superman: { given: 'Clark', family: 'Kent',    org: 'Daily Planet',        a1: '1938 Sullivan Lane',    a2: 'Suite 400', city: 'Metropolis', state: 'NY', zip: '10001', country: 'United States', email: 'ckent@example.com', phone: '212-555-0199', dir: 'ltr' },
    rtl:      { given: 'أحمد', family: 'المنصور', org: 'مختبر التقنية',       a1: 'شارع الملك فهد 128',   a2: 'الدور 4',  city: 'الرياض',      state: '',   zip: '11564', country: 'المملكة العربية السعودية', email: 'ahmed@example.com', phone: '+966 11 555 0192', dir: 'rtl' },
  };

  const profPhoneWrap = document.getElementById('profPhoneWrap');
  const togglePhoneBtn = document.getElementById('togglePhoneBtn');

  function setPhoneVisible(show) {
    profPhoneWrap.hidden = !show;
    togglePhoneBtn.setAttribute('aria-expanded', String(show));
    togglePhoneBtn.textContent = show ? '隐藏电话框' : '显示隐藏电话框';
  }

  togglePhoneBtn.addEventListener('click', () => {
    const show = profPhoneWrap.hidden;
    setPhoneVisible(show);
    appendLog('', '动态字段', show ? '已展开电话输入框' : '已折叠电话输入框', document.getElementById('prof-phone'));
  });

  document.querySelectorAll('[data-profile-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = PROFILE_PRESETS[btn.getAttribute('data-profile-preset')];
      if (!p) return;
      document.getElementById('prof-given').value = p.given;
      document.getElementById('prof-family').value = p.family;
      document.getElementById('prof-org').value = p.org;
      document.getElementById('prof-addr1').value = p.a1;
      document.getElementById('prof-addr2').value = p.a2;
      document.getElementById('prof-city').value = p.city;
      document.getElementById('prof-state').value = p.state;
      document.getElementById('prof-zip').value = p.zip;
      document.getElementById('prof-country').value = p.country;
      document.getElementById('prof-email').value = p.email;
      document.getElementById('prof-phone').value = p.phone;
      if (p.dir === 'rtl') setDir('rtl');
      appendLog('', '填入资料样例', `${p.given} ${p.family}${p.dir === 'rtl' ? '（已自动切换 RTL）' : ''}`, document.getElementById('prof-given'));
    });
  });

  document.getElementById('mockAjaxBtn').addEventListener('click', () => {
    inspectSubmission(document.getElementById('form-profile'), '本地模拟 AJAX · 本次未发送请求');
  });

  /* ---------- Billing & Shipping Fieldset Sync ---------- */
  const sameAddressCheck = document.getElementById('sameAddressCheck');
  const shippingFieldset = document.getElementById('shippingFieldset');

  function syncShippingFieldset() {
    const same = sameAddressCheck.checked;
    shippingFieldset.disabled = same;
    shippingFieldset.hidden = same;
  }

  sameAddressCheck.addEventListener('change', () => {
    syncShippingFieldset();
    appendLog('', '双区块切换', sameAddressCheck.checked ? '已折叠并禁用独立收货 fieldset' : '已展开并启用独立收货 fieldset');
  });

  /* ---------- Password Show/Hide & Reset Protection ---------- */
  function resetPasswordVisibility(root) {
    root.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
      const target = document.getElementById(btn.getAttribute('data-toggle-pw'));
      if (!target) return;
      target.type = 'password';
      btn.textContent = '显示';
      btn.setAttribute('aria-pressed', 'false');
    });
  }

  document.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.getAttribute('data-toggle-pw'));
      if (!target) return;
      const showing = target.type === 'text';
      target.type = showing ? 'password' : 'text';
      btn.textContent = showing ? '显示' : '隐藏';
      btn.setAttribute('aria-pressed', String(!showing));
    });
  });

  document.getElementById('fillLoginDemo').addEventListener('click', () => {
    document.getElementById('login-user').value = 'demo_user@example.com';
    document.getElementById('login-pass').value = 'DemoPass!2026';
    appendLog('', '填入演示凭据', '已填充虚拟账号与密码（已脱敏）', document.getElementById('login-user'));
  });

  /* ---------- 6-Box OTP (System Suggestion & Clean Paste Support) ---------- */
  const otpInputs = Array.from(document.querySelectorAll('#otpBoxes input'));
  const otpCombinedEl = document.getElementById('otpCombined');

  function syncOtpCombined() {
    otpCombinedEl.value = otpInputs.map((i) => i.value.slice(0, 1)).join('');
  }

  function applyOtpDigits(digits, startIndex, replaceAll) {
    if (replaceAll) {
      otpInputs.forEach((inp, i) => {
        inp.value = digits[i] || '';
      });
      const focusIdx = Math.min(digits.length, otpInputs.length - 1);
      otpInputs[Math.max(0, focusIdx)].focus();
    } else {
      for (let i = 0; i < digits.length && startIndex + i < otpInputs.length; i++) {
        otpInputs[startIndex + i].value = digits[i];
      }
      const focusIdx = Math.min(startIndex + digits.length, otpInputs.length - 1);
      otpInputs[focusIdx].focus();
    }
    syncOtpCombined();
  }

  otpInputs.forEach((inp, idx) => {
    inp.addEventListener('input', () => {
      const clean = inp.value.replace(/\D/g, '');
      if (clean.length > 1) {
        applyOtpDigits(clean.slice(0, otpInputs.length), idx, idx === 0);
        return;
      }
      inp.value = clean;
      syncOtpCombined();
      if (clean && idx < otpInputs.length - 1) otpInputs[idx + 1].focus();
    });

    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace') {
        if (!inp.value && idx > 0) {
          otpInputs[idx - 1].value = '';
          otpInputs[idx - 1].focus();
          syncOtpCombined();
          e.preventDefault();
        }
      } else if (e.key === 'ArrowLeft' && idx > 0) {
        otpInputs[idx - 1].focus();
      } else if (e.key === 'ArrowRight' && idx < otpInputs.length - 1) {
        otpInputs[idx + 1].focus();
      }
    });

    inp.addEventListener('paste', (e) => {
      const text = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '');
      if (!text) return;
      e.preventDefault();
      applyOtpDigits(text.slice(0, otpInputs.length), idx, idx === 0 || text.length >= otpInputs.length);
    });
  });

  document.getElementById('fillOtpDemo').addEventListener('click', () => {
    applyOtpDigits('482910', 0, true);
    document.getElementById('otp-single').value = '482910';
    appendLog('', '填入示例 OTP', '已填写（6 位，已脱敏）', otpInputs[0]);
  });

  /* ---------- IBAN Country Length + Mod-97 & Loyalty ---------- */
  const IBAN_LENGTHS = {
    BE: 16, DE: 22, FR: 27, GB: 22, NL: 18, ES: 24, IT: 27, CH: 21, AT: 20, IE: 22, SE: 24, NO: 15, DK: 18, FI: 18, PL: 28, PT: 25,
  };
  const ibanInput = document.getElementById('iban-input');
  const ibanBadge = document.getElementById('ibanBadge');

  function validateIban(raw) {
    const clean = (raw || '').replace(/\s+/g, '').toUpperCase();
    if (!clean) return { state: 'empty' };
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(clean)) return { state: 'invalid', label: '格式不符' };
    const cc = clean.slice(0, 2);
    if (IBAN_LENGTHS[cc] && clean.length !== IBAN_LENGTHS[cc]) {
      return { state: 'invalid', label: `${cc} 应为 ${IBAN_LENGTHS[cc]} 位` };
    }
    const rearranged = clean.slice(4) + clean.slice(0, 4);
    const expanded = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
    let rem = 0;
    for (let i = 0; i < expanded.length; i += 7) {
      rem = Number(String(rem) + expanded.slice(i, i + 7)) % 97;
    }
    if (rem !== 1) return { state: 'invalid', label: 'Mod-97 未通过' };
    return { state: 'valid', label: IBAN_LENGTHS[cc] ? `${cc} 校验通过` : 'Mod-97 通过（未校验国别长度）' };
  }

  function updateIbanBadge(val) {
    const res = validateIban(val);
    if (res.state === 'empty') {
      ibanBadge.setAttribute('data-tone', 'neutral');
      ibanBadge.textContent = '未输入';
    } else if (res.state === 'valid') {
      ibanBadge.setAttribute('data-tone', 'success');
      ibanBadge.textContent = res.label;
    } else {
      ibanBadge.setAttribute('data-tone', 'danger');
      ibanBadge.textContent = res.label;
    }
  }

  ibanInput.addEventListener('input', () => updateIbanBadge(ibanInput.value));

  document.getElementById('fillIbanDemo').addEventListener('click', () => {
    ibanInput.value = 'BE71096123456769';
    updateIbanBadge(ibanInput.value);
    appendLog('', '填入测试 IBAN', maskForLog(ibanInput, ibanInput.value), ibanInput);
  });

  document.getElementById('fillLoyaltyDemo').addEventListener('click', () => {
    document.getElementById('loyalty-program').value = 'Ikea';
    const numEl = document.getElementById('loyalty-number');
    numEl.value = '987654321';
    appendLog('', '填入会员卡样例', `Ikea · ${maskForLog(numEl, numEl.value)}`, numEl);
  });

  /* ---------- Key/Value Presets ---------- */
  document.querySelectorAll('[data-kv-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.getAttribute('data-kv-target'));
      if (!target) return;
      target.value = btn.getAttribute('data-kv-val');
      appendLog('', '填入无结构词条', target.value, target);
    });
  });

  /* ---------- Dynamic Form Injection ---------- */
  const mountPoint = document.getElementById('dynamicMountPoint');
  document.getElementById('injectFormBtn').addEventListener('click', () => {
    mountPoint.innerHTML = '';
    const form = document.createElement('form');
    form.className = 'lab-form';
    form.setAttribute('data-form-label', '动态挂载表单');
    form.setAttribute('autocomplete', 'on');
    form.noValidate = true;
    form.innerHTML = `
      <div class="field">
        <label for="inj-email">动态挂载邮箱</label>
        <input id="inj-email" name="dyn_email" type="email" dir="ltr" class="ltr-field" autocomplete="email" data-sensitivity="pii" placeholder="点击测试动态节点自动填充" />
      </div>
      <div class="field">
        <label for="inj-cc">动态挂载卡号</label>
        <input id="inj-cc" name="dyn_card" type="text" dir="ltr" class="mono ltr-field" inputmode="numeric" autocomplete="cc-number" data-sensitivity="card" data-bin-source="true" placeholder="动态挂载 cc-number" />
      </div>
      <div class="form-actions">
        <button type="submit" class="primary-btn">本地模拟提交</button>
        <button type="reset" class="ghost-btn">重置</button>
      </div>
    `;
    mountPoint.appendChild(form);
    syncFieldAttributes(form);
    appendLog('', '动态注入', '已挂载新表单节点', form.querySelector('#inj-email'));
  });

  document.getElementById('clearInjectBtn').addEventListener('click', () => {
    if (activeBinSourceEl && mountPoint.contains(activeBinSourceEl)) {
      updateCardInspector('', null);
    }
    mountPoint.innerHTML = '<span class="mount-empty">已销毁动态表单节点</span>';
    appendLog('', '动态注入', '已销毁动态节点并清理关联诊断');
  });

  /* ---------- Shadow DOM Form (Shared CSS Vars + Identical Telemetry Hooks) ---------- */
  const shadowHost = document.getElementById('shadowHost');
  const shadowRoot = shadowHost.attachShadow({ mode: 'open' });
  shadowRoot.innerHTML = `
    <style>
      :host { display: block; font-family: inherit; }
      form { display: flex; flex-direction: column; gap: 12px; }
      .field { position: relative; display: grid; gap: 6px; }
      label { font: 500 12px/1.35 var(--font-sans, system-ui); color: var(--text-2); }
      input {
        width: 100%; height: 36px; box-sizing: border-box; padding: 0 11px; font-size: 14px;
        font-family: inherit; border-radius: var(--radius-sm, 8px);
        border: 1px solid var(--line-strong); background: var(--bg-input); color: var(--text-1);
        transition: border-color 0.12s, box-shadow 0.12s;
      }
      input:focus-visible { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
      @keyframes autofillDetected { from { opacity: 0.999; } to { opacity: 1; } }
      input:-webkit-autofill, input:autofill { animation-name: autofillDetected; animation-duration: 0.01s; }
      .field.is-autofilled { box-shadow: inset 2px 0 0 var(--af-ring); padding-inline-start: 10px; }
      .field.is-autofilled > label::after {
        content: "AUTOFILLED"; margin-inline-start: 8px; padding: 1px 6px; border-radius: 4px;
        font: 600 9.5px/14px var(--font-mono, monospace); color: var(--accent); background: var(--accent-soft);
      }
      :host(.lab-af) input:-webkit-autofill {
        -webkit-text-fill-color: var(--text-1);
        box-shadow: inset 0 0 0 100vmax var(--af-bg);
      }
      .actions { display: flex; gap: 8px; }
      button.primary {
        height: 34px; padding: 0 14px; font-size: 13px; font-weight: 550; border-radius: 8px;
        border: 0; background: var(--accent); color: var(--on-accent); cursor: pointer; font-family: inherit;
      }
      button.ghost {
        height: 34px; padding: 0 12px; font-size: 12.5px; font-weight: 500; border-radius: 8px;
        border: 1px solid var(--line-strong); background: var(--bg-surface); color: var(--text-1); cursor: pointer; font-family: inherit;
      }
    </style>
    <form id="form-shadow" data-form-label="Shadow DOM 表单" autocomplete="on" novalidate>
      <div class="field">
        <label for="sh-name">Shadow DOM 姓名</label>
        <input id="sh-name" name="shadow_name" type="text" autocomplete="name" data-sensitivity="pii" placeholder="Name inside Shadow DOM" />
      </div>
      <div class="field">
        <label for="sh-email">Shadow DOM 邮箱</label>
        <input id="sh-email" name="shadow_email" type="email" dir="ltr" autocomplete="email" data-sensitivity="pii" placeholder="Email inside Shadow DOM" />
      </div>
      <div class="actions">
        <button type="submit" class="primary">本地模拟提交</button>
        <button type="reset" class="ghost">重置</button>
      </div>
    </form>
  `;

  /* ---------- Unified Root Event Pipeline (Document + ShadowRoot) ---------- */
  function markSectionAutofilled(el) {
    const hostEl = el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : el;
    const sec = hostEl.closest('.card-panel');
    if (!sec) return;
    const link = document.querySelector(`.nav-link[data-sec="${sec.id}"]`);
    if (link) link.setAttribute('data-autofilled', '');
  }

  function handleAutofillHit(el) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement)) return;
    const field = el.closest('.field');
    if (field) field.classList.add('is-autofilled');
    if (!autofilledSet.has(el)) {
      autofilledSet.add(el);
      autofillUniqueCount += 1;
      updateAutofillCounters();
    }
    markSectionAutofilled(el);
    const label = el.getAttribute('autocomplete') || el.name || el.id || 'field';
    appendLog('autofill', `自动填充 · ${label}`, maskForLog(el, el.value), el);
    if (el.getAttribute('data-bin-source') === 'true') {
      updateCardInspector(el.value, el);
    }
  }

  function handleResetSync(form) {
    requestAnimationFrame(() => {
      form.querySelectorAll('.field.is-autofilled').forEach((f) => f.classList.remove('is-autofilled'));
      form.querySelectorAll('input, select').forEach((el) => {
        if (autofilledSet.has(el)) {
          autofilledSet.delete(el);
          autofillUniqueCount = Math.max(0, autofillUniqueCount - 1);
        }
      });
      updateAutofillCounters();

      if (form.id === 'form-cc-standard' || form.id === 'form-cc-split' || form.id === 'form-cc-only' || form.id === 'form-cc-dynamic' || form.id === 'form-cc-mutator' || (activeBinSourceEl && form.contains(activeBinSourceEl))) {
        updateCardInspector('', null);
      }
      if (form.id === 'form-cc-dynamic') {
        setDynamicMaxlen(2);
        cancelFocusTimer();
      }
      if (form.id === 'form-iban') updateIbanBadge('');
      if (form.id === 'form-sections') syncShippingFieldset();
      if (form.id === 'form-otp-boxes') syncOtpCombined();
      if (form.id === 'form-login' || form.id === 'form-signup') resetPasswordVisibility(form);
      appendLog('', '表单重置', form.getAttribute('data-form-label') || form.id || 'form');
    });
  }

  function attachRootListeners(root) {
    root.addEventListener('submit', (e) => {
      e.preventDefault();
      inspectSubmission(e.target);
    });

    root.addEventListener('reset', (e) => {
      if (e.target instanceof HTMLFormElement) handleResetSync(e.target);
    });

    root.addEventListener('animationstart', (e) => {
      if (e.animationName === 'autofillDetected') handleAutofillHit(e.target);
    });

    root.addEventListener('input', (e) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement)) return;
      if (el.getAttribute('data-bin-source') === 'true') {
        updateCardInspector(el.value, el);
      }
    });

    root.addEventListener('change', (e) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement)) return;
      if (['inspectToggle', 'labAfToggle', 'mutatorSelect', 'sameAddressCheck', 'autoFocusOnLoadCheck'].includes(el.id)) return;
      if (el.getAttribute('data-bin-source') === 'true') {
        updateCardInspector(el.value, el);
      }
      const key = el.getAttribute('autocomplete') || el.name || el.id || 'field';
      appendLog('', `字段变更 · ${key}`, maskForLog(el, el.value), el);
    });
  }

  attachRootListeners(document);
  attachRootListeners(shadowRoot);

  /* ---------- FormData-Faithful Local Submission Inspector ---------- */
  const submitDialog = document.getElementById('submitDialog');
  const dialogTitle = document.getElementById('dialogTitle');
  const dialogPayload = document.getElementById('dialogPayload');
  const shortcutDialog = document.getElementById('shortcutDialog');

  function findControlByName(form, name, seenIndex) {
    const matches = Array.from(form.elements).filter((el) => el.name === name && !el.disabled);
    return matches[seenIndex] || matches[0] || null;
  }

  function inspectSubmission(form, customTitle) {
    if (form.id === 'form-otp-boxes') syncOtpCombined();
    const fd = new FormData(form);
    const entries = [];
    const nameCounter = Object.create(null);

    for (const [key, rawVal] of fd.entries()) {
      const idx = nameCounter[key] || 0;
      nameCounter[key] = idx + 1;
      const ctrl = findControlByName(form, key, idx);
      entries.push({
        name: key,
        value: maskForLog(ctrl, rawVal),
        autofilled: Boolean(ctrl && autofilledSet.has(ctrl)),
      });
    }

    const label = customTitle || `${form.getAttribute('data-form-label') || '表单'} · 本地安全拦截`;
    dialogTitle.textContent = label;
    dialogPayload.textContent = JSON.stringify(
      {
        policy: "CSP form-action 'none' · 本次仅本地预览",
        timestamp: new Date().toISOString(),
        entryCount: entries.length,
        formDataEntries: entries,
      },
      null,
      2
    );

    appendLog('submit', label, `已按 FormData 拦截 ${entries.length} 项（网络未外发）`, form);
    openModal(submitDialog);
  }

  function openModal(dlg) {
    if (typeof dlg.showModal === 'function') {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
  }

  function closeModal(dlg) {
    if (typeof dlg.close === 'function' && dlg.open) dlg.close();
    else dlg.removeAttribute('open');
    if (dlg === submitDialog) dialogPayload.textContent = '';
  }

  document.getElementById('closeDialogBtn').addEventListener('click', () => closeModal(submitDialog));
  document.getElementById('confirmDialogBtn').addEventListener('click', () => closeModal(submitDialog));
  submitDialog.addEventListener('close', () => { dialogPayload.textContent = ''; });
  submitDialog.addEventListener('click', (e) => { if (e.target === submitDialog) closeModal(submitDialog); });

  document.getElementById('shortcutHelpBtn').addEventListener('click', () => {
    document.getElementById('moreMenu').removeAttribute('open');
    openModal(shortcutDialog);
  });
  document.getElementById('closeShortcutBtn').addEventListener('click', () => closeModal(shortcutDialog));
  shortcutDialog.addEventListener('click', (e) => { if (e.target === shortcutDialog) closeModal(shortcutDialog); });

  /* ---------- Reset All (with confirmation) ---------- */
  document.getElementById('resetAllBtn').addEventListener('click', () => {
    document.getElementById('moreMenu').removeAttribute('open');
    if (!window.confirm('确认清空页面中所有测试表单与诊断状态吗？')) return;
    document.querySelectorAll('form').forEach((f) => f.reset());
    shadowRoot.querySelectorAll('form').forEach((f) => f.reset());
    resetPasswordVisibility(document);
    setPhoneVisible(false);
    setDynamicMaxlen(2);
    cancelFocusTimer();
    updateCardInspector('', null);
    updateIbanBadge('');
    syncShippingFieldset();
    syncOtpCombined();
    dialogPayload.textContent = '';
    autofillUniqueCount = 0;
    updateAutofillCounters();
    document.querySelectorAll('.nav-link[data-autofilled]').forEach((a) => a.removeAttribute('data-autofilled'));
    appendLog('', '全部清空', '已复位主文档与 Shadow DOM 全部测试表单');
  });

  /* ---------- Keyboard Shortcuts ---------- */
  const orderedSections = ['sec-card', 'sec-card-edge', 'sec-iban', 'sec-profile', 'sec-sections', 'sec-auth', 'sec-otp', 'sec-off', 'sec-modern'];
  const themeOrder = ['system', 'light', 'dark'];

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      setDrawerOpen(false);
      document.getElementById('moreMenu').removeAttribute('open');
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'SELECT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) return;

    const k = e.key.toLowerCase();
    if (k === 'i') {
      inspectToggle.checked = !inspectToggle.checked;
      inspectToggle.dispatchEvent(new Event('change'));
    } else if (k === 'l') {
      const isOpen = telemetryPanel.getAttribute('data-open') === 'true';
      setDrawerOpen(!isOpen);
    } else if (k === 't') {
      const cur = document.documentElement.getAttribute('data-theme-mode') || 'system';
      const next = themeOrder[(themeOrder.indexOf(cur) + 1) % themeOrder.length];
      applyTheme(next, true);
    } else if (/^[1-9]$/.test(k)) {
      const target = document.getElementById(orderedSections[Number(k) - 1]);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  /* ---------- Sidebar Scroll Spy ---------- */
  const navLinks = Array.from(document.querySelectorAll('.nav-link'));
  const sections = navLinks.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);

  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${entry.target.id}`));
        });
      },
      { rootMargin: '-18% 0px -70% 0px', threshold: 0 }
    );
    sections.forEach((s) => obs.observe(s));
  }

  /* ---------- Init ---------- */
  applyTheme(document.documentElement.getAttribute('data-theme-mode') || 'system', false);
  updateContextBadge();
  syncFieldAttributes(document);
  syncShippingFieldset();
  updateCardInspector('', null);
  updateIbanBadge('');
  if (autoFocusCheck.checked) {
    startFocusCountdown('载入自动聚焦');
  }
})();
