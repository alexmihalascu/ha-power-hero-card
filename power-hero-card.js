/**
 * Power Hero Card — card compact de consum pentru Home Assistant
 *
 * Valoarea curentă e desenată peste un grafic construit din istoricul real al
 * entității, cerut prin recorder. Pragurile de severitate colorează graficul,
 * ca starea să se vadă fără să citești cifra.
 */

const VERSION = '1.1.0';

const TONURI = {
  ok:      { rgb: [ 74, 168, 118] },
  atentie: { rgb: [214, 158,  46] },
  rau:     { rgb: [212,  82,  82] },
};

class PowerHeroCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._built = false;
    this._istoric = [];
    this._cerere = null;
    this._ultimaCerere = 0;
  }

  setConfig(config) {
    if (!config || !config.entity) {
      throw new Error('Trebuie o entitate. Exemplu: entity: sensor.server_current_consumption');
    }
    this._config = {
      name: null,
      hours: 6,
      severity: { atentie: 80, rau: 150 },
      toggle: null,
      stats: [],
      problem: null,
      ...config,
    };
    this._built = false;
    this._istoric = [];
  }

  getCardSize() { return 5; }

  static getStubConfig() {
    return { type: 'custom:power-hero-card', entity: 'sensor.power' };
  }

  disconnectedCallback() {
    if (this._timer) clearInterval(this._timer);
  }

  set hass(hass) {
    const primul = !this._hass;
    this._hass = hass;
    if (!this._config) return;
    if (!this._built) this._build();
    if (primul) {
      this._ia();
      // istoricul se reimprospateaza rar; starea curenta vine oricum prin websocket
      this._timer = setInterval(() => this._ia(), 120000);
    }
    this._update();
  }

  /* ---------- utilitare ---------- */

  _st(id) { return id && this._hass ? this._hass.states[id] : undefined; }

  _val(id) {
    const s = this._st(id);
    if (!s || s.state === 'unknown' || s.state === 'unavailable') return null;
    const v = Number(s.state);
    return Number.isFinite(v) ? v : null;
  }

  _ton(v) {
    const sev = this._config.severity || {};
    if (v == null) return 'ok';
    if (sev.rau != null && v >= sev.rau) return 'rau';
    if (sev.atentie != null && v >= sev.atentie) return 'atentie';
    return 'ok';
  }

  get _reduced() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /* ---------- istoric ---------- */

  async _ia() {
    if (!this._hass || this._cerere) return;
    const acum = Date.now();
    if (acum - this._ultimaCerere < 30000 && this._istoric.length) return;
    this._ultimaCerere = acum;
    const start = new Date(acum - this._config.hours * 3600000).toISOString();
    try {
      this._cerere = this._hass.callWS({
        type: 'history/history_during_period',
        start_time: start,
        end_time: new Date(acum).toISOString(),
        entity_ids: [this._config.entity],
        minimal_response: true,
        no_attributes: true,
      });
      const r = await this._cerere;
      const serie = (r && r[this._config.entity]) || [];
      this._istoric = serie
        .map((p) => ({ t: p.lu ? p.lu * 1000 : Date.parse(p.last_updated), v: Number(p.s ?? p.state) }))
        .filter((p) => Number.isFinite(p.v) && Number.isFinite(p.t));
      this._deseneaza();
    } catch (e) {
      // fara istoric, cardul ramane functional; graficul doar nu apare
      this._istoric = [];
    } finally {
      this._cerere = null;
    }
  }

  /* ---------- structura ---------- */

  _build() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; }

        ha-card {
          position: relative; overflow: hidden; padding: 0;
          --ton: 74,168,118;
        }

        .grafic {
          position: absolute; left: 0; right: 0; bottom: 0;
          height: 62%;
          pointer-events: none;
        }
        svg { width: 100%; height: 100%; display: block; }
        .arie { fill: rgba(var(--ton), 0.16); transition: fill 500ms ease; }
        .linie {
          fill: none; stroke: rgb(var(--ton)); stroke-width: 2;
          stroke-linejoin: round; stroke-linecap: round;
          transition: stroke 500ms ease;
        }
        .capat { fill: rgb(var(--ton)); transition: fill 500ms ease; }
        .capat-halou { fill: rgb(var(--ton)); opacity: 0.28; }
        ha-card.viu .capat-halou { animation: puls 2.2s ease-in-out infinite; }
        @keyframes puls {
          0%, 100% { r: 4; opacity: 0.30; }
          50%      { r: 9; opacity: 0.06; }
        }

        .continut { position: relative; padding: 16px; }

        header { display: flex; align-items: flex-start; gap: 10px; }
        .titlu {
          font-size: 0.94rem; font-weight: 600; color: var(--primary-text-color);
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .sub { font-size: 0.74rem; color: var(--secondary-text-color); }

        .comutator {
          margin-left: auto; flex: none;
          width: 40px; height: 40px; border: none; border-radius: 50%;
          background: var(--secondary-background-color);
          color: var(--secondary-text-color);
          cursor: pointer; display: grid; place-items: center;
          transition: background 220ms ease, color 220ms ease;
        }
        .comutator.pornit { background: rgb(var(--ton)); color: #fff; }
        .comutator:focus-visible { outline: 2px solid rgb(var(--ton)); outline-offset: 2px; }

        .valoare {
          margin-top: 6px;
          font-size: 2.5rem; font-weight: 300; line-height: 1;
          letter-spacing: -0.03em; color: var(--primary-text-color);
          font-variant-numeric: tabular-nums;
        }
        .valoare .u { font-size: 1rem; font-weight: 400; opacity: 0.55; margin-left: 3px; }

        .problema {
          display: none; align-items: center; gap: 6px;
          margin-top: 8px; padding: 5px 10px; border-radius: 999px;
          background: rgba(212,82,82,0.16); color: rgb(212,82,82);
          font-size: 0.74rem; width: fit-content;
        }
        ha-card.problema-activa .problema { display: flex; }
        .problema ha-icon { --mdc-icon-size: 15px; }

        .stats {
          position: relative;
          display: grid; grid-template-columns: repeat(auto-fit, minmax(72px, 1fr));
          gap: 8px; margin-top: 74px;
          padding: 8px 10px; margin-left: -10px; margin-right: -10px;
          border-radius: 10px;
          /* cifrele stau peste grafic; fara acest strat, zonele dense le inghit */
          background: color-mix(in srgb, var(--card-background-color) 78%, transparent);
          backdrop-filter: blur(3px);
        }
        .stat { min-width: 0; cursor: pointer; }
        .sv {
          font-size: 0.92rem; font-weight: 600; color: var(--primary-text-color);
          font-variant-numeric: tabular-nums;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .sv i { font-size: 0.64rem; font-weight: 400; font-style: normal; opacity: 0.6; }
        .sl {
          font-size: 0.63rem; color: var(--secondary-text-color);
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }

        .hide { display: none !important; }
        .err { padding: 16px; color: var(--error-color, #db4437); }

        @media (prefers-reduced-motion: reduce) {
          .capat-halou { animation: none !important; }
        }
      </style>

      <ha-card>
        <div class="grafic">
          <svg preserveAspectRatio="none" viewBox="0 0 300 100">
            <path class="arie"></path>
            <path class="linie"></path>
            <circle class="capat-halou" r="4"></circle>
            <circle class="capat" r="3"></circle>
          </svg>
        </div>

        <div class="continut">
          <header>
            <div>
              <div class="titlu"></div>
              <div class="sub"></div>
            </div>
            <button class="comutator hide" title="Pornire / oprire">
              <ha-icon icon="mdi:power"></ha-icon>
            </button>
          </header>

          <div class="valoare"></div>

          <div class="problema">
            <ha-icon icon="mdi:alert-octagon"></ha-icon><span class="problema-text"></span>
          </div>

          <div class="stats"></div>
        </div>
      </ha-card>
    `;

    const $ = (s) => this.shadowRoot.querySelector(s);
    this._el = {
      card: $('ha-card'), titlu: $('.titlu'), sub: $('.sub'),
      comutator: $('.comutator'), valoare: $('.valoare'),
      problema: $('.problema-text'),
      stats: $('.stats'),
      svg: $('svg'), arie: $('.arie'), linie: $('.linie'),
      capat: $('.capat'), halou: $('.capat-halou'),
    };

    this._el.comutator.addEventListener('click', () => {
      const id = this._config.toggle;
      const s = this._st(id);
      if (!s) return;
      const dom = id.split('.')[0];
      this._hass.callService(dom, s.state === 'on' ? 'turn_off' : 'turn_on', { entity_id: id });
      if (navigator.vibrate) navigator.vibrate(8);
    });

    this._built = true;
  }

  /* ---------- actualizare ---------- */

  _update() {
    const cfg = this._config;
    const s = this._st(cfg.entity);
    const el = this._el;

    if (!s) {
      this.shadowRoot.querySelector('.continut').innerHTML =
        `<div class="err">Entitatea <b>${cfg.entity}</b> nu există.</div>`;
      return;
    }

    const v = this._val(cfg.entity);
    const ton = this._ton(v);
    el.card.style.setProperty('--ton', TONURI[ton].rgb.join(','));

    el.titlu.textContent = cfg.name || s.attributes.friendly_name || cfg.entity;

    const com = this._st(cfg.toggle);
    el.comutator.classList.toggle('hide', !com);
    if (com) {
      el.comutator.classList.toggle('pornit', com.state === 'on');
      el.sub.textContent = com.state === 'on' ? 'Pornit' : 'Oprit';
    } else {
      el.sub.textContent = `ultimele ${cfg.hours} ore`;
    }

    const u = s.attributes.unit_of_measurement || '';
    el.valoare.innerHTML = v == null
      ? '<span class="u">indisponibil</span>'
      : `${v.toFixed(v < 10 ? 1 : 0)}<span class="u">${u}</span>`;

    // graficul pulseaza doar cand chiar curge consum
    el.card.classList.toggle('viu', v != null && v > 0 && !this._reduced);

    const prob = this._st(cfg.problem);
    const activa = !!prob && prob.state === 'on';
    el.card.classList.toggle('problema-activa', activa);
    if (activa) {
      el.problema.textContent = prob.attributes.friendly_name || 'Problemă';
    }

    // punctul curent completeaza seria intre doua cereri de istoric
    if (v != null) {
      const ultim = this._istoric[this._istoric.length - 1];
      if (!ultim || Date.now() - ultim.t > 5000) {
        this._istoric.push({ t: Date.now(), v });
        const limita = Date.now() - cfg.hours * 3600000;
        while (this._istoric.length && this._istoric[0].t < limita) this._istoric.shift();
      }
    }

    this._deseneaza();
    this._stats();
  }

  /* Un senzor de putere raporteaza des si neregulat. Desenat punct cu punct,
     graficul devine o masa zimtata. Il grupez in intervale egale de timp si
     iau media pe interval, ca linia sa ramana citibila. */
  _netezeste(pts, tinta = 90) {
    if (pts.length <= tinta) return pts;
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
    const dt = Math.max(1, t1 - t0) / tinta;
    const cos = [];
    let idx = 0;
    for (let i = 0; i < tinta; i++) {
      const pana = t0 + (i + 1) * dt;
      let suma = 0, n = 0;
      while (idx < pts.length && pts[idx].t < pana) { suma += pts[idx].v; n++; idx++; }
      if (n) cos.push({ t: t0 + (i + 0.5) * dt, v: suma / n });
    }
    const ultim = pts[pts.length - 1];
    if (!cos.length || cos[cos.length - 1].t < ultim.t) cos.push(ultim);
    return cos;
  }

  _deseneaza() {
    const el = this._el;
    const pts = this._netezeste(this._istoric);
    if (!el || !el.svg) return;
    if (pts.length < 2) {
      el.arie.setAttribute('d', '');
      el.linie.setAttribute('d', '');
      el.capat.setAttribute('r', '0');
      el.halou.setAttribute('r', '0');
      return;
    }

    const W = 300, H = 100;
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
    const dt = Math.max(1, t1 - t0);
    let min = Infinity, max = -Infinity;
    for (const p of pts) { if (p.v < min) min = p.v; if (p.v > max) max = p.v; }
    // o serie plata ar iesi lipita de margine
    if (max - min < 1e-6) { max = min + 1; }
    const pad = (max - min) * 0.12;
    min -= pad; max += pad;

    const x = (t) => ((t - t0) / dt) * W;
    const y = (v) => H - ((v - min) / (max - min)) * H;

    let d = '';
    pts.forEach((p, i) => { d += `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`; });
    el.linie.setAttribute('d', d);
    el.arie.setAttribute('d', `${d}L${W},${H}L0,${H}Z`);

    const ul = pts[pts.length - 1];
    el.capat.setAttribute('cx', x(ul.t).toFixed(1));
    el.capat.setAttribute('cy', y(ul.v).toFixed(1));
    el.capat.setAttribute('r', '3');
    el.halou.setAttribute('cx', x(ul.t).toFixed(1));
    el.halou.setAttribute('cy', y(ul.v).toFixed(1));
    if (!el.card.classList.contains('viu')) el.halou.setAttribute('r', '0');
    else el.halou.setAttribute('r', '4');
  }

  _stats() {
    const lista = this._config.stats || [];
    const wrap = this._el.stats;
    wrap.innerHTML = '';
    lista.forEach((raw) => {
      const item = typeof raw === 'string' ? { entity: raw } : raw;
      const s = this._st(item.entity);
      if (!s) return;
      let val;
      try {
        val = this._hass.formatEntityState ? this._hass.formatEntityState(s) : null;
      } catch (e) { val = null; }
      if (!val) val = s.state + (s.attributes.unit_of_measurement || '');
      const nume = item.name || s.attributes.friendly_name || item.entity;
      const d = document.createElement('div');
      d.className = 'stat';
      d.innerHTML = `<div class="sv">${val}</div><div class="sl">${nume}</div>`;
      d.addEventListener('click', () => this.dispatchEvent(new CustomEvent('hass-more-info', {
        detail: { entityId: item.entity }, bubbles: true, composed: true,
      })));
      wrap.appendChild(d);
    });
    wrap.classList.toggle('hide', !wrap.children.length);
  }
}

customElements.define('power-hero-card', PowerHeroCard);

window.customCards = window.customCards || [];
window.customCards.push({
  type: 'power-hero-card',
  name: 'Power Hero Card',
  description: 'Consum curent peste un grafic construit din istoricul real al entității',
  preview: true,
});

console.info(`%c POWER-HERO-CARD %c v${VERSION} `,
  'color:#fff;background:#4aa876;font-weight:700',
  'color:#4aa876;background:#eaf7f0');
