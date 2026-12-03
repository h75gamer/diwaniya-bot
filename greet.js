// ترحيب ذكي + فتح سوالف 💬
// 1) أول ما العضو الجديد يختار قسمه (أولاد/بنات) — يعني صار يشوف العام — البوت يمنشنه في العام ويسلّم عليه ويسأله سؤال يفتح السالفة.
//    وإذا كتب في العام خلال ربع ساعة، البوت يرد عليه (أول رسالتين) كأنه يسولف معه. وإذا رد على رسالة البوت، ذكاء الديوانية يكمل معه.
// 2) إذا العام هادي فترة طويلة، البوت يفتح سالفة — بدون منشن وبحد أقصى كم مرة باليوم، وما يكتب مرتين ورا بعض.
const { ChannelType } = require('discord.js');

const KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const IDLE_HOURS = Number(process.env.TOPIC_IDLE_HOURS) || 3;  // كم ساعة هدوء قبل ما يفتح سالفة
const TOPIC_GAP_HOURS = 4;                                       // أقل فرق بين سالفة وسالفة
const TOPICS_PER_DAY = Number(process.env.TOPICS_PER_DAY) || 3;
const ACTIVE_FROM = 13; const ACTIVE_TO = 1;                     // يفتح سوالف من 1 الظهر لين 1 بالليل (الرياض)
const CHAT_WINDOW_MS = 15 * 60000;                               // يسولف مع الجديد أول ربع ساعة
const CHAT_REPLIES = 2;

let client = null;
let AI = null; let LV = null;
const getGuild = () => (process.env.GUILD_ID ? client.guilds.cache.get(process.env.GUILD_ID) : client.guilds.cache.first());
const riyadhHour = () => new Date(Date.now() + 3 * 3600000).getUTCHours();
const riyadhDay = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function general(g) {
  try { if (LV?._test?.generalChannel) return LV._test.generalChannel(g, null); } catch { /* */ }
  return g.channels.cache.find((c) => c.type === ChannelType.GuildText && /عام/.test(c.name)) || null;
}
const role = (g, part) => g.roles.cache.find((r) => r.name.includes(part));

async function gemini(prompt) {
  if (!KEY) return '';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 250, temperature: 1 } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || `HTTP ${r.status}`);
  return (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
}
const clean = (t) => t.replace(/@(everyone|here)/g, '@​$1').replace(/<@[!&]?\d+>/g, '').replace(/^["«]|["»]$/g, '').trim().slice(0, 600);

const STYLE = `أسلوبك: لهجة سعودية عفوية وخفيفة دم، بدون تكلّف، سطرين بالكثير، إيموجي واحد أو اثنين بس.
ممنوع: الدين والمذاهب والسياسة والقبائل والعنصرية، وأي سؤال شخصي حساس (عمر، مدينة، صور، حسابات).`;

// ───────── 1) ترحيب الأعضاء الجدد ─────────
const pending = new Map(); // id -> member (نجمعهم 20 ثانية عشان لو دخلوا كذا واحد نرحب فيهم برسالة وحدة)
let pendTimer = null;
const fresh = new Map();   // id -> { until, left }  (اللي نسولف معهم)

const GREET_FALLBACK = [
  'هلا والله وغلا! نوّرت الديوانية 🌙 وش أكثر شي تحب تسويه بوقت فراغك؟',
  'حيّاك الله! الديوانية زانت بوجودك ☕ قل لنا وش اللعبة اللي ماسكتك هالأيام؟',
  'يا هلا ومرحبا! 🤍 عرّفنا عليك: قهوة ولا شاي؟',
  'هلا بالزين! نوّرتنا 🌙 وش جابك للديوانية؟ أحد دعاك ولا لقيتنا بروحك؟',
];

function queueGreet(m) {
  if (m.user.bot || pending.has(m.id)) return;
  pending.set(m.id, m);
  clearTimeout(pendTimer);
  pendTimer = setTimeout(() => flushGreet().catch((e) => console.error('⚠️ greet:', e.message)), 20000);
}

async function flushGreet() {
  const list = [...pending.values()].slice(0, 6); pending.clear();
  if (!list.length) return;
  const g = list[0].guild; const ch = general(g);
  if (!ch) return;
  const girls = role(g, 'بنات');
  const who = list.map((m) => `${m.displayName}${girls && m.roles.cache.has(girls.id) ? ' (بنت)' : ''}`).join('، ');
  let text = '';
  try {
    text = clean(await gemini(`أنت «ذكاء الديوانية» بوت في سيرفر ديسكورد سعودي اسمه «الديوانية» (سوالف وألعاب وقرآن).
${list.length > 1 ? 'دخلوا' : 'دخل'} السيرفر الحين: ${who}.
اكتب ترحيب قصير ودافي باسمهم${list.length > 1 ? ' كلهم' : ''}، وبعده سؤال واحد خفيف يفتح السالفة (عن الألعاب، الأكل، الهوايات، المسلسلات، وش جابه للسيرفر...).
إذا فيه بنت خاطبها بصيغة المؤنث. لا تكتب المنشن، أنا أحطه. لا تكرر عبارة "نورت السيرفر" حرفيًا كل مرة، نوّع.
${STYLE}
اكتب الرسالة بس.`));
  } catch (e) { console.error('⚠️ greet gemini:', e.message); }
  if (!text) text = pick(GREET_FALLBACK);
  const mentions = list.map((m) => `${m}`).join(' ');
  const sent = await ch.send({ content: `${mentions} ${text}`, allowedMentions: { users: list.map((m) => m.id) } }).catch((e) => { console.error('⚠️ greet send:', e.message); return null; });
  if (!sent) return;
  AI?.remember?.(ch.id, text, `رحبت بالأعضاء الجدد: ${who}`);
  for (const m of list) fresh.set(m.id, { until: Date.now() + CHAT_WINDOW_MS, left: CHAT_REPLIES });
  console.log(`👋 رحبت في العام بـ ${list.length} عضو`);
}

// العضو الجديد كتب في العام → نرد عليه (لو ما منشن البوت ولا رد عليه، لأن هذولي ذكاء الديوانية يتكفل فيهم)
async function onMessage(msg) {
  if (!msg.guild || msg.author.bot) return;
  const f = fresh.get(msg.author.id);
  if (!f) return;
  if (Date.now() > f.until || f.left <= 0) { fresh.delete(msg.author.id); return; }
  const ch = general(msg.guild);
  if (!ch || msg.channelId !== ch.id) return;
  if (msg.mentions.users.has(client.user.id) || msg.reference?.messageId) return;
  if (!msg.content || msg.content.length < 2) return;
  f.left--;
  await new Promise((r) => setTimeout(r, 2500)); // كأنه يقرا
  await AI?.reply?.(msg);
}

// ───────── 2) فتح سالفة إذا العام هادي ─────────
let lastTopic = 0;
let today = { day: '', n: 0 };
const CATS = ['ألعاب الفيديو', 'الأكل والطبخ', 'ذكريات الطفولة', 'السفر', 'الأفلام والمسلسلات والأنمي', 'الرياضة', 'التقنية والجوالات', 'مواقف مضحكة صارت لك', 'لو خيروك', 'الدراسة والدوام', 'الفلوس والأحلام', 'الهوايات', 'الأغراض الغريبة اللي عندك', 'الشتاء والكشتات', 'القهوة والشاي'];
const TOPIC_FALLBACK = [
  'سؤال لكم: لو تقدر تاكل أكلة وحدة بس طول حياتك، وش بتختار؟ 🍽️',
  'وش أكثر لعبة ضيّعت فيها ساعات وما ندمت؟ 🎮',
  'لو صحيت بكرة ولقيت معك مليون، وش أول شي تسويه؟ 💸',
  'وش أغرب موقف صار لك بالمدرسة أو الدوام؟ 😂',
  'قهوة عربي ولا قهوة مختصة؟ ودافعوا عن رايكم ☕',
  'وش المسلسل أو الأنمي اللي تنصحون فيه الحين؟ 📺',
  'كشتة بالبر ولا سفرة برا؟ 🏕️✈️',
  'وش أكثر شي تشتاق له من أيام الطفولة؟ 🧸',
  'لو تقدر تتعلم مهارة وحدة بثانية، وش بتكون؟ 🧠',
  'وش أسوأ هدية جاتك بحياتك؟ 🎁😂',
];

function activeHour() { const h = riyadhHour(); return ACTIVE_FROM <= ACTIVE_TO ? h >= ACTIVE_FROM && h < ACTIVE_TO : h >= ACTIVE_FROM || h < ACTIVE_TO; }

async function maybeTopic() {
  const g = getGuild(); if (!g) return;
  if (!activeHour()) return;
  if (today.day !== riyadhDay()) today = { day: riyadhDay(), n: 0 };
  if (today.n >= TOPICS_PER_DAY) return;
  if (Date.now() - lastTopic < TOPIC_GAP_HOURS * 3600000) return;
  const ch = general(g); if (!ch) return;
  const last = (await ch.messages.fetch({ limit: 1 }).catch(() => null))?.first();
  if (last) {
    if (last.author.id === client.user.id) return;                              // آخر رسالة لنا → ما نكتب ورا بعض
    if (Date.now() - last.createdTimestamp < IDLE_HOURS * 3600000) return;     // العام مب هادي
  }
  const cat = pick(CATS);
  let text = '';
  try {
    text = clean(await gemini(`أنت «ذكاء الديوانية» بوت في سيرفر ديسكورد سعودي (سوالف وألعاب). الشات العام هادي من ساعات.
افتح سالفة جديدة عن «${cat}»: سؤال واحد ممتع يخلّي الكل يبي يرد (رأي، اختيار بين شيئين، موقف، أو "لو..."). لا تقول إن الشات هادي ولا تنادي أحد.
${STYLE}
اكتب السؤال بس.`));
  } catch (e) { console.error('⚠️ topic gemini:', e.message); }
  if (!text) text = pick(TOPIC_FALLBACK);
  const sent = await ch.send({ content: `💬 ${text}`, allowedMentions: { parse: [] } }).catch((e) => { console.error('⚠️ topic send:', e.message); return null; });
  if (!sent) return;
  lastTopic = Date.now(); today.n++;
  AI?.remember?.(ch.id, text, 'فتحت سالفة في العام لأنه كان هادي');
  console.log(`💬 فتحت سالفة في العام (${cat})`);
}

// ───────── التشغيل ─────────
function init(c) {
  client = c;
  try { AI = require('./ai'); } catch { /* */ }
  try { LV = require('./live'); } catch { /* */ }

  // الترحيب يصير لما ياخذ رتبة القسم (أولاد/بنات) أول مرة — قبلها ما يشوف العام أصلًا
  client.on('guildMemberUpdate', (o, n) => {
    if (n.user.bot || n.guild.id !== getGuild()?.id) return;
    const boy = role(n.guild, 'أولاد'); const girl = role(n.guild, 'بنات');
    const had = [boy, girl].some((r) => r && o.roles.cache.has(r.id));
    const has = [boy, girl].some((r) => r && n.roles.cache.has(r.id));
    if (!had && has) queueGreet(n);
  });
  // لو ما فيه نظام أقسام بالسيرفر، نرحب بعد ما يدخل بدقيقة
  client.on('guildMemberAdd', (m) => {
    if (m.user.bot || m.guild.id !== getGuild()?.id) return;
    if (role(m.guild, 'أولاد') || role(m.guild, 'بنات')) return;
    setTimeout(() => queueGreet(m), 60000);
  });
  client.on('messageCreate', (m) => onMessage(m).catch((e) => console.error('⚠️ greet chat:', e.message)));

  client.once('clientReady', () => {
    lastTopic = Date.now() - (TOPIC_GAP_HOURS - 1) * 3600000; // بعد التشغيل ننتظر ساعة على الأقل
    setInterval(() => maybeTopic().catch((e) => console.error('⚠️ topic:', e.message)), 20 * 60000).unref();
    console.log(`💬 الترحيب وفتح السوالف جاهزين (هدوء ${IDLE_HOURS} ساعات، ${TOPICS_PER_DAY} سوالف باليوم بالكثير)`);
  });
}

module.exports = { init, _test: { maybeTopic, flushGreet, queueGreet } };
