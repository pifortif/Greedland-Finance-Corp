const SUPABASE_URL = 'https://fbekhfsdxtvmqyfvzfdf.supabase.co/rest/v1/';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZiZWtoZnNkeHR2bXF5ZnZ6ZmRmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNDczNjQsImV4cCI6MjExMTcyMzM2NH0.oGWYfeFzleSSK_YRV4n1-47I-s1ERh133WeGJBWXies';
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const toEmail = (id) => `${id.trim().toLowerCase()}@greedland.rp`;
const fmt = (n) => Number(n).toLocaleString('fr-FR') + ' $';

let currentUser = null;
let currentProfile = null;
let loanTypes = [];
let globalSettings = { taux_commission_blanchiment: 25 };

// ================= PAGE PUBLIQUE (index.html) =================
if (document.getElementById('form-login')) {
  initPublicPage();
}

async function initPublicPage() {
  const { data } = await db.from('types_prets').select('*').eq('actif', true);
  loanTypes = data || [];
  const select = document.getElementById('sim-type');
  select.innerHTML = loanTypes.map(t => `<option value="${t.id}">${t.nom} (${t.taux_interet}% - Max ${t.duree_max_jours}j)</option>`).join('');
  
  ['sim-type', 'sim-montant', 'sim-duree'].forEach(id => {
    document.getElementById(id).addEventListener('input', updatePublicSim);
  });
  updatePublicSim();
}

function updatePublicSim() {
  const type = loanTypes.find(t => t.id === document.getElementById('sim-type').value);
  if (!type) return;
  const montant = Number(document.getElementById('sim-montant').value) || 0;
  const duree = Number(document.getElementById('sim-duree').value) || 1;
  const total = montant * (1 + type.taux_interet / 100);
  const parJour = total / duree;

  document.getElementById('sim-output').innerHTML = `
    <strong>Total à rembourser :</strong> ${fmt(Math.round(total))} (Taux : ${type.taux_interet}%)<br>
    <strong>Échéance quotidienne :</strong> <span style="color:var(--gold); font-size:1.1rem;">${fmt(Math.round(parJour))} / jour réel</span><br>
    <small style="color:var(--muted);">Soit ${duree} mensualités RP sur ${duree} mois RP.</small>
  `;
}

function switchAuth(mode) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  event.target.classList.add('active');
  document.getElementById('form-login').classList.toggle('hidden', mode !== 'login');
  document.getElementById('form-register').classList.toggle('hidden', mode !== 'register');
}

function showAuthMsg(txt) {
  const el = document.getElementById('auth-msg');
  el.textContent = txt;
  el.classList.remove('hidden');
}

document.getElementById('form-register')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nom = document.getElementById('reg-nom').value.trim();
  const password = document.getElementById('reg-pass').value;
  const tempId = 'attente.' + Math.floor(100000 + Math.random() * 900000);

  const { error } = await db.auth.signUp({
    email: toEmail(tempId),
    password,
    options: { data: { nom_rp: nom } }
  });
  if (error) return showAuthMsg("Erreur : " + error.message);

  showAuthMsg("Demande envoyée ! Un conseiller va valider votre compte et vous transmettre votre identifiant (prenom.nom).");
  e.target.reset();
});

document.getElementById('form-login')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('login-id').value.trim().toLowerCase();
  const password = document.getElementById('login-pass').value;

  const { error } = await db.auth.signInWithPassword({ email: toEmail(id), password });
  if (error) return showAuthMsg("Identifiant ou mot de passe incorrect.");
  window.location.href = 'dashboard.html';
});

// ================= DASHBOARD (dashboard.html) =================
if (document.getElementById('main-app')) {
  initDashboard();
}

async function initDashboard() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return window.location.href = 'index.html';
  currentUser = session.user;

  const { data: profile } = await db.from('profils').select('*').eq('id', currentUser.id).single();
  currentProfile = profile;
  document.getElementById('user-badge').textContent = `${profile.nom_rp} (${profile.role})`;

  if (profile.statut_compte !== 'Validé' && profile.role !== 'Patron') {
    document.getElementById('pending-screen').classList.remove('hidden');
    return;
  }

  document.getElementById('main-app').classList.remove('hidden');
  const isStaff = ['Employe_Standard', 'Associe_Illegal', 'Patron'].includes(profile.role);
  const isVIP = ['Client_VIP', 'Associe_Illegal', 'Patron'].includes(profile.role);
  const isIllegalStaff = ['Associe_Illegal', 'Patron'].includes(profile.role);
  const isPatron = profile.role === 'Patron';

  if (isStaff) document.getElementById('tab-staff').classList.remove('hidden');
  if (isVIP) document.getElementById('tab-vip').classList.remove('hidden');
  if (isIllegalStaff) document.getElementById('illegal-staff-controls').classList.remove('hidden');
  if (isPatron) document.getElementById('tab-admin').classList.remove('hidden');

  await loadAllData(isStaff, isVIP, isPatron);
}

async function loadAllData(isStaff, isVIP, isPatron) {
  const { data: types } = await db.from('types_prets').select('*').eq('actif', true);
  loanTypes = types || [];
  const { data: params } = await db.from('parametres_entreprise').select('*').eq('id', 1).single();
  if (params) globalSettings = params;

  setupClientSection();
  if (isStaff) await setupStaffSection();
  if (isVIP) await setupVIPSection();
  if (isPatron) await setupAdminSection();
}

function showSection(id) {
  document.querySelectorAll('.app-section').forEach(s => s.classList.add('hidden'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(id).classList.remove('hidden');
  event.target.classList.add('active');
}

async function logout() {
  await db.auth.signOut();
  window.location.href = 'index.html';
}

// --- CLIENT ---
async function setupClientSection() {
  const select = document.getElementById('loan-type');
  select.innerHTML = loanTypes.map(t => `<option value="${t.id}">${t.nom} (${t.taux_interet}% - Max ${fmt(t.montant_max)} / ${t.duree_max_jours}j)</option>`).join('');

  ['loan-type', 'loan-amount', 'loan-days'].forEach(id => {
    document.getElementById(id).addEventListener('input', () => {
      const t = loanTypes.find(x => x.id === select.value);
      const m = Number(document.getElementById('loan-amount').value) || 0;
      const d = Number(document.getElementById('loan-days').value) || 1;
      if (!t) return;
      const tot = Math.round(m * (1 + t.taux_interet / 100));
      document.getElementById('loan-preview').innerHTML = `Total : <strong>${fmt(tot)}</strong> | Soit <strong>${fmt(Math.round(tot / d))} / jour réel</strong> (${d} mois RP)`;
    });
  });

  document.getElementById('form-new-loan').onsubmit = async (e) => {
    e.preventDefault();
    const t = loanTypes.find(x => x.id === select.value);
    const montant = Number(document.getElementById('loan-amount').value);
    const duree = Number(document.getElementById('loan-days').value);
    if (montant > t.montant_max || duree > t.duree_max_jours) return alert("Montant ou durée supérieure au plafond autorisé pour ce prêt.");

    const total = Math.round(montant * (1 + t.taux_interet / 100));
    const mensualite = Math.round(total / duree);

    await db.from('prets_legaux').insert({
      client_id: currentUser.id, type_pret_id: t.id, montant_prete: montant,
      taux_interet: t.taux_interet, montant_total_a_rembourser: total,
      duree_jours_reels: duree, mensualite_rp: mensualite, statut: 'En attente'
    });
    alert("Demande de prêt envoyée à un conseiller !");
    location.reload();
  };

  const { data: myLoans } = await db.from('prets_legaux').select('*, types_prets(nom)').eq('client_id', currentUser.id);
  const tbody = document.getElementById('client-loans-table');
  let totalDette = 0;

  tbody.innerHTML = (myLoans || []).map(l => {
    const reste = l.montant_total_a_rembourser - (l.jours_payes * l.mensualite_rp);
    if (l.statut === 'En cours') totalDette += Math.max(0, reste);
    const badgeClass = l.statut === 'En cours' || l.statut === 'Remboursé' ? 'badge-ok' : (l.statut === 'En attente' ? 'badge-wait' : 'badge-no');
    return `<tr>
      <td>${l.types_prets?.nom || 'Prêt'}</td>
      <td>${fmt(l.montant_prete)}</td>
      <td>${fmt(l.montant_total_a_rembourser)}</td>
      <td>${fmt(l.mensualite_rp)}</td>
      <td>${l.jours_payes} / ${l.duree_jours_reels} mois RP</td>
      <td><span class="badge ${badgeClass}">${l.statut}</span></td>
    </tr>`;
  }).join('');

  document.getElementById('client-stats').innerHTML = `
    <p><strong>Identifiant :</strong> ${currentProfile.identifiant}</p>
    <p><strong>Nombre de dossiers :</strong> ${(myLoans || []).length}</p>
    <p><strong>Reste total à rembourser :</strong> <span style="color:var(--gold); font-size:1.2rem;">${fmt(totalDette)}</span></p>
  `;
}

// --- STAFF ---
async function setupStaffSection() {
  const { data: pendingUsers } = await db.from('profils').select('*').eq('statut_compte', 'En attente');
  document.getElementById('staff-users-table').innerHTML = (pendingUsers || []).map(u => {
    const suggestion = u.nom_rp.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, '.');
    return `<tr>
      <td>${u.nom_rp}</td>
      <td><input type="text" id="id-input-${u.id}" value="${suggestion}" style="padding:0.4rem; width:160px;"></td>
      <td>
        <button class="btn-sm btn-success" onclick="validateUser('${u.id}', 'Validé')">Valider & Attribuer</button>
        <button class="btn-sm btn-danger" onclick="validateUser('${u.id}', 'Refusé')">Refuser</button>
      </td>
    </tr>`;
  }).join('');

  const { data: allLoans } = await db.from('prets_legaux').select('*, profils(nom_rp), types_prets(nom)');
  document.getElementById('staff-pending-loans').innerHTML = (allLoans || []).filter(l => l.statut === 'En attente').map(l => `
      <tr><td>${l.profils?.nom_rp}</td><td>${l.types_prets?.nom}</td><td>${fmt(l.montant_prete)}</td>
    <td>${fmt(l.montant_total_a_rembourser)}</td><td>${l.duree_jours_reels}j</td>
    <td><button class="btn-sm btn-success" onclick="updateLoanStatus('${l.id}', 'En cours')">Accepter</button>
    <button class="btn-sm btn-danger" onclick="updateLoanStatus('${l.id}', 'Refusé')">Refuser</button></td></tr>
  `).join('');

  document.getElementById('staff-active-loans').innerHTML = (allLoans || []).filter(l => l.statut === 'En cours').map(l => {
    const reste = Math.max(0, l.montant_total_a_rembourser - (l.jours_payes * l.mensualite_rp));
    return `<tr><td>${l.profils?.nom_rp}</td><td>${fmt(l.mensualite_rp)}</td>
    <td>${l.jours_payes} / ${l.duree_jours_reels}</td><td>${fmt(reste)}</td>
    <td><button class="btn-sm" onclick="payOneDay('${l.id}', ${l.jours_payes}, ${l.duree_jours_reels})">+1 Jour Payé</button></td></tr>`;
  }).join('');
}

async function validateUser(id, statut) {
  if (statut === 'Refusé') {
    await db.from('profils').update({ statut_compte: 'Refusé' }).eq('id', id);
    return location.reload();
  }
  const chosenId = document.getElementById(`id-input-${id}`).value.trim().toLowerCase();
  if (!chosenId.includes('.')) return alert("L'identifiant doit être au format prenom.nom");

  const { error } = await db.rpc('attribuer_identifiant_client', { target_user_id: id, nouvel_identifiant: chosenId });
  if (error) return alert("Erreur : " + error.message);
  alert(`Compte validé ! Identifiant attribué au client : ${chosenId}`);
  location.reload();
}

async function updateLoanStatus(id, statut) {
  await db.from('prets_legaux').update({ statut }).eq('id', id);
  location.reload();
}

async function payOneDay(id, paid, totalDays) {
  const nextPaid = paid + 1;
  const statut = nextPaid >= totalDays ? 'Remboursé' : 'En cours';
  await db.from('prets_legaux').update({ jours_payes: nextPaid, statut }).eq('id', id);
  location.reload();
}

// --- VIP & BLANCHIMENT ---
async function setupVIPSection() {
  document.getElementById('display-launder-rate').textContent = globalSettings.taux_commission_blanchiment;
  const { data: vips } = await db.from('profils').select('*').eq('role', 'Client_VIP');
  document.getElementById('launder-client').innerHTML = (vips || []).map(v => `<option value="${v.id}">${v.nom_rp}</option>`).join('');

  document.getElementById('form-launder')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const sale = Number(document.getElementById('launder-amount').value);
    const comm = globalSettings.taux_commission_blanchiment;
    const propre = Math.round(sale * (1 - comm / 100));
    await db.from('operations_blanchiment').insert({
      client_id: document.getElementById('launder-client').value,
      argent_sale_depose: sale, taux_commission: comm, argent_propre_a_rendre: propre
    });
    location.reload();
  });

  const { data: ops } = await db.from('operations_blanchiment').select('*, profils(nom_rp)');
  const canEdit = ['Associe_Illegal', 'Patron'].includes(currentProfile.role);
  document.getElementById('launder-table').innerHTML = (ops || []).map(o => `
    <tr><td>${o.profils?.nom_rp}</td><td>${fmt(o.argent_sale_depose)}</td><td>${o.taux_commission}%</td>
    <td style="color:var(--success); font-weight:bold;">${fmt(o.argent_propre_a_rendre)}</td><td>${o.statut}</td>
    <td>${canEdit && o.statut !== 'Terminé' ? `<button class="btn-sm btn-success" onclick="finishLaunder('${o.id}')">Marquer rendu</button>` : '-'}</td></tr>
  `).join('');
}

async function finishLaunder(id) {
  await db.from('operations_blanchiment').update({ statut: 'Terminé' }).eq('id', id);
  location.reload();
}

// --- ADMINISTRATION PATRON ---
async function setupAdminSection() {
  document.getElementById('admin-comm-rate').value = globalSettings.taux_commission_blanchiment;
  
  document.getElementById('form-update-commission').onsubmit = async (e) => {
    e.preventDefault();
    await db.from('parametres_entreprise').update({ taux_commission_blanchiment: Number(document.getElementById('admin-comm-rate').value) }).eq('id', 1);
    alert("Commission mise à jour !");
    location.reload();
  };

  document.getElementById('form-create-type').onsubmit = async (e) => {
    e.preventDefault();
    await db.from('types_prets').insert({
      nom: document.getElementById('type-nom').value,
      taux_interet: Number(document.getElementById('type-taux').value),
      duree_max_jours: Number(document.getElementById('type-duree').value),
      montant_max: Number(document.getElementById('type-max').value)
    });
    location.reload();
  };

  document.getElementById('admin-types-table').innerHTML = loanTypes.map(t => `
    <tr><td>${t.nom}</td><td>${t.taux_interet}%</td><td>${t.duree_max_jours}j</td><td>${fmt(t.montant_max)}</td>
    <td><button class="btn-sm btn-danger" onclick="disableLoanType('${t.id}')">Supprimer</button></td></tr>
  `).join('');

  const { data: users } = await db.from('profils').select('*');
  document.getElementById('admin-user-select').innerHTML = (users || []).map(u => `<option value="${u.id}">${u.nom_rp} (${u.identifiant} - ${u.role})</option>`).join('');
  document.getElementById('form-update-role').onsubmit = async (e) => {
    e.preventDefault();
    await db.from('profils').update({ role: document.getElementById('admin-role-select').value, statut_compte: 'Validé' }).eq('id', document.getElementById('admin-user-select').value);
    alert("Rôle mis à jour !");
    location.reload();
  };
}

async function disableLoanType(id) {
  await db.from('types_prets').update({ actif: false }).eq('id', id);
  location.reload();
}

