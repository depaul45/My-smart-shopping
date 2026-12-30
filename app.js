'use strict';

const firebaseConfig = {
  apiKey: "AIzaSyD8LmkTL-WlzImtItypCv2e99cYXcWc2wk",
  authDomain: "my-smart-shopping-90e13.firebaseapp.com",
  projectId: "my-smart-shopping-90e13",
  storageBucket: "my-smart-shopping-90e13.firebasestorage.app",
  messagingSenderId: "33304090869",
  appId: "1:33304090869:web:6df723582534c4cc15cdbc",
  measurementId: "G-CFXHHHJN9L"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
const stores = ["ALDI", "Spudshed", "Woolworths", "Coles", "Indian Grocery", "Other"];
const $ = id => document.getElementById(id);
let currentUser = null;
let familyId = null;
let unsubscribeItems = null;
let items = [];

function show(el, visible) { $(el).classList.toggle('hidden', !visible); }
function setText(id, message) { $(id).textContent = message || ''; }
function friendlyError(error) {
  const code = error && error.code;
  const messages = {
    'auth/email-already-in-use': 'This email already has an account. Please log in.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/weak-password': 'Choose a stronger password with at least 6 characters.',
    'auth/user-not-found': 'No account found for this email. Create an account first.',
    'auth/wrong-password': 'Incorrect password. Please try again.',
    'auth/invalid-credential': 'Email or password is incorrect.',
    'auth/too-many-requests': 'Too many attempts. Please wait and try again.',
    'permission-denied': 'Permission denied. Please check that the Firestore Rules have been published.'
  };
  return messages[code] || (error && error.message) || 'Something went wrong. Please try again.';
}
function emailAndPassword() {
  const email = $('emailInput').value.trim();
  const password = $('passwordInput').value;
  if (!email || !password) throw new Error('Enter your email address and password.');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');
  return { email, password };
}

$('registerBtn').addEventListener('click', async () => {
  try {
    setText('authStatus', 'Creating account…');
    const { email, password } = emailAndPassword();
    await auth.createUserWithEmailAndPassword(email, password);
    setText('authStatus', 'Account created.');
  } catch (e) { setText('authStatus', friendlyError(e)); }
});
$('loginBtn').addEventListener('click', async () => {
  try {
    setText('authStatus', 'Logging in…');
    const { email, password } = emailAndPassword();
    await auth.signInWithEmailAndPassword(email, password);
  } catch (e) { setText('authStatus', friendlyError(e)); }
});
$('logoutBtn').addEventListener('click', () => auth.signOut());

function randomInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => chars[b % chars.length]).join('');
}

$('createFamilyBtn').addEventListener('click', async () => {
  try {
    setText('familyStatus', 'Creating your family list…');
    const code = randomInviteCode();
    const familyRef = db.collection('families').doc();
    const inviteRef = db.collection('invites').doc(code);
    const memberRef = familyRef.collection('members').doc(currentUser.uid);
    const batch = db.batch();
    batch.set(familyRef, { ownerUid: currentUser.uid, createdAt: firebase.firestore.FieldValue.serverTimestamp() });
    batch.set(memberRef, { email: currentUser.email, role: 'owner', joinedAt: firebase.firestore.FieldValue.serverTimestamp() });
    batch.set(inviteRef, { familyId: familyRef.id, createdBy: currentUser.uid, createdAt: firebase.firestore.FieldValue.serverTimestamp() });
    batch.set(db.collection('users').doc(currentUser.uid), { familyId: familyRef.id, inviteCode: code });
    await batch.commit();
    await activateFamily(familyRef.id, code);
  } catch (e) { setText('familyStatus', friendlyError(e)); }
});

$('joinFamilyBtn').addEventListener('click', async () => {
  try {
    const code = $('inviteInput').value.trim().toUpperCase();
    if (!code) { setText('familyStatus', 'Enter the invite code first.'); return; }
    setText('familyStatus', 'Checking invite code…');
    const inviteSnap = await db.collection('invites').doc(code).get();
    if (!inviteSnap.exists) { setText('familyStatus', 'That invite code was not found. Check it and try again.'); return; }
    const family = inviteSnap.data();
    const familyRef = db.collection('families').doc(family.familyId);
    const memberRef = familyRef.collection('members').doc(currentUser.uid);
    const batch = db.batch();
    batch.set(memberRef, { email: currentUser.email, role: 'member', inviteCode: code, joinedAt: firebase.firestore.FieldValue.serverTimestamp() });
    batch.set(db.collection('users').doc(currentUser.uid), { familyId: family.familyId, inviteCode: code });
    await batch.commit();
    await activateFamily(family.familyId, code);
  } catch (e) { setText('familyStatus', friendlyError(e)); }
});

async function activateFamily(id, code) {
  familyId = id;
  setText('familyCode', code || 'Ask family owner for invite code');
  show('authPanel', false); show('familyPanel', false); show('appPanel', true);
  setText('signedInEmail', currentUser.email || 'Signed in');
  setText('syncStatus', 'Connecting to shared family list…');
  if (unsubscribeItems) unsubscribeItems();
  unsubscribeItems = db.collection('families').doc(familyId).collection('items')
    .orderBy('createdAt', 'asc')
    .onSnapshot(snapshot => {
      items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      render(); setText('syncStatus', 'Live sync is on');
    }, error => setText('syncStatus', friendlyError(error)));
}

auth.onAuthStateChanged(async user => {
  currentUser = user;
  if (unsubscribeItems) { unsubscribeItems(); unsubscribeItems = null; }
  if (!user) {
    familyId = null; items = [];
    show('authPanel', true); show('familyPanel', false); show('appPanel', false);
    return;
  }
  show('authPanel', false); show('appPanel', false);
  setText('signedInEmail', user.email || 'Signed in');
  try {
    const profile = await db.collection('users').doc(user.uid).get();
    if (profile.exists && profile.data().familyId) {
      const id = profile.data().familyId;
      await activateFamily(id, profile.data().inviteCode || '');
    } else {
      show('familyPanel', true);
    }
  } catch (e) {
    show('familyPanel', true); setText('familyStatus', friendlyError(e));
  }
});

function identifyStore(text) {
  const s = text.toLowerCase();
  const patterns = [["ALDI", /\baldi\b/], ["Spudshed", /spudshed/], ["Woolworths", /woolworths|woolies/], ["Coles", /\bcoles\b/], ["Indian Grocery", /indian grocery|indian shop|indian store/]];
  for (const [name, re] of patterns) if (re.test(s)) return name;
  return null;
}
function cleanName(text) {
  return text.replace(/\s+(from|at)\s+(aldi|spudshed|woolworths|woolies|coles|indian grocery|indian shop|indian store)\s*/i, '')
    .replace(/^(aldi|spudshed|woolworths|woolies|coles|indian grocery)\s*[:,-]\s*/i, '').trim();
}
async function addItem() {
  const input = $('itemInput'); const status = $('status');
  const raw = input.value.trim();
  if (!raw) { setText('status', 'Please enter an item first.'); input.focus(); return; }
  const store = identifyStore(raw) || $('storeSelect').value;
  const name = cleanName(raw);
  if (!name) { setText('status', 'Please enter the item name.'); return; }
  const duplicate = items.some(x => !x.done && x.store === store && x.name.toLowerCase() === name.toLowerCase());
  if (duplicate) { setText('status', `${name} is already in your ${store} list.`); return; }
  try {
    await db.collection('families').doc(familyId).collection('items').add({ name, store, done: false, createdAt: firebase.firestore.FieldValue.serverTimestamp(), createdBy: currentUser.uid });
    input.value = ''; setText('status', `Added “${name}” to ${store}.`); input.focus();
  } catch (e) { setText('status', friendlyError(e)); }
}
function render() {
  const lists = $('lists'); lists.innerHTML = '';
  for (const store of stores) {
    const group = items.filter(x => x.store === store);
    const card = document.createElement('section'); card.className = 'store-card';
    const head = document.createElement('div'); head.className = 'store-head';
    const title = document.createElement('div'); title.className = 'store-name'; title.textContent = store;
    const count = document.createElement('span'); count.className = 'count'; count.textContent = `${group.filter(x => !x.done).length} left`;
    head.append(title, count); card.append(head);
    if (!group.length) { const empty = document.createElement('p'); empty.className = 'empty'; empty.textContent = 'No items yet'; card.append(empty); }
    group.forEach(item => {
      const row = document.createElement('div'); row.className = 'item' + (item.done ? ' done' : '');
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!item.done; cb.setAttribute('aria-label', 'Mark ' + item.name + ' complete');
      cb.addEventListener('change', async () => { try { await db.collection('families').doc(familyId).collection('items').doc(item.id).update({ done: cb.checked, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }); } catch (e) { setText('status', friendlyError(e)); } });
      const label = document.createElement('span'); label.textContent = item.name;
      const del = document.createElement('button'); del.className = 'delete'; del.type = 'button'; del.textContent = '×'; del.setAttribute('aria-label', 'Delete ' + item.name);
      del.addEventListener('click', async () => { try { await db.collection('families').doc(familyId).collection('items').doc(item.id).delete(); } catch (e) { setText('status', friendlyError(e)); } });
      row.append(cb, label, del); card.append(row);
    });
    lists.append(card);
  }
}
$('addBtn').addEventListener('click', addItem);
$('itemInput').addEventListener('keydown', e => { if (e.key === 'Enter') addItem(); });
$('clearDoneBtn').addEventListener('click', async () => {
  try {
    const doneItems = items.filter(x => x.done);
    const batch = db.batch();
    doneItems.forEach(item => batch.delete(db.collection('families').doc(familyId).collection('items').doc(item.id)));
    if (doneItems.length) await batch.commit();
    setText('status', 'Completed items cleared.');
  } catch (e) { setText('status', friendlyError(e)); }
});
$('copyCodeBtn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('familyCode').textContent); setText('syncStatus', 'Invite code copied.'); }
  catch { setText('syncStatus', 'Please select and copy the invite code.'); }
});
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRecognition) {
  $('micBtn').addEventListener('click', () => {
    const rec = new SpeechRecognition(); rec.lang = 'en-AU'; rec.interimResults = false; rec.maxAlternatives = 1;
    setText('status', 'Listening… speak your shopping item.');
    rec.onresult = e => { $('itemInput').value = e.results[0][0].transcript; const found = identifyStore($('itemInput').value); if (found) $('storeSelect').value = found; setText('status', 'Voice captured. Check the item and tap Add item.'); };
    rec.onerror = () => setText('status', 'Voice input was unavailable. You can type the item instead.');
    rec.start();
  });
} else { $('micBtn').disabled = true; $('micBtn').title = 'Voice input is not supported in this browser'; }
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
