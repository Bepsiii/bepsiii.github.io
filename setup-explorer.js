(() => {
    const sections = ['workstation', 'peripherals', 'audio', 'ecosystem'].map(id => document.getElementById(id)).filter(Boolean);
    if (sections.length !== 4) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const make = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text) el.textContent = text; return el; };
    const labels = ['Workstation', 'Peripherals', 'Audio', 'Desk & lab'];
    const originalPhoto = { src: 'images/setup/section1.webp', alt: 'The Battlestation' };

    // Keep clipboard specs tied to static gear inventory, excluding routing diagrams or dynamic UI.
    sections.forEach(section => {
        const clone = section.cloneNode(true);
        clone.querySelectorAll('.rig-visual, .audio-signal-chain').forEach(el => el.remove());
        section.dataset.originalSpecs = clone.textContent.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
    });

    const mainHeader = document.querySelector('#main-content > div > header');

    // Interactive desk photo hotspot inspector (integrated quiet label, zero redundant banner clutter)
    const explorer = make('section', 'desk-explorer'); explorer.id = 'desk-explorer';
    explorer.setAttribute('aria-labelledby', 'desk-explorer-title');
    explorer.innerHTML = '<h2 id="desk-explorer-title" class="sr-only">Desk photo</h2><div class="explorer-grid"><div class="desk-map"><img class="desk-map-image" src="images/optimized/desk-full-1600.webp" width="1600" height="1200" alt="Desk photo with monitors, speakers, keyboard, mouse, and headphones" loading="eager" decoding="async"><button type="button" class="photo-expand" aria-label="Open full desk photo">↗ Full photo</button></div><div class="desk-inspector"><div class="desk-inspector-head"><span class="eyebrow">On the desk</span><span class="desk-inspector-hint">Click a pin</span></div><div class="inspector-content" aria-live="polite" aria-atomic="true"></div><div class="inspector-tabs" role="group" aria-label="Select gear category"></div></div></div>';
    mainHeader.after(explorer);

    const audioLists = [...sections[2].querySelectorAll('ul')];
    const inventory = list => list ? [...list.querySelectorAll('li')].map(item => ({ name: item.querySelector('[data-gear-name]')?.textContent.trim() || item.textContent.trim(), role: item.querySelector('[data-gear-role]')?.textContent.trim() || '' })) : [];
    const monitoring = inventory(audioLists[0]);
    const keyboards = [...sections[1].querySelectorAll('[data-keyboard-name]')].map(heading => ({ name: heading.textContent.trim(), role: 'Keyboard' }));
    const mice = [...sections[1].querySelectorAll('.mouse-inventory [data-gear-name]')].map(node => ({ name: node.textContent.trim(), role: 'Mouse' }));
    const nodes = [
        { title: 'Speakers', section: 'audio', x: 76, y: 37, items: monitoring.filter(item => !item.name.startsWith('Sennheiser')) },
        { title: 'Headphones', section: 'audio', x: 30, y: 64, items: monitoring.filter(item => item.name.startsWith('Sennheiser')) },
        { title: 'Keyboards', section: 'peripherals', x: 41, y: 73, items: keyboards },
        { title: 'Mice', section: 'peripherals', x: 58, y: 79, items: mice },
    ];
    const map = explorer.querySelector('.desk-map');
    const panel = explorer.querySelector('.inspector-content');
    const controls = explorer.querySelector('.inspector-tabs');
    const points = [], tabs = [];
    const select = index => {
        const node = nodes[index];
        points.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
        tabs.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
        panel.replaceChildren(make('h3', '', node.title));
        const list = make('ul', 'inspector-list');
        node.items.forEach(item => { const li = make('li'); li.append(make('strong', '', item.name), make('span', '', item.role)); list.append(li); });
        panel.append(list);
        const link = make('a', 'inspector-link', 'View full specifications ↗'); link.href = `#${node.section}`; panel.append(link);
        map.style.setProperty('--spot-x', `${node.x}%`); map.style.setProperty('--spot-y', `${node.y}%`);
        map.dataset.selection = String(index);
    };
    nodes.forEach((node, index) => {
        const point = make('button', 'desk-hotspot', String(index + 1)); point.type = 'button';
        point.setAttribute('aria-label', `Explore ${node.title.toLowerCase()}`);
        point.style.left = `${node.x}%`; point.style.top = `${node.y}%`;
        point.setAttribute('aria-controls', 'desk-inspector-content');
        const tab = make('button', 'inspector-tab', node.title); tab.type = 'button';
        point.addEventListener('click', () => select(index)); tab.addEventListener('click', () => select(index));
        map.append(point); controls.append(tab); points.push(point); tabs.push(tab);
    });
    panel.id = 'desk-inspector-content'; select(0);

    const photoDialog = make('dialog', 'photo-dialog'); photoDialog.setAttribute('aria-label', 'Full desk photo');
    const photo = make('img'); photo.alt = originalPhoto.alt; photo.decoding = 'async';
    const ensureFullPhoto = () => { if (!photo.getAttribute('src')) photo.src = originalPhoto.src; };
    const closePhoto = make('button', 'photo-close', 'Close ×'); closePhoto.type = 'button';
    photoDialog.append(closePhoto, photo); document.body.append(photoDialog);
    let photoOpener;
    const expandBtn = explorer.querySelector('.photo-expand');
    expandBtn.addEventListener('pointerenter', ensureFullPhoto, { once: true, passive: true });
    expandBtn.addEventListener('click', event => { ensureFullPhoto(); photoOpener = event.currentTarget; photoDialog.showModal(); document.body.classList.add('photo-open'); closePhoto.focus(); });
    closePhoto.addEventListener('click', () => photoDialog.close());
    photoDialog.addEventListener('click', event => { if (event.target === photoDialog) photoDialog.close(); });
    photoDialog.addEventListener('close', () => { document.body.classList.remove('photo-open'); photoOpener?.focus({ preventScroll: true }); });

    // Section browser + live quick gear filter
    const browser = make('nav', 'setup-browser'); browser.setAttribute('aria-label', 'Browse setup sections');
    const group = make('div', 'setup-browser-buttons');
    const quickFilter = make('div', 'setup-quick-filter');
    const filterInput = make('input', 'setup-filter-input');
    filterInput.type = 'search';
    filterInput.id = 'setup-filter-input';
    filterInput.placeholder = 'Filter gear…';
    filterInput.autocomplete = 'off';
    filterInput.setAttribute('aria-label', 'Filter setup gear');
    const filterClear = make('button', 'setup-filter-clear', '×');
    filterClear.type = 'button';
    filterClear.hidden = true;
    filterClear.setAttribute('aria-label', 'Clear gear filter');
    quickFilter.append(filterInput, filterClear);

    const count = make('span', 'setup-browser-count', '4 sections');
    count.setAttribute('aria-live', 'polite');

    const inventoryWrap = document.querySelector('.setup-inventory');
    const emptyNotice = make('div', 'setup-filter-empty');
    emptyNotice.hidden = true;
    emptyNotice.innerHTML = '<p>No gear matches that filter.</p><button type="button">Clear filter</button>';
    inventoryWrap?.append(emptyNotice);

    let activeTab = 0;
    const filterButtons = [];

    const clearLiveSearchVisuals = () => {
        sections.forEach(section => {
            section.querySelectorAll('.gear-panel, .audio-signal-chain, .audio-overview').forEach(el => {
                el.hidden = false;
                el.classList.remove('setup-filter-match');
            });
        });
        emptyNotice.hidden = true;
    };

    const applyFilter = index => {
        activeTab = index;
        filterButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
        clearLiveSearchVisuals();
        sections.forEach((section, i) => { section.hidden = index !== 0 && i !== index - 1; });
        count.textContent = index === 0 ? '4 sections' : labels[index - 1];
    };

    const applyLiveSearch = () => {
        const raw = filterInput.value.trim().toLowerCase();
        filterClear.hidden = !raw;
        if (!raw) {
            applyFilter(activeTab);
            return;
        }
        const terms = raw.split(/\s+/).filter(Boolean);
        let matchPanels = 0;
        sections.forEach(section => {
            const panels = [...section.querySelectorAll('.gear-panel')];
            let sectionHasMatch = false;
            panels.forEach(card => {
                const hay = card.textContent.toLowerCase();
                const hit = terms.every(t => hay.includes(t));
                card.hidden = !hit;
                card.classList.toggle('setup-filter-match', hit);
                if (hit) {
                    sectionHasMatch = true;
                    matchPanels++;
                }
            });
            section.querySelectorAll('.audio-signal-chain, .audio-overview').forEach(el => {
                el.hidden = !sectionHasMatch;
            });
            section.hidden = !sectionHasMatch;
        });
        emptyNotice.hidden = matchPanels > 0;
        count.textContent = `${matchPanels} ${matchPanels === 1 ? 'panel' : 'panels'}`;
    };

    filterInput.addEventListener('input', applyLiveSearch);
    filterInput.addEventListener('keydown', e => {
        if (e.key === 'Escape' && filterInput.value) {
            e.preventDefault();
            filterInput.value = '';
            applyLiveSearch();
        }
    });
    const resetQuickFilter = () => {
        filterInput.value = '';
        applyLiveSearch();
        filterInput.focus();
    };
    filterClear.addEventListener('click', resetQuickFilter);
    emptyNotice.querySelector('button').addEventListener('click', resetQuickFilter);

    const hashDestination = () => {
        const target = document.getElementById(location.hash.slice(1));
        return target?.closest('.inventory-section') ? target : null;
    };
    const restoreLocation = () => {
        const url = new URL(location.href);
        const target = hashDestination();
        const index = target ? 0 : sections.findIndex(section => section.id === url.searchParams.get('section')) + 1;
        filterInput.value = '';
        filterClear.hidden = true;
        applyFilter(index);
        if (target && url.searchParams.has('section')) {
            url.searchParams.delete('section'); history.replaceState(null, '', url);
        }
        if (target) requestAnimationFrame(() => target.scrollIntoView({ behavior: 'instant', block: 'start' }));
    };

    ['All sections', ...labels].forEach((label, index) => {
        const button = make('button', 'setup-section-filter', label); button.type = 'button'; button.dataset.section = index ? sections[index - 1].id : 'all';
        button.setAttribute('aria-pressed', String(index === 0));
        button.addEventListener('click', () => {
            filterInput.value = '';
            filterClear.hidden = true;
            applyFilter(index);
            const url = new URL(location.href); url.hash = '';
            if (index) url.searchParams.set('section', sections[index - 1].id);
            else url.searchParams.delete('section');
            if (url.href !== location.href) history.pushState(null, '', url);
            const target = index === 0 ? browser : sections[index - 1];
            target.scrollIntoView({ behavior: reduced.matches ? 'instant' : 'smooth', block: 'start' });
        });
        group.append(button); filterButtons.push(button);
    });
    browser.append(group, quickFilter, count); explorer.after(browser);
    document.body.classList.add('setup-enhanced');
    window.addEventListener('popstate', restoreLocation);
    window.addEventListener('hashchange', restoreLocation);

    // Internal links always reveal their destination and highlight audio category cards cleanly.
    document.addEventListener('click', event => {
        const link = event.target.closest('a[href^="#"]');
        const target = link && document.getElementById(link.getAttribute('href').slice(1));
        if (target?.closest('.inventory-section')) {
            filterInput.value = '';
            filterClear.hidden = true;
            applyFilter(0);
            const url = new URL(location.href); url.searchParams.delete('section');
            history.replaceState(null, '', url);
            if (target.classList.contains('audio-category')) {
                target.classList.add('gear-highlight');
                setTimeout(() => target.classList.remove('gear-highlight'), 1800);
            }
        }
    });

    // Overview jump tiles for the 4 audio categories
    const overview = make('div', 'audio-overview'); overview.setAttribute('aria-label', 'Audio equipment categories');
    audioLists.forEach(list => {
        const card = list.parentElement; const title = card.querySelector('[data-audio-title]')?.textContent.trim() || 'Audio';
        const button = make('button', 'audio-node'); button.type = 'button';
        const itemCount = list.children.length;
        button.append(make('strong', '', title), make('span', 'audio-node-count', `${itemCount} ${itemCount === 1 ? 'item' : 'items'}`));
        button.addEventListener('click', () => {
            card.scrollIntoView({ behavior: reduced.matches ? 'instant' : 'smooth', block: 'center' });
            card.classList.add('gear-highlight'); setTimeout(() => card.classList.remove('gear-highlight'), 1800);
        });
        overview.append(button);
    });
    sections[2].querySelector('h2').after(overview);
    sections.forEach(section => { section.classList.add('inventory-section'); });
    restoreLocation();
})();
