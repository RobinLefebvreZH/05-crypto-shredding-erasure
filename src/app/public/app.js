// Local interface for the crypto-shredding pilot. All data is rendered with textContent,
// never as HTML, so no value entered in the form can run as code.

const TOKEN = document.querySelector('meta[name="session-token"]').content;
let EXPLORER = 'https://sepolia.etherscan.io';

async function api(path, body) {
  const res = await fetch(`/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'X-Session-Token': TOKEN, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}

function el(tag, text, attrs = {}) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

function txLink(hash) {
  return el('a', `${hash.slice(0, 10)}…`, { href: `${EXPLORER}/tx/${hash}`, target: '_blank', rel: 'noopener noreferrer' });
}

function setStatus(node, text, kind = '') {
  node.textContent = text;
  node.className = `status ${kind}`;
}

function shortDate(iso) {
  return new Date(iso).toLocaleDateString('de-CH', { timeZone: 'UTC' });
}

function randomId() {
  const a = new Uint8Array(4);
  crypto.getRandomValues(a);
  return `test-${Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

function detailRow(tbody, after, build) {
  if (after.nextSibling?.classList?.contains('detail')) after.nextSibling.remove();
  const tr = el('tr', undefined, { class: 'detail' });
  const td = el('td', undefined, { colspan: '4' });
  build(td);
  tr.append(td);
  after.after(tr);
}

async function busy(button, fn) {
  button.disabled = true;
  try { await fn(); } finally { button.disabled = false; }
}

async function renderRecords() {
  const list = await api('records');
  const table = document.getElementById('records');
  const tbody = table.querySelector('tbody');
  tbody.replaceChildren();
  table.hidden = list.length === 0;
  document.getElementById('empty').hidden = list.length > 0;

  for (const r of list) {
    const tr = el('tr');
    tr.append(el('td', r.subjectId));
    const ended = new Date(r.retentionEndsAt) <= new Date();
    tr.append(el('td', r.relationshipActive ? 'relationship active' : `${shortDate(r.retentionEndsAt)}${ended ? ' (ended)' : ''}`));
    const chain = el('td');
    if (r.setTx) chain.append(txLink(r.setTx));
    else chain.append(el('span', 'not written', { class: 'error' }));
    tr.append(chain);

    const actions = el('td', undefined, { class: 'actions' });
    const view = el('button', 'view');
    const check = el('button', 'check');
    const erase = el('button', 'request erasure', { class: 'danger' });
    actions.append(view, check);
    if (!r.setTx) {
      const write = el('button', 'write on-chain');
      write.onclick = () => busy(write, async () => {
        try { await api(`records/${r.ref}/write`, {}); await renderRecords(); }
        catch (e) { detailRow(tbody, tr, (td) => td.append(el('span', e.message, { class: 'error' }))); }
      });
      actions.append(write);
    }
    actions.append(erase);
    tr.append(actions);
    tbody.append(tr);

    view.onclick = () => busy(view, async () => {
      try {
        const rec = await api(`records/${r.ref}/view`, {});
        detailRow(tbody, tr, (td) => {
          td.append(el('div', `Name: ${rec.name}`), el('div', `Domicile: ${rec.domicile}`), el('div', `Document number: ${rec.documentNumber}`));
        });
      } catch (e) { detailRow(tbody, tr, (td) => td.append(el('span', e.message, { class: 'error' }))); }
    });

    check.onclick = () => busy(check, async () => {
      try {
        const c = await api(`records/${r.ref}/check`, {});
        const text = !c.onChain ? 'No commitment on-chain for this investor.'
          : c.matches ? 'On-chain commitment matches the encrypted record.' : 'On-chain commitment does NOT match the record.';
        detailRow(tbody, tr, (td) => {
          const name = el('div', 'Registry name: ');
          name.append(el('code', r.registryName));
          td.append(el('div', text, { class: c.onChain && c.matches ? 'ok' : 'error' }), name);
        });
      } catch (e) { detailRow(tbody, tr, (td) => td.append(el('span', e.message, { class: 'error' }))); }
    });

    erase.onclick = () => busy(erase, async () => {
      if (!confirm(`Erase ${r.subjectId}? If no retention duty applies, the key is destroyed for good and the record can never be read again.`)) return;
      try {
        const res = await api(`records/${r.ref}/erase`, {});
        if (res.status === 'retained') {
          const until = res.until ? ` until ${shortDate(res.until)}` : '';
          detailRow(tbody, tr, (td) => td.append(el('span', `Refused: ${res.reason}${until}.`, { class: 'error' })));
          return;
        }
        await renderRecords();
        await renderReceipts();
      } catch (e) { detailRow(tbody, tr, (td) => td.append(el('span', e.message, { class: 'error' }))); }
    });
  }
}

async function renderReceipts() {
  const list = await api('receipts');
  const table = document.getElementById('receipt-table');
  const tbody = table.querySelector('tbody');
  tbody.replaceChildren();
  table.hidden = list.length === 0;
  document.getElementById('no-receipts').hidden = list.length > 0;
  for (const r of list.slice().reverse()) {
    const tr = el('tr');
    const ref = el('td');
    ref.append(el('code', `${r.subjectRef.slice(0, 16)}…`));
    tr.append(ref, el('td', new Date(r.shreddedAt).toLocaleString('de-CH')), el('td', r.method));
    const tx = el('td');
    if (r.removeTx) tx.append(txLink(r.removeTx)); else tx.textContent = 'none';
    tr.append(tx);
    tbody.append(tr);
  }
}

const form = document.getElementById('onboard');
form.subjectId.value = randomId();
form.onsubmit = async (event) => {
  event.preventDefault();
  const status = document.getElementById('onboard-status');
  const button = form.querySelector('button');
  const f = form.elements;
  await busy(button, async () => {
    setStatus(status, 'Encrypting, then writing the commitment on Sepolia. This takes about 15 seconds…');
    try {
      await api('onboard', {
        subjectId: f.subjectId.value,
        record: { name: f.name.value, domicile: f.domicile.value, documentNumber: f.documentNumber.value },
        relationshipActive: f.relationshipActive.checked,
        relationshipEnd: f.relationshipEnd.value,
        lastFinancialYearEnd: f.lastFinancialYearEnd.value,
      });
      setStatus(status, `${f.subjectId.value} onboarded.`, 'ok');
      form.reset();
      form.subjectId.value = randomId();
    } catch (e) {
      setStatus(status, e.message, 'error');
    }
    await renderRecords();
  });
};

const config = await api('config');
EXPLORER = config.explorer;
document.getElementById('network').textContent = config.network[0].toUpperCase() + config.network.slice(1);
await renderRecords();
await renderReceipts();
