lucide.createIcons();

let movies = [];
let adSettings = {};
let appSettings = {};
let currentMovie = null;
let currentEpisodes = [];
let activeEpIndex = 0;
let activeSeasonIndex = 0;
let currentPage = 1;
const itemsPerPage = 12;
let filteredMoviesList = [];

window.renderEpisodesUI = function() {
    const epsList = document.getElementById('watch-episodes-list');
    const epsWrapper = document.getElementById('watch-episodes-section');
    const tabsContainer = document.getElementById('watch-season-tabs');
    
    if (!epsList || !epsWrapper) return;

    if (currentEpisodes.length <= 1) {
        epsWrapper.classList.add('hidden');
        if (tabsContainer) tabsContainer.classList.add('hidden');
        return;
    }
    
    epsWrapper.classList.remove('hidden');

    if (currentMovie && currentMovie.type === 'MOVIE') {
        if (tabsContainer) tabsContainer.classList.add('hidden');
        epsList.className = "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3";
        epsList.innerHTML = currentEpisodes.map((ep, idx) => {
            const isCurrent = (idx === activeEpIndex);
            const btnClass = isCurrent ? "bg-pink-900/20 border-pink-600 border rounded-xl cursor-pointer flex items-center p-3 transition group relative"
                                       : "bg-zinc-900/50 hover:bg-zinc-800 border-zinc-800 border rounded-xl cursor-pointer flex items-center p-3 transition group relative";
            const textClass = isCurrent ? "ep-title text-sm font-bold text-pink-500 transition line-clamp-2"
                                        : "ep-title text-sm font-bold text-zinc-300 group-hover:text-white transition line-clamp-2";
            return `
            <div id="ep-item-${idx}" onclick="playEpisode(${idx})" class="${btnClass}">
                <div class="w-8 h-8 rounded bg-pink-600/20 text-pink-500 flex items-center justify-center font-bold mr-3 flex-shrink-0">
                    <i data-lucide="play" class="w-4 h-4 fill-pink-500"></i>
                </div>
                <span class="${textClass}">${ep.title || `Part ${ep.epNumber}`}</span>
            </div>
            `;
        }).join('');
    } else {
        const chunks = [];
        const hasSeasons = currentEpisodes.some(ep => /(?:S|Season)\s*(\d+)/i.test(ep.title));
        
        if (hasSeasons) {
            const seasonMap = {};
            currentEpisodes.forEach((ep, originalIdx) => {
                const match = /(?:S|Season)\s*(\d+)/i.exec(ep.title);
                const seasonNum = match ? match[1] : '1'; 
                const seasonName = `Season ${seasonNum}`;
                if (!seasonMap[seasonName]) seasonMap[seasonName] = [];
                seasonMap[seasonName].push({ ...ep, originalIdx });
            });
            
            Object.keys(seasonMap).sort((a, b) => {
                const numA = parseInt(a.replace('Season ', ''));
                const numB = parseInt(b.replace('Season ', ''));
                return numA - numB;
            }).forEach(key => {
                chunks.push({ label: key, items: seasonMap[key] });
            });
        } else {
            chunks.push({ label: 'All', items: currentEpisodes.map((ep, originalIdx) => ({ ...ep, originalIdx })) });
        }

        if (activeSeasonIndex >= chunks.length) activeSeasonIndex = 0;

        if (tabsContainer) {
            if (chunks.length <= 1) {
                tabsContainer.innerHTML = '';
                tabsContainer.classList.add('hidden');
            } else {
                tabsContainer.classList.remove('hidden');
                tabsContainer.innerHTML = chunks.map((chunk, index) => {
                    const isActive = (index === activeSeasonIndex);
                    const classes = isActive 
                        ? 'text-white border-b-2 border-pink-500 font-bold'
                        : 'text-zinc-500 font-medium hover:text-zinc-300 border-b-2 border-transparent cursor-pointer';
                    return `<div onclick="activeSeasonIndex=${index}; renderEpisodesUI();" class="whitespace-nowrap px-4 py-2 text-sm transition ${classes}">${chunk.label}</div>`;
                }).join('');
            }
        }

        const activeChunk = chunks[activeSeasonIndex] ? chunks[activeSeasonIndex].items : [];
        epsList.className = "grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 gap-3";
        epsList.innerHTML = activeChunk.map((ep) => {
            const idx = ep.originalIdx;
            
            let displayEp = ep.epNumber;
            if (ep.title) {
                const eMatch = /E\s*(\d+)/i.exec(ep.title);
                if (eMatch) displayEp = eMatch[1];
                else if (ep.title.length <= 6) displayEp = ep.title; 
            }

            let displayTitle = displayEp;
            let textSize = "text-base sm:text-lg";
            if (displayTitle.toString().length > 4) textSize = "text-xs sm:text-sm text-center px-1";
            else if (displayTitle.toString().length > 2) textSize = "text-sm sm:text-base";
            
            const isCurrent = (idx === activeEpIndex);
            const btnClass = isCurrent ? "aspect-square bg-pink-900/20 border-pink-600 border rounded-xl cursor-pointer flex flex-col items-center justify-center transition group relative"
                                       : "aspect-square bg-zinc-900/50 hover:bg-zinc-800 border-zinc-800 border rounded-xl cursor-pointer flex flex-col items-center justify-center transition group relative";
            const textClass = isCurrent ? "ep-title font-bold text-pink-500 transition " + textSize
                                        : "ep-title font-bold text-zinc-400 group-hover:text-white transition " + textSize;

            return `
            <div id="ep-item-${idx}" onclick="playEpisode(${idx})" class="${btnClass}">
                <span class="${textClass}">${displayTitle}</span>
            </div>
            `;
        }).join('');
    }
};

// Player State
const video = document.getElementById('main-video');
const adVideo = document.getElementById('ad-video');
const adContainer = document.getElementById('vast-ad-container');
let isPlaying = false;
let lastAdTime = 0; // seconds
let adInterval = 180; // 3 minutes default

// Initialization
async function init() {
    await fetchAppSettings();
    await fetchAdSettings();
    await fetchMovies();
    
    // Check for shared URL
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    if (id) {
        openMovie(id);
    }
}

async function fetchAppSettings() {
    try {
        const res = await fetch('/api/settings');
        const json = await res.json();
        if (json.data) {
            appSettings = json.data;
        }
    } catch (e) { console.error("Failed to load app settings"); }

    const list = document.getElementById('movie-years-list');
    if (list) {
        let yearsHtml = '';
        const defaultYears = Array.from({length: 27}, (_, i) => 2001 + i).reverse();
        let yArr = defaultYears;
        if (appSettings && appSettings.years) {
            try {
                yArr = typeof appSettings.years === 'string' ? JSON.parse(appSettings.years) : appSettings.years;
            } catch(e) {}
        }
        yArr.forEach(y => {
            yearsHtml += `<button onclick="selectMovieYearFilter(${y})" class="block w-full text-left px-4 py-2 text-xs text-zinc-300 hover:bg-pink-600 hover:text-white" role="menuitem">${y}</button>`;
        });
        list.innerHTML = yearsHtml;
    }
}

async function fetchAdSettings() {
    try {
        const res = await fetch('/api/admin/ads/settings?_t=' + Date.now());
        const json = await res.json();
        if (json.data) {
            adSettings = json.data;
            window.adSettings = json.data;
            adInterval = (adSettings.movieVastIntervalMin || 3) * 60;
        }
    } catch (e) { console.error("Failed to load ad settings"); }
}

async function fetchMovies() {
    try {
        const res = await fetch('/api/movies');
        const json = await res.json();
        if (json.data && json.data.length > 0) {
            movies = json.data;
            filteredMoviesList = [...movies];
            renderHeroSlider(movies);
            renderGrid(filteredMoviesList, 1);
            setupFilters();
        } else {
            document.getElementById('movies-grid').innerHTML = '<p class="text-zinc-500">Belum ada film tersedia.</p>';
        }
    } catch (e) {
        console.error(e);
    }
}

let currentType = 'all';
let currentRegion = 'all';
let currentGenre = 'all';

let currentYear = 'all';

function setupFilters() {
    const bindFilter = (selector, currentValue, dataKey) => {
        const btns = document.querySelectorAll(selector);
        btns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                btns.forEach(b => {
                    b.classList.remove('bg-pink-600', 'text-white');
                    b.classList.add('bg-zinc-900', 'text-zinc-300');
                });
                e.target.classList.remove('bg-zinc-900', 'text-zinc-300');
                e.target.classList.add('bg-pink-600', 'text-white');
                
                if (dataKey === 'type') currentType = e.target.dataset.type;
                if (dataKey === 'region') currentRegion = e.target.dataset.region;
                if (dataKey === 'genre') {
                    currentGenre = e.target.dataset.genre;
                }
                
                applyFilters();
            });
        });
    };

    bindFilter('.type-btn', currentType, 'type');
    bindFilter('.region-btn', currentRegion, 'region');
    bindFilter('.genre-btn', currentGenre, 'genre');
}

function applyFilters() {
    let filtered = movies;
    
    // Filter Type
    if (currentType !== 'all') {
        filtered = filtered.filter(m => m.type === currentType);
    }
    
    // Filter Region
    if (currentRegion !== 'all') {
        filtered = filtered.filter(m => m.region === currentRegion);
    }

    // Filter Year
    if (currentYear !== 'all') {
        filtered = filtered.filter(m => m.releaseYear === currentYear);
    }
    
    // Filter Genre
    if (currentGenre !== 'all') {
        if (currentGenre === 'Terbaru') {
            filtered = filtered.slice(0, 10);
        } else {
            filtered = filtered.filter(m => m.genre && m.genre.toLowerCase().includes(currentGenre.toLowerCase()));
        }
    }
    
    filteredMoviesList = filtered;
    renderGrid(filteredMoviesList, 1);
}

function filterMovieByGenre(genre) {
    currentGenre = genre;
    document.querySelectorAll('.genre-btn').forEach(btn => {
        if (btn.getAttribute('data-genre') === genre) {
            btn.classList.add('bg-pink-600', 'text-white');
            btn.classList.remove('bg-zinc-900', 'text-zinc-300', 'border-zinc-800');
        } else {
            btn.classList.remove('bg-pink-600', 'text-white');
            btn.classList.add('bg-zinc-900', 'text-zinc-300', 'border-zinc-800');
        }
    });
    applyFilters();
    
    // Close watch section and show home
    document.getElementById('watch-section').classList.add('hidden');
    document.getElementById('watch-section').classList.remove('flex');
    document.getElementById('home-section').classList.remove('hidden');
    document.getElementById('navbar').classList.remove('hidden');
    document.getElementById('navbar').classList.add('flex');
    window.scrollTo(0, 0);
    
    const video = document.getElementById('main-video');
    if (video) video.pause();
    
    const url = new URL(window.location.href);
    url.searchParams.delete('id');
    history.pushState({ modal: null }, '', url.toString());
}

function toggleMovieYearDropdown(event) {
    event.stopPropagation();
    const menu = document.getElementById('movie-year-dropdown-menu');
    if (menu) {
        menu.classList.toggle('hidden');
    }
}

// Close dropdowns when clicking outside
window.addEventListener('click', function(e) {
    const btn = document.getElementById('movie-year-dropdown-btn');
    const menu = document.getElementById('movie-year-dropdown-menu');
    if (btn && menu && !btn.contains(e.target) && !menu.contains(e.target)) {
        menu.classList.add('hidden');
    }
    
    // Subtitle CC Menu
    const ccBtn = document.getElementById('player-cc-btn');
    const ccMenu = document.getElementById('subtitle-menu');
    if (ccBtn && ccMenu && !ccBtn.contains(e.target) && !ccMenu.contains(e.target)) {
        ccMenu.classList.add('hidden');
    }
});

function selectMovieYearFilter(year) {
    // Hide dropdown
    document.getElementById('movie-year-dropdown-menu').classList.add('hidden');

    currentYear = year;
    
    // Update dropdown button style to active
    const btn = document.getElementById('movie-year-dropdown-btn');
    if (btn) {
        btn.classList.remove('bg-zinc-900', 'text-zinc-300');
        btn.classList.add('bg-pink-600', 'text-white');
        btn.innerHTML = `Tahun: ${year} <i data-lucide="chevron-down" class="w-3 h-3"></i>`;
        lucide.createIcons();
    }

    applyFilters();
}

function renderHeroSlider(movieList) {
    const sliderContainer = document.getElementById('movie-hero-carousel');
    if (!sliderContainer) return;
    
    // Pick top 6 movies to prevent slowing down app launch
    const topMovies = movieList.slice(0, 6);
    
    let html = '';
    topMovies.forEach((m, index) => {
        const lazyAttr = index === 0 ? '' : 'loading="lazy"';
        html += `
        <div class="w-full h-full flex-shrink-0 relative flex items-end pb-12 sm:pb-24 snap-center">
            <img src="${m.cover || 'https://images.unsplash.com/photo-1626814026160-2237a95fc5a0?q=80&w=2070'}" ${lazyAttr} class="absolute inset-0 w-full h-full object-cover opacity-60" alt="Cover">
            <div class="absolute inset-0 hero-gradient"></div>
            <div class="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent"></div>
            
            <div class="relative z-10 px-4 sm:px-8 max-w-2xl">
                <span class="px-2 py-0.5 bg-pink-600 text-[9px] sm:text-xs font-bold rounded shadow-lg uppercase tracking-wider mb-2 inline-block">${m.genre || 'MOVIE'}</span>
                <h1 class="text-xl sm:text-4xl font-black mb-1 sm:mb-2 leading-tight text-white drop-shadow-lg">${m.title}</h1>
                <div class="flex items-center gap-2 sm:gap-3 text-[10px] sm:text-xs font-semibold text-zinc-300 mb-2 sm:mb-3 drop-shadow-md">
                    <span class="text-yellow-400 flex items-center gap-1"><i data-lucide="star" class="w-3 h-3 fill-yellow-400"></i> 4.9</span>
                    <span>${m.totalEpisodes || 1} Episode</span>
                    <span class="border border-zinc-500 px-1 rounded text-[9px] sm:text-[10px]">18+</span>
                </div>
                <p class="text-zinc-300 text-[10px] sm:text-sm line-clamp-2 mb-3 sm:mb-4 max-w-lg drop-shadow-md">${m.synopsis || ''}</p>
                
                <div class="flex items-center gap-2">
                    <button onclick="openMovie('${m.id}')" class="bg-white hover:bg-zinc-200 text-black px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1 transition active:scale-95">
                        <i data-lucide="play" class="w-3 h-3 sm:w-4 sm:h-4 fill-black"></i> Putar Sekarang
                    </button>
                    <button onclick="openMovie('${m.id}', true)" class="bg-zinc-500/50 hover:bg-zinc-500/70 backdrop-blur text-white px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1 transition active:scale-95 border border-white/10">
                        <i data-lucide="info" class="w-3 h-3 sm:w-4 sm:h-4"></i> Selengkapnya
                    </button>
                </div>
            </div>
        </div>`;
    });
    
    // Duplicate first slide for infinite loop
    if (topMovies.length > 0) {
        html += html.split('<div class="w-full h-full flex-shrink-0')[1] ? '<div class="w-full h-full flex-shrink-0' + html.split('<div class="w-full h-full flex-shrink-0')[1] : '';
    }
    
    sliderContainer.innerHTML = html;
    lucide.createIcons();
    
    // Auto slide logic
    if (window.movieHeroInterval) clearInterval(window.movieHeroInterval);
    let currentIndex = 0;
    const totalSlides = topMovies.length;
    
    window.movieHeroInterval = setInterval(() => {
        if (!sliderContainer || sliderContainer.children.length === 0) return;
        currentIndex++;
        const scrollAmount = sliderContainer.children[0].offsetWidth;
        sliderContainer.scrollTo({ left: currentIndex * scrollAmount, behavior: 'smooth' });
        
        if (currentIndex >= totalSlides) {
            setTimeout(() => {
                sliderContainer.style.scrollSnapType = 'none';
                sliderContainer.scrollTo({ left: 0, behavior: 'auto' });
                void sliderContainer.offsetWidth; // reflow
                sliderContainer.style.scrollSnapType = 'x mandatory';
                currentIndex = 0;
            }, 400); // Wait for smooth scroll
        }
    }, 4000); // slide every 4 seconds
}

function formatGenres(str) {
    if (!str) return '<span class="text-[9px] text-zinc-400">MOVIE</span>';
    const arr = str.split(',').map(s => s.trim()).filter(s => s);
    return arr.map(g => `<span class="text-[9px] text-zinc-400 font-medium">${g}</span>`).join('<span class="text-[9px] text-zinc-700">,</span> ');
}

function renderGrid(movieList, page = 1) {
    currentPage = page;
    const grid = document.getElementById('movies-grid');
    const paginationContainer = document.getElementById('pagination-container');
    
    grid.innerHTML = '';
    paginationContainer.innerHTML = '';
    
    if (movieList.length === 0) {
        grid.innerHTML = '<div class="col-span-full text-center py-10 text-zinc-500">Belum ada film tersedia.</div>';
        return;
    }
    
    let itemsPerPage = 24;
    const w = window.innerWidth;
    if (w >= 1024) itemsPerPage = 25; // lg: 5 cols * 5 rows = 25
    else if (w >= 640) itemsPerPage = 24; // sm: 4 cols * 6 rows = 24
    else itemsPerPage = 24; // default: 3 cols * 8 rows = 24
    
    const hasAd = !!(adSettings && adSettings.movieNativeAdHtml);
    const numAdsTarget = hasAd ? 4 : 0;
    const dramasPerPage = hasAd ? Math.max(1, itemsPerPage - numAdsTarget) : itemsPerPage;
    
    const totalPages = Math.ceil(movieList.length / dramasPerPage);
    const startIndex = (currentPage - 1) * dramasPerPage;
    const endIndex = startIndex + dramasPerPage;
    const currentList = movieList.slice(startIndex, endIndex);
    
    let html = '';
    
    const actualNumAds = hasAd ? Math.ceil((currentList.length / dramasPerPage) * numAdsTarget) : 0;
    const totalSlots = currentList.length + actualNumAds;
    const adIndices = new Set();
    
    if (actualNumAds > 0) {
        const segmentSize = Math.floor(totalSlots / actualNumAds);
        for (let i = 0; i < actualNumAds; i++) {
            let min = i * segmentSize;
            let max = (i === actualNumAds - 1) ? totalSlots - 1 : (i + 1) * segmentSize - 2;
            
            // Prevent ad from showing in the first 4 slots (indices 0, 1, 2, 3)
            if (min < 4) min = 4;
            if (max < min) max = min;
            
            const rand = Math.floor(Math.random() * (max - min + 1)) + min;
            adIndices.add(rand);
        }
    }
    
    let dataIndex = 0;
    for (let i = 0; i < totalSlots; i++) {
        if (adIndices.has(i)) {
            html += `
            <div class="card-hover group cursor-default flex flex-col bg-zinc-900 rounded-xl overflow-hidden shadow-lg border border-zinc-800/50 hover:border-zinc-700 transition-colors">
                <div class="aspect-[2/3] w-full relative flex flex-col justify-center items-center native-ad-container bg-zinc-950">
                    <span class="absolute top-1 right-1 px-1 py-0.5 rounded bg-black/60 backdrop-blur text-[7px] text-zinc-400 font-bold uppercase z-10">Ad</span>
                    <div class="ad-content-wrapper absolute top-0 left-0 overflow-hidden w-[300px] h-[450px] origin-top-left pointer-events-auto flex items-center justify-center">
                        <iframe class="w-[300px] h-[450px] border-0" scrolling="no" src="/ad-slot.html?slot=movieNativeAdHtml"></iframe>
                    </div>
                </div>
                <div class="p-2.5 flex-1 flex flex-col justify-between">
                    <h3 class="text-zinc-500 text-xs font-bold leading-snug">Sponsored</h3>
                </div>
            </div>`;
        } else {
            const m = currentList[dataIndex++];
            if (!m) break;
            
            let optimizedCover = m.cover || '';
            if (optimizedCover.startsWith('http')) {
                optimizedCover = `/_next/image?url=${encodeURIComponent(optimizedCover)}&w=384&q=75`;
            }
            
            html += `
            <div onclick="openMovie('${m.id}', true)" class="card-hover group cursor-pointer flex flex-col bg-zinc-900 rounded-xl overflow-hidden shadow-lg border border-zinc-800/50 hover:border-zinc-700 transition-colors">
                <div class="aspect-[2/3] w-full overflow-hidden relative">
                    <img src="${optimizedCover}" class="w-full h-full object-cover group-hover:scale-105 transition duration-500" loading="lazy">
                    
                    <div class="absolute top-0 left-0 bg-black/80 px-2 py-1 rounded-br-lg flex items-center gap-1 z-10 backdrop-blur-sm border-r border-b border-white/10">
                        <i data-lucide="star" class="w-3 h-3 fill-yellow-400 text-yellow-400"></i>
                        <span class="text-white text-[10px] font-bold">${m.rating || '0.0'}</span>
                    </div>
                    
                    <div class="absolute top-0 right-0 ${m.quality === 'CAM' ? 'bg-red-600' : 'bg-pink-600'} px-1.5 py-0.5 rounded-bl-lg z-10 shadow-lg">
                        <span class="text-white text-[8px] font-bold tracking-wider">${m.quality || 'HD'}</span>
                    </div>

                    <div class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent opacity-80 group-hover:opacity-100 transition duration-300"></div>
                    
                    <div class="absolute bottom-0 inset-x-0 p-2.5 flex justify-between items-end z-10">
                        <span class="text-zinc-300 text-[10px] font-semibold drop-shadow">${m.releaseYear || ''}</span>
                        <span class="text-zinc-300 text-[10px] font-semibold drop-shadow flex items-center gap-1">
                            <i data-lucide="clock" class="w-3 h-3"></i> ${m.durationStr || ''}
                        </span>
                    </div>
                </div>
                
                <div class="p-2.5 flex-1 flex flex-col gap-1.5 justify-between">
                    <h3 class="text-zinc-100 text-xs sm:text-sm font-bold line-clamp-2 group-hover:text-pink-500 transition leading-snug">${m.title}</h3>
                    <div class="text-[9px] text-zinc-400 font-medium bg-zinc-800/80 px-1.5 py-0.5 rounded w-max mt-auto truncate max-w-full">
                        ${formatGenres(m.genre)}
                    </div>
                </div>
            </div>`;
        }
    }
    
    grid.innerHTML = html;
    
    if (hasAd) {
        const adContainers = grid.querySelectorAll('.native-ad-container');
        adContainers.forEach(container => {
            const wrapper = container.querySelector('.ad-content-wrapper');
            if (wrapper) {
                const containerWidth = container.offsetWidth || 110;
                const scale = containerWidth / 300;
                wrapper.style.transform = `scale(${scale})`;
            }
        });
    }
    
    // Render Pagination
    if (totalPages > 1) {
        let pageHtml = '';
        
        // Prev button
        if (currentPage > 1) {
            pageHtml += `<button onclick="renderGrid(filteredMoviesList, ${currentPage - 1})" class="w-8 h-8 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 hover:bg-pink-600 hover:text-white transition flex items-center justify-center font-bold text-sm">«</button>`;
        }
        
        // Page numbers
        for (let p = 1; p <= totalPages; p++) {
            if (p === 1 || p === totalPages || (p >= currentPage - 1 && p <= currentPage + 1)) {
                if (p === currentPage) {
                    pageHtml += `<button class="w-8 h-8 rounded bg-pink-600 text-white flex items-center justify-center font-bold text-sm shadow-[0_0_10px_rgba(219,39,119,0.5)]">${p}</button>`;
                } else {
                    pageHtml += `<button onclick="renderGrid(filteredMoviesList, ${p})" class="w-8 h-8 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 hover:bg-zinc-800 transition flex items-center justify-center font-bold text-sm">${p}</button>`;
                }
            } else if (p === currentPage - 2 || p === currentPage + 2) {
                pageHtml += `<span class="text-zinc-600 px-1">...</span>`;
            }
        }
        
        // Next button
        if (currentPage < totalPages) {
            pageHtml += `<button onclick="renderGrid(filteredMoviesList, ${currentPage + 1})" class="w-8 h-8 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 hover:bg-pink-600 hover:text-white transition flex items-center justify-center font-bold text-sm">»</button>`;
        }
        
        paginationContainer.innerHTML = pageHtml;
    }
    
    lucide.createIcons();

    if (page > 1) {
        const gridEl = document.getElementById('movie-year-dropdown-container') || document.getElementById('type-filters');
        if (gridEl && gridEl.getBoundingClientRect().top < 0) {
            window.scrollTo({ top: gridEl.offsetTop - 20, behavior: 'smooth' });
        }
    }
}
async function openMovie(id) {
    try {
        // Instant UI feedback
        const cached = movies.find(x => x.id === id);
        if (cached) {
            currentMovie = cached;
            currentEpisodes = []; // Will be populated by fetch
            showWatchSection();
        }

        // Fetch full data for episodes
        const res = await fetch(`/api/movies?id=${id}`);
        const json = await res.json();
        if (json.data) {
            currentMovie = json.data;
            currentEpisodes = json.data.episodes || [];
            
            // Re-render episodes
            renderEpisodesUI();
        }
    } catch (e) {
        console.error(e);
    }
}

function showWatchSection() {
    // Stop previous video if playing
    if (typeof video !== 'undefined' && video) {
        video.pause();
        if (window.hlsInstance) {
            window.hlsInstance.destroy();
            window.hlsInstance = null;
        }
        video.src = '';
    }

    const url = new URL(window.location.href);
    url.searchParams.set('id', currentMovie.id);
    history.pushState({ modal: 'watch', id: currentMovie.id }, '', url.toString());
    const m = currentMovie;
    
    // Hide Home & Navbar, Show Watch
    document.getElementById('home-section').classList.add('hidden');
    document.getElementById('navbar').classList.add('hidden');
    document.getElementById('navbar').classList.remove('flex');
    
    document.getElementById('watch-section').classList.remove('hidden');
    document.getElementById('watch-section').classList.add('flex');
    window.scrollTo(0, 0); // Scroll to top
    
    // Populate Details
    document.getElementById('watch-title').innerText = m.title;
    document.getElementById('watch-year').innerText = m.releaseYear || '';
    document.getElementById('watch-quality').innerText = m.quality || 'HD';
    document.getElementById('watch-rating').innerHTML = `<i data-lucide="star" class="w-3 h-3 fill-yellow-400"></i> ${m.rating || '0.0'}`;
    document.getElementById('watch-duration').innerHTML = `<i data-lucide="clock" class="w-3 h-3"></i> ${m.durationStr || '00:00'}`;
    document.getElementById('watch-views').innerHTML = `<i data-lucide="eye" class="w-3 h-3"></i> ${m.views || 0} x Ditonton`;
    document.getElementById('watch-synopsis').innerText = m.synopsis || m.description || 'Tidak ada sinopsis.';
    
    // Set OpenGraph tags for Share Thumbnail
    let ogTitle = document.querySelector('meta[property="og:title"]');
    if (!ogTitle) { ogTitle = document.createElement('meta'); ogTitle.setAttribute('property', 'og:title'); document.head.appendChild(ogTitle); }
    ogTitle.setAttribute('content', m.title + ' - MDTV Movies');
    
    let ogImage = document.querySelector('meta[property="og:image"]');
    if (!ogImage) { ogImage = document.createElement('meta'); ogImage.setAttribute('property', 'og:image'); document.head.appendChild(ogImage); }
    ogImage.setAttribute('content', m.cover || '');
    
    // Save to LocalStorage for Mini-Player
    localStorage.setItem('mdtv_last_movie_id', m.id);
    localStorage.setItem('mdtv_last_movie_title', m.title);
    localStorage.setItem('mdtv_last_movie_thumb', m.cover || '');
    if (!localStorage.getItem('mdtv_last_movie_time')) {
        localStorage.setItem('mdtv_last_movie_time', 0);
    }
        
    // Genres
    const genreArr = (m.genre || '').split(',').map(s => s.trim()).filter(s => s);
    document.getElementById('watch-genres').innerHTML = genreArr.length > 0 
        ? genreArr.map(g => `<span onclick="filterMovieByGenre('${g}')" class="cursor-pointer hover:bg-pink-600 hover:text-white bg-zinc-800 text-zinc-300 px-3 py-1 rounded-full text-xs font-semibold border border-zinc-700 transition">${g}</span>`).join('')
        : `<span class="bg-zinc-800 text-zinc-300 px-3 py-1 rounded-full text-xs font-semibold border border-zinc-700">MOVIE</span>`;
        
    // Thumbnail setup
    document.getElementById('player-thumbnail-img').src = m.cover || '';
    document.getElementById('player-thumbnail-bg').style.backgroundImage = `url('${m.cover || ''}')`;
    document.getElementById('player-thumbnail-container').classList.remove('hidden');
    
    // Episode List
    // Episode List
    renderEpisodesUI();
    
    // Sidebar: Related Movies (exclude current)
    const relatedContainer = document.getElementById('watch-related-movies');
    const currentGenres = (m.genre || '').toLowerCase().split(',').map(g => g.trim()).filter(g => g);
    
    let related = movies.filter(x => {
        if (x.id === m.id) return false;
        const xGenres = (x.genre || '').toLowerCase().split(',').map(g => g.trim());
        return currentGenres.some(g => xGenres.includes(g));
    });
    
    related = related.sort(() => 0.5 - Math.random());
    
    // If not enough related, fill with random others
    if (related.length < 10) {
        let others = movies.filter(x => x.id !== m.id && !related.includes(x)).sort(() => 0.5 - Math.random());
        related = related.concat(others);
    }
    related = related.slice(0, 10);
    
    let html = '';
    related.forEach((r, idx) => {
        if (adSettings.movieNativeAdHtml && (idx === 2 || idx === 6)) {
            html += `
            <div class="w-full bg-zinc-900 rounded-lg overflow-hidden border border-zinc-800 flex items-center justify-center relative shadow-lg min-h-[100px] mb-2 p-0">
                <div class="absolute top-1 left-1 bg-black/60 px-1 rounded text-[8px] text-zinc-400 z-10">Iklan</div>
                <iframe class="w-[300px] h-[250px] border-0" scrolling="no" src="/ad-slot.html?slot=movieNativeAdHtml"></iframe>
            </div>`;
        }
        
        html += `
        <div onclick="openMovie('${r.id}')" class="flex gap-3 cursor-pointer group p-2 hover:bg-zinc-800 rounded-lg transition mb-1 border border-transparent hover:border-zinc-700">
            <div class="w-16 h-24 bg-zinc-900 rounded overflow-hidden flex-shrink-0 relative shadow-md">
                <img src="${r.cover || ''}" class="w-full h-full object-cover group-hover:scale-110 transition duration-300">
            </div>
            <div class="flex-1 py-1">
                <h4 class="text-white text-xs font-bold line-clamp-2 group-hover:text-pink-500 transition mb-1 leading-tight">${r.title}</h4>
                <p class="text-[10px] text-zinc-400 mb-1">${r.releaseYear || ''}</p>
                <div class="flex flex-wrap gap-1 mt-1">
                    ${formatGenres(r.genre)}
                </div>
            </div>
        </div>`;
    });
    
    relatedContainer.innerHTML = html;

    
    lucide.createIcons();
}

// --- SEARCH LOGIC ---
function openSearchModal() {
    document.getElementById('movie-search-modal').classList.remove('hidden');
    document.getElementById('movie-search-modal').classList.add('flex');
    document.getElementById('search-input').focus();
}

function closeSearchModal() {
    document.getElementById('movie-search-modal').classList.add('hidden');
    document.getElementById('movie-search-modal').classList.remove('flex');
}

document.getElementById('search-input')?.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    const resultsGrid = document.getElementById('search-results-grid');
    if (!q) {
        resultsGrid.innerHTML = '<div class="col-span-full text-center py-10 text-zinc-500 text-sm">Ketik judul untuk mencari film</div>';
        return;
    }
    const results = movies.filter(m => m.title.toLowerCase().includes(q) || (m.genre && m.genre.toLowerCase().includes(q)));
    if (results.length === 0) {
        resultsGrid.innerHTML = '<div class="col-span-full text-center py-10 text-zinc-500 text-sm">Tidak ada film yang cocok</div>';
        return;
    }
    
    resultsGrid.innerHTML = results.map(m => {
        let optimizedCover = m.cover || '';
        if (optimizedCover.startsWith('http')) {
            optimizedCover = `/_next/image?url=${encodeURIComponent(optimizedCover)}&w=256&q=75`;
        }
        return `
        <div onclick="closeSearchModal(); openMovie('${m.id}', true)" class="card-hover aspect-video bg-zinc-900 rounded-lg overflow-hidden relative shadow-lg group cursor-pointer">
            <img src="${optimizedCover}" class="w-full h-full object-cover">
            <div class="absolute inset-0 bg-gradient-to-t from-black/90 to-transparent opacity-100 transition duration-300"></div>
            <div class="absolute bottom-2 left-2 right-2 opacity-100 transition duration-300">
                <p class="text-[10px] font-bold text-white truncate drop-shadow">${m.title}</p>
            </div>
        </div>`;
    }).join('');
});


// --- VIDEO PLAYER & VAST ADS ---
let parsedCues = [];
let subtitleActiveIndex = -1;

function toggleSubtitleMenu() {
    const menu = document.getElementById('subtitle-menu');
    if (menu) {
        if (menu.classList.contains('hidden')) menu.classList.remove('hidden');
        else menu.classList.add('hidden');
    }
}

async function loadAndParseVTT(url) {
    try {
        const response = await fetch(url, { cache: 'no-store' });
        const text = await response.text();
        const lines = text.split(/\r?\n/);
        const cues = [];
        let currentCue = null;
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            if (line.includes('-->')) {
                const times = line.split('-->');
                currentCue = {
                    start: parseTime(times[0].trim()),
                    end: parseTime(times[1].trim()),
                    text: ''
                };
                cues.push(currentCue);
            } else if (currentCue && line !== '') {
                if (currentCue.text !== '') currentCue.text += '\n';
                currentCue.text += line;
            } else if (line === '') {
                currentCue = null;
            }
        }
        return cues;
    } catch (e) {
        console.error("Failed to parse VTT", e);
        return [];
    }
}

function parseTime(timeStr) {
    const parts = timeStr.replace(',', '.').split(':');
    let seconds = 0;
    if (parts.length === 3) {
        seconds += parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2]);
    } else if (parts.length === 2) {
        seconds += parseFloat(parts[0]) * 60 + parseFloat(parts[1]);
    }
    return seconds;
}

function renderCustomSubtitle(currentTime) {
    const layer = document.getElementById('custom-subtitle-layer');
    const textEl = document.getElementById('custom-subtitle-text');
    if (!layer || !textEl) return;
    if (subtitleActiveIndex === -1 || parsedCues.length === 0) {
        layer.classList.add('hidden');
        return;
    }
    const activeCue = parsedCues.find(c => currentTime >= c.start && currentTime <= c.end);
    if (activeCue) {
        textEl.innerText = activeCue.text;
        layer.classList.remove('hidden');
    } else {
        layer.classList.add('hidden');
    }
}

async function selectSubtitle(index, url) {
    const video = document.getElementById('main-video');
    if (video && video.textTracks) {
        for (let i = 0; i < video.textTracks.length; i++) {
            video.textTracks[i].mode = 'hidden';
        }
    }

    subtitleActiveIndex = index;
    parsedCues = [];
    const layer = document.getElementById('custom-subtitle-layer');
    if (layer) layer.classList.add('hidden');

    if (index >= 0 && url) {
        let finalUrl = url.replace('mdtv.b-cdn.net', 'mdtv-volume.b-cdn.net');
        finalUrl = finalUrl.replace('pub-46606ff1b4714734918b952c5da5304f.r2.dev', 'cdn.dramalokal.my.id').replace('cdn.microdramatv.cloud', 'cdn.dramalokal.my.id');
        // Add cache busting to prevent CORS race condition with the video <track> element's request
        finalUrl += (finalUrl.includes('?') ? '&' : '?') + 't=' + Date.now();
        parsedCues = await loadAndParseVTT(finalUrl);
    }

    document.querySelectorAll('.sub-option').forEach(el => {
        el.classList.remove('bg-pink-500/20', 'text-pink-400', 'border-pink-500/30');
        el.classList.add('bg-zinc-800', 'text-zinc-300', 'border-zinc-700');
    });
    const selectedBtn = document.getElementById('sub-opt-' + index);
    if (selectedBtn) {
        selectedBtn.classList.remove('bg-zinc-800', 'text-zinc-300', 'border-zinc-700');
        selectedBtn.classList.add('bg-pink-500/20', 'text-pink-400', 'border-pink-500/30');
    }
    
    const menu = document.getElementById('subtitle-menu');
    if (menu && !menu.classList.contains('hidden')) {
        toggleSubtitleMenu();
    }
}

function playEpisode(index) {
    if (window.isFetchingEpisodes) {
        const btn = document.querySelector('#player-thumbnail-container button');
        if (btn) btn.innerHTML = '<i data-lucide="loader-2" class="w-12 h-12 text-white animate-spin"></i>';
        lucide.createIcons();
        setTimeout(() => playEpisode(index), 500);
        return;
    }

    if(!currentEpisodes || !currentEpisodes[index]) {
        alert('Maaf, video untuk film ini belum diupload. Silakan tambahkan video di dashboard admin.');
        return;
    }
    activeEpIndex = index;
    const ep = currentEpisodes[index];
    const video = document.getElementById('main-video');
    const adVideo = document.getElementById('ad-video');
    
    // Update player title overlay
    const titleOverlay = document.getElementById('player-episode-title');
    if (titleOverlay) {
        if (currentMovie.type === 'MOVIE') {
            titleOverlay.style.display = 'none';
        } else {
            titleOverlay.style.display = 'block';
            let displayTitle = ep.title || `Episode ${ep.epNumber}`;
            titleOverlay.textContent = displayTitle;
        }
    }
    
    // Highlight active episode in the list
    document.querySelectorAll('[id^="ep-item-"]').forEach((el) => {
        const titleText = el.querySelector('.ep-title');
        if (el.id === `ep-item-${index}`) {
            el.classList.add('border-pink-600', 'bg-pink-900/20');
            el.classList.remove('border-zinc-800', 'bg-zinc-900/50', 'hover:bg-zinc-800');
            if(titleText) { 
                titleText.classList.add('text-pink-500'); 
                titleText.classList.remove('text-zinc-400', 'text-zinc-300', 'text-white', 'group-hover:text-white'); 
            }
        } else {
            el.classList.remove('border-pink-600', 'bg-pink-900/20');
            el.classList.add('border-zinc-800', 'bg-zinc-900/50', 'hover:bg-zinc-800');
            if(titleText) { 
                titleText.classList.remove('text-pink-500'); 
                // Restore generic inactive color depending on parent type, we can just default to text-zinc-400/300
                titleText.classList.add(currentMovie.type === 'MOVIE' ? 'text-zinc-300' : 'text-zinc-400', 'group-hover:text-white'); 
            }
        }
    });
    
    // Track View for Movie
    let guestId = localStorage.getItem('mdtv_guest_id');
    if (!guestId) { guestId = 'guest_' + Date.now(); localStorage.setItem('mdtv_guest_id', guestId); }
    fetch('/api/interactions/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            userId: guestId,
            dramaId: currentMovie.id,
            episodeId: ep.id,
            interactionType: 'VIEW_EPISODE',
            type: 'MOVIE'
        })
    }).catch(e => console.error('Error tracking movie view:', e));
    
    // MAKE SURE VIDEO IS VISIBLE FIRST (WEBVIEW BLOCKS PLAY() ON DISPLAY:NONE)
    document.getElementById('home-section').classList.add('hidden');
    document.getElementById('watch-section').classList.remove('hidden');
    document.getElementById('watch-section').classList.add('flex');
    document.getElementById('player-thumbnail-container').classList.add('hidden');
    document.getElementById('video-controls').classList.remove('hidden');
    
    // Show loading initially
    const loader = document.getElementById('video-loading-indicator');
    if(loader) { loader.classList.remove('hidden'); lucide.createIcons(); }
    
    showControls();
    
    // Force DOM layout reflow synchronously so WebView knows the video is visible!
    void video.offsetHeight;
    
    let url = ep.videoUrl;
    if (url) {
        url = url.replace('mdtv.b-cdn.net', 'mdtv-volume.b-cdn.net');
        // Auto-translate R2 dev link to Custom Domain to bypass Internet Positif
        url = url.replace('pub-46606ff1b4714734918b952c5da5304f.r2.dev', 'cdn.dramalokal.my.id').replace('cdn.microdramatv.cloud', 'cdn.dramalokal.my.id');
    }

    // 1. CLEAR AND INJECT SUBTITLES BEFORE ASSIGNING SRC OR HLS!
    const oldTracks = video.querySelectorAll('track');
    oldTracks.forEach(t => t.remove());
    
    // RESET CUSTOM SUBTITLES TO PREVENT BLEEDING INTO NEXT MOVIE/EPISODE
    parsedCues = [];
    subtitleActiveIndex = -1;
    const customLayer = document.getElementById('custom-subtitle-layer');
    if (customLayer) customLayer.classList.add('hidden');
    
    const ccBtn = document.getElementById('player-cc-btn');
    const subList = document.getElementById('subtitle-list');
    if (ccBtn) ccBtn.classList.add('hidden');
    if (subList) subList.innerHTML = '';
    
    if (ep.subtitles && ep.subtitles !== '[]') {
        try {
            const subs = JSON.parse(ep.subtitles);
            if (subs.length > 0) {
                if (ccBtn) ccBtn.classList.remove('hidden');
                
                // Add Off Option
                let optionsHtml = `<button id="sub-opt--1" onclick="selectSubtitle(-1)" class="sub-option bg-zinc-800 text-zinc-300 border border-zinc-700 hover:bg-zinc-700 w-full text-left px-3 py-1.5 rounded text-[11px] font-medium transition-colors">Off</button>`;
                
                subs.forEach((sub, idx) => {
                    const track = document.createElement('track');
                    track.kind = 'captions';
                    track.label = sub.label;
                    track.srclang = sub.lang;
                    track.src = sub.url;
                    video.appendChild(track);
                    
                    const isDefault = (idx === 0);
                    const activeClass = isDefault ? 'bg-pink-500/20 text-pink-400 border-pink-500/30' : 'bg-zinc-800 text-zinc-300 border-zinc-700';
                    optionsHtml += `<button id="sub-opt-${idx}" onclick="selectSubtitle(${idx}, '${sub.url}')" class="sub-option ${activeClass} border hover:bg-zinc-700 w-full text-left px-3 py-1.5 rounded text-[11px] font-medium transition-colors">${sub.label}</button>`;
                });
                
                if (subList) subList.innerHTML = optionsHtml;
                
                // Default load the first subtitle for custom rendering
                selectSubtitle(0, subs[0].url);
            }
        } catch (e) { console.error("Error parsing subtitles", e); }
    }
    
    // 2. INITIALIZE HLS OR NATIVE SRC
    // Ensure URL has no unencoded spaces which crash Android MediaPlayer
    const safeUrl = url ? encodeURI(url) : '';
    
    // Add error listener but log it to console instead of annoying alert
    video.onerror = function() {
        if(video.error) {
            console.error("Video Error Code: " + video.error.code + " - " + video.error.message + " URL: " + safeUrl);
        }
    };
    
    // Unlock Ad Video AND Main Video elements for future programmatic plays (bypasses Android WebView gesture limits)
    try {
        adVideo.src = safeUrl; // Provide a valid temporary source to ensure play() doesn't throw NotSupportedError
        adVideo.muted = true;
        const dummyPlay = adVideo.play();
        if (dummyPlay !== undefined) {
            dummyPlay.then(() => { adVideo.pause(); adVideo.src = ''; }).catch(() => { adVideo.src = ''; });
        }
        
        video.src = safeUrl; 
        video.muted = true;
        const dummyPlay2 = video.play();
        if (dummyPlay2 !== undefined) {
            dummyPlay2.then(() => { video.pause(); video.muted = false; }).catch(() => { video.muted = false; });
        }
    } catch(e) {}
    
    // Handle resuming from Mini-Player
    video.addEventListener('loadedmetadata', function onMeta() {
        if (window._resumeMovieTime && window._resumeMovieTime > 0) {
            video.currentTime = window._resumeMovieTime;
            window._resumeMovieTime = 0; // reset
        }
        video.removeEventListener('loadedmetadata', onMeta); // run once
    });
    if (url && url.toLowerCase().includes('.m3u8')) {
        if (typeof Hls !== 'undefined' && Hls.isSupported()) {
            if (window.hlsInstance) window.hlsInstance.destroy();
            window.hlsInstance = new Hls();
            window.hlsInstance.loadSource(safeUrl);
            window.hlsInstance.attachMedia(video);
            
            window.hlsInstance.on(Hls.Events.ERROR, function (event, data) {
                if (data.fatal) {
                    console.warn("HLS fatal error:", data);
                    window.hlsInstance.destroy();
                    // Fallback to native on fatal error (like CORS blocked)
                    video.src = safeUrl;
                    if (isPlaying) video.play().catch(e=>console.log(e));
                }
            });
        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = safeUrl;
        } else {
            video.src = safeUrl;
        }
    } else {
        if (window.hlsInstance) {
            window.hlsInstance.destroy();
            window.hlsInstance = null;
        }
        video.src = safeUrl;
    }
    
    // Smooth scroll to video container
    document.getElementById('video-container').scrollIntoView({ behavior: 'smooth', block: 'center' });
    
    
    // Inject Banners above player
    const bannerContainer = document.getElementById('player-banners-top');
    if (bannerContainer) {
        let hasBanners = false;
        let bannerHtml = '';
        for(let i=1; i<=6; i++) {
            const slotName = `movieBanner${i}`;
            const adHtml = adSettings[slotName];
            if (adHtml) {
                bannerHtml += `
                <div class="w-full flex items-center justify-center bg-zinc-900/30 rounded-xl overflow-hidden h-[60px]">
                    <iframe class="w-[320px] h-[50px] border-0" scrolling="no" src="/ad-slot.html?slot=${slotName}"></iframe>
                </div>`;
                hasBanners = true;
            }
        }
        if (hasBanners) {
            bannerContainer.innerHTML = bannerHtml;
            bannerContainer.classList.remove('hidden');
        } else {
            bannerContainer.classList.add('hidden');
        }
    }

    // Reset ad timer to current restored time to prevent instant ad popup on resume
    lastAdTime = parseFloat(localStorage.getItem('mdtv_last_movie_time')) || 0;
    
    const isVipUser = localStorage.getItem('mdtv_is_vip') === 'true';
    const hasAnyVast = !isVipUser && (adSettings.movieVastUrl || adSettings.movieVastUrl2 || adSettings.movieVastUrl3);
    const isApp = !isVipUser && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob;
    
    if (isApp) {
        isPlaying = true;
        updatePlayPauseUI();
        // Do not pause the main video yet. Let it play to lock the user gesture.
        video.play().catch(e => console.log("Main video play failed:", e));
        showAdMobInterstitialAd(() => {
            document.addEventListener('click', function resumePlay() {
                document.removeEventListener('click', resumePlay);
                setTimeout(() => {
                    const playPromise = video.play();
                    if (playPromise !== undefined) {
                        playPromise.catch(e => {
                            console.warn("Auto-resume failed:", e);
                            isPlaying = false;
                            updatePlayPauseUI();
                        });
                    }
                    isPlaying = true;
                    updatePlayPauseUI();
                }, 500);
            });
        });
    } else if (hasAnyVast) {
        // Do not play main video yet. playVastAd will handle playing the main video if no ad is found,
        // or after the ad finishes. Since video was blessed in openMovie, async play is allowed.
        playVastAd(null, true);
    } else {
        // No ad, play main video immediately using the current gesture token
        video.play().catch(e => console.log("Main video play failed:", e));
        isPlaying = true;
        updatePlayPauseUI();
    }
}

function closeWatchSection() {
    video.pause();
    if (window.hlsInstance) {
        window.hlsInstance.destroy();
        window.hlsInstance = null;
    }
    video.src = '';
    
    const url = new URL(window.location.href);
    url.searchParams.delete('id');
    history.pushState({ modal: 'home' }, '', url.pathname + url.search);
    
    // Hide Watch, Show Home & Navbar
    document.getElementById('watch-section').classList.add('hidden');
    document.getElementById('watch-section').classList.remove('flex');
    document.getElementById('home-section').classList.remove('hidden');
    document.getElementById('navbar').classList.remove('hidden');
    document.getElementById('navbar').classList.add('flex');
    
    checkAndShowMiniPlayerPopup();
    
    // Hide controls again
    document.getElementById('video-controls').classList.add('opacity-0');
    
    isPlaying = false;
    adVideo.pause();
    adContainer.style.display = 'none';
    document.getElementById('player-thumbnail-container').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function closePlayer(fromPopState = false) {
    if (document.fullscreenElement) {
        document.exitFullscreen().catch(e => console.log(e));
        if (screen.orientation && screen.orientation.unlock) {
            screen.orientation.unlock();
        }
    }
    closeWatchSection();
    if (fromPopState !== true) {
        history.back();
    }
}

// Controls Logic
let controlsTimeout;
const videoControls = document.getElementById('video-controls');

function showControls() {
    videoControls.classList.remove('opacity-0');
    videoControls.classList.add('opacity-100');
    
    clearTimeout(controlsTimeout);
    if (!video.paused) {
        controlsTimeout = setTimeout(() => {
            videoControls.classList.remove('opacity-100');
            videoControls.classList.add('opacity-0');
        }, 7000);
    }
}

video.addEventListener('play', showControls);
video.addEventListener('pause', () => {
    showControls();
    clearTimeout(controlsTimeout); // Stay visible when paused
});

// Loading indicator events
video.addEventListener('loadstart', () => {
    // When video source starts loading, show spinner if we intend to play
    if (isPlaying && !isAdPlaying) {
        const loader = document.getElementById('video-loading-indicator');
        if(loader) { loader.classList.remove('hidden'); lucide.createIcons(); }
    }
});
video.addEventListener('play', () => {
    if (video.readyState < 3 && !isAdPlaying) {
        const loader = document.getElementById('video-loading-indicator');
        if(loader) { loader.classList.remove('hidden'); lucide.createIcons(); }
    }
});
video.addEventListener('waiting', () => {
    if (!isAdPlaying) {
        const loader = document.getElementById('video-loading-indicator');
        if(loader) { loader.classList.remove('hidden'); lucide.createIcons(); }
    }
});
video.addEventListener('playing', () => {
    const loader = document.getElementById('video-loading-indicator');
    if(loader) loader.classList.add('hidden');
});
video.addEventListener('canplay', () => {
    const loader = document.getElementById('video-loading-indicator');
    if(loader) loader.classList.add('hidden');
});

// Also show controls on touch or mouse move
document.getElementById('video-container').addEventListener('mousemove', showControls);
document.getElementById('video-container').addEventListener('touchstart', showControls, {passive: true});

document.getElementById('btn-play-pause').onclick = togglePlay;
document.getElementById('center-play-btn').onclick = togglePlay;
document.getElementById('video-controls').onclick = (e) => {
    // If they clicked a button (like fullscreen or skip), let that button handle it
    if (e.target.closest('button') || e.target.closest('.flex-1')) return; 
    
    // On mobile, if controls are hidden, first tap should only show controls, not pause
    if (videoControls.classList.contains('opacity-0')) {
        showControls();
    } else {
        togglePlay();
        showControls();
    }
};

function togglePlay(e) {
    if (e) {
        e.stopPropagation();
        e.preventDefault();
    }
    if (adContainer && !adContainer.classList.contains('hidden')) return; // Don't allow main control during ad
    if (video.paused) { video.play(); isPlaying = true; }
    else { video.pause(); isPlaying = false; }
    updatePlayPauseUI();
    
    // Animate center button
    const cbtn = document.getElementById('center-play-btn');
    cbtn.classList.remove('scale-90', 'opacity-0');
    cbtn.classList.add('scale-100', 'opacity-100');
    setTimeout(() => {
        cbtn.classList.remove('scale-100', 'opacity-100');
        cbtn.classList.add('scale-90', 'opacity-0');
    }, 500);
}

function updatePlayPauseUI() {
    const bottomBtn = document.getElementById('btn-play-pause');
    const centerBtn = document.getElementById('center-play-btn');
    if (isPlaying) {
        if(bottomBtn) bottomBtn.innerHTML = '<i data-lucide="pause" class="w-6 h-6 fill-white"></i>';
        if(centerBtn) centerBtn.innerHTML = '<i data-lucide="pause" class="w-8 h-8 fill-white ml-1"></i>';
    } else {
        if(bottomBtn) bottomBtn.innerHTML = '<i data-lucide="play" class="w-6 h-6 fill-white"></i>';
        if(centerBtn) centerBtn.innerHTML = '<i data-lucide="play" class="w-8 h-8 fill-white ml-1"></i>';
    }
    lucide.createIcons();
}

document.getElementById('btn-rewind').onclick = () => { video.currentTime = Math.max(0, video.currentTime - 10); };
document.getElementById('btn-forward').onclick = () => { video.currentTime = Math.min(video.duration, video.currentTime + 10); };
document.getElementById('btn-fullscreen').onclick = (e) => {
    e.stopPropagation();
    const container = document.getElementById('video-container');
    const isForceLandscape = container.classList.contains('force-landscape');
    const isPortrait = window.innerHeight > window.innerWidth;
    
    if (!document.fullscreenElement && !isForceLandscape) { 
        if (isPortrait) {
            // Mobile portrait: Force Landscape using inline styles to perfectly wrap the video
            const vid = document.getElementById('main-video');
            let maxW = window.innerHeight; // Visual width when rotated
            let maxH = window.innerWidth;  // Visual height when rotated
            let finalW = maxW;
            let finalH = maxH;
            
            if (vid && vid.videoWidth && vid.videoHeight) {
                const videoAspect = vid.videoWidth / vid.videoHeight;
                const screenAspect = maxW / maxH;
                if (videoAspect > screenAspect) {
                    finalW = maxW;
                    finalH = maxW / videoAspect;
                } else {
                    finalH = maxH;
                    finalW = maxH * videoAspect;
                }
            }
            
            container.style.setProperty('position', 'fixed', 'important');
            container.style.setProperty('top', '50%', 'important');
            container.style.setProperty('left', '50%', 'important');
            container.style.setProperty('width', `${finalW}px`, 'important');
            container.style.setProperty('height', `${finalH}px`, 'important');
            container.style.setProperty('transform', 'translate(-50%, -50%) rotate(90deg)', 'important');
            container.style.setProperty('transform-origin', 'center center', 'important');
            container.style.setProperty('z-index', '99999', 'important');
            container.style.setProperty('background-color', 'black', 'important');
            container.style.setProperty('border-radius', '0', 'important');
            container.style.setProperty('max-width', 'none', 'important');
            container.style.setProperty('margin', '0', 'important');
            
            container.classList.add('force-landscape');
            document.body.style.overflow = 'hidden';
            
            if (!document.getElementById('mobile-landscape-backdrop')) {
                const backdrop = document.createElement('div');
                backdrop.id = 'mobile-landscape-backdrop';
                backdrop.style.position = 'fixed';
                backdrop.style.inset = '0';
                backdrop.style.backgroundColor = 'black';
                backdrop.style.zIndex = '99998';
                document.body.appendChild(backdrop);
            }
            
            if (screen.orientation && screen.orientation.lock) {
                screen.orientation.lock('landscape').catch(()=>{});
            }
        } else {
            // Laptop/Desktop
            if (container.requestFullscreen) {
                container.requestFullscreen().catch(err => console.log('Fullscreen failed:', err));
            } else if (container.webkitRequestFullscreen) {
                container.webkitRequestFullscreen();
            }
        }
    } else { 
        container.classList.remove('force-landscape');
        document.body.style.overflow = '';
        const backdrop = document.getElementById('mobile-landscape-backdrop');
        if (backdrop) backdrop.remove();
        
        container.style.removeProperty('position');
        container.style.removeProperty('top');
        container.style.removeProperty('left');
        container.style.removeProperty('width');
        container.style.removeProperty('height');
        container.style.removeProperty('transform');
        container.style.removeProperty('transform-origin');
        container.style.removeProperty('z-index');
        container.style.removeProperty('background-color');
        container.style.removeProperty('border-radius');
        container.style.removeProperty('max-width');
        container.style.removeProperty('margin');
        
        if (document.exitFullscreen) {
            document.exitFullscreen().catch(()=>{});
        } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
        }
        if (screen.orientation && screen.orientation.unlock) {
            try { screen.orientation.unlock(); } catch(e){}
        }
    }
};

// Also listen to fullscreenchange to remove force-landscape if user exits via back button
document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) {
        const container = document.getElementById('video-container');
        if(container) {
            container.classList.remove('force-landscape');
            const backdrop = document.getElementById('mobile-landscape-backdrop');
            if (backdrop) backdrop.remove();
            
            container.style.removeProperty('position');
            container.style.removeProperty('top');
            container.style.removeProperty('left');
            container.style.removeProperty('width');
            container.style.removeProperty('height');
            container.style.removeProperty('transform');
            container.style.removeProperty('transform-origin');
            container.style.removeProperty('z-index');
            container.style.removeProperty('background-color');
            container.style.removeProperty('border-radius');
            container.style.removeProperty('max-width');
            container.style.removeProperty('margin');
        }
        if (screen.orientation && screen.orientation.unlock) {
            try { screen.orientation.unlock(); } catch(e){}
        }
    }
});

// Progress Tracking
video.addEventListener('timeupdate', () => {
    if (!video.duration) return;
    document.getElementById('time-current').innerText = formatTime(video.currentTime);
    document.getElementById('time-total').innerText = formatTime(video.duration);
    
    const pct = (video.currentTime / video.duration) * 100;
    document.getElementById('progress-bar').style.width = `${pct}%`;
    document.getElementById('progress-thumb').style.left = `${pct}%`;
    
    // Check for VAST Ad Mid-roll
    checkMidRollAd(video.currentTime);
    
    // Update Subtitles
    renderCustomSubtitle(video.currentTime);
    
    // Update LocalStorage time
    if (currentMovie && !isAdPlaying) {
        localStorage.setItem('mdtv_last_movie_time', video.currentTime);
    }
});

const ccBtn = document.getElementById('player-cc-btn');
if (ccBtn) {
    ccBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleSubtitleMenu();
    });
}

const progressContainer = document.getElementById('progress-container');
progressContainer.addEventListener('click', (e) => {
    const rect = progressContainer.getBoundingClientRect();
    const isForceLandscape = document.getElementById('video-container').classList.contains('force-landscape');
    
    let pos;
    if (isForceLandscape) {
        // In 90deg rotation, the progress bar runs vertically on the screen.
        // rect.top is the start (0%) and rect.bottom is the end (100%).
        pos = (e.clientY - rect.top) / rect.height;
    } else {
        // Normal horizontal progress bar
        pos = (e.clientX - rect.left) / rect.width;
    }
    
    pos = Math.max(0, Math.min(1, pos));
    video.currentTime = pos * video.duration;
});

// VAST AD LOGIC (Simplified Mock)
let isAdPlaying = false;
let adSkipTimer = null;

function checkMidRollAd(currentTime) {
    if (localStorage.getItem('mdtv_is_vip') === 'true') return;
    const hasAnyVast = adSettings.movieVastUrl || adSettings.movieVastUrl2 || adSettings.movieVastUrl3;
    const isApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob;
    if (!hasAnyVast && !isApp) return; // No ad configured and not in app
    if (isAdPlaying) return;
    
    // If we have passed the interval
    if (currentTime - lastAdTime >= adInterval) {
        if (isApp) {
            showAdMobInterstitialAd(() => {
                // Delay resume to ensure WebView activity has fully regained foreground focus
                setTimeout(() => {
                    const playPromise = video.play();
                    if (playPromise !== undefined) {
                        playPromise.catch(e => {
                            console.warn("Auto-resume failed:", e);
                            isPlaying = false;
                            updatePlayPauseUI();
                        });
                    }
                    isPlaying = true;
                    updatePlayPauseUI();
                }, 500);
            });
        } else if (hasAnyVast) {
            playVastAd();
        } else {
            if (typeof showToast === 'function') {
                showToast("Test Iklan: Durasi tercapai, tapi iklan AdMob HANYA bisa muncul di dalam file APK Android (bukan Web Browser).");
            }
        }
        lastAdTime = currentTime;
    }
}

let adMobInterstitialInitialized = false;
async function showAdMobInterstitialAd(callback) {
    isAdPlaying = true;
    
    // Hide controls
    document.getElementById('video-controls').classList.add('opacity-0');
    
    try {
        const { AdMob } = window.Capacitor.Plugins;
        
        if (!adMobInterstitialInitialized) {
            await AdMob.initialize({});
            
            AdMob.addListener('interstitialAdDismissed', () => {
                isAdPlaying = false;
                if (callback) callback();
            });
            // Legacy / alternate name fallback
            AdMob.addListener('onInterstitialAdDismissed', () => {
                isAdPlaying = false;
                if (callback) callback();
            });
            
            adMobInterstitialInitialized = true;
        }
        
        let adUnitId = 'ca-app-pub-2935147329387039/3870082883'; // Default interstitial ID
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
        if (isIOS && adSettings && adSettings.iosInterstitialUnitId) {
            adUnitId = String(adSettings.iosInterstitialUnitId).trim();
        } else if (!isIOS && adSettings && adSettings.androidInterstitialUnitId) {
            adUnitId = String(adSettings.androidInterstitialUnitId).trim();
        }
        
        const isTestId = adUnitId.includes('3940256099942544');
        
        // Debug toast so user knows it's working
        if (typeof showToast === 'function') showToast("Memuat iklan...");
        
        await AdMob.prepareInterstitial({
            adId: adUnitId,
            isTesting: isTestId
        });
        
        await AdMob.showInterstitial();
        
    } catch (e) {
        console.error("AdMob Interstitial Error:", e);
        if (typeof showToast === 'function') {
            showToast("AdMob Error: " + (e.message || "No Fill / Gagal memuat iklan"));
        }
        isAdPlaying = false;
        // Fallback to VAST if AdMob fails
        playVastAd();
    }
}

async function getVastMp4Url(vastUrl, depth = 0, collectedImps = [], collectedStarts = []) {
    if (depth > 5) return null; // Prevent infinite redirect loops
    try {
        const xmlRes = await fetch(vastUrl);
        if (xmlRes.ok) {
            const xmlText = await xmlRes.text();
            
            const extract = (xml, tag) => {
                const regex = new RegExp(`<${tag}[^>]*>(?:\\s*<!\\[CDATA\\[\\s*)?(https?:\\/\\/[^\\]<]+)(?:\\s*\\]\\]>\\s*)?<\\/${tag}>`, 'gi');
                const matches = [];
                let match;
                while ((match = regex.exec(xml)) !== null) {
                    matches.push(match[1].trim().replace(/&amp;/g, '&'));
                }
                return matches;
            };

            const imps = extract(xmlText, 'Impression');
            if (imps.length) collectedImps.push(...imps);
            
            const startMatch = xmlText.match(/<Tracking[^>]*event=["']start["'][^>]*>(?:\s*<!\[CDATA\[\s*)?(https?:\/\/[^\]<]+)(?:\s*\]\]>\s*)?<\/Tracking>/gi);
            if (startMatch) {
                startMatch.forEach(m => {
                    const urlMatch = m.match(/(?:<!\[CDATA\[\s*)?(https?:\/\/[^\]<]+)/i);
                    if(urlMatch) collectedStarts.push(urlMatch[1].trim().replace(/&amp;/g, '&'));
                });
            }
            
            const wrappers = extract(xmlText, 'VASTAdTagURI');
            if (wrappers && wrappers.length > 0) {
                return await getVastMp4Url(wrappers[0], depth + 1, collectedImps, collectedStarts);
            }
            
            let videoUrl = null;
            let videoUrlMatch = xmlText.match(/<MediaFile[^>]*type=["']video\/mp4["'][^>]*>(?:\s*<!\[CDATA\[\s*)?(https?:\/\/[^\]<]+)(?:\s*\]\]>\s*)?<\/MediaFile>/i);
            if (!videoUrlMatch) videoUrlMatch = xmlText.match(/<MediaFile[^>]*>(?:\s*<!\[CDATA\[\s*)?(https?:\/\/[^\]<]+)(?:\s*\]\]>\s*)?<\/MediaFile>/i);
            if (videoUrlMatch) videoUrl = videoUrlMatch[1].trim().replace(/^http:\/\//i, 'https://');
            
            if (videoUrl) {
                return { videoUrl, impressionUrls: collectedImps, startTrackingUrls: collectedStarts };
            }
        }
    } catch (e) {
        console.warn("Client VAST parse error, falling back to server proxy", e);
        if (depth === 0) {
            try {
                const fallbackRes = await fetch('/api/vast?url=' + encodeURIComponent(vastUrl));
                if (fallbackRes.ok) {
                    const data = await fallbackRes.json();
                    if (data && data.videoUrl) {
                        return {
                            videoUrl: data.videoUrl,
                            impressionUrls: data.impressionUrls || (data.impressionUrl ? [data.impressionUrl] : []),
                            startTrackingUrls: data.startTrackingUrls || (data.startTrackingUrl ? [data.startTrackingUrl] : [])
                        };
                    }
                }
            } catch (err) {
                console.error("Server proxy VAST parse error", err);
            }
        }
    }
    return null;
}

async function playVastAd(vastQueue = null, isPreRoll = false) {
    if (!vastQueue) {
        if (isAdPlaying) return;
        isAdPlaying = true; // Lock immediately to prevent multiple triggers
        
        // Collect all available VAST URLs
        vastQueue = [];
        if (adSettings.movieVastUrl) vastQueue.push(adSettings.movieVastUrl);
        if (adSettings.movieVastUrl2) vastQueue.push(adSettings.movieVastUrl2);
        if (adSettings.movieVastUrl3) vastQueue.push(adSettings.movieVastUrl3);
        
        // Shuffle the queue to randomize the starting ad network
        vastQueue.sort(() => 0.5 - Math.random());
    }
    
    if (window.adSkipTimer) {
        clearInterval(window.adSkipTimer);
    }
    
    const currentVastUrl = vastQueue.shift();
    
    if (!currentVastUrl) {
        // Queue is empty, all failed!
        console.warn("No ad available from any network, skipping ad.");
        isAdPlaying = false;
        document.getElementById('vast-ad-container').style.display = 'none'; // CRITICAL: Hide the ad container!
        lastAdTime = video.currentTime; // Reset timer so it doesn't try again immediately
        video.play().catch(e => console.log("Main video play failed after skip:", e));
        isPlaying = true;
        updatePlayPauseUI();
        return;
    }

    // Show loading UI while fetching the VAST XML asynchronously
    video.pause(); // Pause main video immediately!
    const adContainer = document.getElementById('vast-ad-container');
    const adVideo = document.getElementById('ad-video');
    adContainer.style.display = 'block';
    document.getElementById('video-controls').classList.add('opacity-0');
    
    const loader = document.getElementById('video-loading-indicator');
    if (loader) loader.classList.remove('hidden');

    // Parse VAST on client side so the ad network sees the user's real IP and User-Agent!
    let adMp4 = null;
    let currentImps = [];
    let currentStarts = [];
    try {
        const result = await getVastMp4Url(currentVastUrl);
        if (result && result.videoUrl) {
            adMp4 = result.videoUrl;
            currentImps = result.impressionUrls || [];
            currentStarts = result.startTrackingUrls || [];
        }
    } catch (err) {
        console.warn("VAST fallback parsing failed for URL:", currentVastUrl, err);
    }
    
    if (!adMp4) {
        console.warn("Failed to get valid MP4 from current VAST URL. Trying next ad in queue...");
        if (loader) loader.classList.add('hidden');
        return playVastAd(vastQueue, isPreRoll);
    }
    
    if (loader) loader.classList.add('hidden');
    
    adVideo.src = adMp4;
    
    let impressionFired = false;
    adVideo.onplaying = () => {
        if (!impressionFired) {
            impressionFired = true;
            if (currentImps && currentImps.length > 0) {
                currentImps.forEach(url => {
                    fetch(url, { mode: 'no-cors', cache: 'no-store' }).catch(()=>{});
                    new Image().src = url;
                });
            }
            if (currentStarts && currentStarts.length > 0) {
                currentStarts.forEach(url => {
                    fetch(url, { mode: 'no-cors', cache: 'no-store' }).catch(()=>{});
                    new Image().src = url;
                });
            }
            console.log("VAST Impression Fired!");
        }
    };
    
    // Play IMMEDIATELY (video was blessed in openMovie so async play works!)
    adVideo.play().catch(e => {
        console.warn("Autoplay muted fallback", e);
        adVideo.muted = true;
        adVideo.play().catch(err => {
            console.error("Muted playback also failed, trying next ad in queue", err);
            playVastAd(vastQueue, isPreRoll);
        });
    });
    
    // Handle network errors (e.g. backend returns 404 because VAST is empty)
    adVideo.onerror = () => {
        console.warn("Ad video failed to load, trying next ad in queue");
        playVastAd(vastQueue, isPreRoll);
    };
    
    const skipBtn = document.getElementById('skip-ad-btn');
    skipBtn.style.display = 'none';
    
    let countdown = 15;
    const cdEl = document.getElementById('ad-countdown');
    cdEl.innerText = countdown;
    
    window.adSkipTimer = setInterval(() => {
        countdown--;
        if (countdown > 0) {
            cdEl.innerText = countdown;
        } else {
            clearInterval(adSkipTimer);
            cdEl.innerText = '';
            skipBtn.style.display = 'block';
        }
    }, 1000);
}

document.getElementById('skip-ad-btn').onclick = endVastAd;
adVideo.addEventListener('ended', endVastAd);

function endVastAd() {
    if(window.adSkipTimer) clearInterval(window.adSkipTimer);
    adVideo.pause();
    adContainer.style.display = 'none';
    showControls(); // Show controls again
    isAdPlaying = false;
    
    if (isPlaying) {
        // Wrap in a promise handler because Android WebView blocks auto-play sometimes
        // after focus is lost to the ad player, requiring a new user gesture
        const playPromise = video.play();
        if (playPromise !== undefined) {
            playPromise.catch(e => {
                console.warn("Failed to auto-resume main video, requires manual tap:", e);
                // Pause it officially and update UI to show "Play" button so user can click to resume
                video.pause();
                isPlaying = false;
                updatePlayPauseUI();
            });
        }
    }
}

function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

// Orientation tracking for message
function checkOrientation() {
    if(document.getElementById('player-overlay').classList.contains('hidden')) return;
    if (window.innerHeight > window.innerWidth) {
        document.getElementById('rotate-msg').classList.add('active');
        if(!video.paused && !isAdPlaying) { video.pause(); isPlaying = false; updatePlayPauseUI(); }
    } else {
        document.getElementById('rotate-msg').classList.remove('active');
    }
}
window.addEventListener('resize', checkOrientation);

window.addEventListener('popstate', (e) => {
    if (!document.getElementById('watch-section').classList.contains('hidden')) {
        closePlayer(true);
    }
});

// SHARE FEATURE
function openShareModal() {
    const modal = document.getElementById('share-modal');
    const content = document.getElementById('share-modal-content');
    if (!modal) return;
    
    if (currentMovie) {
        document.getElementById('share-title').innerText = currentMovie.title;
        document.getElementById('share-thumb').src = currentMovie.cover || '';
    }
    
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    // small delay for transition
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        content.classList.remove('translate-y-full');
        content.classList.remove('sm:translate-y-8');
    }, 10);
}

function closeShareModal() {
    const modal = document.getElementById('share-modal');
    const content = document.getElementById('share-modal-content');
    if (!modal) return;
    
    modal.classList.add('opacity-0');
    content.classList.add('translate-y-full');
    content.classList.add('sm:translate-y-8');
    
    setTimeout(() => {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }, 300);
}

function shareTo(platform) {
    const url = window.location.href;
    const title = currentMovie ? currentMovie.title : 'MDTV Movies';
    const text = `Tonton film keren "${title}" di MDTV Movies sekarang!`;
    
    if (platform === 'whatsapp') {
        window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text + '\n' + url)}`, '_blank');
    } else if (platform === 'facebook') {
        window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, '_blank');
    } else if (platform === 'instagram') {
        navigator.clipboard.writeText(url).then(() => {
            alert('Link film berhasil disalin! Silakan paste link ini di bio atau DM Instagram Anda.');
            window.location.href = 'instagram://camera'; // Try to open IG app
        });
    } else if (platform === 'copy') {
        navigator.clipboard.writeText(url).then(() => {
            const tooltip = document.getElementById('copy-tooltip');
            tooltip.classList.remove('opacity-0');
            setTimeout(() => tooltip.classList.add('opacity-0'), 2000);
        });
    }
}

// MINI PLAYER (CONTINUE WATCHING) POPUP
function checkAndShowMiniPlayerPopup() {
    // If dismissed in this session, never show again
    if (sessionStorage.getItem('mdtv_movie_mini_player_dismissed') === 'true') {
        hideMiniPlayerPopup();
        return;
    }
    
    // Only show if on Home section
    if (document.getElementById('home-section').classList.contains('hidden')) {
        hideMiniPlayerPopup();
        return;
    }
    
    const id = localStorage.getItem('mdtv_last_movie_id');
    const title = localStorage.getItem('mdtv_last_movie_title');
    const thumb = localStorage.getItem('mdtv_last_movie_thumb');
    let time = localStorage.getItem('mdtv_last_movie_time') || 0;
    
    const popup = document.getElementById('movie-mini-player');
    if (popup && id && thumb) {
        document.getElementById('mini-player-title').innerText = title;
        document.getElementById('mini-player-thumb').src = thumb;
        
        // Approximate progress bar length. (We don't know total duration without API, so we just set it to 50% visually as an indicator)
        document.getElementById('mini-player-progress').style.width = '50%';
        
        popup.classList.remove('hidden');
        popup.classList.add('block');
    } else {
        hideMiniPlayerPopup();
    }
}

function hideMiniPlayerPopup() {
    const popup = document.getElementById('movie-mini-player');
    if (popup) {
        popup.classList.remove('block');
        popup.classList.add('hidden');
    }
}

function closeMiniPlayerPopup(event) {
    if(event) event.stopPropagation();
    hideMiniPlayerPopup();
    
    // Set flag in session storage so it doesn't appear again in this session
    sessionStorage.setItem('mdtv_movie_mini_player_dismissed', 'true');
    
    // clear memory
    localStorage.removeItem('mdtv_last_movie_id');
}

function resumeFromMiniPlayer() {
    const id = localStorage.getItem('mdtv_last_movie_id');
    if (id) {
        hideMiniPlayerPopup();
        openMovie(id);
        // note: time resuming is already handled if the player code sets video.currentTime 
        // wait, we need to inject the time when the movie loads!
        // For simplicity, we can pass it as a global flag to seek once loaded.
        window._resumeMovieTime = parseFloat(localStorage.getItem('mdtv_last_movie_time')) || 0;
    }
}

// Draggable Logic for Mini Player
(function initDraggableMiniPlayer() {
    const popup = document.getElementById('movie-mini-player');
    if (!popup) return;

    let isDragging = false;
    let startX, startY, initialLeft, initialTop;
    let didMove = false;

    function onStart(e) {
        if (e.target.closest('button')) return; // ignore close button clicks
        if (e.type === 'touchstart') {
            startX = e.touches[0].clientX;
            startY = e.touches[0].clientY;
        } else {
            startX = e.clientX;
            startY = e.clientY;
            e.preventDefault();
        }
        
        const rect = popup.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;
        
        popup.style.bottom = 'auto';
        popup.style.right = 'auto';
        popup.style.left = `${initialLeft}px`;
        popup.style.top = `${initialTop}px`;
        
        isDragging = true;
        didMove = false;
        popup.style.transition = 'none'; // disable transition while dragging
        
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onEnd);
        document.addEventListener('touchmove', onMove, { passive: false });
        document.addEventListener('touchend', onEnd);
    }

    function onMove(e) {
        if (!isDragging) return;
        
        let clientX = e.type === 'touchmove' ? e.touches[0].clientX : e.clientX;
        let clientY = e.type === 'touchmove' ? e.touches[0].clientY : e.clientY;
        
        const dx = clientX - startX;
        const dy = clientY - startY;
        
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
            didMove = true;
            if (e.cancelable) e.preventDefault();
        }
        
        let newLeft = initialLeft + dx;
        let newTop = initialTop + dy;
        
        const maxLeft = window.innerWidth - popup.offsetWidth;
        const maxTop = window.innerHeight - popup.offsetHeight;
        
        newLeft = Math.max(0, Math.min(newLeft, maxLeft));
        newTop = Math.max(0, Math.min(newTop, maxTop));
        
        popup.style.left = `${newLeft}px`;
        popup.style.top = `${newTop}px`;
    }

    function onEnd(e) {
        if (!isDragging) return;
        isDragging = false;
        popup.style.transition = 'transform 0.2s';
        
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onEnd);
        document.removeEventListener('touchmove', onMove);
        document.removeEventListener('touchend', onEnd);
        
        // Prevent click if we dragged
        if (didMove) {
            setTimeout(() => { didMove = false; }, 50);
        }
    }
    
    // Override click to prevent firing if dragged
    popup.addEventListener('click', (e) => {
        if (didMove) {
            e.preventDefault();
            e.stopPropagation();
        }
    }, true);
    popup.addEventListener('mousedown', onStart);
    popup.addEventListener('touchstart', onStart, { passive: false });
})();

init();
checkAndShowMiniPlayerPopup();

// Resize listener for dynamic grid limits
let resizeTimer;
window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        if (filteredMoviesList && filteredMoviesList.length > 0) {
            renderGrid(filteredMoviesList, currentPage);
        }
    }, 250);
});

// --- ONLINE HEARTBEAT PING ---
setInterval(() => {
    if (document.hidden) return; // Jangan dihitung jika tab disembunyikan
    let uid = localStorage.getItem('mdtv_guest_id');
    if (!uid) {
        uid = 'guest_' + Math.random().toString(36).substr(2, 9);
        localStorage.setItem('mdtv_guest_id', uid);
    }
    fetch('/api/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: uid + '_movie', appType: 'movie' })
    }).catch(() => {});
}, 10000); // 10 detik

// Kirim ping pertama saat aplikasi baru dimuat
setTimeout(() => {
    let uid = localStorage.getItem('mdtv_guest_id');
    if (!uid) {
        uid = 'guest_' + Math.random().toString(36).substr(2, 9);
        localStorage.setItem('mdtv_guest_id', uid);
    }
    fetch('/api/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: uid + '_movie', appType: 'movie' })
    }).catch(() => {});
}, 2000);
