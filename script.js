(() => {
  const menu = document.getElementById('mobileMenu'), button = document.getElementById('menuButton');
  function setMenu(open) { if (!menu || !button) return; menu.hidden = !open; button.setAttribute('aria-expanded', String(open)); button.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation'); }
  button?.addEventListener('click', () => setMenu(button.getAttribute('aria-expanded') !== 'true'));
  menu?.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && button?.getAttribute('aria-expanded') === 'true') { setMenu(false); button.focus(); } });
  document.addEventListener('click', e => { if (button?.getAttribute('aria-expanded') === 'true' && !button.contains(e.target) && !menu.contains(e.target)) setMenu(false); });
  window.addEventListener('resize', () => { if (window.innerWidth > 860) setMenu(false); });
  const toggle = document.getElementById('lyricsToggle'), lyrics = document.getElementById('fullLyrics');
  toggle?.addEventListener('click', () => { const expanded = toggle.getAttribute('aria-expanded') !== 'true'; lyrics.hidden = !expanded; toggle.setAttribute('aria-expanded',String(expanded)); toggle.textContent = expanded ? 'Hide full song lyrics ↑' : 'Read full song lyrics ↓'; });
  const toast = document.getElementById('toast'); let timer;
  function announce(msg) { if (!toast) return; clearTimeout(timer);toast.textContent=msg;toast.classList.add('show');timer=setTimeout(()=>toast.classList.remove('show'),3500); }
  document.querySelectorAll('[data-share], #shareButton').forEach(btn => btn.addEventListener('click', async () => {
    const url = document.querySelector('link[rel="canonical"]')?.href || location.href.split('#')[0];
    const action = btn.dataset.share || 'native';
    try { if (action === 'native' && navigator.share && /^https?:/.test(location.protocol)) { await navigator.share({title:document.title,url});return; } if(navigator.clipboard && window.isSecureContext){await navigator.clipboard.writeText(url);announce('Link copied');return;} const el=document.createElement('textarea');el.value=url;document.body.appendChild(el);el.select();const ok=document.execCommand('copy');el.remove();announce(ok?'Link copied':'Copy the address from your browser.'); } catch(e){if(e.name!=='AbortError') announce('Copy the address from your browser.');}
  }));
  const year = document.getElementById('year');if(year)year.textContent=new Date().getFullYear();
  document.querySelectorAll('audio').forEach(audio => audio.addEventListener('play', () => document.querySelectorAll('audio').forEach(other => {if(other!==audio)other.pause();})));
})();

(() => {
  const button = document.querySelector('[data-menu-button]');
  const menu = document.getElementById('news-mobile-menu');
  if (button && menu) {
    const close = (restore = false) => {
      menu.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-label', 'Open navigation');
      if (restore) button.focus();
    };
    button.addEventListener('click', () => {
      const open = menu.hidden;
      menu.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
      if (open) menu.querySelector('a')?.focus();
    });
    menu.addEventListener('click', event => { if (event.target.closest('a')) close(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !menu.hidden) close(true); });
    document.addEventListener('click', event => { if (!menu.hidden && !menu.contains(event.target) && !button.contains(event.target)) close(); });
    window.addEventListener('resize', () => { if (innerWidth > 980 && !menu.hidden) close(); });
  }
  document.querySelectorAll('audio').forEach(audio => {
    let wrapper = audio.closest('.news-audio');
    if (!wrapper) {
      wrapper = document.createElement('div');
      wrapper.className = 'news-audio news-audio-legacy';
      audio.parentNode.insertBefore(wrapper, audio);
      wrapper.append(audio);
      const tools = document.createElement('div');
      tools.className = 'news-audio-tools';
      const label = document.createElement('label');
      label.textContent = 'Playback speed ';
      const select = document.createElement('select');
      select.setAttribute('data-audio-speed', '');
      for (const [value, text] of [['1','Normal'],['1.25','1.25×'],['1.5','1.5×'],['2','2×']]) select.add(new Option(text, value));
      label.append(select);
      tools.append(label);
      if (!wrapper.parentElement.querySelector('a[download]')) {
        const source = audio.querySelector('source');
        if (source) {
          const download = document.createElement('a');
          download.href = source.getAttribute('src');
          download.download = '';
          download.textContent = 'Download original recording';
          tools.append(download);
        }
      }
      wrapper.append(tools);
      const state = document.createElement('p');
      state.className = 'news-audio-status';
      state.setAttribute('role', 'status');
      state.setAttribute('aria-live', 'polite');
      wrapper.append(state);
    }
    const speed = wrapper.querySelector('[data-audio-speed]');
    const status = wrapper.querySelector('.news-audio-status');
    speed?.addEventListener('change', () => { audio.playbackRate = Number(speed.value); });
    audio.addEventListener('loadstart', () => { status.textContent = 'Loading recording…'; });
    audio.addEventListener('canplay', () => { status.textContent = ''; });
    audio.addEventListener('error', () => { status.textContent = 'The recording could not be loaded. Use the download link or try again later.'; });
  });
  const form = document.getElementById('resource-search');
  if (!form) return;
  const cards = [...document.querySelectorAll('#resource-results .news-resource-card')];
  const count = document.getElementById('result-count');
  const empty = document.getElementById('no-results');
  const fields = Object.fromEntries(['q','type','book','topic','category'].map(name => [name, form.elements.namedItem(name)]));
  const mediaChecks = [...form.querySelectorAll('input[name="media"]')];
  const studyCheck = form.querySelector('input[name="study"]');
  const options = (name, values) => {
    const select = fields[name];
    [...new Set(values.filter(Boolean))].sort((a,b) => a.localeCompare(b)).forEach(value => {
      const label = name === 'type' ? ({sermon:'Sermon',publication:'Bible study',song:'Worship lyrics',video:'Video'}[value] || value) : value;
      select.add(new Option(label, value));
    });
  };
  Promise.all([fetch('../content/search-index.json').then(response => {
    if (!response.ok) throw new Error('Search index unavailable');
    return response.json();
  }), import('./library-filter.mjs'),fetch('../content/biblical-books.json').then(response => response.json())]).then(([records, { matches, configureBooks, parseQuery }, registry]) => {
    configureBooks(registry.books);
    options('type', records.map(p => p.kind));
    options('book', records.flatMap(p => p.books));
    options('topic', records.flatMap(p => p.topics));
    options('category', records.flatMap(p => p.categories));
    mediaChecks.forEach(input => { input.disabled = !records.some(p => p[input.value.toLowerCase()]); });
    const params = new URLSearchParams(location.search);
    for (const [name, field] of Object.entries(fields)) if (params.has(name)) field.value = params.get(name);
    mediaChecks.forEach(input => { input.checked = params.getAll('media').includes(input.value); });
    studyCheck.checked = params.has('study');
    const update = () => {
      const selected = {...Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.value])), media:mediaChecks.filter(input => input.checked).map(input => input.value),study:studyCheck.checked};
      let found = 0;
      records.forEach(record => {
        const match = matches(record, selected);
        const card = cards.find(card => card.dataset.id === record.id);
        if (card) card.hidden = !match;
        if (match) found++;
      });
      const reference = parseQuery(selected.q);
      count.textContent = reference?.error ? `Invalid Scripture reference: ${reference.error}` : `${found} ${found === 1 ? 'resource' : 'resources'} found`;
      empty.hidden = found > 0;
      const query = new URLSearchParams(Object.entries(selected).filter(([name,value]) => name !== 'media' && value));
      selected.media.forEach(value => query.append('media', value));
      history.replaceState(null, '', location.pathname + (query.size ? '?' + query : ''));
    };
    form.addEventListener('submit', event => { event.preventDefault(); update(); });
    form.querySelectorAll('select').forEach(select => select.addEventListener('change', update));
    mediaChecks.forEach(input => input.addEventListener('change', update));
    studyCheck.addEventListener('change', update);
    document.getElementById('clear-filters').addEventListener('click', () => { form.reset(); update(); fields.q.focus(); });
    update();
  }).catch(() => { count.textContent = 'Search is temporarily unavailable. Browse the published resources below.'; });
})();
