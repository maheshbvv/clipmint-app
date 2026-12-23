/* Clipmint → Postgres. Saves every source video, clip, AI output and export through the API server.
   Best effort: if no API is reachable (e.g. GitHub Pages), the app keeps working offline. */
(function () {
  const w = window;
  function apiBase() {
    try { const s = localStorage.getItem('clipmint-api'); if (s) return String(s).replace(/\/+$/, ''); } catch {}
    if (w.CLIPMINT_API) return String(w.CLIPMINT_API).replace(/\/+$/, '');
    if (location.protocol.startsWith('http') && !/\.github\.io$/i.test(location.hostname)) return location.origin; // same-origin /api
    return '';
  }
  function ai() { try { return JSON.parse(localStorage.getItem('clipmint-ai') || 'null') || {}; } catch { return {}; } }
  function clipRow(c) {
    return {
      client_id: c.id, title: c.title, hook_text: c.hookText, start_s: c.start, end_s: c.end,
      score: c.score, why: c.why || '', caption: c.caption || '',
      hashtags: c.tags || [], keywords: c.kw || [], emojis: c.emo || [], sub_scores: c.sub || null,
      ai: c.ai || null, coaching: c.coach || null,
      research: c.research && !c.research.pending ? c.research : null,
      translation: c.translation || null, edits: c.edits || {},
      style: c.o || null, segments: c.segs || null, overlays: c.ov || null,
    };
  }

  let sourceId = null, sourcePromise = null, sourceFingerprint = '';
  let queue = Promise.resolve();
  const stats = { ok: 0, failed: 0, lastError: '' };

  async function call(method, path, body) {
    const base = apiBase();
    if (base === null) return null;
    const r = await fetch(base + '/api' + path, {
      method, headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!r.ok) {
      let msg = 'HTTP ' + r.status;
      try { const j = await r.json(); if (j && j.error) msg = j.error; } catch {}
      throw new Error(msg);
    }
    return r.json();
  }
  function enqueue(fn) {
    queue = queue.then(fn).then(() => { stats.ok++; }, (e) => {
      stats.failed++; stats.lastError = String(e && e.message || e);
      console.warn('[db] save skipped:', stats.lastError);
    });
    return queue;
  }
  function withSource(fn) {
    return enqueue(async () => {
      const id = sourcePromise ? await sourcePromise : null;
      if (!id) throw new Error('No source');
      return fn(id);
    });
  }

  const CMDB = {
    stats,
    /* Remember the current video and create/update its source row (transcript included). */
    source(file, meta = {}) {
      if (!file || !apiBase()) { sourcePromise = null; return; }
      const fp = `${file.name}|${file.size}|${file.lastModified || 0}`;
      if (fp === sourceFingerprint) { this.transcript(meta.transcript); return; }
      sourceFingerprint = fp; sourceId = null;
      const cfg = ai();
      sourcePromise = (async () => {
        const body = {
          fingerprint: fp, file_name: file.name, file_size: file.size, last_modified: file.lastModified || null,
          duration_s: meta.duration, language: meta.language || null,
          provider: meta.provider || cfg.provider || null, model: meta.model || cfg.model || null,
        };
        if (meta.transcript) body.transcript = meta.transcript;
        const res = await call('POST', '/sources', body);
        sourceId = res.source.id;
        return sourceId;
      })();
      // errors are reported by the next queued call; keep the attempt counted here
      sourcePromise.catch((e) => { stats.failed++; stats.lastError = String(e && e.message || e); console.warn('[db] source save skipped:', stats.lastError); sourcePromise = null; });
    },
    /* Update the saved transcript after fixes or a fresh transcription. */
    transcript(transcript) {
      if (!sourcePromise || !transcript) return;
      withSource((id) => call('PATCH', '/sources/' + id, { transcript }));
    },
    /* Upsert one clip with all its current data (captions, hashtags, edits, style, AI data). */
    clip(c) {
      if (!c || !sourcePromise) return;
      let row; try { row = clipRow(c); } catch { return; }
      withSource((id) => call('POST', '/clips', { source_id: id, clip: row }));
    },
    clips(list) {
      if (!Array.isArray(list) || !list.length || !sourcePromise) return;
      const rows = list.map(clipRow);
      withSource((id) => call('POST', '/clips', { source_id: id, clips: rows }));
    },
    /* Store an AI output (clip_pick, coach, translation, research) and log it on the clip. */
    ai(kind, c, data) {
      if (!kind || data == null || !sourcePromise) return;
      const cfg = ai();
      withSource((id) => call('POST', '/ai', {
        source_id: id, client_id: c ? c.id : null, kind, data,
        provider: cfg.provider || null, model: cfg.model || null,
      }));
    },
    /* Record a finished export. */
    exported(c, info = {}) {
      if (!c || !sourcePromise) return;
      withSource((id) => call('POST', '/exports', {
        source_id: id, client_id: c.id, file_name: info.file_name || null, format: info.format || null,
        aspect: info.aspect || null, width: info.width || null, height: info.height || null, size_bytes: info.size_bytes || null,
      }));
    },
    /* History: read saved sources and clips back from Postgres. */
    async listSources() { try { const j = await call('GET', '/sources'); return (j && j.sources) || []; } catch (e) { console.warn('[db] history sources skipped:', e.message || e); return []; } },
    async listClips(sourceId) { try { const j = await call('GET', '/clips' + (sourceId ? '?source_id=' + encodeURIComponent(sourceId) : '')); return (j && j.clips) || []; } catch (e) { console.warn('[db] history clips skipped:', e.message || e); return []; } },
    /* Wait for every queued save to finish (for tests and logging). */
    flush() { return queue; },
    /* Small check used by the app: is the API reachable? */
    async health() { try { const j = await call('GET', '/health'); return !!(j && j.db); } catch { return false; } },
  };
  w.CMDB = CMDB;
})();
