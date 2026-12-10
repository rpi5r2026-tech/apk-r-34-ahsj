/**
 * R-34 Playlist & Xtream Codes Engine
 * يدعم قوائم M3U / M3U8 (روابط أو ملفات محلية) و Xtream Codes API
 * ويحتوي على باقة تجريبية قانونية بدقة 4K و FHD لاختبار المشغل فوراً.
 */
window.R34Parser = (() => {
  function detectQuality(name = '', group = '') {
    const text = `${name} ${group}`.toUpperCase();
    if (/\b(4K|UHD|2160P?)\b/.test(text)) return '4K';
    if (/\b(FHD|1080P?|HEVC|H265)\b/.test(text)) return 'FHD';
    if (/\b(HD|720P?)\b/.test(text)) return 'HD';
    if (/\b(SD|480P?)\b/.test(text)) return 'SD';
    return 'HD';
  }

  function detectMediaType(url = '', group = '', name = '') {
    const u = url.toLowerCase();
    const g = `${group} ${name}`.toLowerCase();
    if (u.includes('/series/') || /مسلسل|series|s\d{1,2}\s*e\d{1,2}|الحلقة|موسم/i.test(g)) {
      return 'series';
    }
    if (u.includes('/movie/') || /\.(mp4|mkv|avi|mov)(\?|$)/i.test(u) || /أفلام|افلام|movie|vod|cinema|فيلم/i.test(g)) {
      return 'movie';
    }
    return 'live';
  }

  function parseM3U(m3uText) {
    const lines = m3uText.split(/\r?\n/);
    const items = [];
    let currentMeta = null;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      if (line.startsWith('#EXTINF:')) {
        const tvgId = (line.match(/tvg-id="([^"]*)"/i) || [])[1] || '';
        const logo = (line.match(/tvg-logo="([^"]*)"/i) || [])[1] || '';
        const group = (line.match(/group-title="([^"]*)"/i) || [])[1] || 'قنوات عامة';
        const commaIdx = line.lastIndexOf(',');
        const name = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : 'قناة بدون اسم';
        currentMeta = { tvgId, logo, category: group, name };
      } else if (!line.startsWith('#')) {
        if (currentMeta) {
          const type = detectMediaType(line, currentMeta.category, currentMeta.name);
          items.push({
            id: 'm3u_' + items.length,
            name: currentMeta.name,
            category: currentMeta.category || 'عام',
            logo: currentMeta.logo,
            tvgId: currentMeta.tvgId,
            url: line,
            type,
            quality: detectQuality(currentMeta.name, currentMeta.category)
          });
          currentMeta = null;
        }
      }
    }
    return items;
  }

  async function fetchM3UUrl(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('تعذر تحميل قائمة M3U — تأكد من الرابط أو إعدادات CORS');
    const text = await res.text();
    return parseM3U(text);
  }

  async function fetchXtream({ serverUrl, username, password }) {
    const base = serverUrl.replace(/\/+$/, '');
    const auth = `username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`;
    const api = `${base}/player_api.php?${auth}`;

    const infoRes = await fetch(api);
    if (!infoRes.ok) throw new Error('فشل الاتصال بسيرفر Xtream Codes');
    const info = await infoRes.json();
    if (!info.user_info || info.user_info.auth === 0) {
      throw new Error('بيانات الاشتراك غير صحيحة أو منتهية');
    }

    const [liveCats, vodCats, serCats, liveStreams, vodStreams, seriesList] = await Promise.all([
      fetch(`${api}&action=get_live_categories`).then((r) => r.json()).catch(() => []),
      fetch(`${api}&action=get_vod_categories`).then((r) => r.json()).catch(() => []),
      fetch(`${api}&action=get_series_categories`).then((r) => r.json()).catch(() => []),
      fetch(`${api}&action=get_live_streams`).then((r) => r.json()).catch(() => []),
      fetch(`${api}&action=get_vod_streams`).then((r) => r.json()).catch(() => []),
      fetch(`${api}&action=get_series`).then((r) => r.json()).catch(() => [])
    ]);

    const catMap = (arr) => {
      const m = {};
      (Array.isArray(arr) ? arr : []).forEach((c) => { m[c.category_id] = c.category_name; });
      return m;
    };

    const lMap = catMap(liveCats);
    const vMap = catMap(vodCats);
    const sMap = catMap(serCats);

    const items = [];

    (Array.isArray(liveStreams) ? liveStreams : []).forEach((s) => {
      const cat = lMap[s.category_id] || 'بث مباشر';
      items.push({
        id: 'xt_live_' + s.stream_id,
        streamId: s.stream_id,
        name: s.name || 'قناة',
        category: cat,
        logo: s.stream_icon || '',
        tvgId: s.epg_channel_id || '',
        url: `${base}/live/${username}/${password}/${s.stream_id}.m3u8`,
        type: 'live',
        quality: detectQuality(s.name, cat)
      });
    });

    (Array.isArray(vodStreams) ? vodStreams : []).forEach((m) => {
      const cat = vMap[m.category_id] || 'أفلام';
      const ext = m.container_extension || 'mp4';
      items.push({
        id: 'xt_vod_' + m.stream_id,
        streamId: m.stream_id,
        name: m.name || 'فيلم',
        category: cat,
        logo: m.stream_icon || '',
        tvgId: '',
        url: `${base}/movie/${username}/${password}/${m.stream_id}.${ext}`,
        type: 'movie',
        rating: m.rating || '',
        quality: detectQuality(m.name, cat)
      });
    });

    (Array.isArray(seriesList) ? seriesList : []).forEach((ser) => {
      const cat = sMap[ser.category_id] || 'مسلسلات';
      items.push({
        id: 'xt_ser_' + ser.series_id,
        seriesId: ser.series_id,
        xtreamConfig: { base, username, password },
        name: ser.name || 'مسلسل',
        category: cat,
        logo: ser.cover || '',
        tvgId: '',
        url: '',
        type: 'series',
        rating: ser.rating || '',
        plot: ser.plot || '',
        quality: detectQuality(ser.name, cat)
      });
    });

    return { items, userInfo: info.user_info };
  }

  async function fetchXtreamSeriesEpisodes(item) {
    if (item.episodes && item.episodes.length) return item.episodes;
    if (!item.xtreamConfig || !item.seriesId) return [];
    const { base, username, password } = item.xtreamConfig;
    const url = `${base}/player_api.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&action=get_series_info&series_id=${item.seriesId}`;
    const res = await fetch(url);
    const data = await res.json();
    const episodes = [];
    if (data && data.episodes) {
      Object.entries(data.episodes).forEach(([seasonNum, epArr]) => {
        (epArr || []).forEach((ep) => {
          const ext = ep.container_extension || 'mp4';
          episodes.push({
            season: seasonNum,
            episodeNum: ep.episode_num,
            title: ep.title || `الموسم ${seasonNum} - الحلقة ${ep.episode_num}`,
            url: `${base}/series/${username}/${password}/${ep.id}.${ext}`
          });
        });
      });
    }
    return episodes;
  }

  // Built-in Legal 4K & FHD Test Streams so the user can test R-34 immediately
  function getDemoCatalog() {
    return [
      {
        id: 'demo_live_1',
        name: 'R-34 UHD 4K Showcase Live',
        category: 'قنوات 4K تجريبية',
        tvgId: 'r34.4k.showcase',
        logo: '',
        url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
        type: 'live',
        quality: '4K'
      },
      {
        id: 'demo_live_2',
        name: 'قناة الرياضة التجريبية Sport 1 4K',
        category: 'رياضة',
        tvgId: 'sport.1.uhd',
        logo: '',
        url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
        type: 'live',
        quality: '4K'
      },
      {
        id: 'demo_live_3',
        name: 'قناة الأخبار المباشرة News HD',
        category: 'أخبار',
        tvgId: 'news.hd.demo',
        logo: '',
        url: 'https://cph-p2p-msl.akamaized.net/hls/live/2000341/test/master.m3u8',
        type: 'live',
        quality: 'FHD'
      },
      {
        id: 'demo_live_4',
        name: 'قناة الوثائقيات Nature UHD',
        category: 'وثائقي',
        tvgId: 'nature.uhd',
        logo: '',
        url: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
        type: 'live',
        quality: '4K'
      },
      {
        id: 'demo_mov_1',
        name: 'Tears of Steel (4K Cinema HDR)',
        category: 'أفلام خيال علمي 4K',
        tvgId: 'movie.tears.of.steel',
        logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Tos-poster.png/440px-Tos-poster.png',
        url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
        type: 'movie',
        quality: '4K'
      },
      {
        id: 'demo_mov_2',
        name: 'Big Buck Bunny (4K Ultra HD)',
        category: 'أفلام عائلية وأنيميشن',
        tvgId: 'movie.big.buck.bunny',
        logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/Big_buck_bunny_poster_big.jpg/440px-Big_buck_bunny_poster_big.jpg',
        url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
        type: 'movie',
        quality: '4K'
      },
      {
        id: 'demo_mov_3',
        name: 'Sintel — فيلم فانتازيا سينمائي FHD',
        category: 'أفلام مغامرة',
        tvgId: 'movie.sintel',
        logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/Sintel_poster.jpg/440px-Sintel_poster.jpg',
        url: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
        type: 'movie',
        quality: 'FHD'
      },
      {
        id: 'demo_ser_1',
        name: 'مسلسل الفضاء التجريبي — Cosmic Horizon 4K',
        category: 'مسلسلات خيال علمي',
        tvgId: 'series.cosmic.horizon',
        logo: '',
        url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
        type: 'series',
        quality: '4K',
        plot: 'مسلسل تجريبي متعدد الحلقات لاختبار نظام المسلسلات وحفظ نقطة التوقف والمفضلة الدائمة في R-34.',
        episodes: [
          { season: 1, episodeNum: 1, title: 'الموسم 1 - الحلقة 1: بداية الرحلة (4K)', url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' },
          { season: 1, episodeNum: 2, title: 'الموسم 1 - الحلقة 2: أفق الحدث (4K)', url: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8' },
          { season: 1, episodeNum: 3, title: 'الموسم 1 - الحلقة 3: العودة للأرض (FHD)', url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8' }
        ]
      }
    ];
  }

  return {
    parseM3U,
    fetchM3UUrl,
    fetchXtream,
    fetchXtreamSeriesEpisodes,
    getDemoCatalog,
    detectQuality
  };
})();
