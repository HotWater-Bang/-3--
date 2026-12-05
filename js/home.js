
'use strict';

const catalogue = window.localCatalogue;
const movies = catalogue.movies;
const movieIds = new Map(movies.map(movie => [movie.id, movie]));
const recentMovie = document.querySelector('.recent-hot-item.is_movie');
const otherRecent = document.querySelector('.recent-hot-item:not(.is_movie)');

const chineseRegions = new Set(['中国大陆', '中国香港', '中国台湾', '中国澳门']);
const westernRegions = new Set('美国 加拿大 英国 法国 德国 西德 意大利 西班牙 俄罗斯 苏联 爱尔兰 瑞典 丹麦 摩纳哥 波兰 罗马尼亚 挪威 芬兰 冰岛 比利时 荷兰 瑞士 奥地利 葡萄牙 捷克 乌克兰 希腊 匈牙利 澳大利亚 新西兰'.split(' '));

function buttonFor(old, label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = old.className;
    button.setAttribute('aria-label', label);
    old.replaceWith(button);
    return button;
}


window.jQuery(() => {
    const screening = document.querySelector('#screening');
    const screeningWindow = screening.querySelector('.screening-bd');
    const screeningList = screeningWindow.querySelector('.ui-slide-content');
    const screeningLinks = [...screening.querySelectorAll('.ui-slide-control a')];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    screeningLinks.forEach((link, index) => {
        link.href = '#screening';
        link.setAttribute('aria-label', index === 0 ? '上一页热映电影' : '下一页热映电影');
        link.addEventListener('click', event => event.preventDefault());
        link.addEventListener('keydown', event => {
            if (event.key === ' ') {
                event.preventDefault();
                link.click();
            }
        });
    });
    const showingPageSize = 5;
    const pageCount = screeningList.children.length / showingPageSize;

    function resizeScreening() {
        const gap = parseFloat(getComputedStyle(screeningList.firstElementChild).marginRight);
        const pageWidth = screeningWindow.clientWidth + gap;
        screeningList.style.setProperty('--screening-item', (pageWidth / showingPageSize - gap) + 'px');
        return pageWidth;
    }
    resizeScreening();

    const screeningSlide = new window.Slide({
        autoplay: !reducedMotion.matches,
        wrap: window.jQuery(screeningWindow),
        speed: reducedMotion.matches ? 0 : 600,
        duration: 20000,
        itemsPerSlide: showingPageSize,
        btnPrev: '#screening .btn-prev',
        btnNext: '#screening .btn-next',
        lazyload: false,
    });

    function syncScreeningFocus() {
        const page = Number(screening.querySelector('.ui-slide-index').textContent);
        for (const [index, item] of [...screeningList.children].entries()) {
            item.inert = Math.floor(index / showingPageSize) !== page;
        }
    }
    screening.querySelector('.ui-slide-max').textContent = pageCount;
    syncScreeningFocus();
    new MutationObserver(syncScreeningFocus).observe(screening.querySelector('.ui-slide-index'), {
        characterData: true, childList: true, subtree: true,
    });

    new ResizeObserver(() => {
        screeningSlide.wrapWidth = resizeScreening();
        if (!screeningSlide.isPlaying) {
            screeningList.style.left = -screeningSlide.index * screeningSlide.wrapWidth + 'px';
        }
    }).observe(screeningWindow);

    for (const link of document.querySelectorAll('.gallery-ui-slide-control a')) {
        link.removeAttribute('href');
        link.setAttribute('aria-disabled', 'true');
    }
});

function createCarousel(section, label) {
    const wrapper = section.querySelector('.swiper-wrapper');
    const bullets = section.querySelector('.swiper-pagination');
    const saved = [...wrapper.querySelectorAll('.swiper-slide')];
    const prevPage = buttonFor(section.querySelector('.swiper-button-prev'), label + '上一页');
    const nextPage = buttonFor(section.querySelector('.swiper-button-next'), label + '下一页');
    let active = 0;
    function stepPage(direction) {
        const total = wrapper.children.length;
        if (total > 1) switchPage((active + direction + total) % total);
    }
    prevPage.addEventListener('click', () => stepPage(-1));
    nextPage.addEventListener('click', () => stepPage(1));

    function switchPage(page) {
        active = page;
        for (const [position, slide] of [...wrapper.children].entries()) {
            slide.hidden = position !== page;
            slide.classList.toggle('swiper-slide-active', position === page);
        }
        for (const [position, bullet] of [...bullets.children].entries()) {
            bullet.classList.toggle('swiper-pagination-bullet-active', position === page);
            bullet.setAttribute('aria-pressed', String(position === page));
        }
    }
    function setPages(pages) {
        wrapper.replaceChildren(...pages);
        prevPage.hidden = pages.length < 2;
        nextPage.hidden = pages.length < 2;
        bullets.replaceChildren();
        for (const [index] of pages.entries()) {
            const bullet = document.createElement('button');
            bullet.type = 'button';
            bullet.className = 'swiper-pagination-bullet';
            bullet.setAttribute('aria-label', label + '第' + (index + 1) + '页');
            bullet.addEventListener('click', () => switchPage(index));
            bullets.append(bullet);
        }
        switchPage(0);
    }
    bullets.addEventListener('keydown', event => {
        const delta = {ArrowLeft: -1, ArrowRight: 1}[event.key];
        const count = bullets.children.length;
        if (!delta || !count) return;
        event.preventDefault();
        const page = (active + delta + count) % count;
        switchPage(page);
        bullets.children[page].focus();
    });
    setPages(saved);
    return {saved, setPages};
}

const movieCarousel = createCarousel(recentMovie, '热门电影');
createCarousel(otherRecent, '热门电视剧');

const movieCardTemplate = movieCarousel.saved[0].querySelector('.subject-card').cloneNode(true);
const recentMovieTags = [...recentMovie.querySelectorAll('.recent-hot-item-tag')];
const categoryByLabel = {'热门': 'hot', '最新': 'latest', '豆瓣高分': 'high', '冷门佳片': 'hidden'};
const moreMovies = recentMovie.querySelector('.recent-hot-item-more a') || recentMovie.querySelector('a.recent-hot-item-more');

function moviesFor(label) {
    switch (label) {
        case '最新':
            return movies.filter(movie => movie.year >= 2025).sort((a, b) => b.year - a.year);
        case '豆瓣高分':
            return movies.filter(movie => movie.rating >= 8).sort((a, b) => b.rating - a.rating);
        case '冷门佳片':
            return catalogue.shelves.hidden.map(id => movieIds.get(id));
        case '华语':
            return movies.filter(movie => movie.regions.some(region => chineseRegions.has(region)));
        case '欧美':
            return movies.filter(movie => movie.regions.some(region => westernRegions.has(region)));
        default:
            return movies.filter(movie => movie.regions.includes(label));
    }
}

function makeMovieTile(movie) {
    const card = movieCardTemplate.cloneNode(true);
    card.querySelector('a').href = movie.href;
    const image = card.querySelector('img');
    image.src = movie.cover;
    image.alt = movie.title;
    image.loading = 'lazy';
    card.querySelector('.subject-card-item-title-text').textContent = movie.title;
    const score = card.querySelector('.subject-card-item-rating-score');
    score.textContent = movie.rating === null ? '暂无评分' : movie.rating.toFixed(1);
    score.classList.toggle('subject-card-item-rating-score-zero', movie.rating === null);
    return card;
}

function moviePages(matching) {
    const pages = [];
    for (let index = 0; index < matching.length; index += 10) {
        const page = document.createElement('div');
        page.className = 'swiper-slide';
        page.append(...matching.slice(index, index + 10).map(makeMovieTile));
        pages.push(page);
    }
    return pages;
}

function chooseMovieTag(selected) {
    const label = selected.textContent.trim();
    for (const button of movieTags) {
        button.classList.toggle('tag-selected', button === selected);
        button.setAttribute('aria-pressed', String(button === selected));
    }
    movieCarousel.setPages(label === '热门' ? movieCarousel.saved : moviePages(moviesFor(label)));
    const query = new URLSearchParams({tab: categoryByLabel[label] || 'hot'});
    if (!categoryByLabel[label]) query.set('region', label);
    moreMovies.href = 'explore.html?' + query;
}

const movieTags = recentMovieTags.map(original => {
    const label = original.textContent.trim();
    const button = buttonFor(original, label);
    button.textContent = label;
    button.addEventListener('click', () => chooseMovieTag(button));
    return button;
});
chooseMovieTag(movieTags[0]);

const tvMore = otherRecent.querySelector('.recent-hot-item-more a') || otherRecent.querySelector('a.recent-hot-item-more');
for (const tag of otherRecent.querySelectorAll('.recent-hot-item-tag:not(.tag-selected)')) {
    const link = document.createElement('a');
    const label = tag.textContent.trim();
    const url = new URL(tvMore.href);
    url.searchParams.set('type', label);
    link.className = tag.className;
    link.textContent = label;
    link.href = url;
    tag.replaceWith(link);
}
