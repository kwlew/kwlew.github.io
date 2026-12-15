(() => {
  const demo = document.querySelector('#journal-demo');
  const grid = demo.querySelector('.journal-grid');
  const presets = demo.querySelector('.presets');
  const code = demo.querySelector('output');
  const hint = demo.querySelector('#slot-hint');
  const icons = {
    guide: ['#a96042 M2 4h12v9H2z', '#ffe4b4 M3 3h4v8H3z M9 3h4v8H9z', '#937052 M4 5h2v1H4z M10 5h2v1h-2z M4 8h2v1H4z', '#c83f34 M9 9h2v5H9z'],
    compass: ['#b2b5bb M5 2h6v1h2v2h1v6h-1v2h-2v1H5v-1H3v-2H2V5h1V3h2z', '#313640 M5 4h6v1h1v6h-1v1H5v-1H4V5h1z', '#ef5241 M7 7h2V5h2v2h-1v2H7z', '#ede5c3 M5 9h2V8h1v2H7v1H5z'],
    bed: ['#916243 M1 8h14v5h-2v-2H3v2H1z', 'var(--bed) M2 5h13v5H1V6h1z', '#fff2cf M2 5h4v3H1V6h1z', '#0003 M1 8h14v2H1z'],
    honey: ['#b95920 M5 2h6v2h3v8h-3v2H5v-2H2V4h3z', '#ffbd42 M5 2h6v3h3v6h-3v2H5v-2H2V5h3z', '#ca6822 M6 4h3v3H6z M4 8h3v2H4z M9 8h3v3H9z', '#ffe69f M5 2h5v1H5z M2 5h2v3H2z'],
    gem: ['#8f69bd M4 12h1V8h2V5h2V3h3V2h2v5h-2v3h-2v2H8v2H4z', '#debeff M5 10h2V6h2V4h3V3h1v2h-2v2H9v2H7v2H5z'],
    door: ['#a16b40 M4 1h8v14H4z', '#623c28 M5 2h2v5H5z M9 2h2v5H9z M5 9h6v5H5z', '#f4c55c M9 8h2v2H9z'],
    cottage: ['#66442e M3 3h10v11H3z', '#956442 M4 7h1v6H4z M7 6h2v6H7z M11 6h1v8h-1z', '#d49d63 M3 2h10v4H3z', '#a2683c M5 3h6v2H5z', '#f7c88a M7 3h2v1H7z'],
    farm: ['#b58239 M7 3h2v12H7z M4 8h2v2H4z M10 8h2v2h-2z', '#f9c452 M7 1h2v3H7z M4 3h2v3h1v2H5V6H4z M10 4h2v2h-1v2H9V6h1z M5 9h2v2H5z M9 9h2v2H9z', '#94b459 M3 10h2v2h2v2H5v-2H3z M11 11h2v2h-2v1H9v-2h2z'],
    head: ['#774b37 M2 2h12v12H2z', '#e7a874 M2 6h2V5h6v1h4v6h-2v2H4v-2H2z', '#fff9da M3 8h4v2H3z M9 8h4v2H9z', '#574376 M5 8h2v2H5z M9 8h2v2H9z', '#974933 M6 12h4v1H6z'],
    lantern: ['#938179 M6 1h4v4H6z M4 4h8v2H4z M3 6h10v7H3z M4 13h8v1H4z', 'var(--bed) M4 7h8v5H4z', 'var(--light) M5 7h6v4H5z', '#fff2ca M6 8h3v2H6z'],
    berries: ['#77a451 M5 1h3v3h3v3H9v4H7V6H4V4H2V2h3z', '#f58b29 M3 6h3v4H3z M10 5h3v4h-3z M6 11h4v3H6z', '#ffff92 M3 6h2v2H3z M10 5h2v2h-2z M6 11h2v2H6z'],
    book: ['#954638 M2 3h12v11H2z', '#f7d39b M3 10h11v3H3z', '#bf6845 M3 2h11v8H3z', '#ffcb65 M4 2h1v8H4z M7 4h5v2H7z', '#86412f M2 3h1v10H2z']
  };
  function icon(name) {
    const shapes = icons[name].map(line => {
      const split = line.indexOf(' ');
      const color = line.slice(0, split);
      const path = line.slice(split + 1);
      return `<path fill="${color}" d="${path}"/>`;
    });
    return `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${shapes.join('')}</svg>`;
  }
  let filter = 2;
  const homes = [
    ['cottage', 'cottage', 'Your cottage · Overworld · 128, 68, −42'],
    ['farm', 'farm', 'Your farm · Overworld · 84, 65, 220'],
    ['head', 'Alex:cottage', 'Alex’s cottage · This visit uses no personal home slot.']
  ];
  function show(command, description) {
    code.textContent = command;
    hint.textContent = description;
  }
  function control(index, name, label, action) {
    const button = document.createElement('button');
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = icon(name);
    button.addEventListener('click', action);
    grid.children[index].replaceWith(button);
    return button;
  }
  function render() {
    grid.replaceChildren();
    for (let i = 0; i < 27; i++) {
      const slot = document.createElement('span');
      if (i >= 10 && i <= 16) {
        slot.className = 'empty';
        slot.title = 'Empty...';
      } else if (Math.abs(filter - i) === 1) slot.className = 'lit';
      slot.setAttribute('aria-hidden', 'true');
      grid.append(slot);
    }
    const theme = demo.dataset.theme;
    const visible = filter === 2 ? homes : filter === 4 ? homes.slice(0, 2) : homes.slice(2);
    const tabs = [[2, 'compass', 'All homes'], [4, 'bed', 'My homes'], [6, theme === 'moonrise' ? 'gem' : 'honey', 'Shared homes']];
    for (const [index, name, label] of tabs) {
      control(index, name, label, () => {
        filter = index;
        render();
        grid.children[index].focus({preventScroll: true});
        show('/homes', label + ' · ' + visibleCount(index) + '. Select a destination to see its command.');
      }).setAttribute('aria-pressed', index === filter);
    }
    visible.forEach(([name, home, text], i) => {
      const index = 10 + Math.floor((7 - visible.length) / 2) + i;
      const button = control(index, name, 'Visit ' + home, () => {
        grid.querySelector('[data-selected]')?.removeAttribute('data-selected');
        button.dataset.selected = '';
        show('/home ' + home, text);
      });
    });
    for (const i of [18, 26]) grid.children[i].innerHTML = icon(theme === 'grove' ? 'berries' : 'lantern');
    control(0, 'guide', 'Command help', () => show('/haven help', 'Click a command in chat to fill it in. See the command reference for examples.'));
    control(22, 'book', 'Refresh journal', () => {
      render();
      grid.children[22].focus({preventScroll: true});
      show('/homes', 'Journal refreshed · 2 of 3 personal homes · 1 shared · Page 1 of 1');
    });
    control(8, 'door', 'Close journal', () => {
      const open = document.createElement('button');
      open.className = 'reopen';
      open.textContent = 'Open journal';
      open.addEventListener('click', () => {
        filter = 2;
        render();
        grid.children[2].focus({preventScroll: true});
        show('/homes', 'Select a home to see its travel command.');
      });
      grid.replaceChildren(open);
      open.focus({preventScroll: true});
      show('/homes', 'Journal closed. Use this command to open it again.');
    });
  }
  function visibleCount(index) {
    return {2: '3 destinations', 4: '2 personal homes', 6: '1 shared home'}[index];
  }
  for (const preset of presets.children) {
    preset.addEventListener('click', () => {
      presets.querySelector('[aria-pressed=true]').setAttribute('aria-pressed', 'false');
      preset.setAttribute('aria-pressed', 'true');
      demo.dataset.theme = preset.textContent.toLowerCase();
      render();
      show('active: ' + demo.dataset.theme, 'Set this line in themes.yml and run /haven reload.');
    });
  }
  render();
  presets.hidden = false;
})();
