lucide.createIcons();

function switchTab(tabId) {
    document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.sidebar-link').forEach(el => el.classList.remove('active'));
    
    document.getElementById(`view-${tabId}`).classList.remove('hidden');
    document.getElementById(`nav-${tabId}`).classList.add('active');
    
    const titles = {
        'movie': 'Daftar Movie',
        'ads': 'Iklan Movie (VAST)'
    };
    document.getElementById('header-title').innerText = titles[tabId];
    
    if (tabId === 'movie') loadMovies();
    if (tabId === 'ads') loadAdSettings();
}

let movies = [];

function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    const toastText = document.getElementById('toast-text');
    const toastIcon = document.getElementById('toast-icon');
    
    toastText.innerText = message;
    if (type === 'success') {
        toastIcon.innerHTML = '<i data-lucide="check-circle" class="w-4 h-4 text-green-400"></i>';
        toast.className = "fixed top-4 left-1/2 -translate-x-1/2 bg-zinc-900/95 border border-green-500/30 text-white px-4 py-2.5 rounded-full text-xs font-semibold shadow-lg z-50 flex items-center gap-2 transition-all duration-300 transform scale-100 opacity-100";
    } else {
        toastIcon.innerHTML = '<i data-lucide="alert-circle" class="w-4 h-4 text-red-400"></i>';
        toast.className = "fixed top-4 left-1/2 -translate-x-1/2 bg-zinc-900/95 border border-red-500/30 text-white px-4 py-2.5 rounded-full text-xs font-semibold shadow-lg z-50 flex items-center gap-2 transition-all duration-300 transform scale-100 opacity-100";
    }
    
    lucide.createIcons();
    
    setTimeout(() => {
        toast.classList.remove('scale-100', 'opacity-100');
        toast.classList.add('scale-0', 'opacity-0');
    }, 3000);
}

// --- MOVIE MANAGEMENT ---

async function loadMovies() {
    try {
        const res = await fetch('/api/admin/movies');
        const json = await res.json();
        if (json.data) {
            movies = json.data;
            renderMovieTable();
        }
    } catch (e) {
        console.error(e);
        showToast('Gagal memuat data movie', 'error');
    }
}

function renderMovieTable() {
    const tbody = document.getElementById('movie-table-body');
    if (movies.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="p-8 text-center text-zinc-500">Belum ada data movie.</td></tr>`;
        return;
    }
    
    tbody.innerHTML = movies.map(m => `
        <tr class="hover:bg-zinc-900/50 transition">
            <td class="p-4 flex items-center gap-3">
                <img src="${m.cover || 'assets/images/default.png'}" class="w-10 h-14 object-cover rounded-md bg-zinc-800">
                <div>
                    <p class="font-bold text-white text-sm">${m.title}</p>
                    <p class="text-xs text-zinc-500 mt-0.5">${m.synopsis ? m.synopsis.substring(0,30)+'...' : '-'}</p>
                </div>
            </td>
            <td class="p-4 text-zinc-300">${m.genre || '-'}</td>
            <td class="p-4 text-center font-bold">${m.totalEpisodes || 0}</td>
            <td class="p-4 text-center font-bold text-pink-400">${m.views || 0} <i data-lucide="eye" class="w-3 h-3 inline"></i></td>
            <td class="p-4 text-center">
                <span class="px-2 py-1 rounded text-[10px] font-bold ${m.status === 'PUBLISHED' ? 'bg-green-500/20 text-green-400' : 'bg-zinc-800 text-zinc-400'}">${m.status}</span>
            </td>
            <td class="p-4">
                <div class="flex items-center justify-end gap-2">
                    <button onclick="openEpisodesModal('${m.id}', '${m.title.replace(/'/g, "\\'")}')" class="p-1.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 rounded-lg transition" title="Kelola Episode">
                        <i data-lucide="list-video" class="w-4 h-4"></i>
                    </button>
                    <button onclick="editMovie('${m.id}')" class="p-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg transition" title="Edit">
                        <i data-lucide="edit-3" class="w-4 h-4"></i>
                    </button>
                    <button onclick="deleteMovie('${m.id}')" class="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition" title="Hapus">
                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
    lucide.createIcons();
}

function openMovieModal() {
    document.getElementById('movie-id').value = '';
    document.getElementById('movie-title').value = '';
    document.getElementById('movie-genre').value = '';
    document.getElementById('movie-cover').value = '';
    document.getElementById('movie-synopsis').value = '';
    document.getElementById('movie-rating').value = '';
    document.getElementById('movie-quality').value = 'HD';
    document.getElementById('movie-type').value = 'MOVIE';
    document.getElementById('movie-region').value = 'BARAT';
    document.getElementById('movie-duration').value = '';
    document.getElementById('movie-year').value = '';
    document.getElementById('movie-status').value = 'DRAFT';
    document.getElementById('movie-modal-title').innerText = 'Tambah Movie Baru';
    document.getElementById('movie-modal').classList.remove('hidden');
}

function closeMovieModal() {
    document.getElementById('movie-modal').classList.add('hidden');
}

function editMovie(id) {
    const m = movies.find(x => x.id === id);
    if (!m) return;
    document.getElementById('movie-id').value = m.id;
    document.getElementById('movie-title').value = m.title;
    document.getElementById('movie-genre').value = m.genre || '';
    document.getElementById('movie-cover').value = m.cover || '';
    document.getElementById('movie-synopsis').value = m.synopsis || '';
    document.getElementById('movie-rating').value = m.rating || '';
    document.getElementById('movie-quality').value = m.quality || 'HD';
    document.getElementById('movie-type').value = m.type || 'MOVIE';
    document.getElementById('movie-region').value = m.region || 'BARAT';
    document.getElementById('movie-duration').value = m.durationStr || '';
    document.getElementById('movie-year').value = m.releaseYear || '';
    document.getElementById('movie-status').value = m.status;
    document.getElementById('movie-modal-title').innerText = 'Edit Movie';
    document.getElementById('movie-modal').classList.remove('hidden');
}

async function saveMovie() {
    const id = document.getElementById('movie-id').value;
    const data = {
        title: document.getElementById('movie-title').value,
        genre: document.getElementById('movie-genre').value,
        cover: document.getElementById('movie-cover').value,
        synopsis: document.getElementById('movie-synopsis').value,
        rating: document.getElementById('movie-rating').value,
        quality: document.getElementById('movie-quality').value,
        type: document.getElementById('movie-type').value,
        region: document.getElementById('movie-region').value,
        durationStr: document.getElementById('movie-duration').value,
        releaseYear: document.getElementById('movie-year').value,
        status: document.getElementById('movie-status').value,
    };
    
    if (!data.title) return showToast('Judul wajib diisi', 'error');

    try {
        let res;
        if (id) {
            res = await fetch(`/api/admin/movies/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
        } else {
            res = await fetch(`/api/admin/movies`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
        }
        
        if (res.ok) {
            showToast('Movie berhasil disimpan');
            closeMovieModal();
            loadMovies();
        } else {
            showToast('Gagal menyimpan movie', 'error');
        }
    } catch (e) {
        showToast('Terjadi kesalahan jaringan', 'error');
    }
}

async function deleteMovie(id) {
    if (!confirm('Yakin ingin menghapus movie ini?')) return;
    try {
        const res = await fetch(`/api/admin/movies/${id}`, { method: 'DELETE' });
        if (res.ok) {
            showToast('Movie dihapus');
            loadMovies();
        }
    } catch (e) {
        showToast('Gagal menghapus', 'error');
    }
}

// --- EPISODES MANAGEMENT ---

function openEpisodesModal(movieId, title) {
    document.getElementById('eps-movie-title').innerText = title;
    document.getElementById('active-movie-id').value = movieId;
    document.getElementById('ep-title').value = '';
    document.getElementById('ep-video-url').value = '';
    document.getElementById('ep-duration').value = '0';
    document.getElementById('ep-number').value = '1';
    document.getElementById('subtitles-container').innerHTML = '';
    
    document.getElementById('episodes-modal').classList.remove('hidden');
    loadEpisodes(movieId);
}

function closeEpisodesModal() {
    document.getElementById('episodes-modal').classList.add('hidden');
}

async function loadEpisodes(movieId) {
    const list = document.getElementById('episodes-list');
    list.innerHTML = '<p class="text-zinc-500 text-sm">Memuat...</p>';
    try {
        const res = await fetch(`/api/admin/movies/${movieId}/episodes`);
        const json = await res.json();
        
        if (json.data && json.data.length > 0) {
            const eps = json.data.sort((a,b) => a.epNumber - b.epNumber);
            window.currentAdminEpisodes = eps; // Store globally for reordering
            document.getElementById('ep-number').value = eps.length + 1;
            
            list.innerHTML = eps.map((ep, idx) => `
                <div class="bg-zinc-900 border border-zinc-800 p-3 rounded-xl flex items-center justify-between">
                    <div class="flex-1 min-w-0 pr-4">
                        <p class="text-sm font-bold text-white">Eps ${ep.epNumber}: ${ep.title || 'Tanpa Judul'}</p>
                        <p class="text-[10px] text-zinc-500 truncate">${ep.videoUrl || '-'}</p>
                    </div>
                    <div class="flex items-center gap-2 flex-shrink-0">
                        <button onclick="editEpisode('${ep.id}')" class="p-1.5 text-blue-400 hover:text-white bg-blue-500/10 hover:bg-blue-500/20 rounded transition" title="Edit"><i data-lucide="edit-2" class="w-3 h-3"></i></button>
                        <button onclick="moveEpisode(${idx}, -1)" class="p-1.5 text-zinc-400 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded transition" title="Naik"><i data-lucide="arrow-up" class="w-3 h-3"></i></button>
                        <button onclick="moveEpisode(${idx}, 1)" class="p-1.5 text-zinc-400 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded transition" title="Turun"><i data-lucide="arrow-down" class="w-3 h-3"></i></button>
                        <button onclick="deleteEpisode('${ep.id}')" class="p-1.5 text-red-500 hover:text-red-400 bg-red-500/10 hover:bg-red-500/20 rounded transition" title="Hapus"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
                    </div>
                </div>
            `).join('');
            if(window.lucide) window.lucide.createIcons();
        } else {
            list.innerHTML = '<p class="text-zinc-500 text-sm">Belum ada episode.</p>';
            document.getElementById('ep-number').value = 1;
        }
    } catch (e) {
        list.innerHTML = '<p class="text-red-500 text-sm">Gagal memuat.</p>';
    }
}

async function saveEpisode() {
    const movieId = document.getElementById('active-movie-id').value;
    
    // Collect subtitles
    const subtitleRows = document.querySelectorAll('.subtitle-row');
    const subtitles = [];
    subtitleRows.forEach(row => {
        const label = row.querySelector('.sub-label').value;
        const url = row.querySelector('.sub-url').value;
        if (label && url) subtitles.push({ label, url, lang: label.substring(0, 2).toLowerCase() });
    });

    const epId = document.getElementById('ep-id').value;
    const data = {
        epId: epId,
        epNumber: parseInt(document.getElementById('ep-number').value),
        title: document.getElementById('ep-title').value || `Episode ${document.getElementById('ep-number').value}`,
        videoUrl: document.getElementById('ep-video-url').value,
        durationSec: parseInt(document.getElementById('ep-duration').value) || 0,
        subtitles: JSON.stringify(subtitles)
    };
    
    if (!data.videoUrl) return showToast('URL Video wajib diisi', 'error');

    const method = epId ? 'PUT' : 'POST';
    try {
        const res = await fetch(`/api/admin/movies/${movieId}/episodes`, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        if (res.ok) {
            showToast(epId ? 'Episode berhasil diperbarui' : 'Episode berhasil ditambahkan', 'success');
            document.getElementById('ep-id').value = '';
            document.getElementById('ep-title').value = '';
            document.getElementById('ep-video-url').value = '';
            document.getElementById('ep-duration').value = '0';
            document.getElementById('subtitles-container').innerHTML = '';
            loadEpisodes(movieId);
        } else {
            showToast('Gagal menyimpan episode', 'error');
        }
    } catch (e) {
        showToast('Terjadi kesalahan', 'error');
    }
}

function editEpisode(epId) {
    const ep = window.currentAdminEpisodes.find(x => x.id === epId);
    if (!ep) return;
    document.getElementById('ep-id').value = ep.id;
    document.getElementById('ep-number').value = ep.epNumber;
    document.getElementById('ep-title').value = ep.title;
    document.getElementById('ep-video-url').value = ep.videoUrl;
    document.getElementById('ep-duration').value = ep.durationSec || 0;
    
    document.getElementById('subtitles-container').innerHTML = '';
    if (ep.subtitles) {
        try {
            const subs = JSON.parse(ep.subtitles);
            subs.forEach(s => addSubtitleRow(s.label, s.url));
        } catch(e) {}
    }
}

function addSubtitleRow(label = '', url = '') {
    const container = document.getElementById('subtitles-container');
    const div = document.createElement('div');
    const rowId = 'sub-row-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
    div.id = rowId;
    div.className = 'subtitle-row flex items-center gap-2 mb-2';
    div.innerHTML = `
        <input type="text" class="sub-label w-1/3 bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-white text-xs outline-none focus:border-pink-500" placeholder="Bahasa (mis: Indonesia)" value="${label}">
        <input type="text" class="sub-url flex-1 bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-white text-xs outline-none focus:border-pink-500" placeholder="URL .vtt" value="${url}">
        
        <input type="file" class="hidden sub-file-input" accept=".vtt,.srt" onchange="uploadSubtitleFile(this, '${rowId}')">
        <button title="Upload File" onclick="this.previousElementSibling.click()" class="p-1.5 text-zinc-400 hover:text-pink-500 hover:bg-zinc-800 rounded transition flex items-center justify-center"><i data-lucide="upload-cloud" class="w-3 h-3"></i></button>
        <button onclick="this.parentElement.remove()" class="p-1.5 text-red-400 hover:bg-red-500/20 rounded transition flex items-center justify-center" title="Hapus"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
    `;
    container.appendChild(div);
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function uploadSubtitleFile(inputEl, rowId) {
    if (!inputEl.files.length) return;
    const file = inputEl.files[0];
    const row = document.getElementById(rowId);
    const urlInput = row.querySelector('.sub-url');
    
    urlInput.value = 'Mengunggah...';
    urlInput.disabled = true;

    try {
        const presignRes = await fetch('/api/admin/r2/presign', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename: file.name, contentType: file.type || 'text/vtt' })
        });

        if (!presignRes.ok) throw new Error('Gagal mendapatkan izin upload');
        const { uploadUrl, publicUrl } = await presignRes.json();

        const uploadRes = await fetch(uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': file.type || 'text/vtt' },
            body: file
        });

        if (!uploadRes.ok) throw new Error('Upload ke R2 gagal');

        urlInput.value = publicUrl;
        showToast('Subtitle berhasil diunggah', 'success');
    } catch (err) {
        console.error(err);
        urlInput.value = '';
        showToast(err.message || 'Gagal mengunggah subtitle', 'error');
    } finally {
        urlInput.disabled = false;
        inputEl.value = ''; 
    }
}

// --- ADS MANAGEMENT ---

async function loadAdSettings() {
    try {
        const res = await fetch('/api/admin/ads/settings?_t=' + Date.now());
        const json = await res.json();
        if (json.data) {
            document.getElementById('ads-movie-vast-url').value = json.data.movieVastUrl || '';
            document.getElementById('ads-movie-vast-url2').value = json.data.movieVastUrl2 || '';
            document.getElementById('ads-movie-vast-url3').value = json.data.movieVastUrl3 || '';
            const androidInterst = document.getElementById('ads-android-interstitial-unit');
            if (androidInterst) androidInterst.value = json.data.androidInterstitialUnitId || '';
            const iosInterst = document.getElementById('ads-ios-interstitial-unit');
            if (iosInterst) iosInterst.value = json.data.iosInterstitialUnitId || '';
            document.getElementById('ads-movie-vast-interval').value = json.data.movieVastIntervalMin || 3;
            document.getElementById('ads-movie-native-html').value = json.data.movieNativeAdHtml || '';
            for(let i=1; i<=6; i++) {
                const el = document.getElementById(`ads-movie-banner-${i}`);
                if (el) el.value = json.data[`movieBanner${i}`] || '';
            }
            
            // Load R2 Config
            const r2AccessKey = document.getElementById('r2-access-key');
            if (r2AccessKey) r2AccessKey.value = json.data.r2AccessKey || '';
            const r2SecretKey = document.getElementById('r2-secret-key');
            if (r2SecretKey) r2SecretKey.value = json.data.r2SecretKey || '';
            const r2Endpoint = document.getElementById('r2-endpoint');
            if (r2Endpoint) r2Endpoint.value = json.data.r2Endpoint || '';
            const r2Bucket = document.getElementById('r2-bucket');
            if (r2Bucket) r2Bucket.value = json.data.r2BucketName || '';
            const r2PublicDomain = document.getElementById('r2-public-domain');
            if (r2PublicDomain) r2PublicDomain.value = json.data.r2PublicDomain || '';
        }
    } catch (e) {
        console.error(e);
    }
}

async function saveAdSettings() {
    const payload = {
        movieVastUrl: document.getElementById('ads-movie-vast-url').value.trim(),
        movieVastUrl2: document.getElementById('ads-movie-vast-url2').value.trim(),
        movieVastUrl3: document.getElementById('ads-movie-vast-url3').value.trim(),
        androidInterstitialUnitId: document.getElementById('ads-android-interstitial-unit')?.value.trim() || null,
        iosInterstitialUnitId: document.getElementById('ads-ios-interstitial-unit')?.value.trim() || null,
        movieVastIntervalMin: parseInt(document.getElementById('ads-movie-vast-interval').value) || 3,
        movieNativeAdHtml: document.getElementById('ads-movie-native-html').value
    };
    for(let i=1; i<=6; i++) {
        const el = document.getElementById(`ads-movie-banner-${i}`);
        if (el) payload[`movieBanner${i}`] = el.value;
    }
    
    // Add R2 Config if they exist
    const r2AccessKey = document.getElementById('r2-access-key')?.value;
    if (r2AccessKey !== undefined) payload.r2AccessKey = r2AccessKey;
    
    const r2SecretKey = document.getElementById('r2-secret-key')?.value;
    if (r2SecretKey !== undefined) payload.r2SecretKey = r2SecretKey;
    
    const r2Endpoint = document.getElementById('r2-endpoint')?.value;
    if (r2Endpoint !== undefined) payload.r2Endpoint = r2Endpoint;
    
    const r2BucketName = document.getElementById('r2-bucket')?.value;
    if (r2BucketName !== undefined) payload.r2BucketName = r2BucketName;
    
    const r2PublicDomain = document.getElementById('r2-public-domain')?.value;
    if (r2PublicDomain !== undefined) payload.r2PublicDomain = r2PublicDomain;

    try {
        const res = await fetch('/api/admin/ads/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        
        if (!res.ok) {
            const err = await res.json();
            alert('Gagal menyimpan: ' + (err.error || res.statusText));
            return;
        }
        
        showToast('Pengaturan VAST Movie disimpan');
    } catch (e) {
        showToast('Terjadi kesalahan', 'error');
    }
}

async function deleteEpisode(epId) {
    if (!confirm('Yakin ingin menghapus episode ini?')) return;
    const movieId = document.getElementById('active-movie-id').value;
    try {
        const res = await fetch(`/api/admin/movies/${movieId}/episodes/${epId}`, { method: 'DELETE' });
        if (res.ok) {
            showToast('Episode dihapus');
            loadEpisodes(movieId);
            loadMovies();
        } else {
            showToast('Gagal menghapus', 'error');
        }
    } catch (e) {
        showToast('Terjadi kesalahan', 'error');
    }
}

async function moveEpisode(index, direction) {
    const eps = window.currentAdminEpisodes || [];
    if (index + direction < 0 || index + direction >= eps.length) return;
    
    // Swap epNumber
    const currentEp = eps[index];
    const targetEp = eps[index + direction];
    
    const tempNum = currentEp.epNumber;
    currentEp.epNumber = targetEp.epNumber;
    targetEp.epNumber = tempNum;
    
    const movieId = document.getElementById('active-movie-id').value;
    
    // Call bulk reorder API
    try {
        const res = await fetch(`/api/admin/movies/${movieId}/episodes/reorder`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify([
                { id: currentEp.id, epNumber: currentEp.epNumber },
                { id: targetEp.id, epNumber: targetEp.epNumber }
            ])
        });
        
        if (res.ok) {
            loadEpisodes(movieId);
        } else {
            showToast('Gagal merubah urutan', 'error');
        }
    } catch (e) {
        showToast('Terjadi kesalahan', 'error');
    }
}

// Initial load
switchTab('movie');