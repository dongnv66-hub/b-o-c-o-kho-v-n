class ConversationWatcher {
  constructor(bridge, options = {}) {
    this.bridge = bridge;
    this.alertKeywords = (options.alertKeywords || process.env.ALERT_KEYWORDS || '')
      .split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
    this.watchedConvos = new Map();
    this.alerts = [];
    this.maxAlerts = 100;
  }

  async scanConversations(page) {
    const convos = await page.evaluate(() => {
      const results = [];
      for (const c of document.querySelectorAll('[data-id]')) {
        const name = c.querySelector('[class*="truncate"], [class*="name"], .conv-name-text');
        const badge = c.querySelector('.conv-badge, [class*="badge"], [class*="unread"]');
        const lastMsg = c.querySelector('[class*="last-msg"], [class*="subtitle"], [class*="preview"]');
        results.push({
          id: c.getAttribute('data-id'),
          name: name ? name.textContent.trim() : '',
          unread: badge ? (parseInt(badge.textContent.trim()) || 0) : 0,
          preview: lastMsg ? lastMsg.textContent.trim() : '',
        });
      }
      return results;
    });

    const alerts = [];
    for (const conv of convos) {
      const keywordHit = this._checkKeywords(conv.preview);
      if (keywordHit) {
        alerts.push({
          type: 'keyword',
          conversation: conv.name,
          keyword: keywordHit,
          preview: conv.preview,
          time: new Date().toISOString(),
        });
      }

      const prev = this.watchedConvos.get(conv.id);
      if (prev && conv.unread > 0 && conv.unread > (prev.unread || 0)) {
        alerts.push({
          type: 'new_messages',
          conversation: conv.name,
          count: conv.unread,
          time: new Date().toISOString(),
        });
      }

      this.watchedConvos.set(conv.id, conv);
    }

    for (const a of alerts) {
      this.alerts.push(a);
    }
    if (this.alerts.length > this.maxAlerts) {
      this.alerts = this.alerts.slice(-this.maxAlerts);
    }

    return { conversations: convos.length, alerts };
  }

  async analyzeConversation(page, convId) {
    const el = await page.$(`[data-id="${convId}"]`);
    if (!el) return null;

    await el.click();
    await new Promise(r => setTimeout(r, 1500));

    const messages = await page.evaluate(() => {
      const msgs = document.querySelectorAll('[data-id][class*="msg"], [class*="message-view"], [id*="msg"]');
      const results = [];
      for (const m of msgs) {
        const text = m.querySelector('[class*="content"], [class*="text"], .message-content');
        const isOwn = m.classList.contains('me') ||
          m.querySelector('[class*="my-msg"], [class*="self"]') !== null;
        if (text && text.textContent.trim()) {
          results.push({
            from: isOwn ? 'bot' : 'them',
            text: text.textContent.trim(),
          });
        }
      }
      return results.slice(-20);
    });

    if (messages.length === 0) return null;

    const analysis = await this.bridge.analyzeConversation(
      messages.map(m => `[${m.from}] ${m.text}`)
    );

    return { convId, messages: messages.length, analysis };
  }

  getAlerts(since = null) {
    if (!since) return this.alerts.slice(-20);
    return this.alerts.filter(a => new Date(a.time) > new Date(since));
  }

  getSummary() {
    return {
      total_conversations: this.watchedConvos.size,
      conversations: [...this.watchedConvos.values()].map(c => ({
        name: c.name,
        unread: c.unread,
      })).filter(c => c.unread > 0),
      recent_alerts: this.alerts.slice(-5),
    };
  }

  _checkKeywords(text) {
    if (!text) return null;
    const lower = text.toLowerCase();
    return this.alertKeywords.find(k => lower.includes(k)) || null;
  }

  getTools() {
    return [
      {
        name: 'get_monitor_summary',
        description: 'Xem tổng hợp giám sát Zalo: cuộc trò chuyện, tin chưa đọc, cảnh báo.',
        input_schema: { type: 'object', properties: {}, required: [] },
        _handler: async () => this.getSummary(),
      },
      {
        name: 'get_alerts',
        description: 'Xem cảnh báo từ Zalo monitor.',
        input_schema: {
          type: 'object',
          properties: {
            count: { type: 'number', description: 'Số cảnh báo cần xem (mặc định 10)' },
          },
          required: [],
        },
        _handler: async (input) => ({ alerts: this.alerts.slice(-(input.count || 10)) }),
      },
    ];
  }
}

module.exports = { ConversationWatcher };
