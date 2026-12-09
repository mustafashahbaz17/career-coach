// Stand-in for https://embed.zopyop.ai/voice-agent-sdk.js in local tests (same event names and payloads).
(function () {
  class VoiceAgent {
    constructor(o) { this.o = o; this.h = {}; this.t = []; this.level = 0; window.__voice = window.__voice || { calls: [], stops: 0 }; }
    on(e, cb) { (this.h[e] = this.h[e] || []).push(cb); }
    emit(e, p) { (this.h[e] || []).forEach((cb) => cb(p)); }
    later(ms, f) { this.t.push(setTimeout(f, ms)); }
    async start(agentId, opts) {
      const mode = window.__voiceMode || 'ok';
      window.__voice.calls.push({ agentId, vars: opts.variableValues, token: this.o.embedToken });
      if (window.__voiceStartDelay) await new Promise((r) => setTimeout(r, window.__voiceStartDelay));
      if (mode === 'deny') { this.later(50, () => this.emit('error', { code: 'mic-denied', message: 'Permission denied' })); return; }
      this.later(200, () => { this.talking = true; window.__voice.speechStarts = (window.__voice.speechStarts || 0) + 1; this.emit('speech-start') });
      const readMs = window.__voiceReadMs || 1400;
      this.later(readMs, () => { this.talking = false; this.emit('speech-end') });
      if (mode === 'silent') return;
      const words = (window.__voiceSay || ['I organised our society', 'I organised our society fundraiser and we raised 60,000 rupees.']);
      words.forEach((w, i) => this.later(readMs + 300 + i * 400, () => this.emit('message', { type: 'transcript', role: 'user', text: w, final: i === words.length - 1 })));
      this.later(readMs + 200, () => this.emit('message', { type: 'transcript', role: 'assistant', text: 'Thank you.', final: true }));
    }
    stop() { this.t.forEach(clearTimeout); this.t = []; this.talking = false; window.__voice.stops++; this.emit('call-end', { reason: 'stopped' }); }
    getAudioBands() { const l = this.talking ? 0.5 + 0.4 * Math.sin(Date.now() / 90) : 0; return { bands: new Array(24).fill(l), level: l }; }
  }
  window.VoiceAgentSDK = { VoiceAgent };
})();
