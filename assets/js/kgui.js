const slots = document.querySelector('#slots');
if (slots) {
  const selection = document.querySelector('#selection');
  const total = 32;
  const capacity = 14;
  const pages = Math.ceil(total / capacity);

  function showPage(page, focusSlot) {
    document.querySelector('#page-count').textContent = `Page ${page + 1} / ${pages}`;
    selection.textContent = 'Select a ticket to see its slot and index.';
    slots.replaceChildren();
    const pattern = '.*******..*******.<.......>';
    let index = page * capacity;
    for (const [slot, symbol] of [...pattern].entries()) {
      const ticket = symbol === '*' && index < total;
      const prev = symbol === '<' && page > 0;
      const next = symbol === '>' && page < pages - 1;
      if (!ticket && !prev && !next) {
        slots.append(document.createElement('span'));
        continue;
      }
      const button = document.createElement('button');
      if (ticket) {
        const entry = index++;
        button.textContent = entry + 1;
        button.setAttribute('aria-label', `Ticket ${entry + 1}`);
        button.setAttribute('aria-pressed', 'false');
        button.addEventListener('click', () => {
          slots.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
          button.setAttribute('aria-pressed', 'true');
          selection.textContent = `Ticket ${entry + 1} · Slot ${slot} · Index ${entry}`;
        });
      } else {
        button.textContent = prev ? '←' : '→';
        button.setAttribute('aria-label', prev ? 'Previous page' : 'Next page');
        button.addEventListener('click', () => showPage(page + (prev ? -1 : 1), slot));
      }
      slots.append(button);
    }
    if (focusSlot !== undefined) {
      const target = slots.children[focusSlot];
      (target.matches('button') ? target : slots.querySelector('button')).focus();
    }
  }
  showPage(0);
}

if (navigator.clipboard) {
  for (const block of document.querySelectorAll('.sample-head:not(.event-label) + pre')) {
    const copy = document.createElement('button');
    copy.textContent = 'Copy';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(block.textContent);
        copy.textContent = 'Copied';
      } catch {
        copy.textContent = 'Copy failed';
        window.getSelection().selectAllChildren(block);
      }
      setTimeout(() => { copy.textContent = 'Copy'; }, 2000);
    });
    block.previousElementSibling.append(copy);
  }
}

const picker = document.querySelector('#slot-picker');
if (picker) {
  function selectSlot(slot) {
    picker.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
    picker.children[slot].setAttribute('aria-pressed', 'true');
    document.querySelector('#slot-code').textContent = `.slot(${slot}, compass)`;
    const edge = slot < 9 || slot >= 18 || slot % 9 === 0 || slot % 9 === 8;
    document.querySelector('#slot-hint').textContent =
      `Row ${Math.floor(slot / 9) + 1}, column ${slot % 9 + 1}. ` +
      (edge ? 'Place the compass before border() to keep this edge slot.' : 'The barrier stays in slot 22.');
  }
  for (let i = 0; i < 27; i++) {
    const cell = document.createElement('button');
    cell.disabled = i === 22;
    cell.textContent = i;
    cell.setAttribute('aria-label', cell.disabled ? 'Slot 22 reserved for close' : `Slot ${i}`);
    if (!cell.disabled) {
      cell.setAttribute('aria-pressed', 'false');
      cell.addEventListener('click', () => selectSlot(i));
    }
    picker.append(cell);
  }
  selectSlot(13);
}

const views = document.querySelector('.view-demo');
if (views) {
  const names = ['Ada', 'Lin', 'Mia', 'Jo', 'Kai', 'Bea'];
  for (const viewer of views.querySelectorAll('[data-viewer]')) {
    const name = viewer.dataset.viewer;
    const label = document.createElement('b');
    const list = document.createElement('div');
    const turn = document.createElement('button');
    let page = 0;
    function draw() {
      label.textContent = `${name} · Page ${page + 1} of 2`;
      list.replaceChildren();
      for (const entry of names.slice(page * 3, page * 3 + 3)) {
        const slot = document.createElement('span');
        slot.textContent = entry;
        list.append(slot);
      }
      turn.textContent = page ? 'Previous page' : 'Next page';
      turn.setAttribute('aria-label', `${name} · ${turn.textContent}`);
    }
    turn.addEventListener('click', () => {
      page = 1 - page;
      draw();
      views.querySelector('output').textContent =
        `${name} used session.${page ? 'next' : 'previous'}() → session.page() returns ${page}.`;
    });
    viewer.append(label, list, turn);
    draw();
  }
  views.querySelector('output').textContent = 'Both sessions start at page index 0.';
  views.hidden = false;
}

const lookup = document.querySelector('.lookup');
if (lookup) {
  const query = lookup.querySelector('input');
  const groups = [...document.querySelectorAll('.doc-section')].map(section => {
    const name = section.querySelector('h2').textContent;
    const methods = [...section.querySelectorAll('.method')].map(entry => {
      const signature = entry.querySelector('summary code').textContent;
      const owner = name === 'Paper events' ? 'KGui' : name;
      const text = `${name} ${owner}.${signature} ${entry.textContent}`.toLowerCase();
      return {entry, text};
    });
    return {section, methods, link: document.querySelector(`a[href="#${section.id}"]`)};
  });
  function filterMethods() {
    const words = query.value.toLowerCase().trim().split(/\s+/);
    let count = 0;
    for (const {section, methods, link} of groups) {
      let visible = 0;
      for (const {entry, text} of methods) {
        entry.hidden = !words.every(word => text.includes(word));
        if (!entry.hidden) visible++;
      }
      section.hidden = link.parentElement.hidden = visible === 0;
      link.textContent = `${section.querySelector('h2').textContent} (${visible})`;
      count += visible;
    }
    lookup.querySelector('output').textContent = count
      ? `${count} ${count === 1 ? 'entry' : 'entries'}`
      : lookup.dataset.empty || 'No matches. Try a shorter term such as page or close.';
  }
  function revealEntry() {
    const target = document.getElementById(location.hash.slice(1));
    if (!target?.matches('.method')) return;
    if (target.hidden) {
      query.value = '';
      filterMethods();
    }
    target.open = true;
    target.scrollIntoView();
  }
  query.addEventListener('input', filterMethods);
  lookup.querySelector('button').addEventListener('click', () => {
    query.value = '';
    filterMethods();
    query.focus();
  });
  lookup.hidden = false;
  filterMethods();
  window.addEventListener('hashchange', revealEntry);
  revealEntry();
}

// Highlight Java while preserving the exact source text for copying.
for (const block of document.querySelectorAll('.doc-main .sample pre')) {
  const source = block.textContent;
  if (!source.includes(";")) continue;
  const tokens = /\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:import|package|public|private|protected|static|final|class|extends|new|return|if|else|instanceof|void|var|int|boolean|true|false|null|try|catch)\b|\b\d+L?\b|->/g;
  const fragment = document.createDocumentFragment();
  let start = 0;
  for (const match of source.matchAll(tokens)) {
    const token = match[0];
    const span = document.createElement('span');
    if (token.startsWith('//')) span.className = 'java-comment';
    else if (/^["']/.test(token)) span.className = 'java-string';
    else span.className = 'java-keyword';
    span.textContent = token;
    fragment.append(source.slice(start, match.index), span);
    start = match.index + token.length;
  }
  fragment.append(source.slice(start));
  block.replaceChildren(fragment);
}
