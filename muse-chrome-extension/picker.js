(function () {
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  const jobBadge = document.getElementById('jobBadge');
  const jobTitle = document.getElementById('jobTitle');
  const jobMeta = document.getElementById('jobMeta');
  const accountListEl = document.getElementById('accountList');
  const summaryPill = document.getElementById('summaryPill');
  const inputOrder = document.getElementById('inputOrder');
  const inputEmail = document.getElementById('inputEmail');
  const inputPassword = document.getElementById('inputPassword');
  const btnAdd = document.getElementById('btnAddAccount');
  const btnDirect = document.getElementById('btnDirectMuse');
  const btnBackup = document.getElementById('btnBackupAccounts');
  const btnRestore = document.getElementById('btnRestoreAccounts');
  const inputRestoreFile = document.getElementById('inputRestoreFile');
  const toastEl = document.getElementById('toast');

  let accounts = [];
  let activeEmail = '';
  let currentJob = null;
  const revealedPassSet = new Set();

  function showToast(msg) {
    toastEl.textContent = msg;
    setTimeout(() => {
      if (toastEl.textContent === msg) toastEl.textContent = '';
    }, 3000);
  }

  function formatCountdown(msLeft) {
    if (msLeft <= 0) return '';
    const totalSec = Math.floor(msLeft / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    if (days > 0) return `${days}h ${pad(hours)}j ${pad(mins)}m ${pad(secs)}d`;
    if (hours > 0) return `${pad(hours)}j ${pad(mins)}m ${pad(secs)}d`;
    return `${pad(mins)}m ${pad(secs)}d`;
  }

  function isInCooldown(acc) {
    if (!acc || !acc.cooldownUntil) return false;
    return acc.cooldownUntil > Date.now();
  }

  function normalizeAndSortAccounts() {
    const now = Date.now();
    accounts.forEach((a, i) => {
      if (!a.order || isNaN(Number(a.order))) a.order = i + 1;
      else a.order = Number(a.order);
      // Otomatis hapus cooldown jika 7 hari sudah lewat!
      if (a.cooldownUntil && a.cooldownUntil <= now) {
        a.cooldownUntil = 0;
      }
    });
    accounts.sort((a, b) => a.order - b.order);
    const nextOrder = accounts.length > 0 ? Math.max(...accounts.map((a) => a.order)) + 1 : 1;
    if (!inputOrder.value) inputOrder.placeholder = `No. ${nextOrder}`;
  }

  function saveState(cb) {
    normalizeAndSortAccounts();
    chrome.storage.local.set(
      { museGmailList: accounts, activeMuseEmail: activeEmail },
      () => { if (cb) cb(); }
    );
  }

  function renderJob() {
    if (currentJob) {
      if (Array.isArray(currentJob.batches) && currentJob.batches.length > 0) {
        const totalImgs = currentJob.batches.reduce((sum, b) => sum + (Array.isArray(b.images) ? b.images.length : 0), 0);
        const curStep = (currentJob.batchIndex || 0) + 1;
        jobBadge.textContent = `📦 Paket Bertahap (${curStep}/${currentJob.batches.length})`;
        jobTitle.textContent = currentJob.clipLabel || '1 Episode Full (Bertahap)';
        jobMeta.textContent = `${totalImgs} foto total dibagi ${currentJob.batches.length} tahap (maks 10 foto/kirim) + Prompt Full Episode.`;
      } else {
        const imgCount = Array.isArray(currentJob.images) ? currentJob.images.length : 0;
        jobBadge.textContent = '📦 Paket Klip Siap Upload';
        jobTitle.textContent = currentJob.clipLabel || 'Klip 40 Detik';
        jobMeta.textContent = `${imgCount} foto referensi + Prompt 40d siap otomatis masuk ke chat Muse AI.`;
      }
    } else {
      jobBadge.textContent = 'Standby';
      jobTitle.textContent = 'Belum ada paket klip antre';
      jobMeta.textContent = 'Kelola urutan akun & pantau waktu mundur 7 hari di bawah ini.';
    }
  }

  function proceedToMuse(chosenEmail = '') {
    if (chosenEmail) {
      navigator.clipboard?.writeText(chosenEmail).catch(() => {});
      // Jika sebelumnya ada akun lain yang sedang aktif -> otomatis ceklis ✓ & mulai hitung mundur 7 hari!
      if (activeEmail && activeEmail.toLowerCase() !== chosenEmail.toLowerCase()) {
        const prevAcc = accounts.find((a) => a.email.toLowerCase() === activeEmail.toLowerCase());
        if (prevAcc && !isInCooldown(prevAcc)) {
          prevAcc.cooldownUntil = Date.now() + SEVEN_DAYS_MS;
        }
      }
      activeEmail = chosenEmail;
      // Akun yang baru dipilih statusnya aktif dipakai (bukan cooldown)
      const curAcc = accounts.find((a) => a.email.toLowerCase() === chosenEmail.toLowerCase());
      if (curAcc && isInCooldown(curAcc)) {
        curAcc.cooldownUntil = 0;
      }
      saveState(() => {
        chrome.runtime.sendMessage({ type: 'PROCEED_TO_MUSE', chosenEmail }, () => window.close());
      });
      return;
    }

    chrome.runtime.sendMessage({ type: 'PROCEED_TO_MUSE', chosenEmail: '' }, () => window.close());
  }

  function renderAccounts() {
    normalizeAndSortAccounts();
    accountListEl.innerHTML = '';

    const cooldownCount = accounts.filter(isInCooldown).length;
    const readyCount = accounts.length - cooldownCount;
    summaryPill.textContent = `Siap: ${readyCount} • Cooldown 7h: ${cooldownCount}`;

    if (!accounts.length) {
      accountListEl.innerHTML = '<div class="empty-msg">Belum ada akun Muse tersimpan. Tambahkan nomor urutan, email, &amp; password di bawah ini.</div>';
      return;
    }

    const now = Date.now();
    accounts.forEach((acc, idx) => {
      const inCd = isInCooldown(acc);
      const isCurrent = Boolean(activeEmail && activeEmail.toLowerCase() === acc.email.toLowerCase() && !inCd);

      const card = document.createElement('div');
      card.className = 'account-item' + (isCurrent ? ' active-now' : '') + (inCd ? ' cooldown' : '');

      const top = document.createElement('div');
      top.className = 'acc-top';

      const numBadge = document.createElement('div');
      numBadge.className = 'acc-num';
      numBadge.textContent = `#${acc.order}`;

      const info = document.createElement('div');
      info.className = 'acc-info';

      const em = document.createElement('div');
      em.className = 'acc-email';
      em.textContent = acc.email;
      em.title = acc.email;

      const statusRow = document.createElement('div');
      statusRow.className = 'acc-status-row';

      const statusBadge = document.createElement('span');
      if (inCd) {
        statusBadge.className = 'badge-cooldown';
        statusBadge.dataset.cooldownUntil = String(acc.cooldownUntil);
        statusBadge.textContent = `✓ Dipakai • ⏳ ${formatCountdown(acc.cooldownUntil - now)}`;
      } else if (isCurrent) {
        statusBadge.className = 'badge-active';
        statusBadge.textContent = '⚡ Sedang Dipakai';
      } else {
        statusBadge.className = 'badge-ready';
        statusBadge.textContent = '🟢 Siap Dipakai';
      }
      statusRow.appendChild(statusBadge);

      info.appendChild(em);
      info.appendChild(statusRow);

      const btnUse = document.createElement('button');
      btnUse.className = 'btn-use';
      btnUse.textContent = inCd ? 'Pakai Lagi' : 'Pilih';
      btnUse.title = 'Salin email & buka Muse AI (akun sebelumnya otomatis terceklis 7 hari)';
      btnUse.onclick = () => proceedToMuse(acc.email);

      const btnCheck = document.createElement('button');
      btnCheck.className = 'btn-check';
      btnCheck.textContent = inCd ? '↺' : '✓';
      btnCheck.title = inCd ? 'Reset status jadi Siap Dipakai' : 'Tandai sudah dipakai (mulai hitung mundur 7 hari)';
      btnCheck.onclick = () => {
        if (inCd) {
          acc.cooldownUntil = 0;
          showToast(`Akun #${acc.order} direset jadi Siap Dipakai!`);
        } else {
          acc.cooldownUntil = Date.now() + SEVEN_DAYS_MS;
          if (activeEmail.toLowerCase() === acc.email.toLowerCase()) activeEmail = '';
          showToast(`Akun #${acc.order} ditandai dipakai (cooldown 7 hari)!`);
        }
        saveState(renderAccounts);
      };

      const btnDel = document.createElement('button');
      btnDel.className = 'btn-del';
      btnDel.textContent = '×';
      btnDel.title = 'Hapus akun';
      btnDel.onclick = () => {
        if (activeEmail.toLowerCase() === acc.email.toLowerCase()) activeEmail = '';
        accounts.splice(idx, 1);
        saveState(() => {
          renderAccounts();
          showToast('Akun dihapus.');
        });
      };

      top.appendChild(numBadge);
      top.appendChild(info);
      top.appendChild(btnUse);
      top.appendChild(btnCheck);
      top.appendChild(btnDel);
      card.appendChild(top);

      // Baris bawah: salin email + password/catatan (opsional)
      const passRow = document.createElement('div');
      passRow.className = 'acc-pass-row';

      const passVal = acc.password || acc.note || '';
      const passKey = acc.email.toLowerCase();
      const isShown = revealedPassSet.has(passKey);

      const passSpan = document.createElement('span');
      passSpan.className = 'pass-text';
      passSpan.textContent = passVal ? (isShown ? `🔑 ${passVal}` : '🔑 ••••••••••') : 'Tanpa password tersimpan';

      const btnCopyEmail = document.createElement('button');
      btnCopyEmail.className = 'btn-mini';
      btnCopyEmail.textContent = 'Salin Email';
      btnCopyEmail.onclick = () => {
        navigator.clipboard?.writeText(acc.email).catch(() => {});
        showToast(`Email #${acc.order} disalin!`);
      };

      passRow.appendChild(passSpan);
      passRow.appendChild(btnCopyEmail);

      if (passVal) {
        const btnTogglePass = document.createElement('button');
        btnTogglePass.className = 'btn-mini';
        btnTogglePass.textContent = isShown ? 'Sembunyi' : 'Lihat';
        btnTogglePass.onclick = () => {
          if (revealedPassSet.has(passKey)) revealedPassSet.delete(passKey);
          else revealedPassSet.add(passKey);
          renderAccounts();
        };

        const btnCopyPass = document.createElement('button');
        btnCopyPass.className = 'btn-mini';
        btnCopyPass.textContent = 'Salin Pass';
        btnCopyPass.onclick = () => {
          navigator.clipboard?.writeText(passVal).catch(() => {});
          showToast(`Password #${acc.order} disalin!`);
        };

        passRow.appendChild(btnTogglePass);
        passRow.appendChild(btnCopyPass);
      }

      card.appendChild(passRow);
      accountListEl.appendChild(card);
    });
  }

  btnAdd.onclick = () => {
    const email = (inputEmail.value || '').trim();
    const password = (inputPassword.value || '').trim();
    const rawOrder = parseInt(inputOrder.value, 10);
    if (!email || !email.includes('@')) {
      showToast('Masukkan alamat email yang valid dulu ya!');
      return;
    }
    if (accounts.some((a) => a.email.toLowerCase() === email.toLowerCase())) {
      showToast('Email ini sudah ada di daftar.');
      return;
    }
    const nextOrder = accounts.length > 0 ? Math.max(...accounts.map((a) => Number(a.order) || 0)) + 1 : 1;
    const order = (!isNaN(rawOrder) && rawOrder > 0) ? rawOrder : nextOrder;

    accounts.push({ order, email, password, cooldownUntil: 0 });
    saveState(() => {
      inputOrder.value = '';
      inputEmail.value = '';
      inputPassword.value = '';
      renderAccounts();
      showToast(`✅ Akun #${order} berhasil disimpan!`);
    });
  };

  btnDirect.onclick = () => proceedToMuse('');

  // Backup semua akun + password + sisa waktu 7 hari ke file .json di laptop
  btnBackup.onclick = () => {
    if (!accounts.length) {
      showToast('Belum ada akun untuk dibackup.');
      return;
    }
    normalizeAndSortAccounts();
    const payload = {
      app: 'FuadDramaAI-MuseAccounts',
      version: 1,
      exportedAt: Date.now(),
      activeMuseEmail: activeEmail || '',
      accounts
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const today = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FuadDrama_Akun_Muse_Backup_${today}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    showToast(`💾 Backup ${accounts.length} akun berhasil diunduh!`);
  };

  // Pulihkan daftar akun dari file .json (aman di Chrome toolbar popup karena otomatis buka jendela mandiri jika diperlukan)
  const isStandaloneWindow =
    window.location.search.includes('from=studio') ||
    window.location.search.includes('mode=window');

  btnRestore.onclick = () => {
    if (!isStandaloneWindow && chrome?.windows?.create) {
      chrome.windows.create({
        url: chrome.runtime.getURL('picker.html?mode=window&restore=1'),
        type: 'popup',
        width: 450,
        height: 670
      });
      return;
    }
    inputRestoreFile.value = '';
    inputRestoreFile.click();
  };

  inputRestoreFile.onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const importedList = Array.isArray(parsed)
          ? parsed
          : (Array.isArray(parsed.accounts) ? parsed.accounts : null);

        if (!importedList) {
          showToast('❌ Format file backup tidak valid.');
          return;
        }

        let added = 0;
        let updated = 0;
        importedList.forEach((item) => {
          const email = (item?.email || '').trim();
          if (!email || !email.includes('@')) return;
          const cleanItem = {
            order: Number(item.order) > 0 ? Number(item.order) : accounts.length + 1,
            email,
            password: String(item.password || item.note || ''),
            cooldownUntil: Number(item.cooldownUntil) || 0
          };
          const existingIdx = accounts.findIndex((a) => a.email.toLowerCase() === email.toLowerCase());
          if (existingIdx >= 0) {
            accounts[existingIdx] = cleanItem;
            updated++;
          } else {
            accounts.push(cleanItem);
            added++;
          }
        });

        if (parsed.activeMuseEmail && !activeEmail) {
          activeEmail = String(parsed.activeMuseEmail);
        }

        saveState(() => {
          renderAccounts();
          showToast(`✅ Berhasil dipulihkan! (${added} baru, ${updated} diperbarui)`);
        });
      } catch (err) {
        showToast('❌ Gagal membaca file JSON backup.');
      }
    };
    reader.readAsText(file);
  };

  chrome.storage.local.get(['museGmailList', 'activeMuseEmail', 'pendingMuseJob'], (res) => {
    accounts = Array.isArray(res?.museGmailList) ? res.museGmailList : [];
    activeEmail = res?.activeMuseEmail || '';
    currentJob = res?.pendingMuseJob || null;
    renderJob();
    renderAccounts();
    if (window.location.search.includes('restore=1')) {
      showToast('Klik tombol "📂 Pulihkan File (.json)" untuk memilih file backup kamu.');
    }
  });

  // Update detik hitung mundur live setiap 1 detik tanpa reset scroll list!
  setInterval(() => {
    const badges = accountListEl.querySelectorAll('.badge-cooldown[data-cooldown-until]');
    if (!badges.length) return;
    const now = Date.now();
    let anyExpired = false;
    badges.forEach((badge) => {
      const until = Number(badge.dataset.cooldownUntil) || 0;
      const left = until - now;
      if (left <= 0) {
        anyExpired = true;
      } else {
        badge.textContent = `✓ Dipakai • ⏳ ${formatCountdown(left)}`;
      }
    });
    if (anyExpired) {
      saveState(renderAccounts);
    }
  }, 1000);
})();
