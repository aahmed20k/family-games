/* Room chat: floating button, unread badge, slide-up panel. Lives outside #app so game re-renders don't touch it. */
const chat = { msgs: [], open: false, unread: 0, code: null };
const QUICK = ['😂', '👏', '🔥', '😮', '😭', '👍', '❤️', 'GG'];

const chatRoot = document.createElement('div');
chatRoot.innerHTML = `
  <button id="chatbtn" class="chatbtn hidden" aria-label="Chat">💬<span id="chatbadge" class="badge hidden"></span></button>
  <div id="chatpeek" class="chatpeek hidden"></div>
  <div id="chatpanel" class="chatpanel hidden">
    <div class="chathead"><b>Room chat</b><button class="link" id="chatclose">Close</button></div>
    <div id="chatlist" class="chatlist"></div>
    <div class="quick">${QUICK.map(q => `<button data-q="${q}">${q}</button>`).join('')}</div>
    <form id="chatform" class="row chatinput">
      <input id="chattext" maxlength="300" placeholder="Message everyone…" autocomplete="off" enterkeyhint="send"/>
      <button class="primary" type="submit">Send</button>
    </form>
  </div>`;
document.body.appendChild(chatRoot);

const $ = id => document.getElementById(id);
const timeStr = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function chatMsgHTML(m, prev) {
  if (m.sys) return `<div class="cmsg sys">${esc(m.text)}</div>`;
  const mine = S && m.from === S.you;
  const sameAuthor = prev && !prev.sys && prev.from === m.from && m.t - prev.t < 120000;
  const big = /^(\p{Extended_Pictographic}|\s){1,6}$/u.test(m.text);
  return `<div class="cmsg ${mine ? 'mine' : ''} ${sameAuthor ? 'cont' : ''}">
    ${!mine && !sameAuthor ? `<div class="cname">${esc(m.name)}</div>` : ''}
    <div class="bubble ${big ? 'big' : ''}" title="${timeStr(m.t)}">${esc(m.text)}</div></div>`;
}

function chatRender() {
  const list = $('chatlist');
  const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
  list.innerHTML = chat.msgs.length
    ? chat.msgs.map((m, i) => chatMsgHTML(m, chat.msgs[i - 1])).join('')
    : `<p class="center muted small">No messages yet. Say hi 👋</p>`;
  if (atBottom || chat.forceScroll) list.scrollTop = list.scrollHeight;
  chat.forceScroll = false;
  const badge = $('chatbadge');
  badge.textContent = chat.unread > 9 ? '9+' : chat.unread;
  badge.classList.toggle('hidden', !chat.unread);
}

function chatShowButton() {
  const inRoom = !!S;
  $('chatbtn').classList.toggle('hidden', !inRoom || chat.open);
  if (!inRoom) { chatSetOpen(false); $('chatpeek').classList.add('hidden'); }
  if (S && chat.code !== S.code) { chat.code = S.code; }
}

function chatSetOpen(open) {
  chat.open = open;
  $('chatpanel').classList.toggle('hidden', !open);
  $('chatbtn').classList.toggle('hidden', open || !S);
  if (open) {
    chat.unread = 0;
    chat.forceScroll = true;
    $('chatpeek').classList.add('hidden');
    chatRender();
  }
}

let peekTimer;
function chatPeek(m) {
  const el = $('chatpeek');
  el.innerHTML = `<b>${esc(m.name)}</b> ${esc(m.text)}`;
  el.classList.remove('hidden');
  clearTimeout(peekTimer);
  peekTimer = setTimeout(() => el.classList.add('hidden'), 3500);
}

socket.on('chat_history', msgs => {
  chat.msgs = msgs || [];
  chat.forceScroll = true;
  chatRender();
});
socket.on('chat', m => {
  chat.msgs.push(m);
  if (chat.msgs.length > 150) chat.msgs.shift();
  const mine = S && m.from === S.you;
  if (!chat.open && !m.sys && !mine) { chat.unread++; chatPeek(m); }
  if (mine) chat.forceScroll = true;
  chatRender();
});
socket.on('kicked', () => { chat.msgs = []; chatShowButton(); });

$('chatbtn').addEventListener('click', () => chatSetOpen(true));
$('chatpeek').addEventListener('click', () => chatSetOpen(true));
$('chatclose').addEventListener('click', () => chatSetOpen(false));
$('chatform').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('chattext');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  emit('chat_send', { text });
});
chatRoot.querySelector('.quick').addEventListener('click', e => {
  const q = e.target.closest('[data-q]');
  if (q) emit('chat_send', { text: q.dataset.q });
});

// hide the button on the home screen (after leaving a room)
AFTER_RENDER.push(chatShowButton);
