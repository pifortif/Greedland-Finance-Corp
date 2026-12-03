const SUPABASE_URL = 'https://fbekhfsdxtvmqyfvzfdf.supabase.co';
const SUPABASE_KEY = 'sb_publishable_irZHc7LBr9wd57YTKjesTA_c58Jy0Pt';
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const toEmail = (id) => `${id.trim().toLowerCase()}@greedland.rp`;
const fmt = (n) => Number(n).toLocaleString('fr-FR') + ' €';

let currentUser = null;
let currentProfile = null;
let loanTypes = [];
let globalSettings = { taux_commission_blanchiment: 25 };

// ================= PAGE PUBLIQUE (index.html) =================
if (document.getElementById('form-login')) {
  initPublicPage();
}

async function initPublicPage() {
  const { data, error } = await db.from('types_prets').select('*').eq('actif', true);
  if (error || !data || data.length === 0) {
    document.getElementById('sim-output').innerHTML = "Aucune formule de prêt disponible pour le moment.";
    return;
  }
  loanTypes = data;
  const select = document.getElementById('sim-type');
  select.innerHTML = loanTypes.map(t => `<option value="${t.id}">${t.nom}</option>`).join('');

  select.addEventListener('change', applySelectedTypeLimits);
  document.getElementById('sim-montant').addEventListener('input', updatePublicSim);
  document.getElementById('sim-duree').addEventListener('input', updatePublicSim);
  applySelectedTypeLimits();
}

function applySelectedTypeLimits() {
  const type = loanTypes.find(t => String(t.id) === String(document.getElementById('sim-type').value));
  if (!type) return;

  const sliderMontant = document.getElementById('sim-montant');
  const sliderDuree = document.getElementById('sim-duree');

  const minM = Number(type.montant_min) || 1000;
  const maxM = Number(type.montant_max) || 500000;
  sliderMontant.min = minM;
  sliderMontant.max = maxM;
  sliderMontant.step = maxM >= 100000 ? 5000 : 1000;
  if (Number(sliderMontant.value) > maxM) sliderMontant.value = maxM;
  if (Number(sliderMontant.value) < minM) sliderMontant.value = minM;

  const maxD = Number(type.duree_max_jours) || 45;
  sliderDuree.min = 1;
  sliderDuree.max = maxD;
  if (Number(sliderDuree.value) > maxD) sliderDuree.value = maxD;

  document.getElementById('sim-badge-interet').textContent = `${type.taux_interet} %`;
  document.getElementById('sim-badge-assurance').textContent = `${type.taux_assurance ?? 0} %`;

  updatePublicSim();
}

function updatePublicSim() {
  const type = loanTypes.find(t => String(t.id) === String(document.getElementById('sim-type').value));
  if (!type) return;

  const montant = Number(document.getElementById('sim-montant').value) || 0;
  const duree = Number(document.getElementById('sim-duree').value) || 1;
  const tauxInteret = Number(type.taux_interet) || 0;
  const tauxAssurance = Number(type.taux_assurance) || 0;

  document.getElementById('sim-montant-label').textContent = fmt(montant);
  document.getElementById('sim-duree-label').textContent = `${duree} jours (${duree} mois RP)`;

  const coutInterets = Math.round(montant * (tauxInteret / 100));
  const coutAssurance = Math.round(montant * (tauxAssurance / 100));
  const totalDu = montant + coutInterets + coutAssurance;
  const parJour = Math.round(totalDu / duree);

  document.getElementById('sim-output').innerHTML = `
    <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; margin-bottom: 0.8rem; font-size: 0.9rem;">
      <div>Montant des intérêts : <strong style="color:#fff;">${fmt(coutInterets)}</strong></div>
      <div>Coût de l'assurance : <strong style="color:#fff;">${fmt(coutAssurance)}</strong></div>
    </div>
    <div style="border-top: 1px solid var(--border); padding-top: 0.6rem;">
      <strong>Montant total dû :</strong> <span style="font-size:1.15rem; color:#fff;">${fmt(totalDu)}</span><br>
      <strong>Échéance quotidienne :</strong> <span style="color:var(--gold); font-size:1.15rem;">${fmt(parJour)} / jour réel</span>
    </div>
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
  const { error } = await db.rpc('demander_ouverture_compte', {
    p_nom_rp: document.getElementById('reg-nom').value.trim(),
    p_dob: document.getElementById('reg-dob').value,
    p_telephone: document.getElementById('reg-tel').value.trim(),
    p_email_rp: document.getElementById('reg-mail').value.trim(),
    p_password: document.getElementById('reg-pass').value
  });
  if (error) return showAuthMsg("Erreur : " + error.message);

  showAuthMsg("Demande envoyée ! Vous recevrez votre matricule (C-xxxx) en jeu dès validation.");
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
  document.getElementById('user-badge').textContent = `${profile.nom_rp} (${profile.identifiant} - ${profile.role})`;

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
  select.innerHTML = loanTypes.map(t => `<option value="${t.id}">${t.nom} (Intérêt ${t.taux_interet}% + Assur. ${t.taux_assurance ?? 0}% - Max ${fmt(t.montant_max)} / ${t.duree_max_jours}j)</option>`).join('');

  ['loan-type', 'loan-amount', 'loan-days'].forEach(id => {
    document.getElementById(id).addEventListener('input', () => {
      const t = loanTypes.find(x => String(x.id) === String(select.value));
      const m = Number(document.getElementById('loan-amount').value) || 0;
      const d = Number(document.getElementById('loan-days').value) || 1;
      if (!t) return;
      const interets = Math.round(m * (Number(t.taux_interet) / 100));
      const assurance = Math.round(m * ((Number(t.taux_assurance) || 0) / 100));
      const tot = m + interets + assurance;
      document.getElementById('loan-preview').innerHTML = `Intérêts : <strong>${fmt(interets)}</strong> | Assurance : <strong>${fmt(assurance)}</strong><br>Total dû : <strong>${fmt(tot)}</strong> | Soit <strong>${fmt(Math.round(tot / d))} / jour réel</strong>`;
    });
  });

  document.getElementById('form-new-loan').onsubmit = async (e) => {
    e.preventDefault();
    const t = loanTypes.find(x => String(x.id) === String(select.value));
    const montant = Number(document.getElementById('loan-amount').value);
    const duree = Number(document.getElementById('loan-days').value);
    if (montant > t.montant_max || duree > t.duree_max_jours) return alert("Montant ou durée supérieure au plafond autorisé pour ce prêt.");

    const tauxGlobal = Number(t.taux_interet) + (Number(t.taux_assurance) || 0);
    const total = Math.round(montant * (1 + tauxGlobal / 100));
    const mensualite = Math.round(total / duree);

    await db.from('prets_legaux').insert({
      client_id: currentUser.id, type_pret_id: t.id, montant_prete: montant,
            taux_interet: tauxGlobal, montant_total_a_rembourser: total,
      duree_jours_reels: duree, mensualite_rp: mensualite, statut: 'En attente'
    });
    alert("Demande de prêt envoyée à un conseiller !");
    location.reload();
  };

  const { data: myLoans } = await db.from('prets_legaux').select('*, types_prets(nom)').eq('client_id', currentUser.id);
  const tbody = document.getElementById('client-loans-table');
  let totalDette = 0;

  tbody.innerHTML = (myLoans || []).map(l => {
    const dejaPaye = Number(l.montant_rembourse || (l.jours_payes * l.mensualite_rp));
    const reste = Math.max(0, l.montant_total_a_rembourser - dejaPaye);
    if (l.statut === 'En cours') totalDette += reste;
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
    <p><strong>Numéro Client :</strong> ${currentProfile.identifiant}</p>
    <p><strong>Nombre de dossiers :</strong> ${(myLoans || []).length}</p>
    <p><strong>Reste total à rembourser :</strong> <span style="color:var(--gold); font-size:1.2rem;">${fmt(totalDette)}</span></p>
  `;
}

// --- STAFF ---
let cachedStaffLoans = [];
let cachedClients = [];

async function setupStaffSection() {
  const { data: pendingUsers } = await db.from('profils').select('*').eq('statut_compte', 'En attente');
  document.getElementById('staff-users-table').innerHTML = (pendingUsers || []).length
    ? pendingUsers.map(u => `
      <tr>
        <td>${u.nom_rp}</td>
        <td>${u.date_naissance_rp || '-'}</td>
        <td>${u.telephone_rp || '-'}</td>
        <td>${u.email_rp || '-'}</td>
        <td>
          <button class="btn-sm btn-success" onclick="validateUser('${u.id}', 'Validé')">Approuver (C-xxxx)</button>
          <button class="btn-sm btn-danger" onclick="validateUser('${u.id}', 'Refusé')">Refuser</button>
        </td>
      </tr>`).join('')
    : '<tr><td colspan="5" style="color:var(--muted);">Aucun compte en attente.</td></tr>';

  const { data: clients } = await db.from('profils').select('*').eq('statut_compte', 'Validé').order('identifiant');
  cachedClients = clients || [];
  document.getElementById('staff-client-filter').innerHTML = `<option value="">-- Sélectionnez un client (C-xxxx) --</option>` +
    cachedClients.map(c => `<option value="${c.id}">${c.identifiant} - ${c.nom_rp}</option>`).join('');

  const { data: allLoans } = await db.from('prets_legaux').select('*, profils(identifiant, nom_rp), types_prets(nom)');
  cachedStaffLoans = allLoans || [];

  renderGlobalActiveLoans();
}

function renderClientDossier() {
  const clientId = document.getElementById('staff-client-filter').value;
  const panel = document.getElementById('client-dossier-panel');
  if (!clientId) return panel.classList.add('hidden');

  const client = cachedClients.find(c => c.id === clientId);
  if (!client) return;
  panel.classList.remove('hidden');

  document.getElementById('dossier-identity').innerHTML = `
    <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0.8rem;">
      <div><strong>Matricule :</strong> <span style="color:var(--gold);">${client.identifiant}</span></div>
      <div><strong>Nom & Prénom :</strong> ${client.nom_rp}</div>
      <div><strong>Date de naissance :</strong> ${client.date_naissance_rp || 'Non renseignée'}</div>
      <div><strong>Numéro de téléphone RP :</strong> ${client.telephone_rp || '-'}</div>
      <div><strong>Adresse mail RP :</strong> ${client.email_rp || '-'}</div>
    </div>
  `;

  const clientLoans = cachedStaffLoans.filter(l => l.client_id === clientId);
  const pending = clientLoans.filter(l => l.statut === 'En attente');
  const active = clientLoans.filter(l => l.statut === 'En cours');

  // Vérifie si le dossier appartient à un membre de l'entreprise (Employé ou Direction)
  const isEmployeeDossier = ['Employe_Standard', 'Associe_Illegal', 'Patron'].includes(client.role);
  const canApproveThisDossier = currentProfile.role === 'Patron' || (!isEmployeeDossier && client.id !== currentUser.id);

  document.getElementById('dossier-pending-loans').innerHTML = pending.length
    ? pending.map(l => `
      <tr>
        <td>${l.types_prets?.nom || 'Prêt'}</td>
        <td>${fmt(l.montant_prete)}</td>
        <td>${fmt(l.montant_total_a_rembourser)}</td>
        <td>${l.duree_jours_reels}j (${l.duree_jours_reels} mois RP)</td>
        <td>
          ${canApproveThisDossier
            ? `<button class="btn-sm btn-success" onclick="updateLoanStatus('${l.id}', 'En cours')">Accepter</button>
               <button class="btn-sm btn-danger" onclick="updateLoanStatus('${l.id}', 'Refusé')">Refuser</button>`
            : `<span class="badge badge-wait">Validation Direction requise</span>`}
        </td>
      </tr>`).join('')
    : '<tr><td colspan="5" style="color:var(--muted);">Aucune demande en attente pour ce dossier.</td></tr>';

  document.getElementById('dossier-active-loans').innerHTML = active.length
    ? active.map(l => {
        const dejaPaye = Number(l.montant_rembourse || (l.jours_payes * l.mensualite_rp));
        const reste = Math.max(0, l.montant_total_a_rembourser - dejaPaye);
        const joursRestants = Math.max(0, l.duree_jours_reels - l.jours_payes);
        return `<tr>
          <td>${l.types_prets?.nom || 'Prêt'}</td>
          <td>${fmt(l.montant_prete)}</td>
          <td>${fmt(l.montant_total_a_rembourser)}</td>
          <td style="color:var(--gold); font-weight:bold;">${fmt(reste)}</td>
          <td><strong>${joursRestants}j</strong> (${joursRestants} mois RP)</td>
        </tr>`;
      }).join('')
    : '<tr><td colspan="5" style="color:var(--muted);">Aucun prêt en cours pour ce dossier.</td></tr>';

  const earlySelect = document.getElementById('early-loan-select');
  earlySelect.innerHTML = active.length
    ? active.map(l => {
        const dejaPaye = Number(l.montant_rembourse || (l.jours_payes * l.mensualite_rp));
        const reste = Math.max(0, l.montant_total_a_rembourser - dejaPaye);
        return `<option value="${l.id}">${l.types_prets?.nom} - Emprunté : ${fmt(l.montant_prete)} | Reste : ${fmt(reste)}</option>`;
      }).join('')
    : '<option value="">Aucun prêt actif à rembourser</option>';

  document.getElementById('form-early-repay').onsubmit = async (e) => {
    e.preventDefault();
    if (!canApproveThisDossier) return alert("Seule la Direction peut valider une opération sur le prêt d'un employé.");
    const loan = active.find(x => x.id === earlySelect.value);
    const versement = Number(document.getElementById('early-amount').value);
    if (!loan || versement <= 0) return;

    const dejaPaye = Number(loan.montant_rembourse || (loan.jours_payes * loan.mensualite_rp));
    const resteActuel = Math.max(0, loan.montant_total_a_rembourser - dejaPaye);
    if (versement > resteActuel) return alert(`Montant trop élevé (Reste à payer : ${fmt(resteActuel)}).`);

    const nouveauTotalPaye = dejaPaye + versement;
    const nouveauReste = Math.max(0, loan.montant_total_a_rembourser - nouveauTotalPaye);
    const joursRestants = Math.max(1, loan.duree_jours_reels - loan.jours_payes);
    const nouvelleMensualite = nouveauReste === 0 ? 0 : Math.ceil(nouveauReste / joursRestants);
    const nouveauStatut = nouveauReste === 0 ? 'Remboursé' : 'En cours';

    await db.from('prets_legaux').update({
      montant_rembourse: nouveauTotalPaye,
      mensualite_rp: nouvelleMensualite,
      statut: nouveauStatut
    }).eq('id', loan.id);

    alert(nouveauReste === 0 ? "Prêt soldé par anticipation !" : `Remboursement anticipé enregistré ! Nouveau reste : ${fmt(nouveauReste)}.`);
    location.reload();
  };
}

function renderGlobalActiveLoans() {
  const activeLoans = cachedStaffLoans.filter(l => l.statut === 'En cours');
  document.getElementById('staff-active-loans').innerHTML = activeLoans.length
    ? activeLoans.map(l => {
        const dejaPaye = Number(l.montant_rembourse || (l.jours_payes * l.mensualite_rp));
        const reste = Math.max(0, l.montant_total_a_rembourser - dejaPaye);
        const joursRestants = Math.max(0, l.duree_jours_reels - l.jours_payes);
        return `<tr>
          <td><strong>${l.profils?.identifiant}</strong></td>
          <td>${l.profils?.nom_rp}</td>
          <td>${fmt(l.mensualite_rp)}</td>
          <td>${joursRestants}j (${joursRestants} mois RP)</td>
          <td style="color:var(--gold);">${fmt(reste)}</td>
          <td><button class="btn-sm" onclick="payOneDay('${l.id}')">+1 Jour Payé</button></td>
        </tr>`;
      }).join('')
    : '<tr><td colspan="6" style="color:var(--muted);">Aucun prêt en cours.</td></tr>';
}

async function validateUser(id, statut) {
  if (statut === 'Refusé') {
    await db.from('profils').update({ statut_compte: 'Refusé' }).eq('id', id);
    return location.reload();
  }
  const { data: codeGenere, error } = await db.rpc('generer_matricule_et_role', { target_user_id: id, nouveau_role: 'Client_Legal' });
  if (error) return alert("Erreur : " + error.message);
  alert(`Compte approuvé ! Numéro client attribué : ${codeGenere}`);
  location.reload();
}

async function updateLoanStatus(id, statut) {
  await db.from('prets_legaux').update({ statut }).eq('id', id);
  location.reload();
}

async function payOneDay(id) {
  const loan = cachedStaffLoans.find(x => x.id === id);
  if (!loan) return;
  const nextPaid = loan.jours_payes + 1;
  const dejaPaye = Number(loan.montant_rembourse || (loan.jours_payes * loan.mensualite_rp));
  const nouveauTotalPaye = Math.min(loan.montant_total_a_rembourser, dejaPaye + Number(loan.mensualite_rp));
  const nouveauReste = Math.max(0, loan.montant_total_a_rembourser - nouveauTotalPaye);
  const statut = (nextPaid >= loan.duree_jours_reels || nouveauReste === 0) ? 'Remboursé' : 'En cours';

  await db.from('prets_legaux').update({ jours_payes: nextPaid, montant_rembourse: nouveauTotalPaye, statut }).eq('id', id);
  location.reload();
}

// --- VIP & BLANCHIMENT ---
async function setupVIPSection() {
  document.getElementById('display-launder-rate').textContent = globalSettings.taux_commission_blanchiment;
  const { data: vips } = await db.from('profils').select('*').eq('role', 'Client_VIP');
  document.getElementById('launder-client').innerHTML = (vips || []).map(v => `<option value="${v.id}">${v.identifiant} - ${v.nom_rp}</option>`).join('');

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

  const { data: ops } = await db.from('operations_blanchiment').select('*, profils(identifiant, nom_rp)');
  const canEdit = ['Associe_Illegal', 'Patron'].includes(currentProfile.role);
  document.getElementById('launder-table').innerHTML = (ops || []).map(o => `
    <tr><td>${o.profils?.identifiant} - ${o.profils?.nom_rp}</td><td>${fmt(o.argent_sale_depose)}</td><td>${o.taux_commission}%</td>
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

  document.getElementById('form-hire-employee').onsubmit = async (e) => {
    e.preventDefault();
    const { data: matricule, error } = await db.rpc('recruter_employe', {
      p_nom_rp: document.getElementById('hire-nom').value.trim(),
      p_dob: document.getElementById('hire-dob').value,
      p_telephone: document.getElementById('hire-tel').value.trim(),
      p_email_rp: document.getElementById('hire-mail').value.trim(),
      p_role: document.getElementById('hire-role').value,
      p_password: document.getElementById('hire-pass').value
    });
    if (error) return alert("Erreur lors du recrutement : " + error.message);
    alert(`Employé recruté !\nMatricule de connexion : ${matricule}`);
    location.reload();
  };

  document.getElementById('form-update-commission').onsubmit = async (e) => {
    e.preventDefault();
    await db.from('parametres_entreprise').update({ taux_commission_blanchiment: Number(document.getElementById('admin-comm-rate').value) }).eq('id', 1);
    alert("Commission mise à jour !");
    location.reload();
  };

  document.getElementById('form-create-type').onsubmit = async (e) => {
    e.preventDefault();
    const editId = document.getElementById('edit-type-id').value;
    const payload = {
      nom: document.getElementById('type-nom').value.trim(),
      taux_interet: Number(document.getElementById('type-taux').value),
      taux_assurance: Number(document.getElementById('type-assurance').value),
      duree_max_jours: Number(document.getElementById('type-duree').value),
      montant_min: Number(document.getElementById('type-min').value),
      montant_max: Number(document.getElementById('type-max').value)
    };

    if (editId) {
      await db.from('types_prets').update(payload).eq('id', editId);
      alert("Formule de prêt mise à jour !");
    } else {
      await db.from('types_prets').insert(payload);
      alert("Nouvelle formule ajoutée !");
    }
    location.reload();
  };

  document.getElementById('admin-types-table').innerHTML = loanTypes.map(t => `
    <tr>
      <td>${t.nom}</td>
      <td>${t.taux_interet}%</td>
      <td>${t.taux_assurance ?? 0}%</td>
      <td>${t.duree_max_jours}j</td>
      <td>${fmt(t.montant_max)}</td>
      <td>
        <button type="button" class="btn-sm" onclick="editLoanType('${t.id}')">Éditer</button>
        <button type="button" class="btn-sm btn-danger" onclick="disableLoanType('${t.id}')">Supprimer</button>
      </td>
    </tr>
  `).join('');

  const { data: users } = await db.from('profils').select('*').order('identifiant');
  document.getElementById('admin-user-select').innerHTML = (users || []).map(u => `<option value="${u.id}">${u.identifiant} - ${u.nom_rp} (${u.role})</option>`).join('');

    const staffList = (users || []).filter(u => ['Employe_Standard', 'Associe_Illegal', 'Patron'].includes(u.role));
  window.cachedStaffList = staffList;
  document.getElementById('admin-staff-directory').innerHTML = staffList.map(s => `
    <tr>
      <td><strong>${s.identifiant}</strong></td>
      <td>${s.nom_rp}</td>
      <td>${s.date_naissance_rp || '-'}</td>
      <td>${s.telephone_rp || '-'}</td>
      <td>${s.email_rp || '-'}</td>
      <td><span class="badge badge-ok">${s.role}</span></td>
      <td>
        <button type="button" class="btn-sm" onclick="openEditEmployee('${s.id}')">Éditer</button>
        ${s.id !== currentUser.id ? `<button type="button" class="btn-sm btn-danger" onclick="fireEmployee('${s.id}', '${s.nom_rp}')">Virer</button>` : ''}
      </td>
    </tr>
  `).join('');

  document.getElementById('form-edit-employee').onsubmit = async (e) => {
    e.preventDefault();
    const { data: matriculeFinal, error } = await db.rpc('editer_employe', {
      target_user_id: document.getElementById('edit-emp-id').value,
      p_nom_rp: document.getElementById('edit-emp-nom').value.trim(),
      p_dob: document.getElementById('edit-emp-dob').value,
      p_telephone: document.getElementById('edit-emp-tel').value.trim(),
      p_email_rp: document.getElementById('edit-emp-mail').value.trim(),
      p_role: document.getElementById('edit-emp-role').value,
      p_new_password: document.getElementById('edit-emp-pass').value.trim() || null
    });
    if (error) return alert("Erreur lors de la modification : " + error.message);
    alert(`Fiche employé mise à jour ! (Matricule : ${matriculeFinal})`);
    location.reload();
  };

  document.getElementById('form-update-role').onsubmit = async (e) => {
    e.preventDefault();
    const targetId = document.getElementById('admin-user-select').value;
    const newRole = document.getElementById('admin-role-select').value;
    const { data: nouveauCode, error } = await db.rpc('generer_matricule_et_role', { target_user_id: targetId, nouveau_role: newRole });
    if (error) return alert("Erreur : " + error.message);
    alert(`Rôle mis à jour ! Nouvel identifiant : ${nouveauCode}`);
    location.reload();
  };
}
function editLoanType(id) {
  const t = loanTypes.find(x => String(x.id) === String(id));
  if (!t) return;
  document.getElementById('loan-form-title').textContent = `Modifier : ${t.nom}`;
  document.getElementById('edit-type-id').value = t.id;
  document.getElementById('type-nom').value = t.nom;
  document.getElementById('type-taux').value = t.taux_interet;
  document.getElementById('type-assurance').value = t.taux_assurance ?? 0;
  document.getElementById('type-duree').value = t.duree_max_jours;
  document.getElementById('type-min').value = t.montant_min || 1000;
  document.getElementById('type-max').value = t.montant_max;
  document.getElementById('btn-cancel-edit').classList.remove('hidden');
  document.getElementById('loan-form-title').scrollIntoView({ behavior: 'smooth' });
}

function resetTypeForm() {
  document.getElementById('loan-form-title').textContent = 'Créer / Éditer un type de prêt';
  document.getElementById('form-create-type').reset();
  document.getElementById('edit-type-id').value = '';
  document.getElementById('btn-cancel-edit').classList.add('hidden');
}

async function fireEmployee(id, nom) {
  if (!confirm(`Confirmer le licenciement de ${nom} ? Son accès employé sera immédiatement coupé.`)) return;
  const { error } = await db.rpc('virer_employe', { target_user_id: id });
  if (error) return alert("Erreur : " + error.message);
  alert(`${nom} a été licencié et son accès a été révoqué.`);
  location.reload();
}

async function disableLoanType(id) {
  await db.from('types_prets').update({ actif: false }).eq('id', id);
  location.reload();
}
function openEditEmployee(id) {
  const emp = (window.cachedStaffList || []).find(x => x.id === id);
  if (!emp) return;
  document.getElementById('edit-emp-title').textContent = `Modifier la fiche de ${emp.nom_rp} (${emp.identifiant})`;
  document.getElementById('edit-emp-id').value = emp.id;
  document.getElementById('edit-emp-nom').value = emp.nom_rp;
  document.getElementById('edit-emp-dob').value = emp.date_naissance_rp || '';
  document.getElementById('edit-emp-tel').value = emp.telephone_rp || '';
  document.getElementById('edit-emp-mail').value = emp.email_rp || '';
  document.getElementById('edit-emp-role').value = emp.role;
  document.getElementById('edit-emp-pass').value = '';
  document.getElementById('edit-employee-panel').classList.remove('hidden');
  document.getElementById('edit-employee-panel').scrollIntoView({ behavior: 'smooth' });
}

function closeEditEmployee() {
  document.getElementById('edit-employee-panel').classList.add('hidden');
}
