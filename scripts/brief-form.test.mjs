import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL(process.env.SOURCE_ROOT || '../', import.meta.url);
const source = readFileSync(new URL('src/js/main.js', root), 'utf8');
const template = readFileSync(new URL('src/partials/brief-form.html', root), 'utf8');

test('phone pattern compiles with HTML Unicode sets and requires ten digits', () => {
  const pattern = template.match(/name="phone"[^>]*pattern="([^"]+)"/)[1];
  const phone = new RegExp(`^(?:${pattern})$`, 'v');
  for (const value of ['+90 (551) 204-78-51', '05512047851', '1234567890']) assert.ok(phone.test(value), value);
  for (const value of ['----------', '+90 123', '123456789a', '']) assert.ok(!phone.test(value), value);
});

test('failed brief submission preserves every user field in the WhatsApp draft', async () => {
  let onSubmit;
  const status = { hidden: true, innerHTML: '', focus() {}, scrollIntoView() {} };
  const button = { textContent: 'Talebi gönder', setAttribute() {}, removeAttribute() {} };
  const fields = { company: 'A & B', name: 'Deniz Örnek', phone: '+90 551 204 78 51', email: 'deniz@example.test', fair: 'Fuar 2027', area: '60', type: 'Özel tasarım', notes: 'Kat 2\nLED & depo', website_trap: '' };
  const form = {
    action: 'https://example.test/api/contact.php',
    querySelector(selector) { return selector === '.form-status' ? status : button; },
    querySelectorAll() { return []; },
    addEventListener(type, callback) { if (type === 'submit') onSubmit = callback; },
    reset() { throw new Error('Failed form must not reset'); },
  };
  const context = vm.createContext({
    window: { matchMedia: () => ({ matches: true }) },
    document: { addEventListener() {}, querySelectorAll: () => [form] },
    FormData: class { entries() { return Object.entries(fields); } },
    fetch: async () => { throw new Error('Network unavailable'); },
    encodeURIComponent,
  });
  vm.runInContext(source, context);
  vm.runInContext('initBriefForms()', context);
  await onSubmit({ preventDefault() {} });
  assert.match(status.innerHTML, /Talebiniz gönderilemedi/);
  const href = status.innerHTML.match(/href="(https:\/\/wa.me\/[^\"]+)"/)[1];
  const draft = new URL(href).searchParams.get('text');
  for (const key of ['company', 'name', 'phone', 'email', 'fair', 'area', 'type', 'notes']) assert.ok(draft.includes(fields[key]), key);
  assert.equal(button.disabled, false);
});
