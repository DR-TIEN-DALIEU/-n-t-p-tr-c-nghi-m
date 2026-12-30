(() => {
  "use strict";

  const STORAGE_KEYS = {
    theme: "tn_theme_v1",
    disabledRepoIds: "tn_disabled_repo_sources_v1",
    localSourcesFallback: "tn_local_sources_v1",
    remoteUrls: "tn_remote_sources_v1",
    history: "tn_history_v1",
    wrongBank: "tn_wrong_bank_v1",
  };

  const IDB_NAME = "thitracnghiem_db_v1";
  const IDB_STORE = "local_sources";
  const LETTERS = ["A", "B", "C", "D", "E", "F"];
  const MAX_HISTORY = 20;

  const state = {
    repoSources: [],
    localSources: [],
    remoteSources: [],
    disabledRepoIds: new Set(),
    sourceDataCache: {},
    history: [],
    wrongBank: [], // [{ uid, topicName, stem, options, explain, sourceTitle }]
    quiz: null,
    timerId: null,
    remainingSec: 0,
    startedAt: 0,
    searchDebounce: null,
    idbAvailable: true,
  };

  const el = {
    statusText: document.getElementById("statusText"),
    btnTheme: document.getElementById("btnTheme"),
    selectSource: document.getElementById("selectSource"),
    selectTopic: document.getElementById("selectTopic"),
    topicMeta: document.getElementById("topicMeta"),
    inputNumQ: document.getElementById("inputNumQ"),
    inputTimer: document.getElementById("inputTimer"),
    chkShuffleOptions: document.getElementById("chkShuffleOptions"),
    btnReview: document.getElementById("btnReview"),
    btnCheck: document.getElementById("btnCheck"),
    btnMockTest: document.getElementById("btnMockTest"),
    btnMockAll: document.getElementById("btnMockAll"),
    statSources: document.getElementById("statSources"),
    statTopics: document.getElementById("statTopics"),
    statQuestions: document.getElementById("statQuestions"),
    statWrongBank: document.getElementById("statWrongBank"),
    wrongBankInfo: document.getElementById("wrongBankInfo"),
    btnPracticeWrong: document.getElementById("btnPracticeWrong"),
    btnClearWrongBank: document.getElementById("btnClearWrongBank"),
    historyList: document.getElementById("historyList"),
    btnClearHistory: document.getElementById("btnClearHistory"),
    // Quiz modal
    quizModal: document.getElementById("quizModal"),
    quizTitle: document.getElementById("quizTitle"),
    quizSub: document.getElementById("quizSub"),
    timerBadge: document.getElementById("timerBadge"),
    btnCloseQuiz: document.getElementById("btnCloseQuiz"),
    quizSearch: document.getElementById("quizSearch"),
    chkWrongOnly: document.getElementById("chkWrongOnly"),
    chkFlagOnly: document.getElementById("chkFlagOnly"),
    quizProgress: document.getElementById("quizProgress"),
    questionList: document.getElementById("questionList"),
    questionNav: document.getElementById("questionNav"),
    resultInline: document.getElementById("resultInline"),
    btnToCheck: document.getElementById("btnToCheck"),
    btnSubmitQuiz: document.getElementById("btnSubmitQuiz"),
    btnRetryQuiz: document.getElementById("btnRetryQuiz"),
    // Manager modal
    btnManageSources: document.getElementById("btnManageSources"),
    sourceModal: document.getElementById("sourceModal"),
    btnCloseManager: document.getElementById("btnCloseManager"),
    btnSyncRepo: document.getElementById("btnSyncRepo"),
    btnPickFile: document.getElementById("btnPickFile"),
    btnDownloadExcelTpl: document.getElementById("btnDownloadExcelTpl"),
    fileImport: document.getElementById("fileImport"),
    inputUrlTitle: document.getElementById("inputUrlTitle"),
    inputUrl: document.getElementById("inputUrl"),
    btnAddUrl: document.getElementById("btnAddUrl"),
    sourceList: document.getElementById("sourceList"),
    manifestHelper: document.getElementById("manifestHelper"),
    manifestSnippet: document.getElementById("manifestSnippet"),
    btnCopySnippet: document.getElementById("btnCopySnippet"),
    toast: document.getElementById("toast"),
  };

  // ---------- Utilities ----------
  function showToast(msg, ms = 3000) {
    el.toast.textContent = msg;
    el.toast.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.toast.classList.add("hidden"), ms);
  }

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      showToast("Bộ nhớ localStorage đã đầy, hãy xóa bớt lịch sử hoặc nguồn cũ.");
      return false;
    }
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function slugify(str) {
    return (
      String(str || "nguon-moi")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "nguon-moi"
    );
  }

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.round(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m > 0 ? `${m}p ${r}s` : `${r}s`;
  }

  // ---------- IndexedDB helper for large local sources ----------
  function openDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error("No IndexedDB"));
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGetAllLocalSources() {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      state.idbAvailable = false;
      return readJSON(STORAGE_KEYS.localSourcesFallback, []);
    }
  }

  async function idbPutLocalSource(entry) {
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      state.idbAvailable = false;
      writeJSON(STORAGE_KEYS.localSourcesFallback, state.localSources);
    }
  }

  async function idbDeleteLocalSource(id) {
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      state.idbAvailable = false;
      writeJSON(STORAGE_KEYS.localSourcesFallback, state.localSources);
    }
  }

  // ---------- Data inspection & normalization ----------
  function countSourceStats(topicsObj) {
    if (!topicsObj || typeof topicsObj !== "object") return { topics: 0, questions: 0, invalid: 0 };
    let topics = 0;
    let questions = 0;
    let invalid = 0;
    for (const val of Object.values(topicsObj)) {
      if (!val || typeof val !== "object") continue;
      topics++;
      for (const [qk, q] of Object.entries(val)) {
        if (qk === "name") continue;
        if (!q || typeof q !== "object" || !String(q.Q || "").trim()) {
          invalid++;
          continue;
        }
        const ans = String(q.A || "").trim().toUpperCase();
        const ansIdx = LETTERS.indexOf(ans) + 1;
        if (ansIdx < 1 || q[String(ansIdx)] === undefined || String(q[String(ansIdx)]).trim() === "") {
          invalid++;
          continue;
        }
        questions++;
      }
    }
    return { topics, questions, invalid };
  }

  function normalizeSourceJSON(raw, fallbackTitle) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("Cấu trúc JSON phải là object (xem data/_template.json).");
    }
    if (raw.topics && typeof raw.topics === "object" && !Array.isArray(raw.topics)) {
      return { title: raw.title || fallbackTitle, data: raw.topics };
    }
    const keys = Object.keys(raw);
    if (keys.length > 0) {
      const firstVal = raw[keys[0]];
      const isMonolithic =
        firstVal &&
        typeof firstVal === "object" &&
        !("name" in firstVal) &&
        Object.values(firstVal).some((v) => v && typeof v === "object" && "name" in v);
      if (isMonolithic) {
        return { multi: true, raw };
      }
    }
    return { title: fallbackTitle, data: raw };
  }

  function isRepoSourceEnabled(src) {
    return src.enabled !== false && !state.disabledRepoIds.has(src.id);
  }

  function getAllSources() {
    return [
      ...state.repoSources.map((s) => ({ ...s, origin: "repo", active: isRepoSourceEnabled(s) })),
      ...state.remoteSources.map((s) => ({ ...s, origin: "remote", active: s.enabled !== false })),
      ...state.localSources.map((s) => ({ ...s, origin: "local", active: s.enabled !== false })),
    ];
  }

  function getActiveSources() {
    return getAllSources().filter((s) => s.active);
  }

  // ---------- Theme ----------
  function initTheme() {
    const saved = localStorage.getItem(STORAGE_KEYS.theme) || "light";
    document.documentElement.setAttribute("data-theme", saved);
    el.btnTheme.textContent = saved === "dark" ? "☀️" : "🌙";
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(STORAGE_KEYS.theme, next);
    el.btnTheme.textContent = next === "dark" ? "☀️" : "🌙";
  }

  // ---------- Loading Data ----------
  async function loadRepoManifest(forceFresh = false) {
    const url = forceFresh ? `./data/manifest.json?t=${Date.now()}` : "./data/manifest.json";
    try {
      const res = await fetch(url, { cache: forceFresh ? "no-store" : "default" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const manifest = await res.json();
      state.repoSources = Array.isArray(manifest.sources) ? manifest.sources : [];
    } catch (err) {
      console.warn("Không thể tải data/manifest.json:", err);
      state.repoSources = [];
      showToast("Không tải được data/manifest.json (khi chạy local, hãy dùng python3 -m http.server).");
    }
  }

  async function loadPersistedState() {
    state.disabledRepoIds = new Set(readJSON(STORAGE_KEYS.disabledRepoIds, []));
    state.remoteSources = readJSON(STORAGE_KEYS.remoteUrls, []);
    state.history = readJSON(STORAGE_KEYS.history, []);
    state.wrongBank = readJSON(STORAGE_KEYS.wrongBank, []);
    state.localSources = await idbGetAllLocalSources();
    for (const s of state.localSources) {
      if (s.data) state.sourceDataCache[s.id] = s.data;
    }
  }

  async function ensureSourceData(sourceId) {
    if (state.sourceDataCache[sourceId]) return state.sourceDataCache[sourceId];
    const src = getAllSources().find((s) => s.id === sourceId);
    if (!src) throw new Error("Không tìm thấy nguồn câu hỏi.");
    if (src.origin === "local") {
      state.sourceDataCache[sourceId] = src.data;
      return src.data;
    }
    const targetUrl = src.origin === "repo" ? `./${src.file.replace(/^\.\//, "")}` : src.url;
    el.statusText.textContent = `Đang tải: ${src.title}...`;
    const res = await fetch(targetUrl);
    if (!res.ok) throw new Error(`Không tải được ${src.title} (HTTP ${res.status})`);
    const raw = await res.json();
    const norm = normalizeSourceJSON(raw, src.title);
    const topicsData = norm.multi ? raw[Object.keys(raw)[0]] : norm.data;
    state.sourceDataCache[sourceId] = topicsData;
    const stats = countSourceStats(topicsData);
    src.topicCount = stats.topics;
    src.questionCount = stats.questions;
    updateStatusBar();
    return topicsData;
  }

  // ---------- Home UI ----------
  function updateStatusBar() {
    const active = getActiveSources();
    let topics = 0;
    let questions = 0;
    for (const s of active) {
      const cached = state.sourceDataCache[s.id];
      if (cached) {
        const st = countSourceStats(cached);
        topics += st.topics;
        questions += st.questions;
      } else {
        topics += Number(s.topicCount || 0);
        questions += Number(s.questionCount || 0);
      }
    }
    el.statSources.textContent = active.length;
    el.statTopics.textContent = topics;
    el.statQuestions.textContent = questions.toLocaleString("vi-VN");
    el.statWrongBank.textContent = state.wrongBank.length;
    el.statusText.textContent = `${active.length} nguồn đang bật • ${questions.toLocaleString("vi-VN")} câu hỏi`;

    el.btnPracticeWrong.disabled = state.wrongBank.length === 0;
    el.wrongBankInfo.textContent =
      state.wrongBank.length > 0
        ? `Hiện có ${state.wrongBank.length} câu từng làm sai. Bạn có thể ôn lại cho đến khi thuộc hết.`
        : "Các câu bạn trả lời sai khi kiểm tra / thi thử sẽ tự động lưu vào đây để ôn lại.";

    renderHistoryList();
  }

  function renderHistoryList() {
    if (!state.history.length) {
      el.historyList.innerHTML = `<div class="hint">Chưa có bài kiểm tra hoặc thi thử nào.</div>`;
      return;
    }
    el.historyList.innerHTML = state.history
      .map(
        (h) => `
      <div class="history-item">
        <div>
          <div><strong>${escapeHtml(h.title)}</strong></div>
          <div class="history-meta">${escapeHtml(h.date)} • ${escapeHtml(h.duration)}</div>
        </div>
        <div class="history-score">${h.correct}/${h.total} (${h.pct}%)</div>
      </div>`
      )
      .join("");
  }

  async function renderSourceDropdown(preserveId = "") {
    const active = getActiveSources();
    if (active.length === 0) {
      el.selectSource.innerHTML = `<option value="">-- Chưa có nguồn nào đang bật --</option>`;
      el.selectTopic.innerHTML = `<option value="">-- Trống --</option>`;
      el.topicMeta.textContent = "Hãy mở Quản lý nguồn để bật hoặc thêm bộ câu hỏi.";
      updateStatusBar();
      return;
    }
    el.selectSource.innerHTML = active
      .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.title)}</option>`)
      .join("");
    if (preserveId && active.some((s) => s.id === preserveId)) {
      el.selectSource.value = preserveId;
    }
    await renderTopicDropdown();
    updateStatusBar();
  }

  async function renderTopicDropdown() {
    const sourceId = el.selectSource.value;
    if (!sourceId) return;
    try {
      const data = await ensureSourceData(sourceId);
      const entries = Object.entries(data).filter(([, v]) => v && typeof v === "object");
      el.selectTopic.innerHTML = entries
        .map(([key, val]) => {
          const count = Object.keys(val).filter((qk) => qk !== "name" && val[qk]?.Q).length;
          return `<option value="${escapeHtml(key)}">${escapeHtml(val.name || key)} (${count} câu)</option>`;
        })
        .join("");
      updateTopicMeta();
    } catch (err) {
      el.selectTopic.innerHTML = `<option value="">-- Lỗi tải dữ liệu --</option>`;
      el.topicMeta.textContent = err.message;
      showToast(err.message);
    }
  }

  function updateTopicMeta() {
    const sourceId = el.selectSource.value;
    const topicKey = el.selectTopic.value;
    const data = state.sourceDataCache[sourceId];
    if (!data || !data[topicKey]) {
      el.topicMeta.textContent = "—";
      return;
    }
    const topicObj = data[topicKey];
    const qCount = Object.keys(topicObj).filter((k) => k !== "name" && topicObj[k]?.Q).length;
    const totalSrc = countSourceStats(data).questions;
    el.topicMeta.textContent = `Chủ đề này có ${qCount} câu • Toàn nguồn có ${totalSrc} câu.`;
  }

  // ---------- Quiz Engine ----------
  function buildQuestionItems(sourceTitle, topicEntries, shuffleOptions) {
    const items = [];
    for (const [topicName, topicObj] of topicEntries) {
      for (const [qk, q] of Object.entries(topicObj)) {
        if (qk === "name" || !q || typeof q !== "object" || !q.Q) continue;
        const ansLetter = String(q.A || "").trim().toUpperCase();
        const ansIdx = LETTERS.indexOf(ansLetter) + 1;
        const rawOpts = [];
        for (let i = 1; i <= 6; i++) {
          if (q[String(i)] !== undefined && String(q[String(i)]).trim() !== "") {
            rawOpts.push({
              origIndex: i,
              text: String(q[String(i)]),
              isCorrect: i === ansIdx,
            });
          }
        }
        if (rawOpts.length === 0) continue;
        items.push({
          uid: `${sourceTitle}::${topicName}::${qk}`,
          sourceTitle,
          topicName,
          stem: String(q.Q),
          explain: String(q.explain || q.note || "").trim(),
          options: shuffleOptions ? shuffle(rawOpts) : rawOpts,
          selectedIdx: null,
          flagged: false,
        });
      }
    }
    return items;
  }

  async function startQuiz(mode) {
    const shuffleOpts = el.chkShuffleOptions.checked && mode !== "review";
    const numQ = Math.max(1, parseInt(el.inputNumQ.value, 10) || 30);
    const timerMin = Math.max(1, parseInt(el.inputTimer.value, 10) || 30);

    let items = [];
    let title = "";
    let subtitle = "";

    if (mode === "wrong-bank") {
      if (!state.wrongBank.length) {
        showToast("Sổ tay câu sai hiện đang trống.");
        return;
      }
      items = state.wrongBank.map((q) => ({
        ...q,
        options: shuffleOpts ? shuffle(q.options) : q.options.slice(),
        selectedIdx: null,
        flagged: false,
      }));
      title = "Ôn lại sổ tay câu sai";
      subtitle = `${items.length} câu đã lưu`;
    } else if (mode === "mock-all") {
      const active = getActiveSources();
      if (!active.length) {
        showToast("Chưa có nguồn nào đang bật.");
        return;
      }
      let pool = [];
      for (const s of active) {
        try {
          const data = await ensureSourceData(s.id);
          const entries = Object.entries(data)
            .filter(([, v]) => v && typeof v === "object")
            .map(([k, v]) => [v.name || k, v]);
          pool = pool.concat(buildQuestionItems(s.title, entries, shuffleOpts));
        } catch (err) {
          showToast(`Bỏ qua "${s.title}": ${err.message}`);
        }
      }
      const take = Math.min(numQ, pool.length);
      items = shuffle(pool).slice(0, take);
      title = `Thi thử tổng hợp (${active.length} nguồn)`;
      subtitle = `${take}/${pool.length} câu ngẫu nhiên`;
    } else {
      const sourceId = el.selectSource.value;
      if (!sourceId) {
        showToast("Vui lòng chọn hoặc thêm một nguồn câu hỏi trước.");
        return;
      }
      const data = await ensureSourceData(sourceId);
      const srcMeta = getAllSources().find((s) => s.id === sourceId);
      const topicKey = el.selectTopic.value;
      subtitle = srcMeta?.title || "";

      if (mode === "review") {
        const topicObj = data[topicKey];
        if (!topicObj) return;
        items = buildQuestionItems(subtitle, [[topicObj.name || topicKey, topicObj]], false);
        title = `Ôn tập: ${topicObj.name || topicKey}`;
      } else if (mode === "check") {
        const topicObj = data[topicKey];
        if (!topicObj) return;
        const allItems = buildQuestionItems(subtitle, [[topicObj.name || topicKey, topicObj]], shuffleOpts);
        const take = Math.min(numQ, allItems.length);
        items = shuffle(allItems).slice(0, take);
        title = `Kiểm tra: ${topicObj.name || topicKey}`;
        subtitle += ` • ${take}/${allItems.length} câu ngẫu nhiên`;
      } else {
        const entries = Object.entries(data)
          .filter(([, v]) => v && typeof v === "object")
          .map(([k, v]) => [v.name || k, v]);
        const allItems = buildQuestionItems(subtitle, entries, shuffleOpts);
        const take = Math.min(numQ, allItems.length);
        items = shuffle(allItems).slice(0, take);
        title = `Thi thử: ${subtitle}`;
        subtitle = `${take}/${allItems.length} câu ngẫu nhiên toàn nguồn`;
      }
    }

    state.quiz = {
      mode,
      title,
      subtitle,
      items,
      submitted: false,
      timerMin,
    };
    state.startedAt = Date.now();
    openQuizUI();
  }

  function openQuizUI() {
    const qz = state.quiz;
    if (!qz) return;
    stopTimer();

    el.quizTitle.textContent = qz.title;
    el.quizSub.textContent = `${qz.subtitle} (${qz.items.length} câu)`;
    el.quizSearch.value = "";
    el.chkWrongOnly.checked = false;
    el.chkFlagOnly.checked = false;
    el.resultInline.textContent = "";

    const isFreeMode = qz.mode === "review" || qz.mode === "wrong-bank";
    el.btnToCheck.classList.toggle("hidden", qz.mode !== "review");
    el.btnSubmitQuiz.classList.toggle("hidden", isFreeMode);
    el.btnRetryQuiz.classList.add("hidden");

    if (isFreeMode) {
      el.timerBadge.textContent = "Tự do";
    } else {
      startTimer(qz.timerMin * 60);
    }

    renderQuizQuestions();
    renderQuizNav();
    updateQuizProgress();
    el.quizModal.classList.remove("hidden");
    el.questionList.scrollTop = 0;
  }

  function closeQuizUI(force = false) {
    const qz = state.quiz;
    if (
      !force &&
      qz &&
      !qz.submitted &&
      (qz.mode === "check" || qz.mode === "mock" || qz.mode === "mock-all") &&
      qz.items.some((i) => i.selectedIdx !== null)
    ) {
      if (!confirm("Bài kiểm tra chưa nộp. Bạn chắc chắn muốn đóng và bỏ kết quả đang làm?")) return;
    }
    stopTimer();
    el.quizModal.classList.add("hidden");
    state.quiz = null;
    updateStatusBar();
  }

  function startTimer(seconds) {
    state.remainingSec = seconds;
    const render = () => {
      const m = Math.floor(state.remainingSec / 60);
      const s = state.remainingSec % 60;
      el.timerBadge.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    };
    render();
    state.timerId = setInterval(() => {
      state.remainingSec--;
      if (state.remainingSec <= 0) {
        state.remainingSec = 0;
        render();
        submitQuiz(true);
      } else {
        render();
      }
    }, 1000);
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function renderQuizQuestions() {
    const qz = state.quiz;
    if (!qz) return;
    const keyword = el.quizSearch.value.trim().toLowerCase();
    const wrongOnly = el.chkWrongOnly.checked;
    const flagOnly = el.chkFlagOnly.checked;
    const isInstant = qz.mode === "review" || qz.mode === "wrong-bank";
    const showAnswers = isInstant || qz.submitted;

    const parts = [];
    qz.items.forEach((item, idx) => {
      const hasPicked = item.selectedIdx !== null;
      const isCorrect = hasPicked && item.options[item.selectedIdx]?.isCorrect;
      if (flagOnly && !item.flagged) return;
      if (wrongOnly) {
        if (isInstant && (!hasPicked || isCorrect)) return;
        if (qz.submitted && isCorrect) return;
      }
      if (keyword) {
        const hay = `${item.stem} ${item.topicName} ${item.options.map((o) => o.text).join(" ")}`.toLowerCase();
        if (!hay.includes(keyword)) return;
      }

      const cardCls = [];
      if (showAnswers && (hasPicked || qz.submitted)) {
        cardCls.push(isCorrect ? "is-correct" : "is-wrong");
      }

      const optsHtml = item.options
        .map((opt, oi) => {
          const checked = item.selectedIdx === oi ? "checked" : "";
          const disabled = qz.submitted ? "disabled" : "";
          const labelCls = [];
          if (showAnswers && (hasPicked || qz.submitted)) {
            if (opt.isCorrect) labelCls.push("opt-correct");
            else if (item.selectedIdx === oi && !opt.isCorrect) labelCls.push("opt-wrong");
          }
          return `
            <label class="opt-label ${labelCls.join(" ")}">
              <input type="radio" name="q-${idx}" data-qidx="${idx}" data-oidx="${oi}" ${checked} ${disabled}>
              <span><strong>${LETTERS[oi]}.</strong> ${escapeHtml(opt.text)}</span>
            </label>
          `;
        })
        .join("");

      let feedbackHtml = "";
      if (showAnswers && (hasPicked || qz.submitted)) {
        const correctOptIdx = item.options.findIndex((o) => o.isCorrect);
        const correctLabel = correctOptIdx >= 0 ? LETTERS[correctOptIdx] : "?";
        if (isCorrect) {
          feedbackHtml = `<div class="q-feedback ok">✓ Chính xác!</div>`;
        } else if (hasPicked) {
          feedbackHtml = `<div class="q-feedback wrong">✗ Chưa đúng — Đáp án đúng là ${correctLabel}.</div>`;
        } else {
          feedbackHtml = `<div class="q-feedback wrong">• Chưa chọn — Đáp án đúng là ${correctLabel}.</div>`;
        }
        if (item.explain) {
          feedbackHtml += `<div class="q-explain"><strong>Giải thích:</strong> ${escapeHtml(item.explain)}</div>`;
        }
      }

      const showTag = qz.mode === "mock" || qz.mode === "mock-all" || qz.mode === "wrong-bank";
      parts.push(`
        <article class="q-card ${cardCls.join(" ")}" id="q-card-${idx}">
          <div class="q-head">
            <div class="q-tags">
              ${showTag ? `<span class="q-topic-tag">${escapeHtml(item.topicName)}</span>` : ""}
            </div>
            <button type="button" class="btn-flag ${item.flagged ? "active" : ""}" data-flag="${idx}" title="Đánh dấu câu khó">
              ${item.flagged ? "★ Đã đánh dấu" : "☆ Đánh dấu"}
            </button>
          </div>
          <h3 class="q-stem"><span class="q-num">Câu ${idx + 1}:</span>${escapeHtml(item.stem)}</h3>
          <div class="options-wrap">${optsHtml}</div>
          ${feedbackHtml}
        </article>
      `);
    });

    el.questionList.innerHTML =
      parts.length > 0
        ? parts.join("")
        : `<div class="hint" style="text-align:center;padding:30px;">Không có câu hỏi phù hợp với bộ lọc hiện tại.</div>`;
  }

  function renderQuizNav() {
    const qz = state.quiz;
    if (!qz) return;
    const isInstant = qz.mode === "review" || qz.mode === "wrong-bank";
    el.questionNav.innerHTML = qz.items
      .map((item, idx) => {
        const cls = ["nav-dot"];
        if (item.flagged) cls.push("flagged");
        if (qz.submitted || (isInstant && item.selectedIdx !== null)) {
          if (item.selectedIdx !== null && item.options[item.selectedIdx]?.isCorrect) cls.push("correct");
          else cls.push("wrong");
        } else if (item.selectedIdx !== null) {
          cls.push("answered");
        }
        return `<button type="button" class="${cls.join(" ")}" data-jump="${idx}">${idx + 1}</button>`;
      })
      .join("");
  }

  function updateQuizProgress() {
    const qz = state.quiz;
    if (!qz) return;
    const picked = qz.items.filter((i) => i.selectedIdx !== null).length;
    el.quizProgress.textContent = `${picked}/${qz.items.length} đã chọn`;
  }

  function recordResultAndWrongBank(qz, correct, total, pct, elapsedSec) {
    // Save history
    const now = new Date();
    const dateStr = `${now.toLocaleDateString("vi-VN")} ${now.toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
    state.history.unshift({
      title: qz.title,
      correct,
      total,
      pct,
      duration: formatDuration(elapsedSec),
      date: dateStr,
    });
    state.history = state.history.slice(0, MAX_HISTORY);
    writeJSON(STORAGE_KEYS.history, state.history);

    // Update wrong bank (add wrong/unanswered items; remove items answered correctly)
    const map = new Map(state.wrongBank.map((x) => [x.uid, x]));
    for (const item of qz.items) {
      const ok = item.selectedIdx !== null && item.options[item.selectedIdx]?.isCorrect;
      if (ok) {
        map.delete(item.uid);
      } else {
        map.set(item.uid, {
          uid: item.uid,
          sourceTitle: item.sourceTitle,
          topicName: item.topicName,
          stem: item.stem,
          explain: item.explain,
          options: item.options,
        });
      }
    }
    state.wrongBank = Array.from(map.values());
    writeJSON(STORAGE_KEYS.wrongBank, state.wrongBank);
  }

  function submitQuiz(auto = false) {
    const qz = state.quiz;
    if (!qz || qz.submitted) return;
    stopTimer();
    qz.submitted = true;

    const total = qz.items.length;
    let correct = 0;
    let unanswered = 0;
    for (const item of qz.items) {
      if (item.selectedIdx === null) unanswered++;
      else if (item.options[item.selectedIdx]?.isCorrect) correct++;
    }
    const wrong = total - correct - unanswered;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const elapsedSec = (Date.now() - state.startedAt) / 1000;

    recordResultAndWrongBank(qz, correct, total, pct, elapsedSec);

    el.resultInline.textContent = `${auto ? "Hết giờ! " : ""}Kết quả: ${correct}/${total} (${pct}%) • Đúng ${correct} | Sai ${wrong} | Bỏ trống ${unanswered}`;
    el.btnSubmitQuiz.classList.add("hidden");
    el.btnRetryQuiz.classList.remove("hidden");

    renderQuizQuestions();
    renderQuizNav();
    el.questionList.scrollTop = 0;
  }

  // ---------- Source Manager ----------
  function openSourceManager() {
    renderSourceManagerList();
    el.manifestHelper.classList.add("hidden");
    el.sourceModal.classList.remove("hidden");
  }

  function closeSourceManager() {
    el.sourceModal.classList.add("hidden");
    renderSourceDropdown(el.selectSource.value);
  }

  function renderSourceManagerList() {
    const all = getAllSources();
    if (!all.length) {
      el.sourceList.innerHTML = `<div class="hint">Chưa có nguồn nào. Hãy thêm file JSON/Excel hoặc URL.</div>`;
      return;
    }

    el.sourceList.innerHTML = all
      .map((s) => {
        const badgeText = s.origin === "repo" ? "GitHub Repo" : s.origin === "remote" ? "URL ngoài" : "Cục bộ";
        const badgeCls = s.origin === "repo" ? "badge-repo" : "badge-local";
        const cachedStats = state.sourceDataCache[s.id] ? countSourceStats(state.sourceDataCache[s.id]) : null;
        const countStr = cachedStats
          ? `${cachedStats.topics} chủ đề • ${cachedStats.questions} câu`
          : s.questionCount
          ? `${s.topicCount || "?"} chủ đề • ${s.questionCount} câu`
          : "Chưa nạp dữ liệu";
        return `
          <div class="source-item ${s.active ? "" : "disabled"}">
            <div class="source-info">
              <div class="source-title-row">
                <span>${escapeHtml(s.title)}</span>
                <span class="badge ${badgeCls}">${badgeText}</span>
                <span class="badge">${countStr}</span>
              </div>
              <div class="source-desc">${escapeHtml(s.description || s.file || s.url || "")}</div>
            </div>
            <div class="source-controls">
              <button type="button" class="btn btn-outline btn-sm" data-act="toggle" data-origin="${s.origin}" data-id="${escapeHtml(s.id)}">
                ${s.active ? "Tắt" : "Bật"}
              </button>
              <button type="button" class="btn btn-outline btn-sm" data-act="export" data-origin="${s.origin}" data-id="${escapeHtml(s.id)}">
                Tải JSON
              </button>
              ${
                s.origin !== "repo"
                  ? `<button type="button" class="btn btn-danger btn-sm" data-act="delete" data-origin="${s.origin}" data-id="${escapeHtml(s.id)}">Xóa</button>`
                  : ""
              }
            </div>
          </div>
        `;
      })
      .join("");
  }

  function showManifestSnippetFor(title, slug, desc = "") {
    const snippet = {
      id: slug,
      title,
      description: desc || `Bộ câu hỏi ${title}`,
      file: `data/${slug}.json`,
      enabled: true,
    };
    el.manifestSnippet.textContent = JSON.stringify(snippet, null, 2);
    el.manifestHelper.classList.remove("hidden");
  }

  function downloadJSON(filename, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  function downloadExcelTemplate() {
    if (typeof XLSX === "undefined") {
      showToast("Không tải được thư viện Excel.");
      return;
    }
    const rows = [
      ["Chủ đề", "Tên chủ đề mẫu (sửa tại ô B1)", "Đáp án"],
      [1, "Nội dung câu hỏi số 1?", "A"],
      ["", "Lựa chọn A (đúng)", ""],
      ["", "Lựa chọn B", ""],
      ["", "Lựa chọn C", ""],
      ["", "Lựa chọn D", ""],
      [2, "Nội dung câu hỏi số 2?", "C"],
      ["", "Lựa chọn A", ""],
      ["", "Lựa chọn B", ""],
      ["", "Lựa chọn C (đúng)", ""],
      ["", "Lựa chọn D", ""],
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [{ wch: 10 }, { wch: 48 }, { wch: 12 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ChuDe1");
    XLSX.writeFile(wb, "mau-cau-hoi.xlsx");
    showToast("Đã tải file mẫu Excel (mau-cau-hoi.xlsx).");
  }

  async function saveLocalSource(title, data, description = "Nhập từ file trên trình duyệt") {
    const baseSlug = slugify(title);
    const id = state.localSources.some((s) => s.id === baseSlug)
      ? `${baseSlug}-${Date.now().toString().slice(-4)}`
      : baseSlug;
    const stats = countSourceStats(data);
    const entry = {
      id,
      title,
      description,
      topicCount: stats.topics,
      questionCount: stats.questions,
      enabled: true,
      data,
    };
    state.localSources.push(entry);
    state.sourceDataCache[id] = data;
    await idbPutLocalSource(entry);
    showManifestSnippetFor(title, id, description);
    return { entry, stats };
  }

  function parseExcelFile(file) {
    return new Promise((resolve, reject) => {
      if (typeof XLSX === "undefined") {
        reject(new Error("Thiếu thư viện XLSX."));
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const workbook = XLSX.read(e.target.result, { type: "binary" });
          const out = {};
          workbook.SheetNames.forEach((sheetName) => {
            const ws = workbook.Sheets[sheetName];
            if (!ws || !ws["!ref"]) return;
            const range = XLSX.utils.decode_range(ws["!ref"]);
            const topic = { name: ws["B1"]?.v ? String(ws["B1"].v) : sheetName };
            let current = null;
            let num = 0;
            let optIdx = 0;
            for (let row = 2; row <= range.e.r + 1; row++) {
              const cellA = ws["A" + row];
              const cellB = ws["B" + row];
              const cellC = ws["C" + row];
              if (cellA && cellA.w && !isNaN(Number(cellA.w))) {
                if (current && num > 0) topic[String(num)] = current;
                num++;
                optIdx = 0;
                current = {
                  Q: cellB?.v !== undefined ? String(cellB.v) : "",
                  A: cellC?.v !== undefined ? String(cellC.v).trim().toUpperCase() : "A",
                };
              } else if (current && cellB && cellB.v !== undefined) {
                optIdx++;
                current[String(optIdx)] = String(cellB.v);
              }
            }
            if (current && num > 0) topic[String(num)] = current;
            if (num > 0) out[slugify(sheetName)] = topic;
          });
          if (!Object.keys(out).length) {
            reject(new Error("Không đọc được câu hỏi nào. Hãy tải nút 'Mẫu Excel' để xem đúng cấu trúc."));
            return;
          }
          resolve(out);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error("Không thể đọc file Excel."));
      reader.readAsBinaryString(file);
    });
  }

  async function handleFileImport(file) {
    if (!file) return;
    const baseName = file.name.replace(/\.[^.]+$/, "");
    try {
      if (file.name.toLowerCase().endsWith(".json")) {
        const text = await file.text();
        const raw = JSON.parse(text);
        const norm = normalizeSourceJSON(raw, baseName);
        if (norm.multi) {
          let added = 0;
          let invalidTotal = 0;
          for (const [k, v] of Object.entries(norm.raw)) {
            const { stats } = await saveLocalSource(k.replace(/_/g, " "), v, `Tách từ ${file.name}`);
            invalidTotal += stats.invalid;
            added++;
          }
          showToast(
            `Đã nhập ${added} nguồn!${invalidTotal ? ` (bỏ qua ${invalidTotal} câu lỗi)` : ""}`,
            4000
          );
        } else {
          const { entry, stats } = await saveLocalSource(norm.title, norm.data, `Nhập từ ${file.name}`);
          showToast(
            `Đã thêm "${entry.title}" (${stats.questions} câu hợp lệ${stats.invalid ? `, ${stats.invalid} câu lỗi` : ""}).`,
            4000
          );
        }
      } else {
        const data = await parseExcelFile(file);
        const { entry, stats } = await saveLocalSource(baseName, data, `Nhập từ Excel ${file.name}`);
        showToast(
          `Đã thêm "${entry.title}" (${stats.questions} câu hợp lệ${stats.invalid ? `, ${stats.invalid} câu lỗi` : ""}).`,
          4000
        );
      }
      renderSourceManagerList();
      updateStatusBar();
    } catch (err) {
      showToast(`Lỗi nhập file: ${err.message}`, 4500);
    } finally {
      el.fileImport.value = "";
    }
  }

  async function handleAddUrl() {
    const url = el.inputUrl.value.trim();
    if (!url) {
      showToast("Vui lòng nhập đường dẫn URL JSON.");
      return;
    }
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = await res.json();
      const guessedTitle =
        el.inputUrlTitle.value.trim() || url.split("/").pop().replace(/\.json$/i, "") || "Nguồn URL";
      const norm = normalizeSourceJSON(raw, guessedTitle);
      const data = norm.multi ? raw[Object.keys(raw)[0]] : norm.data;
      const stats = countSourceStats(data);
      const id = `url-${slugify(guessedTitle)}-${Date.now().toString().slice(-4)}`;
      const entry = {
        id,
        title: guessedTitle,
        description: url,
        url,
        topicCount: stats.topics,
        questionCount: stats.questions,
        enabled: true,
      };
      state.remoteSources.push(entry);
      state.sourceDataCache[id] = data;
      writeJSON(STORAGE_KEYS.remoteUrls, state.remoteSources);
      el.inputUrl.value = "";
      el.inputUrlTitle.value = "";
      renderSourceManagerList();
      updateStatusBar();
      showToast(`Đã thêm nguồn từ URL (${stats.questions} câu hợp lệ).`);
    } catch (err) {
      showToast(`Không tải được URL: ${err.message}`, 4000);
    }
  }

  // ---------- Event Binding (bound once) ----------
  function bindEvents() {
    el.btnTheme.addEventListener("click", toggleTheme);
    el.selectSource.addEventListener("change", renderTopicDropdown);
    el.selectTopic.addEventListener("change", updateTopicMeta);

    el.btnReview.addEventListener("click", () => startQuiz("review"));
    el.btnCheck.addEventListener("click", () => startQuiz("check"));
    el.btnMockTest.addEventListener("click", () => startQuiz("mock"));
    el.btnMockAll.addEventListener("click", () => startQuiz("mock-all"));

    el.btnPracticeWrong.addEventListener("click", () => startQuiz("wrong-bank"));
    el.btnClearWrongBank.addEventListener("click", () => {
      if (!state.wrongBank.length) return;
      if (confirm("Xóa toàn bộ câu hỏi trong sổ tay câu sai?")) {
        state.wrongBank = [];
        writeJSON(STORAGE_KEYS.wrongBank, []);
        updateStatusBar();
        showToast("Đã xóa sổ tay câu sai.");
      }
    });
    el.btnClearHistory.addEventListener("click", () => {
      if (!state.history.length) return;
      if (confirm("Xóa toàn bộ lịch sử làm bài?")) {
        state.history = [];
        writeJSON(STORAGE_KEYS.history, []);
        updateStatusBar();
        showToast("Đã xóa lịch sử làm bài.");
      }
    });

    // Quiz modal
    el.btnCloseQuiz.addEventListener("click", () => closeQuizUI(false));
    el.quizSearch.addEventListener("input", () => {
      clearTimeout(state.searchDebounce);
      state.searchDebounce = setTimeout(renderQuizQuestions, 120);
    });
    el.chkWrongOnly.addEventListener("change", renderQuizQuestions);
    el.chkFlagOnly.addEventListener("change", renderQuizQuestions);
    el.btnSubmitQuiz.addEventListener("click", () => submitQuiz(false));
    el.btnToCheck.addEventListener("click", () => startQuiz("check"));
    el.btnRetryQuiz.addEventListener("click", () => {
      if (state.quiz) startQuiz(state.quiz.mode);
    });

    // Delegated listener for quiz answer changes & bookmark button
    el.questionList.addEventListener("click", (e) => {
      const flagBtn = e.target.closest("button[data-flag]");
      if (!flagBtn || !state.quiz) return;
      const idx = Number(flagBtn.dataset.flag);
      const item = state.quiz.items[idx];
      if (!item) return;
      item.flagged = !item.flagged;
      flagBtn.classList.toggle("active", item.flagged);
      flagBtn.textContent = item.flagged ? "★ Đã đánh dấu" : "☆ Đánh dấu";
      renderQuizNav();
    });

    el.questionList.addEventListener("change", (e) => {
      const target = e.target;
      if (!state.quiz || target.type !== "radio" || state.quiz.submitted) return;
      const qIdx = Number(target.dataset.qidx);
      const oIdx = Number(target.dataset.oidx);
      const item = state.quiz.items[qIdx];
      if (!item) return;
      item.selectedIdx = oIdx;
      updateQuizProgress();
      renderQuizNav();

      const isInstant = state.quiz.mode === "review" || state.quiz.mode === "wrong-bank";
      if (isInstant) {
        const card = document.getElementById(`q-card-${qIdx}`);
        if (card) {
          const isCorrect = item.options[oIdx]?.isCorrect;
          card.classList.remove("is-correct", "is-wrong");
          card.classList.add(isCorrect ? "is-correct" : "is-wrong");
          const labels = card.querySelectorAll(".opt-label");
          labels.forEach((lbl, idx) => {
            lbl.classList.remove("opt-correct", "opt-wrong");
            if (item.options[idx]?.isCorrect) lbl.classList.add("opt-correct");
            else if (idx === oIdx && !isCorrect) lbl.classList.add("opt-wrong");
          });
          let fb = card.querySelector(".q-feedback");
          if (!fb) {
            fb = document.createElement("div");
            card.appendChild(fb);
          }
          const correctIdx = item.options.findIndex((o) => o.isCorrect);
          fb.className = `q-feedback ${isCorrect ? "ok" : "wrong"}`;
          fb.textContent = isCorrect
            ? "✓ Chính xác!"
            : `✗ Chưa đúng — Đáp án đúng là ${correctIdx >= 0 ? LETTERS[correctIdx] : "?"}.`;
          if (item.explain && !card.querySelector(".q-explain")) {
            const ex = document.createElement("div");
            ex.className = "q-explain";
            ex.innerHTML = `<strong>Giải thích:</strong> ${escapeHtml(item.explain)}`;
            card.appendChild(ex);
          }
          // In wrong-bank mode, answering correctly removes it from wrong bank immediately
          if (state.quiz.mode === "wrong-bank" && isCorrect) {
            state.wrongBank = state.wrongBank.filter((x) => x.uid !== item.uid);
            writeJSON(STORAGE_KEYS.wrongBank, state.wrongBank);
          }
        }
      }
    });

    el.questionNav.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-jump]");
      if (!btn) return;
      const target = document.getElementById(`q-card-${btn.dataset.jump}`);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    // Manager modal
    el.btnManageSources.addEventListener("click", openSourceManager);
    el.btnCloseManager.addEventListener("click", closeSourceManager);
    el.btnPickFile.addEventListener("click", () => el.fileImport.click());
    el.btnDownloadExcelTpl.addEventListener("click", downloadExcelTemplate);
    el.fileImport.addEventListener("change", () => handleFileImport(el.fileImport.files[0]));
    el.btnAddUrl.addEventListener("click", handleAddUrl);
    el.btnCopySnippet.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(el.manifestSnippet.textContent);
        showToast("Đã copy đoạn JSON vào clipboard!");
      } catch {
        showToast("Không copy tự động được, hãy bôi đen và Ctrl+C.");
      }
    });

    el.btnSyncRepo.addEventListener("click", async () => {
      state.sourceDataCache = {};
      for (const s of state.localSources) state.sourceDataCache[s.id] = s.data;
      await loadRepoManifest(true);
      renderSourceManagerList();
      await renderSourceDropdown(el.selectSource.value);
      showToast("Đã đồng bộ lại danh sách nguồn từ data/manifest.json.");
    });

    el.sourceList.addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-act]");
      if (!btn) return;
      const { act, origin, id } = btn.dataset;

      if (act === "toggle") {
        if (origin === "repo") {
          if (state.disabledRepoIds.has(id)) state.disabledRepoIds.delete(id);
          else state.disabledRepoIds.add(id);
          writeJSON(STORAGE_KEYS.disabledRepoIds, Array.from(state.disabledRepoIds));
        } else if (origin === "local") {
          const item = state.localSources.find((s) => s.id === id);
          if (item) {
            item.enabled = item.enabled === false;
            await idbPutLocalSource(item);
          }
        } else if (origin === "remote") {
          const item = state.remoteSources.find((s) => s.id === id);
          if (item) item.enabled = item.enabled === false;
          writeJSON(STORAGE_KEYS.remoteUrls, state.remoteSources);
        }
        renderSourceManagerList();
        updateStatusBar();
      } else if (act === "delete") {
        if (origin === "local") {
          state.localSources = state.localSources.filter((s) => s.id !== id);
          await idbDeleteLocalSource(id);
        } else if (origin === "remote") {
          state.remoteSources = state.remoteSources.filter((s) => s.id !== id);
          writeJSON(STORAGE_KEYS.remoteUrls, state.remoteSources);
        }
        delete state.sourceDataCache[id];
        renderSourceManagerList();
        updateStatusBar();
        showToast("Đã xóa nguồn.");
      } else if (act === "export") {
        try {
          const data = await ensureSourceData(id);
          const src = getAllSources().find((s) => s.id === id);
          const slug = slugify(src?.id || src?.title || id);
          downloadJSON(`${slug}.json`, data);
          showManifestSnippetFor(src?.title || id, slug, src?.description || "");
          showToast(`Đã tải xuống ${slug}.json`);
        } catch (err) {
          showToast(`Không tải được dữ liệu: ${err.message}`);
        }
      }
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!el.quizModal.classList.contains("hidden")) closeQuizUI(false);
        else if (!el.sourceModal.classList.contains("hidden")) closeSourceManager();
      } else if (
        e.key === "/" &&
        !el.quizModal.classList.contains("hidden") &&
        document.activeElement !== el.quizSearch
      ) {
        e.preventDefault();
        el.quizSearch.focus();
      }
    });
  }

  // ---------- Init ----------
  async function init() {
    initTheme();
    bindEvents();
    await loadPersistedState();
    await loadRepoManifest(false);
    await renderSourceDropdown();
  }

  init();
})();
