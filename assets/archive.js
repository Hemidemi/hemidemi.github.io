(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const form = byId('archive-search');
  if (!form) return;
  const input = form.querySelector('input[name="q"]');
  const lower = text => text.toLowerCase().replace(/ς/g, 'σ').replace(/ß/g, 'ss');
  const fold = text => lower(text.normalize('NFKC')).replace(/\s+/gu, ' ');
  const quotes = { '"': '"', "'": "'", '“': '”', '‘': '’', '「': '」', '『': '』' };
  function queryTerms(text) {
    const terms = new Set();
    let word = '', close = '';
    function finish() { if (word.trim()) terms.add(word.trim()); word = ''; }
    for (const ch of fold(text)) {
      if (close && ch === close) { finish(); close = ''; }
      else if (!close && !word && quotes[ch]) close = quotes[ch];
      else if (!close && ch === ' ') finish();
      else word += ch;
    }
    finish();
    return [...terms];
  }
  function aliases(raw) {
    try {
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list.filter(v => typeof v === 'string') : [];
    } catch { return []; }
  }
  const field = (text, label = '') => ({text, key: fold(text), label});
  const splitter = new Intl.Segmenter('ko', {granularity: 'sentence'});
  const articles = Array.from(document.querySelectorAll('#archive-results li[data-article]'), li => {
    const body = field(li.querySelector('template.article-body').content.textContent.replace(/\[\d+\]/g, ''));
    const sentences = Array.from(splitter.segment(body.text), ({segment, index}) => ({
      ...field(segment.trim()), start: index, end: index + segment.length,
    })).filter(s => s.key);
    const meta = [field(li.querySelector('a.card-title').textContent, '제목'),
      field(li.querySelector('p.summary').textContent, '요약'), field(li.dataset.axis, '주제'),
      ...aliases(li.dataset.orgs).map(s => field(s, '출처'))];
    return {li, excerpt: li.querySelector('p.excerpt'), body, sentences, meta};
  });

  const dimensions = Object.entries({
    axis: ['자본의 흐름', '산업과 기술의 변화', '정책과 제도', '사람들의 소비 변화'],
    kind: ['일간', '주간', '월간', '연간'],
  }).map(([name, order]) => {
    const select = byId(name), label = byId(`${name}-label`);
    const present = new Set(articles.map(a => a.li.dataset[name]));
    const choices = order.filter(value => present.has(value));
    for (const value of choices) select.add(new Option(value, value));
    label.hidden = articles.length <= 3 || choices.length <= 1;
    return {name, select, label};
  });
  byId('filters').hidden = dimensions.every(d => d.label.hidden);

  // Prefer a body sentence explaining several terms over isolated mentions.
  function evidence(article, terms) {
    if (!terms.length) return [];
    const {body, sentences, meta} = article, passages = [...sentences];
    for (const term of terms) {
      const i = body.key.indexOf(term);
      if (i === -1) {
        if (!meta.some(p => p.key.includes(term))) return null;
      } else if (!passages.some(p => p.key.includes(term))) {
        // A quoted phrase can straddle a line or a sentence boundary.
        const [from, to] = originalRange(body, i, term.length);
        const span = sentences.filter(p => p.start < to && from < p.end);
        passages.push(field(body.text.slice(span[0].start, span[span.length - 1].end).trim()));
      }
    }
    const needed = new Set(terms), pieces = [];
    for (const group of [passages, meta]) {
      while (needed.size) {
        let best, covered = [];
        for (const source of group) {
          const hits = [...needed].filter(t => source.key.includes(t));
          if (hits.length > covered.length) { best = source; covered = hits; }
        }
        if (!best) break;
        pieces.push(best);
        for (const t of covered) needed.delete(t);
      }
    }
    return needed.size ? null : pieces;
  }

  // Align through their common decomposition: ﬁ expands, while ᄀ + ᅡ compose.
  // Each UTF-16 offset in the search key points back into untouched display text.
  function offsetMap(text) {
    const origins = new Map(), offsets = [];
    let pos = 0, wasSpace = false;
    for (const ch of text) {
      const span = [pos, pos += ch.length];
      for (const d of ch.normalize('NFKD')) {
        if (!origins.has(d)) origins.set(d, []);
        origins.get(d).push(span);
      }
    }
    for (const stack of origins.values()) stack.reverse();
    for (const ch of text.normalize('NFKC')) {
      const parts = Array.from(ch.normalize('NFD'), d => origins.get(d).pop());
      const start = Math.min(...parts.map(p => p[0])), end = Math.max(...parts.map(p => p[1]));
      for (const unit of lower(ch).split('')) {
        const space = /\s/u.test(unit);
        if (space && wasSpace) offsets[offsets.length - 1][1] = end;
        else offsets.push([start, end]);
        wasSpace = space;
      }
    }
    return offsets;
  }

  function originalRange(source, index, length) {
    const map = source.offsets ||= offsetMap(source.text);
    let start = Infinity, end = 0;
    for (let i = index; i < index + length; i++) {
      start = Math.min(start, map[i][0]); end = Math.max(end, map[i][1]);
    }
    return [start, end];
  }

  function highlight(box, source, terms) {
    const ranges = [];
    for (const term of terms) {
      for (let i = source.key.indexOf(term); i !== -1; i = source.key.indexOf(term, i + term.length)) {
        ranges.push(originalRange(source, i, term.length));
      }
    }
    const merged = [];
    for (const range of ranges.sort((a, b) => a[0] - b[0])) {
      const last = merged[merged.length - 1];
      if (last && range[0] < last[1]) last[1] = Math.max(last[1], range[1]);
      else merged.push(range);
    }
    let pos = 0;
    for (const [start, end] of merged) {
      const mark = document.createElement('mark');
      mark.textContent = source.text.slice(start, end);
      box.append(source.text.slice(pos, start), mark);
      pos = end;
    }
    box.append(source.text.slice(pos));
  }

  function render() {
    const terms = queryTerms(input.value);
    const filters = dimensions.filter(d => d.select.value);
    let count = 0;
    for (const article of articles) {
      const eligible = filters.every(d => article.li.dataset[d.name] === d.select.value);
      const pieces = eligible ? evidence(article, terms) : null;
      if (pieces) count++;
      article.li.hidden = !pieces;
      article.excerpt.hidden = !pieces?.length;
      article.excerpt.replaceChildren();
      pieces?.forEach((p, i) => {
        if (i) article.excerpt.append(' · ');
        if (p.label) article.excerpt.append(`${p.label}: `);
        highlight(article.excerpt, p, terms);
      });
    }
    byId('match-count').textContent = `${terms.length || filters.length ? '검색 결과' : '전체 기사'} ${count}건`;
    byId('empty').hidden = count !== 0;
    byId('clear-filters').hidden = !filters.length;
  }

  function restore() {
    const params = new URLSearchParams(location.search);
    input.value = params.get('q') || '';
    for (const {name, select} of dimensions) {
      select.value = params.get(name) || '';
      if (select.selectedIndex < 0) select.value = '';
    }
    render();
  }
  // Typing previews results. Only submitted searches and filter actions add history.
  function commit() {
    const url = new URL(location.href);
    for (const [name, value] of [['q', input.value], ...dimensions.map(d => [d.name, d.select.value])]) {
      if (value.trim()) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
    }
    if (url.href !== location.href) history.pushState(null, '', url);
    render();
  }
  input.addEventListener('input', render);
  form.addEventListener('submit', event => { event.preventDefault(); commit(); });
  for (const {select} of dimensions) select.addEventListener('change', commit);
  for (const id of ['clear-filters', 'clear-all']) {
    byId(id).addEventListener('click', event => {
      event.preventDefault();
      if (id === 'clear-all') input.value = '';
      for (const {select} of dimensions) select.value = '';
      commit();
      input.focus();
    });
  }
  window.addEventListener('popstate', restore);
  window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
  restore();
})();
