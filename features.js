/* Peringatan hampir outspec & cek salah ketik */
document.addEventListener('DOMContentLoaded', () => {
  const app = window.__app;
  if (!app) return;
  const NEAR = 0.10; // 10% dari rentang di tiap ujung
  const css = document.createElement('style');
  css.textContent = `
  .measure-input.spec-near{background:rgba(255,196,0,.22);box-shadow:0 0 0 2px #E6A700}
  .near-note{margin-top:12px;padding:10px 12px;border-radius:14px;background:rgba(255,196,0,.18);color:var(--label);font-size:13.5px;text-align:left}`;
  document.head.appendChild(css);

  const has = v => typeof v === 'number' && !Number.isNaN(v);
  const isNear = (v, s) => {
    if (!s || !has(s.min) || !has(s.max) || v < s.min || v > s.max) return false;
    const margin = (s.max - s.min) * NEAR + 1e-9;
    return v - s.min <= margin || s.max - v <= margin;
  };
  // Terlalu jauh: lebih dari satu kali lebar rentang di luar batas
  const isTypo = (v, s) => {
    if (!s) return false;
    if (has(s.min) && has(s.max) && s.max > s.min) {
      const width = s.max - s.min;
      return v < s.min - width || v > s.max + width;
    }
    return (has(s.min) && v < s.min * 0.5) || (has(s.max) && v > s.max * 1.5);
  };

  const live = app.validateInputLive.bind(app);
  app.validateInputLive = input => {
    live(input);
    const s = app.storage.getActiveProfile().standards[input.dataset.param];
    input.classList.toggle('spec-near', isNear(parseFloat(input.value), s));
  };

  const calculate = app.handleCalculate.bind(app);
  app.handleCalculate = () => {
    const standards = app.storage.getActiveProfile().standards, suspects = [];
    const inputs = [...app.dom.measureBody.querySelectorAll('.measure-input')];
    if (inputs.every(i => i.value.trim() !== '')) inputs.forEach(i => {
      if (isTypo(parseFloat(i.value), standards[i.dataset.param]))
        suspects.push(i.dataset.param + ' titik ' + String.fromCharCode(65 + Number(i.dataset.idx)) + ': ' + i.value);
    });
    if (!suspects.length) return calculate();
    app.setKeypad(false);
    if (document.activeElement) document.activeElement.blur();
    app.openSheet('Cek lagi angkanya', '<p>Angka berikut jauh dari standar, mungkin salah ketik:</p><p><b>'
      + suspects.map(esc).join('<br>') + '</b></p><button class="btn btn-primary" id="typoFix">Perbaiki</button>'
      + '<button class="btn" id="typoGo" style="margin-top:10px">Angka sudah benar, hitung</button>', body => {
      body.querySelector('#typoFix').addEventListener('click', () => app.closeSheet());
      body.querySelector('#typoGo').addEventListener('click', () => { app.closeSheet(); calculate(); });
    });
  };

  const render = app.renderResult.bind(app);
  app.renderResult = data => {
    render(data);
    const card = document.getElementById('liveResultCard');
    const standards = data.standards || app.storage.getActiveProfile().standards;
    const near = Object.keys(data.results).filter(k => isNear(data.results[k], standards[k]));
    Object.entries(data.inputs.measurements).forEach(([param, values]) => {
      if (!near.includes(param) && values.some(v => isNear(v, standards[param]))) near.push(param);
    });
    if (card && near.length) card.querySelector('.result-status')
      .insertAdjacentHTML('beforeend', '<div class="near-note"><b>Hampir outspec:</b> ' + esc(near.join(', ')) + '</div>');
  };

  const esc = v => String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
});
