/**
 * R-34 Universal 4K Player Engine
 * يدعم: HLS (.m3u8) و MPEG-DASH (.mpd) و MP4/WebM حتى دقة 4K UHD
 * مع التحكم بالجودة، المسارات الصوتية، الترجمة الخارجية، نسبة العرض،
 * صورة داخل صورة (PiP)، الشاشة المنقسمة (Multi-View)، واستئناف المشاهدة.
 */
window.R34Player = (() => {
  let hls = null;
  let dashPlayer = null;
  let hlsSecondary = null;
  let currentItem = null;
  let retryCount = 0;
  let progressTimer = null;

  const el = {};

  function init() {
    el.modal = document.getElementById('playerModal');
    el.stage = document.getElementById('playerStage');
    el.video = document.getElementById('r34Video');
    el.video2 = document.getElementById('r34VideoSecondary');
    el.loader = document.getElementById('playerLoader');
    el.loaderMsg = document.getElementById('playerLoaderMsg');
    el.title = document.getElementById('playerTitle');
    el.liveDot = document.getElementById('playerLiveDot');
    el.resBadge = document.getElementById('hudResolution');
    el.engineBadge = document.getElementById('hudEngine');
    el.bitrateBadge = document.getElementById('hudBitrate');
    el.qualitySel = document.getElementById('qualitySelect');
    el.audioSel = document.getElementById('audioSelect');
    el.aspectSel = document.getElementById('aspectSelect');
    el.speedSel = document.getElementById('speedSelect');
    el.seekBar = document.getElementById('seekBar');
    el.timeCurr = document.getElementById('timeCurrent');
    el.timeDur = document.getElementById('timeDuration');
    el.playPauseBtn = document.getElementById('playPauseBtn');
    el.favBtn = document.getElementById('playerFavBtn');
    el.subInput = document.getElementById('subtitleFileInput');

    bindEvents();
  }

  function destroyEngines() {
    if (hls) {
      try { hls.destroy(); } catch (_) {}
      hls = null;
    }
    if (dashPlayer) {
      try { dashPlayer.reset(); } catch (_) {}
      dashPlayer = null;
    }
    el.video.removeAttribute('src');
    el.video.load();
  }

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) return '00:00';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    return h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function updateResolutionHud() {
    const w = el.video.videoWidth || 0;
    const h = el.video.videoHeight || 0;
    if (!h) return;
    let label = `${w}x${h}`;
    if (h >= 2160) label = `4K UHD (${h}p)`;
    else if (h >= 1440) label = `2K QHD (${h}p)`;
    else if (h >= 1080) label = `FHD (${h}p)`;
    else if (h >= 720) label = `HD (${h}p)`;
    else label = `SD (${h}p)`;
    el.resBadge.textContent = label;
  }

  function showLoader(show, msg = 'جاري تحميل البث بأعلى دقة...') {
    el.loader.classList.toggle('show', show);
    if (msg) el.loaderMsg.textContent = msg;
  }

  function open(item) {
    if (!item || !item.url) {
      window.R34Toast && window.R34Toast('لا يوجد رابط بث متاح لهذا العنصر');
      return;
    }
    currentItem = item;
    retryCount = 0;
    destroyEngines();

    el.modal.classList.add('open');
    el.title.textContent = item.name;
    el.liveDot.style.display = item.type === 'live' ? 'inline-flex' : 'none';
    el.resBadge.textContent = item.quality || 'AUTO';
    el.bitrateBadge.textContent = '-- Mbps';
    el.qualitySel.innerHTML = '<option value="-1">الجودة: تلقائي (Auto 4K)</option>';
    el.audioSel.innerHTML = '<option value="-1">الصوت: افتراضي</option>';
    updateFavButtonState();

    window.R34Vault.recordHistory(item);
    loadStream(item.url);

    // Resume playback for movies/series if available
    const savedProg = window.R34Vault.getProgress(item.url);
    if (savedProg && item.type !== 'live' && savedProg.currentTime > 15 && savedProg.currentTime < savedProg.duration - 30) {
      const onMeta = () => {
        el.video.currentTime = savedProg.currentTime;
        window.R34Toast && window.R34Toast(`تم استئناف المشاهدة من ${formatTime(savedProg.currentTime)}`);
        el.video.removeEventListener('loadedmetadata', onMeta);
      };
      el.video.addEventListener('loadedmetadata', onMeta);
    }

    clearInterval(progressTimer);
    progressTimer = setInterval(() => {
      if (currentItem && currentItem.type !== 'live' && !el.video.paused) {
        window.R34Vault.saveProgress(currentItem.url, el.video.currentTime, el.video.duration);
      }
    }, 5000);
  }

  function loadStream(url) {
    showLoader(true, 'جاري تشغيل محرك R-34 بدقة تصل إلى 4K...');
    const lower = url.toLowerCase();

    if (lower.includes('.mpd') && window.dashjs) {
      el.engineBadge.textContent = 'MPEG-DASH 4K';
      dashPlayer = dashjs.MediaPlayer().create();
      dashPlayer.initialize(el.video, url, true);
      dashPlayer.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => {
        showLoader(false);
        updateResolutionHud();
      });
      return;
    }

    if ((lower.includes('.m3u8') || currentItem?.type === 'live') && window.Hls && Hls.isSupported()) {
      el.engineBadge.textContent = 'HLS.js 4K Engine';
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: currentItem?.type === 'live',
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        capLevelToPlayerSize: false, // Never artificially cap 4K streams
        startLevel: -1
      });
      hls.loadSource(url);
      hls.attachMedia(el.video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        showLoader(false);
        el.qualitySel.innerHTML = '<option value="-1">الجودة: تلقائي (Auto 4K)</option>';
        (data.levels || []).forEach((lvl, idx) => {
          const h = lvl.height ? `${lvl.height}p` : `Level ${idx + 1}`;
          const mbps = lvl.bitrate ? ` (${(lvl.bitrate / 1e6).toFixed(1)} Mbps)` : '';
          const tag = lvl.height >= 2160 ? ' 🔥 4K' : lvl.height >= 1080 ? ' FHD' : '';
          const opt = document.createElement('option');
          opt.value = String(idx);
          opt.textContent = `${h}${tag}${mbps}`;
          el.qualitySel.appendChild(opt);
        });
        el.video.play().catch(() => {});
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_, data) => {
        const lvl = hls.levels[data.level];
        if (lvl && lvl.bitrate) {
          el.bitrateBadge.textContent = `${(lvl.bitrate / 1e6).toFixed(1)} Mbps`;
        }
        setTimeout(updateResolutionHud, 300);
      });

      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_, data) => {
        el.audioSel.innerHTML = '';
        (data.audioTracks || []).forEach((tr, idx) => {
          const opt = document.createElement('option');
          opt.value = String(idx);
          opt.textContent = `الصوت: ${tr.name || tr.lang || 'مسار ' + (idx + 1)}`;
          el.audioSel.appendChild(opt);
        });
      });

      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && retryCount < 3) {
            retryCount++;
            showLoader(true, `إعادة الاتصال التلقائي (${retryCount}/3)...`);
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            showLoader(false);
            window.R34Toast && window.R34Toast('تعذر تشغيل هذا البث — ربما الرابط محمي بـ CORS أو غير متاح حالياً');
          }
        }
      });
      return;
    }

    // Native HTML5 (Safari HLS, MP4, MKV, WebM)
    el.engineBadge.textContent = 'Native 4K Engine';
    el.video.src = url;
    el.video.play().catch(() => {});
  }

  function loadSecondarySplit(url) {
    if (hlsSecondary) {
      try { hlsSecondary.destroy(); } catch (_) {}
      hlsSecondary = null;
    }
    if (url.toLowerCase().includes('.m3u8') && window.Hls && Hls.isSupported()) {
      hlsSecondary = new Hls({ enableWorker: true });
      hlsSecondary.loadSource(url);
      hlsSecondary.attachMedia(el.video2);
      hlsSecondary.on(Hls.Events.MANIFEST_PARSED, () => el.video2.play().catch(() => {}));
    } else {
      el.video2.src = url;
      el.video2.play().catch(() => {});
    }
  }

  function close() {
    clearInterval(progressTimer);
    destroyEngines();
    if (hlsSecondary) {
      try { hlsSecondary.destroy(); } catch (_) {}
      hlsSecondary = null;
    }
    el.stage.classList.remove('split-mode');
    el.modal.classList.remove('open');
    currentItem = null;
  }

  function updateFavButtonState() {
    if (!currentItem) return;
    const isFav = window.R34Vault.isFavorite(currentItem);
    el.favBtn.textContent = isFav ? '❤️ محفوظ بالمفضلة الدائمة' : '🤍 حفظ بالمفضلة';
    el.favBtn.classList.toggle('btn-danger', isFav);
  }

  function bindEvents() {
    document.getElementById('closePlayerBtn').addEventListener('click', close);

    el.video.addEventListener('playing', () => {
      showLoader(false);
      el.playPauseBtn.textContent = '⏸ إيقاف مؤقت';
      updateResolutionHud();
    });
    el.video.addEventListener('pause', () => {
      el.playPauseBtn.textContent = '▶ تشغيل';
    });
    el.video.addEventListener('waiting', () => showLoader(true, 'جاري التخزين المؤقت...'));
    el.video.addEventListener('loadedmetadata', updateResolutionHud);

    el.video.addEventListener('timeupdate', () => {
      const dur = el.video.duration;
      const cur = el.video.currentTime;
      el.timeCurr.textContent = formatTime(cur);
      if (isFinite(dur) && dur > 0) {
        el.timeDur.textContent = formatTime(dur);
        el.seekBar.value = String((cur / dur) * 100);
      } else {
        el.timeDur.textContent = 'LIVE';
        el.seekBar.value = '100';
      }
    });

    el.seekBar.addEventListener('input', () => {
      const dur = el.video.duration;
      if (isFinite(dur) && dur > 0) {
        el.video.currentTime = (Number(el.seekBar.value) / 100) * dur;
      }
    });

    el.playPauseBtn.addEventListener('click', () => {
      if (el.video.paused) el.video.play();
      else el.video.pause();
    });

    document.getElementById('seekBackBtn').addEventListener('click', () => {
      el.video.currentTime = Math.max(0, el.video.currentTime - 10);
    });
    document.getElementById('seekFwdBtn').addEventListener('click', () => {
      el.video.currentTime = el.video.currentTime + 10;
    });

    el.qualitySel.addEventListener('change', () => {
      if (hls) {
        hls.currentLevel = Number(el.qualitySel.value);
        window.R34Toast && window.R34Toast('تم تحديث إعداد الجودة');
      }
    });

    el.audioSel.addEventListener('change', () => {
      if (hls) hls.audioTrack = Number(el.audioSel.value);
    });

    el.aspectSel.addEventListener('change', () => {
      const v = el.aspectSel.value;
      if (v === 'contain') { el.video.style.objectFit = 'contain'; el.video.style.transform = 'none'; }
      else if (v === 'cover') { el.video.style.objectFit = 'cover'; el.video.style.transform = 'none'; }
      else if (v === 'fill') { el.video.style.objectFit = 'fill'; el.video.style.transform = 'none'; }
      else if (v === 'cinema') { el.video.style.objectFit = 'cover'; el.video.style.transform = 'scale(1.15)'; }
    });

    el.speedSel.addEventListener('change', () => {
      el.video.playbackRate = Number(el.speedSel.value);
    });

    document.getElementById('pipBtn').addEventListener('click', async () => {
      try {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else await el.video.requestPictureInPicture();
      } catch (_) {
        window.R34Toast && window.R34Toast('ميزة صورة داخل صورة غير مدعومة في هذا المتصفح');
      }
    });

    document.getElementById('fullscreenBtn').addEventListener('click', () => {
      if (!document.fullscreenElement) el.modal.requestFullscreen().catch(() => {});
      else document.exitFullscreen().catch(() => {});
    });

    document.getElementById('splitViewBtn').addEventListener('click', () => {
      const active = el.stage.classList.toggle('split-mode');
      if (active) {
        const secondaryUrl = currentItem?.url;
        if (secondaryUrl) loadSecondarySplit(secondaryUrl);
        window.R34Toast && window.R34Toast('تم تفعيل وضع الشاشة المنقسمة (Multi-View)');
      } else if (hlsSecondary) {
        hlsSecondary.destroy();
        hlsSecondary = null;
      }
    });

    el.favBtn.addEventListener('click', () => {
      if (!currentItem) return;
      const res = window.R34Vault.toggleFavorite(currentItem);
      updateFavButtonState();
      window.R34Toast && window.R34Toast(
        res.saved ? 'تم الحفظ في خزنة المفضلة الدائمة (لن تضيع عند تجديد الاشتراك)' : 'تمت الإزالة من المفضلة'
      );
      window.dispatchEvent(new CustomEvent('r34:favorites-changed'));
    });

    // External Subtitle Loader (.vtt / .srt)
    document.getElementById('loadSubBtn').addEventListener('click', () => el.subInput.click());
    el.subInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      let text = await file.text();
      if (file.name.toLowerCase().endsWith('.srt')) {
        text = 'WEBVTT\n\n' + text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
      }
      const blobUrl = URL.createObjectURL(new Blob([text], { type: 'text/vtt' }));
      Array.from(el.video.querySelectorAll('track')).forEach((t) => t.remove());
      const track = document.createElement('track');
      track.kind = 'subtitles';
      track.label = file.name;
      track.srclang = 'ar';
      track.src = blobUrl;
      track.default = true;
      el.video.appendChild(track);
      window.R34Toast && window.R34Toast(`تم تحميل ملف الترجمة: ${file.name}`);
    });

    // Keyboard & Remote Control Shortcuts
    document.addEventListener('keydown', (e) => {
      if (!el.modal.classList.contains('open')) return;
      if (e.key === 'Escape') close();
      else if (e.key === ' ') { e.preventDefault(); el.playPauseBtn.click(); }
      else if (e.key === 'ArrowRight') el.video.currentTime += 10;
      else if (e.key === 'ArrowLeft') el.video.currentTime = Math.max(0, el.video.currentTime - 10);
      else if (e.key.toLowerCase() === 'f') document.getElementById('fullscreenBtn').click();
    });
  }

  return { init, open, close };
})();
