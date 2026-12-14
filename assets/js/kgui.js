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
  for (const block of document.querySelectorAll('.sample-head + pre')) {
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
