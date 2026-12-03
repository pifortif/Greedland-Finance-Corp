// =========================================================
// CONFIGURATION SUPABASE - GREEDLAND FINANCE CORP.
// =========================================================
const SUPABASE_URL = 'https://fbekhfsdxtvmqyfvzfdf.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZiZWtoZnNkeHR2bXF5ZnZ6ZmRmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNDczNjQsImV4cCI6MjExMTcyMzM2NH0.oGWYfeFzleSSK_YRV4n1-47I-s1ERh133WeGJBWXies';

function creerClientSupabase() {
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    console.error('SDK Supabase non chargé.');
    return null;
  }

  const urlValide = SUPABASE_URL && SUPABASE_URL.startsWith('https://') && !SUPABASE_URL.includes('VOTRE_URL_SUPABASE');
  const cleValide = SUPABASE_ANON_KEY && SUPABASE_ANON_KEY.length > 20 && !SUPABASE_ANON_KEY.includes('VOTRE_CLE_ANON_SUPABASE');

  if (!urlValide || !cleValide) {
    console.error('Configuration Supabase manquante ou invalide dans api.js.');
    return null;
  }

  try {
    return window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch (err) {
    console.error('Erreur initialisation Supabase :', err);
    return null;
  }
}

const db = creerClientSupabase();

function verifierDbPret() {
  if (!db) {
    throw new Error('Supabase non configuré : vérifiez SUPABASE_URL et SUPABASE_ANON_KEY dans api.js.');
  }
  return db;
}

// =========================================================
// FONCTIONS UTILITAIRES GLOBALES
// =========================================================

function formatEuro(val) {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR'
  }).format(val || 0);
}

function formatDate(dateString) {
  if (!dateString) return '-';
  return new Date(dateString).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

function genererNumeroCompteAleatoire(typeCompte = 'Client') {
  const prefixe = typeCompte === 'Staff' ? 'S-' : 'C-';
  const chiffres = Math.floor(1000 + Math.random() * 9000);
  return `${prefixe}${chiffres}`;
}

async function genererNumeroCompteUnique(typeCompte = 'Client', maxTentatives = 20) {
  const client = verifierDbPret();

  for (let i = 0; i < maxTentatives; i++) {
    const candidat = genererNumeroCompteAleatoire(typeCompte);
    const { data, error } = await client
      .from('utilisateurs')
      .select('numero_compte')
      .eq('numero_compte', candidat)
      .maybeSingle();

    if (!error && !data) {
      return candidat;
    }
  }
  throw new Error('Impossible de générer un numéro de compte unique.');
}

async function getUtilisateurConnecte() {
  if (!db) return null;

  const { data: { session }, error: sessionError } = await db.auth.getSession();
  if (sessionError || !session) return null;

  const { data: profil, error: profilError } = await db
    .from('utilisateurs')
    .select('*')
    .eq('id', session.user.id)
    .single();

  if (profilError) {
    console.error('Erreur récupération profil :', profilError);
    return null;
  }

  return profil;
}

async function deconnexion() {
  if (db) {
    await db.auth.signOut();
  }
  window.location.href = 'index.html';
}
