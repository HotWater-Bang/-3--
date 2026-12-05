
'use strict';

const catalogue = window.localCatalogue;
const explorer = document.querySelector('.explore');
const tabs = ['all', 'hot', 'latest', 'high', 'hidden'];
const savedGenres = new Set(catalogue.movies.flatMap(movie => movie.genres));
const sortKeys = ['mixed', 'hot', 'release', 'rating'];
const eras = ['全部', '2020年代', '2010年代', '2000年代', '1990年代', '1980年代', '1970年代', '1970年以前'];
const western = new Set('美国 加拿大 英国 法国 德国 西德 意大利 西班牙 俄罗斯 苏联 爱尔兰 瑞典 丹麦 摩纳哥 波兰 罗马尼亚 挪威 芬兰 冰岛 比利时 荷兰 瑞士 奥地利 葡萄牙 捷克 乌克兰 希腊 匈牙利 澳大利亚 新西兰'.split(' '));
const chinese = new Set(['中国大陆', '中国香港', '中国台湾', '中国澳门']);
const controls = [
    {key: 'genre', name: '类型', options: catalogue.genres},
    {key: 'region', name: '地区', options: catalogue.regions},
    {key: 'era', name: '年代', options: eras},
    {key: 'sort', name: '排序', options: catalogue.sorts, values: sortKeys},
];
const defaults = {tab: 'all', genre: '', region: '', era: '', sort: 'mixed', min: 0, max: 10, unwatched: false, playable: false};
const movieMap = new Map(catalogue.movies.map(movie => [movie.id, movie]));
const hotRank = new Map(catalogue.shelves.hot.map((id, index) => [id, index]));
const latestMatches = new Set(catalogue.latestMatches);
const played = new Set(catalogue.playableDemo);
const watched = new Set(catalogue.watchedDemo);

const menu = explorer.querySelector('.explore-menu');
const allBar = explorer.querySelector('.explore-all-sticky');
const quickBar = explorer.querySelector('.explore-menu-second');
const quickRegions = quickBar.querySelector('.explore-menu-second-tag-list');
const selectorTitles = allBar.querySelectorAll('.base-selector-title');
const movieList = explorer.querySelector('.subject-list-list');
const more = explorer.querySelector('.subject-list-more');
const emptyResult = document.querySelector('#empty-movies');
const cardTemplate = document.querySelector('#movie-card');
const ratingDialog = document.querySelector('#rating-dialog');
const slider = ratingDialog.querySelector('.drc-slider');
const handles = [...slider.querySelectorAll('.drc-slider-thumb')];
const ranges = handles.map(thumb => thumb.querySelector('input'));
const progress = slider.querySelector('.drc-slider-progress');

let activeMenu;
let activeRatingButton;
let shown = 0;
let state = readState();

function readState() {
    const query = new URLSearchParams(location.search);
    const tab = query.get('tab');
    const next = {...defaults, tab: tabs.includes(tab) ? tab : defaults.tab};
    for (const control of controls) {
        const value = query.get(control.key);
        const matchesOption = (control.values || control.options.slice(1)).includes(value);
        const matchesSavedGenre = control.key === 'genre' && savedGenres.has(value);
        if (matchesOption || matchesSavedGenre) next[control.key] = value;
    }
    if (next.tab !== 'all') {
        if (!catalogue.quickRegions.slice(1).includes(next.region)) next.region = '';
        next.genre = '';
        next.era = '';
        next.sort = defaults.sort;
    }
    const min = readScore(query.get('min'), 0);
    const max = readScore(query.get('max'), 10);
    if (min <= max) {
        next.min = min;
        next.max = max;
    }
    next.unwatched = query.get('unwatched') === '1';
    next.playable = query.get('playable') === '1';
    return next;
}

function readScore(value, fallback) {
    if (value === null || value.trim() === '') return fallback;
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.round(Math.min(10, Math.max(0, number)) * 10) / 10;
}

function updateState(changes) {
    const next = {...state, ...changes};
    if (Object.keys(next).every(key => next[key] === state[key])) return;
    const url = new URL(location.href);
    url.search = '';
    for (const [key, value] of Object.entries(next)) {
        if (value !== defaults[key]) url.searchParams.set(key, value === true ? '1' : value);
    }
    history.pushState(null, '', url);
    state = next;
    render();
}

function makeButton(text, className) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = text;
    return button;
}

function replaceTitle(element, button) {
    element.replaceWith(button);
    return button;
}

function markSelected(button, selected) {
    button.parentElement.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
}

const tabButtons = [...menu.children].map((item, index) => {
    const button = makeButton(item.textContent.trim(), 'local-tab');
    item.replaceChildren(button);
    button.addEventListener('click', () => {
        const tab = tabs[index];
        if (tab === state.tab) return;
        closeMenu();
        updateState({...defaults, tab});
    });
    return button;
});

const regionButtons = [...quickRegions.children].map((item, index) => {
    const button = makeButton(item.textContent.trim(), 'local-chip');
    item.replaceChildren(button);
    button.addEventListener('click', () => updateState({region: index === 0 ? '' : catalogue.quickRegions[index]}));
    return button;
});

const selectorMenus = controls.map((filter, index) => {
    const {key, name, options, values} = filter;
    const title = selectorTitles[index];
    const button = replaceTitle(title, makeButton(name, title.className));
    const wrapper = button.parentElement;
    const panel = document.createElement('div');
    panel.className = 'expand-card';
    panel.id = 'filter-' + key;
    panel.hidden = true;
    button.setAttribute('aria-controls', panel.id);
    button.setAttribute('aria-expanded', 'false');
    const tagGroup = document.createElement('div');
    tagGroup.className = 'tag-group';
    const list = document.createElement('ul');
    list.className = 'tag-group-list';
    const choices = options.map((label, position) => {
        const element = document.createElement('li');
        element.className = 'tag-group-item';
        const choice = makeButton(label, 'drc-label tag-group-label button default white primary local-choice');
        const value = values?.[position] ?? (position === 0 ? '' : label);
        element.append(choice);
        list.append(element);
        choice.addEventListener('click', () => {
            closeMenu(true);
            updateState({[key]: value});
        });
        return {choice, value};
    });
    tagGroup.append(list);
    if (key === 'sort') {
        panel.append(tagGroup);
    } else {
        const main = document.createElement('div');
        main.className = 'base-selector-main';
        main.append(tagGroup);
        panel.append(main);
    }
    allBar.append(panel);
    const selector = {key, name, button, wrapper, panel, choices};
    button.addEventListener('click', () => {
        if (activeMenu === selector) {
            closeMenu();
            return;
        }
        closeMenu();
        activeMenu = selector;
        wrapper.classList.add('expand');
        panel.hidden = false;
        button.setAttribute('aria-expanded', 'true');

        if (allBar.getBoundingClientRect().top < 0) {
            allBar.scrollIntoView({block: 'start', inline: 'nearest'});
        }
    });
    return selector;
});

function closeMenu(restoreFocus = false) {
    if (!activeMenu) return;
    const {button, wrapper, panel} = activeMenu;
    button.setAttribute('aria-expanded', 'false');
    wrapper.classList.remove('expand');
    panel.hidden = true;
    activeMenu = null;
    if (restoreFocus) button.focus();
}

const ratingButtons = [...explorer.querySelectorAll('.rating-range-title')].map(title => {
    const button = replaceTitle(title, makeButton('评分区间', title.className));
    button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', () => {
        closeMenu();
        activeRatingButton = button;
        ranges[0].value = state.min;
        ranges[1].value = state.max;
        paintRange();
        ratingDialog.showModal();
    });
    return button;
});

for (const [index, range] of ranges.entries()) {
    slider.append(range);
    range.classList.add('local-range-input');
    range.addEventListener('input', () => {
        if (+ranges[0].value > +ranges[1].value) range.value = ranges[1 - index].value;
        paintRange();
    });
}

function formatScore(value) {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function paintRange() {
    const [min, max] = ranges.map(range => +range.value);
    progress.style.left = min * 10 + '%';
    progress.style.width = (max - min) * 10 + '%';
    slider.classList.toggle('close-scores', max - min < 1.4);
    ranges[0].classList.toggle('range-on-top', max === 10 && min === max);
    for (const [index, value] of [min, max].entries()) {
        handles[index].style.left = value * 10 + '%';
        handles[index].querySelector('.drc-slider-mark').textContent = formatScore(value) + '分';
        ranges[index].setAttribute('aria-valuetext', formatScore(value) + '分');
    }
}

slider.addEventListener('pointerdown', event => {
    if (event.target.matches('input')) return;
    const track = slider.querySelector('.drc-slider-track').getBoundingClientRect();
    const position = Math.max(0, Math.min(10, (event.clientX - track.left) / track.width * 10));
    const [min, max] = ranges.map(range => +range.value);
    const range = ranges[position < (min + max) / 2 ? 0 : 1];
    range.value = position;
    range.focus();
    paintRange();
});

ratingDialog.querySelector('.drc-modal-confirm').addEventListener('click', () => {
    ratingDialog.close();
    updateState({min: +ranges[0].value, max: +ranges[1].value});
});
for (const button of ratingDialog.querySelectorAll('.drc-modal-cancel, .drc-modal-close')) {
    button.addEventListener('click', () => ratingDialog.close());
}
ratingDialog.addEventListener('click', event => {
    if (event.target !== ratingDialog) return;
    const {left, right, top, bottom} = ratingDialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) ratingDialog.close();
});
ratingDialog.addEventListener('close', () => activeRatingButton?.focus());

const checkboxes = [...explorer.querySelectorAll('input[type=checkbox]')];
for (const checkbox of checkboxes) {
    checkbox.addEventListener('change', () => {
        updateState({[checkbox.value === 'playable' ? 'playable' : 'unwatched']: checkbox.checked});
    });
}

function regionMatches(movie) {
    switch (state.region) {
        case '华语':
            return movie.regions.some(region => chinese.has(region));
        case '欧美':
            return movie.regions.some(region => western.has(region));
        default:
            return !state.region || movie.regions.includes(state.region);
    }
}

function eraMatches(movie) {
    if (!state.era) return true;
    if (!movie.year) return false;
    if (state.era === '1970年以前') return movie.year < 1970;
    const decade = Number(state.era.slice(0, 4));
    return movie.year >= decade && movie.year < decade + 10;
}

function results() {
    let pool;
    switch (state.tab) {
        case 'hot':
        case 'hidden':
            pool = catalogue.shelves[state.tab].map(id => movieMap.get(id));
            break;
        case 'latest':
            pool = catalogue.movies.filter(movie => movie.year && movie.year >= 2025);
            pool.sort((a, b) => b.year - a.year || Number(latestMatches.has(b.id)) - Number(latestMatches.has(a.id)));
            break;
        case 'high':
            pool = catalogue.movies.filter(movie => movie.rating >= 8);
            pool.sort((a, b) => b.rating - a.rating);
            break;
        default:
            pool = catalogue.movies;
    }
    const filtered = pool.filter(movie => (
        (!state.genre || movie.genres.includes(state.genre)) &&
        regionMatches(movie) && eraMatches(movie) &&
        ((state.min === 0 && state.max === 10) ||
            (movie.rating !== null && movie.rating >= state.min && movie.rating <= state.max)) &&
        (!state.playable || played.has(movie.title)) &&
        (!state.unwatched || !watched.has(movie.title))
    ));
    if (state.sort === 'rating') filtered.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
    if (state.sort === 'release') filtered.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    if (state.sort === 'hot') filtered.sort((a, b) => (hotRank.get(a.id) ?? Infinity) - (hotRank.get(b.id) ?? Infinity));
    return filtered;
}

function makeCard(movie) {
    const card = cardTemplate.content.cloneNode(true);
    const link = card.querySelector('a');
    link.href = movie.href;
    link.rel = 'noopener noreferrer';
    const image = card.querySelector('img');
    image.src = movie.cover;
    image.loading = 'lazy';
    card.querySelector('.drc-subject-info-title-text').textContent = movie.title;
    card.querySelector('.drc-subject-info-subtitle').textContent = movie.subtitle;
    card.querySelector('.drc-subject-info-subtitle').title = movie.subtitle;
    const rating = card.querySelector('.drc-rating');
    rating.querySelector('.drc-rating-num').textContent = movie.rating === null ? '暂无评分' : movie.rating.toFixed(1);
    const stars = rating.querySelector('.drc-rating-stars');
    stars.removeAttribute('data-rating');
    stars.setAttribute('aria-hidden', 'true');
    stars.hidden = movie.stars.length === 0;
    for (const [index, star] of [...stars.children].entries()) {
        star.className = 'drc-rating-stars-item drc-rating-stars-item-' + (movie.stars[index] ?? 'gray') + ' m';
    }
    card.querySelector('li').dataset.movieId = movie.id;
    return card;
}

function appendResults(matches) {
    const pageSize = state.tab === 'all' ? 16 : 20;
    const batch = matches.slice(shown, shown + pageSize);
    const fragment = document.createDocumentFragment();
    for (const movie of batch) fragment.append(makeCard(movie));
    movieList.append(fragment);
    shown += batch.length;
    more.hidden = shown >= matches.length;
    emptyResult.hidden = matches.length > 0;
}

function render() {
    for (const [index, button] of tabButtons.entries()) markSelected(button, tabs[index] === state.tab);
    for (const [index, button] of regionButtons.entries()) markSelected(button, (index === 0 ? '' : catalogue.quickRegions[index]) === state.region);
    allBar.hidden = state.tab !== 'all';
    quickBar.hidden = state.tab === 'all';
    for (const selector of selectorMenus) {
        const value = state[selector.key];
        const hasFilter = value !== defaults[selector.key];
        let label = hasFilter ? value : selector.name;

        for (const {choice, value: option} of selector.choices) {
            const selected = hasFilter && value === option;
            choice.setAttribute('aria-pressed', String(selected));
            if (selected) label = choice.textContent;
        }
        selector.button.textContent = label;
        selector.button.classList.toggle('local-active-filter', hasFilter);
    }
    const narrowed = state.min !== 0 || state.max !== 10;
    for (const button of ratingButtons) {
        button.textContent = narrowed ? formatScore(state.min) + '–' + formatScore(state.max) + '分' : '评分区间';
        button.classList.toggle('rating-range-title-active', narrowed);
        button.setAttribute('aria-label', narrowed ? '评分区间 ' + button.textContent : '评分区间');
    }
    for (const checkbox of checkboxes) {
        checkbox.checked = state[checkbox.value === 'playable' ? 'playable' : 'unwatched'];
        checkbox.closest('.drc-checkbox').classList.toggle('checked', checkbox.checked);
    }
    shown = 0;
    movieList.replaceChildren();
    appendResults(results());
}

more.querySelector('button').addEventListener('click', () => {
    const firstNew = shown;
    appendResults(results());
    if (more.hidden) movieList.children[firstNew]?.querySelector('a')?.focus({preventScroll: true});
});
document.addEventListener('click', event => {
    if (activeMenu && !activeMenu.wrapper.contains(event.target) && !activeMenu.panel.contains(event.target)) closeMenu();
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMenu(true);
});
window.addEventListener('popstate', () => {
    closeMenu();
    if (ratingDialog.open) ratingDialog.close();
    state = readState();
    render();
});
render();
