export const SOURCES = ['claude-code', 'claude-app', 'codex', 'hermes', 'cursor'];
export const PERSONAS = ['architect', 'owl', 'lark', 'delegator', 'shipper', 'toolsmith', 'marathoner', 'speedrunner', 'wordsmith', 'detective', 'explorer', 'diplomat'];
export const COUNTRIES = ['TR'];
export const LANGS = ['tr', 'en'];
export const METRIC_RANGES = {
  activeHours: 8784,
  agentHours: 1e6,
  prompts: 5e6,
  activeDays: 366,
  longestStreak: 366,
  tokens: 1e13,
  usd: 1e7,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
const MODEL = /^[\w .-]{1,40}$/;
const CONSENT_VERSION = /^[\w.-]{1,32}$/;

export class ValidationError extends Error {}

const fail = (field) => { throw new ValidationError(field); };
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function checkKeys(obj, required, optional = []) {
  if (!isObject(obj)) fail('body');
  for (const k of Object.keys(obj)) if (!required.includes(k) && !optional.includes(k)) fail(k);
  for (const k of required) if (!(k in obj)) fail(k);
}

function int(v, min, max, field) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) fail(field);
  return Math.round(v);
}

const oneOf = (v, list, field) => (list.includes(v) ? v : fail(field));
const year = (v) => int(v, 2024, 2100, 'year');
const country = (v) => oneOf(v, COUNTRIES, 'country');

export function validateSubmit(body) {
  checkKeys(body, ['v', 'id', 'country', 'year', 'lang', 'metrics', 'sources'], ['topModel', 'persona']);
  if (body.v !== 1) fail('v');
  if (typeof body.id !== 'string' || !UUID.test(body.id)) fail('id');
  checkKeys(body.metrics, Object.keys(METRIC_RANGES));
  const metrics = {};
  for (const [k, max] of Object.entries(METRIC_RANGES)) metrics[k] = int(body.metrics[k], 0, max, `metrics.${k}`);
  if (metrics.longestStreak > metrics.activeDays) fail('metrics.longestStreak');
  if (metrics.activeHours > metrics.activeDays * 24) fail('metrics.activeHours');
  const { sources } = body;
  if (!Array.isArray(sources) || sources.length > SOURCES.length || new Set(sources).size !== sources.length) fail('sources');
  sources.forEach((s) => oneOf(s, SOURCES, 'sources'));
  const topModel = body.topModel ?? null;
  if (topModel !== null && (typeof topModel !== 'string' || !MODEL.test(topModel))) fail('topModel');
  const persona = body.persona == null ? null : oneOf(body.persona, PERSONAS, 'persona');
  return {
    id: body.id.toLowerCase(),
    country: country(body.country),
    year: year(body.year),
    lang: oneOf(body.lang, LANGS, 'lang'),
    metrics,
    sources,
    topModel,
    persona,
  };
}

export function validateDelete(body) {
  checkKeys(body, ['id']);
  if (typeof body.id !== 'string' || !UUID.test(body.id)) fail('id');
  return { id: body.id.toLowerCase() };
}

function email(v) {
  if (typeof v !== 'string' || v.length > 254) fail('email');
  const lower = v.toLowerCase();
  return EMAIL.test(lower) ? lower : fail('email');
}

export function validateEmail(body) {
  checkKeys(body, ['email', 'consent', 'consentVersion', 'lang']);
  if (body.consent !== true) fail('consent');
  if (typeof body.consentVersion !== 'string' || !CONSENT_VERSION.test(body.consentVersion)) fail('consentVersion');
  return { email: email(body.email), consentVersion: body.consentVersion, lang: oneOf(body.lang, LANGS, 'lang') };
}

export function validateEmailDelete(body) {
  checkKeys(body, ['email']);
  return { email: email(body.email) };
}

export function validateStats(params) {
  const y = params.get('year');
  if (!/^\d{4}$/.test(y ?? '')) fail('year');
  return { year: year(Number(y)), country: country(params.get('country')) };
}
