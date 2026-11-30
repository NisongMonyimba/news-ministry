(() => {
  const script = document.currentScript;
  const endpoint = script?.dataset.endpoint;
  if (!endpoint || !/^https:\/\//.test(endpoint)) return;
  const path = location.pathname.replace(/^\/news-ministry\//, '');
  if (path.startsWith('preview/') || path.startsWith('.news-private/') || path.startsWith('content/drafts/')) return;
  const publication = /^publications\/((?:message|song|study|video)-\d{3})\/$/.exec(path)?.[1];
  const collection = /^(teachings|bible-studies|audio-sermons|worship|resources|videos|subscribe|about)\/$/.exec(path)?.[1];
  const send = event => {
    if (!['publication_view','collection_view','download','audio_play','search','share','video_click'].includes(event)) return;
    const payload = JSON.stringify({event, publication: publication || undefined, collection: collection || undefined});
    fetch(endpoint, {method:'POST', mode:'cors', credentials:'omit', referrerPolicy:'no-referrer', headers:{'Content-Type':'application/json'}, body:payload, keepalive:true}).catch(() => {});
  };
  if (publication) send('publication_view');
  if (collection) send('collection_view');
  document.addEventListener('click', event => {
    const target = event.target.closest('a,button');
    if (!target) return;
    if (target.matches('a[download]')) send('download');
    if (target.matches('[data-share], .share-links a')) send('share');
    if (target.matches('a[href*="youtube.com/watch"],a[href*="youtu.be/"]')) send('video_click');
  });
  document.querySelectorAll('audio').forEach(audio => audio.addEventListener('play', () => send('audio_play'), {once:true}));
  document.getElementById('resource-search')?.addEventListener('submit', () => send('search'));
})();
