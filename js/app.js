/**
 * Hệ Thống Ôn Luyện Trắc Nghiệm Lịch Sử Đảng CSVN (BAS1153 — PTIT)
 * 491 câu hỏi: Nhập môn (15), Chương I (60), Chương II (65), Chương III (81), Ngân hàng đề (270)
 */
(function () {
  'use strict';

  var ALL_QUESTIONS = window.LSD_QUESTIONS || [];
  var META = window.LSD_META || { chapters: [], lmsUnits: [] };
  var LETTERS = ['A', 'B', 'C', 'D'];
  var ANSWERS_KEY = 'lsd_ptit_answers_v2';
  var FLAGGED_KEY = 'lsd_ptit_flagged_v2';
  var THEME_KEY = 'lsd_ptit_theme';

  var CHAPTER_NAMES = {
    intro: 'Chương nhập môn',
    ch1: 'Chương I (1930–1945)',
    ch2: 'Chương II (1945–1975)',
    ch3: 'Chương III (1975–nay)',
    bank270: 'Ngân hàng đề (270 câu)',
  };

  var CHAPTER_OPTIONS = [
    { value: 'all', label: 'Tất cả học phần / chương' },
    { value: 'intro', groups: ['all', 'extended', 'saved', 'wrong'], label: '📖 Chương nhập môn (15 câu)' },
    { value: 'ch1', groups: ['all', 'lms', 'extended', 'saved', 'wrong'], label: '🏛️ Chương I: Thành lập Đảng & CMT8 1930–1945 (60 câu)' },
    { value: 'ch2', groups: ['all', 'lms', 'extended', 'saved', 'wrong'], label: '⚔️ Chương II: Hai cuộc kháng chiến 1945–1975 (65 câu)' },
    { value: 'ch3', groups: ['all', 'lms', 'extended', 'saved', 'wrong'], label: '🚀 Chương III: Quá độ & Đổi mới 1975–nay (81 câu)' },
    { value: 'bank270', groups: ['all', 'bank270', 'saved', 'wrong'], label: '📝 Ngân hàng đề ôn tập Lịch sử Đảng (270 câu)' },
  ];

  var LMS_UNIT_LABELS = {};
  (META.lmsUnits || []).forEach(function (u) {
    LMS_UNIT_LABELS[u.id] = u.label;
  });

  var state = {
    allQuestions: ALL_QUESTIONS,
    filteredQuestions: [],
    groupFilter: 'all',     // 'all' | 'lms' | 'extended' | 'bank270' | 'saved' | 'wrong'
    chapterFilter: 'all',   // 'all' | 'intro' | 'ch1' | 'ch2' | 'ch3' | 'bank270'
    categoryFilter: 'all',  // 'all' | sub-category label
    searchQuery: '',
    viewType: 'paged',      // 'paged' | 'list'
    currentIndex: 0,
    userAnswers: {},        // { [qId]: originalOptionIndex }
    flaggedQuestions: {},   // { [qId]: true }
    shuffleQuestions: false,
    shuffledOrderIds: null,
    optionsPermutation: {}, // { [qId]: [orig0, orig1, orig2, orig3] }
  };

  var dom = {};
  var scrollRafId = null;

  function $(id) { return document.getElementById(id); }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function foldVi(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

  function fisherYatesShuffle(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function getOptionsPermutation(q) {
    if (!state.shuffleQuestions) return [0, 1, 2, 3];
    if (!state.optionsPermutation[q.id]) {
      state.optionsPermutation[q.id] = fisherYatesShuffle([0, 1, 2, 3]);
    }
    return state.optionsPermutation[q.id];
  }

  // Clean grouped sub-category for Dropdown 3 ("3. CHUYÊN ĐỀ KIẾN THỨC")
  function getCategoryGroup(q) {
    if (q.source === 'lms') {
      return 'LMS · ' + (LMS_UNIT_LABELS[q.unit] || q.topic);
    }
    if (q.source === 'bank270') {
      return q.topic;
    }
    if (q.source === 'textbook') {
      return 'Giáo trình PTIT · ' + (CHAPTER_NAMES[q.chapter] || q.chapter);
    }
    if (q.source === 'video') {
      return 'Slide Video LMS · ' + (CHAPTER_NAMES[q.chapter] || q.chapter);
    }
    return q.topic || 'Tổng hợp';
  }

  function getSourceBadgeHtml(q) {
    if (q.source === 'lms') {
      return '<span class="badge badge-lms">LMS PTIT Gốc</span>';
    }
    if (q.source === 'textbook') {
      return '<span class="badge badge-textbook">Giáo trình PTIT</span>';
    }
    if (q.source === 'video') {
      return '<span class="badge badge-video">Slide Video LMS</span>';
    }
    if (q.source === 'bank270') {
      return '<span class="badge badge-bank270">Ngân hàng đề</span>';
    }
    return '<span class="badge badge-topic">BAS1153</span>';
  }

  function loadSavedState() {
    try {
      var rawAns = localStorage.getItem(ANSWERS_KEY);
      if (rawAns) {
        var parsedAns = JSON.parse(rawAns);
        if (parsedAns && typeof parsedAns === 'object') state.userAnswers = parsedAns;
      }
      var rawFlag = localStorage.getItem(FLAGGED_KEY);
      if (rawFlag) {
        var parsedFlag = JSON.parse(rawFlag);
        if (Array.isArray(parsedFlag)) {
          parsedFlag.forEach(function (id) { state.flaggedQuestions[id] = true; });
        } else if (parsedFlag && typeof parsedFlag === 'object') {
          state.flaggedQuestions = parsedFlag;
        }
      }
    } catch (e) {}
  }

  function saveState() {
    try {
      localStorage.setItem(ANSWERS_KEY, JSON.stringify(state.userAnswers));
      localStorage.setItem(FLAGGED_KEY, JSON.stringify(Object.keys(state.flaggedQuestions)));
    } catch (e) {}
  }

  function initDom() {
    dom = {
      themeToggle: $('themeToggle'),
      viewPagedBtn: $('viewPagedBtn'),
      viewListBtn: $('viewListBtn'),
      shuffleToggle: $('shuffleToggle'),
      resetBtn: $('resetBtn'),

      groupSelect: $('groupSelect'),
      chapterSelect: $('chapterSelect'),
      categoryFilter: $('categoryFilter'),
      searchInput: $('searchInput'),

      progressText: $('progressText'),
      progressBar: $('progressBar'),
      scoreBadge: $('scoreBadge'),

      mainQuizContainer: $('mainQuizContainer'),
      pagedControls: $('pagedControls'),
      prevBtn: $('prevBtn'),
      flagBtn: $('flagBtn'),
      nextBtn: $('nextBtn'),

      paletteContainer: $('paletteContainer'),
      filterWrongBtn: $('filterWrongBtn'),
      wrongBtnCount: $('wrongBtnCount'),
    };
  }

  function matchesGroup(q, group) {
    if (group === 'all') return true;
    if (group === 'lms') return q.source === 'lms';
    if (group === 'extended') return q.source === 'textbook' || q.source === 'video';
    if (group === 'bank270') return q.source === 'bank270';
    if (group === 'saved') return !!state.flaggedQuestions[q.id];
    if (group === 'wrong') return state.userAnswers[q.id] !== undefined && state.userAnswers[q.id] !== q.correct;
    return true;
  }

  function populateChapterFilter() {
    var group = state.groupFilter;
    var valid = CHAPTER_OPTIONS.filter(function (ch) {
      if (ch.value === 'all') return true;
      return ch.groups.indexOf(group) !== -1;
    });

    dom.chapterSelect.innerHTML = '';
    valid.forEach(function (ch) {
      var opt = document.createElement('option');
      opt.value = ch.value;
      // Show live filtered count when filtering by group
      if (ch.value === 'all') {
        var totalInGroup = state.allQuestions.filter(function (q) { return matchesGroup(q, group); }).length;
        opt.textContent = 'Tất cả học phần / chương (' + totalInGroup + ' câu)';
      } else if (group === 'all') {
        opt.textContent = ch.label;
      } else {
        var cnt = state.allQuestions.filter(function (q) {
          return matchesGroup(q, group) && q.chapter === ch.value;
        }).length;
        var base = ch.label.replace(/\s*\(\d+\s*câu\)$/, '');
        opt.textContent = base + ' (' + cnt + ' câu)';
      }
      if (ch.value === state.chapterFilter) opt.selected = true;
      dom.chapterSelect.appendChild(opt);
    });

    if (!valid.some(function (c) { return c.value === state.chapterFilter; })) {
      state.chapterFilter = 'all';
      dom.chapterSelect.value = 'all';
    }
  }

  function populateCategoryFilter() {
    var relevant = state.allQuestions.filter(function (q) {
      if (!matchesGroup(q, state.groupFilter)) return false;
      if (state.chapterFilter !== 'all' && q.chapter !== state.chapterFilter) return false;
      return true;
    });

    var order = [];
    var counts = {};
    relevant.forEach(function (q) {
      var cat = getCategoryGroup(q);
      if (!counts[cat]) {
        counts[cat] = 0;
        order.push(cat);
      }
      counts[cat] += 1;
    });

    dom.categoryFilter.innerHTML = '';
    var allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = 'Tất cả chuyên đề (' + relevant.length + ' câu)';
    dom.categoryFilter.appendChild(allOpt);

    order.forEach(function (cat) {
      var opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat + ' (' + counts[cat] + ')';
      if (cat === state.categoryFilter) opt.selected = true;
      dom.categoryFilter.appendChild(opt);
    });

    if (state.categoryFilter !== 'all' && !counts[state.categoryFilter]) {
      state.categoryFilter = 'all';
      dom.categoryFilter.value = 'all';
    }
  }

  function applyFilters(reshuffle) {
    var queryFold = foldVi(state.searchQuery);
    var list = state.allQuestions.filter(function (q) {
      if (!matchesGroup(q, state.groupFilter)) return false;
      if (state.chapterFilter !== 'all' && q.chapter !== state.chapterFilter) return false;
      if (state.categoryFilter !== 'all' && getCategoryGroup(q) !== state.categoryFilter) return false;
      if (queryFold) {
        var hay = foldVi(q.question + ' ' + q.options.join(' ') + ' ' + q.topic + ' ' + q.ref + ' ' + q.explanation);
        if (hay.indexOf(queryFold) === -1) return false;
      }
      return true;
    });

    if (state.shuffleQuestions) {
      if (reshuffle || !state.shuffledOrderIds) {
        state.shuffledOrderIds = fisherYatesShuffle(list.map(function (q) { return q.id; }));
      }
      var posMap = {};
      state.shuffledOrderIds.forEach(function (id, idx) { posMap[id] = idx; });
      list.sort(function (a, b) {
        var pa = posMap[a.id] !== undefined ? posMap[a.id] : 999999;
        var pb = posMap[b.id] !== undefined ? posMap[b.id] : 999999;
        return pa - pb;
      });
    } else {
      state.shuffledOrderIds = null;
    }

    state.filteredQuestions = list;
    if (state.currentIndex >= list.length) {
      state.currentIndex = Math.max(0, list.length - 1);
    }
  }

  function scrollToQuestion(smooth) {
    if (scrollRafId) cancelAnimationFrame(scrollRafId);
    scrollRafId = requestAnimationFrame(function () {
      scrollRafId = null;
      var currentQ = state.filteredQuestions[state.currentIndex];
      var card = (currentQ ? $('q-card-' + currentQ.id) : null)
        || dom.mainQuizContainer.firstElementChild
        || dom.mainQuizContainer;
      if (!card) return;
      var header = document.querySelector('header');
      var headerH = header ? header.offsetHeight : 64;
      var rect = card.getBoundingClientRect();
      var scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
      var targetY = Math.max(0, Math.round(rect.top + scrollTop - headerH - 12));
      window.scrollTo({ top: targetY, behavior: smooth === false ? 'auto' : 'smooth' });
    });
  }

  function selectOption(qId, origOptIdx) {
    if (state.userAnswers[qId] !== undefined) return;
    state.userAnswers[qId] = origOptIdx;
    saveState();
    renderApp();
  }

  function retryQuestion(qId) {
    delete state.userAnswers[qId];
    saveState();
    if (state.groupFilter === 'wrong') {
      applyFilters(false);
    }
    renderApp();
  }

  function toggleQuestionFlag(qId) {
    if (state.flaggedQuestions[qId]) {
      delete state.flaggedQuestions[qId];
    } else {
      state.flaggedQuestions[qId] = true;
    }
    saveState();
    if (state.groupFilter === 'saved') {
      applyFilters(false);
    }
    renderApp();
  }

  function resetFilter() {
    state.groupFilter = 'all';
    state.chapterFilter = 'all';
    state.categoryFilter = 'all';
    state.searchQuery = '';
    state.currentIndex = 0;
    dom.groupSelect.value = 'all';
    dom.searchInput.value = '';
    populateChapterFilter();
    populateCategoryFilter();
    applyFilters(true);
    renderApp();
  }

  function filterWrongOnly() {
    state.groupFilter = 'wrong';
    state.chapterFilter = 'all';
    state.categoryFilter = 'all';
    state.searchQuery = '';
    state.currentIndex = 0;
    dom.groupSelect.value = 'wrong';
    dom.searchInput.value = '';
    populateChapterFilter();
    populateCategoryFilter();
    applyFilters(true);
    renderApp();
    scrollToQuestion(true);
  }

  function setViewType(type) {
    state.viewType = type;
    dom.viewPagedBtn.classList.toggle('active', type === 'paged');
    dom.viewListBtn.classList.toggle('active', type === 'list');
    dom.pagedControls.classList.toggle('hidden', type !== 'paged');
    renderApp();
    if (type === 'paged') scrollToQuestion(false);
  }

  function renderApp() {
    renderProgress();
    renderPalette();
    if (state.viewType === 'paged') {
      renderPagedView();
    } else {
      renderListView();
    }
  }

  function renderProgress() {
    var total = state.filteredQuestions.length;
    var answered = 0;
    var correct = 0;
    state.filteredQuestions.forEach(function (q) {
      if (state.userAnswers[q.id] !== undefined) {
        answered += 1;
        if (state.userAnswers[q.id] === q.correct) correct += 1;
      }
    });
    var pct = total > 0 ? Math.round((answered / total) * 100) : 0;
    var score10 = total > 0 ? ((correct / total) * 10).toFixed(1) : '0.0';

    dom.progressText.textContent = answered + ' / ' + total + ' câu đã làm (' + pct + '%)';
    dom.progressBar.style.width = pct + '%';
    dom.scoreBadge.textContent = 'Điểm: ' + score10 + '/10 (' + correct + '/' + total + ' câu đúng)';

    // Global wrong count for quick sidebar button
    var totalWrong = 0;
    state.allQuestions.forEach(function (q) {
      if (state.userAnswers[q.id] !== undefined && state.userAnswers[q.id] !== q.correct) {
        totalWrong += 1;
      }
    });
    dom.wrongBtnCount.textContent = totalWrong;
    dom.filterWrongBtn.classList.toggle('hidden', totalWrong === 0 || state.groupFilter === 'wrong');
  }

  function renderPalette() {
    if (state.filteredQuestions.length === 0) {
      dom.paletteContainer.innerHTML = '<p style="grid-column:1/-1;text-align:center;font-size:0.78rem;color:var(--text-muted);margin:8px 0">Không có câu hỏi phù hợp.</p>';
      return;
    }

    var html = state.filteredQuestions.map(function (q, idx) {
      var cls = 'palette-btn';
      var isAnswered = state.userAnswers[q.id] !== undefined;
      if (state.viewType === 'paged' && state.currentIndex === idx) cls += ' active';
      if (state.flaggedQuestions[q.id]) cls += ' marked';
      if (isAnswered) {
        cls += state.userAnswers[q.id] === q.correct ? ' correct-eval' : ' wrong-eval';
      }
      return '<button type="button" class="' + cls + '" data-pidx="' + idx + '">' + (idx + 1) + '</button>';
    }).join('');

    dom.paletteContainer.innerHTML = html;
  }

  function createQuestionCardHtml(q, displayIdx) {
    var selectedOrigIdx = state.userAnswers[q.id];
    var isAnswered = selectedOrigIdx !== undefined;
    var isFlagged = !!state.flaggedQuestions[q.id];
    var isList = state.viewType === 'list';
    var perm = getOptionsPermutation(q);

    var optionsHtml = perm.map(function (origOptIdx, visualIdx) {
      var optText = q.options[origOptIdx];
      var cls = 'option-label';
      var statusHtml = '';
      var isThisSelected = selectedOrigIdx === origOptIdx;
      var isThisCorrect = origOptIdx === q.correct;

      if (isAnswered) {
        cls += ' locked';
        if (isThisCorrect) {
          cls += ' correct';
          statusHtml = '<span class="option-status">✓ Đáp án đúng</span>';
        } else if (isThisSelected) {
          cls += ' incorrect';
          statusHtml = '<span class="option-status">✗ Bạn chọn</span>';
        }
      }

      return (
        '<button type="button" class="' + cls + '" data-action="select" data-qid="' + escapeHtml(q.id) + '" data-opt="' + origOptIdx + '">' +
          '<span class="option-letter">' + LETTERS[visualIdx] + '</span>' +
          '<span class="option-text">' + escapeHtml(optText) + '</span>' +
          statusHtml +
        '</button>'
      );
    }).join('');

    var explanationHtml = '';
    if (isAnswered) {
      var isCorrect = selectedOrigIdx === q.correct;
      var visualCorrectIdx = perm.indexOf(q.correct);
      var correctLetter = LETTERS[visualCorrectIdx >= 0 ? visualCorrectIdx : q.correct];

      explanationHtml =
        '<div class="explanation-box ' + (isCorrect ? '' : 'is-wrong') + '">' +
          '<div class="explanation-head">' +
            '<span>' + (isCorrect ? '✅ Chính xác!' : '❌ Chưa chính xác!') + '</span>' +
            '<span class="correct-pill">Đáp án đúng: ' + correctLetter + '</span>' +
            '<span class="ref-pill">' + escapeHtml(q.ref) + '</span>' +
          '</div>' +
          '<p class="explanation-body">' +
            '<strong>Giải thích:</strong> ' + escapeHtml(q.explanation) +
            '<button type="button" class="retry-btn" data-action="retry" data-qid="' + escapeHtml(q.id) + '" title="Phím tắt: R">↻ Làm lại câu này' + (isList ? '' : ' (R)') + '</button>' +
          '</p>' +
        '</div>';
    }

    var listFlagHtml = isList
      ? '<button type="button" class="list-flag-btn ' + (isFlagged ? 'flagged' : '') + '" data-action="flag" data-qid="' + escapeHtml(q.id) + '">' +
          (isFlagged ? '★ Đã lưu' : '☆ Đánh dấu') +
        '</button>'
      : '';

    return (
      '<article id="q-card-' + escapeHtml(q.id) + '" class="card q-card">' +
        '<div class="q-card-header">' +
          '<div class="q-badges">' +
            '<span class="q-num-badge">Câu ' + (displayIdx + 1) + '</span>' +
            getSourceBadgeHtml(q) +
            '<span class="badge badge-topic">' + escapeHtml(q.topic) + '</span>' +
          '</div>' +
          listFlagHtml +
        '</div>' +
        '<h2 class="q-title">' + escapeHtml(q.question) + '</h2>' +
        '<div class="options-container">' + optionsHtml + '</div>' +
        explanationHtml +
      '</article>'
    );
  }

  function renderEmptyState() {
    return (
      '<div class="card empty-state">' +
        '<div class="empty-icon">' +
          '<svg width="28" height="28" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>' +
        '</div>' +
        '<h3>Không tìm thấy câu hỏi phù hợp</h3>' +
        '<p>Vui lòng điều chỉnh lại bộ lọc chương, chuyên đề hoặc từ khóa tìm kiếm.</p>' +
        '<button type="button" class="nav-btn nav-btn-primary" data-action="reset-filter">Đặt lại bộ lọc về mặc định</button>' +
      '</div>'
    );
  }

  function renderPagedView() {
    if (state.filteredQuestions.length === 0) {
      dom.mainQuizContainer.innerHTML = renderEmptyState();
      dom.pagedControls.classList.add('hidden');
      return;
    }

    dom.pagedControls.classList.remove('hidden');
    var q = state.filteredQuestions[state.currentIndex];
    dom.mainQuizContainer.innerHTML = createQuestionCardHtml(q, state.currentIndex);

    dom.prevBtn.disabled = state.currentIndex === 0;
    dom.nextBtn.disabled = state.currentIndex === state.filteredQuestions.length - 1;

    var isFlagged = !!state.flaggedQuestions[q.id];
    dom.flagBtn.classList.toggle('flagged', isFlagged);
    dom.flagBtn.innerHTML = isFlagged
      ? '<svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24"><path d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" /></svg><span>Đã đánh dấu</span>'
      : '<svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" /></svg><span>Đánh dấu xem lại</span>';
  }

  function renderListView() {
    if (state.filteredQuestions.length === 0) {
      dom.mainQuizContainer.innerHTML = renderEmptyState();
      return;
    }
    dom.mainQuizContainer.innerHTML = state.filteredQuestions.map(function (q, idx) {
      return createQuestionCardHtml(q, idx);
    }).join('');
  }

  function bindEvents() {
    // Theme toggle
    dom.themeToggle.addEventListener('click', function () {
      var dark = document.documentElement.getAttribute('data-theme') === 'dark';
      if (dark) {
        document.documentElement.removeAttribute('data-theme');
        localStorage.setItem(THEME_KEY, 'light');
      } else {
        document.documentElement.setAttribute('data-theme', 'dark');
        localStorage.setItem(THEME_KEY, 'dark');
      }
    });

    // View mode (Từng câu / Tất cả)
    dom.viewPagedBtn.addEventListener('click', function () { setViewType('paged'); });
    dom.viewListBtn.addEventListener('click', function () { setViewType('list'); });

    // Shuffle toggle
    dom.shuffleToggle.addEventListener('click', function () {
      state.shuffleQuestions = !state.shuffleQuestions;
      dom.shuffleToggle.classList.toggle('active', state.shuffleQuestions);
      dom.shuffleToggle.title = state.shuffleQuestions
        ? 'Đang BẬT đảo ngẫu nhiên câu hỏi & đáp án (nhấn để tắt)'
        : 'Đang TẮT đảo ngẫu nhiên câu hỏi & đáp án (nhấn để bật)';
      state.optionsPermutation = {};
      state.shuffledOrderIds = null;
      state.currentIndex = 0;
      applyFilters(true);
      renderApp();
    });

    // Reset all progress
    dom.resetBtn.addEventListener('click', function () {
      if (!confirm('Bạn có chắc muốn làm lại từ đầu và xóa toàn bộ câu trả lời & đánh dấu hiện tại?')) return;
      state.userAnswers = {};
      state.flaggedQuestions = {};
      saveState();
      if (state.groupFilter === 'wrong' || state.groupFilter === 'saved') {
        resetFilter();
      } else {
        renderApp();
      }
    });

    // Filter 1: Group / Source
    dom.groupSelect.addEventListener('change', function (e) {
      state.groupFilter = e.target.value;
      state.chapterFilter = 'all';
      state.categoryFilter = 'all';
      state.currentIndex = 0;
      populateChapterFilter();
      populateCategoryFilter();
      applyFilters(true);
      renderApp();
    });

    // Filter 2: Chapter
    dom.chapterSelect.addEventListener('change', function (e) {
      state.chapterFilter = e.target.value;
      state.categoryFilter = 'all';
      state.currentIndex = 0;
      populateCategoryFilter();
      applyFilters(true);
      renderApp();
    });

    // Filter 3: Sub-category
    dom.categoryFilter.addEventListener('change', function (e) {
      state.categoryFilter = e.target.value;
      state.currentIndex = 0;
      applyFilters(true);
      renderApp();
    });

    // Filter 4: Search
    dom.searchInput.addEventListener('input', function (e) {
      state.searchQuery = e.target.value.trim();
      state.currentIndex = 0;
      applyFilters(true);
      renderApp();
    });

    // Paged navigation buttons
    dom.prevBtn.addEventListener('click', function () {
      if (state.currentIndex > 0) {
        state.currentIndex -= 1;
        renderApp();
        scrollToQuestion(true);
      }
    });

    dom.nextBtn.addEventListener('click', function () {
      if (state.currentIndex < state.filteredQuestions.length - 1) {
        state.currentIndex += 1;
        renderApp();
        scrollToQuestion(true);
      }
    });

    dom.flagBtn.addEventListener('click', function () {
      var q = state.filteredQuestions[state.currentIndex];
      if (q) toggleQuestionFlag(q.id);
    });

    dom.filterWrongBtn.addEventListener('click', filterWrongOnly);

    // Delegated clicks inside quiz cards (select option, retry, list flag, reset filter)
    dom.mainQuizContainer.addEventListener('click', function (e) {
      var target = e.target.closest('[data-action]');
      if (!target) return;
      var action = target.getAttribute('data-action');
      var qId = target.getAttribute('data-qid');
      if (action === 'select') {
        selectOption(qId, parseInt(target.getAttribute('data-opt'), 10));
      } else if (action === 'retry') {
        retryQuestion(qId);
      } else if (action === 'flag') {
        toggleQuestionFlag(qId);
      } else if (action === 'reset-filter') {
        resetFilter();
      }
    });

    // Delegated clicks inside question palette
    dom.paletteContainer.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-pidx]');
      if (!btn) return;
      var idx = parseInt(btn.getAttribute('data-pidx'), 10);
      state.currentIndex = idx;
      if (state.viewType === 'list') {
        var q = state.filteredQuestions[idx];
        var card = q ? $('q-card-' + q.id) : null;
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        renderApp();
        scrollToQuestion(true);
      }
    });

    // Keyboard shortcuts in paged mode
    document.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
      if (state.viewType !== 'paged') return;

      var key = e.key.toLowerCase();
      if (key === 'arrowleft') {
        dom.prevBtn.click();
      } else if (key === 'arrowright') {
        dom.nextBtn.click();
      } else if (key === 'f') {
        dom.flagBtn.click();
      } else if (key === 'r') {
        var curQ = state.filteredQuestions[state.currentIndex];
        if (curQ && state.userAnswers[curQ.id] !== undefined) {
          e.preventDefault();
          retryQuestion(curQ.id);
        }
      } else {
        var map = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
        if (key in map) {
          var currentQ = state.filteredQuestions[state.currentIndex];
          if (currentQ) {
            var perm = getOptionsPermutation(currentQ);
            selectOption(currentQ.id, perm[map[key]]);
          }
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initDom();
    loadSavedState();
    populateChapterFilter();
    populateCategoryFilter();
    applyFilters(true);
    bindEvents();
    renderApp();
  });
})();
