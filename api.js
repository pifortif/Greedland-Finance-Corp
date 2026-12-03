// =========================================================
// CONFIGURATION SUPABASE - GREEDLAND FINANCE CORP.
// =========================================================
const SUPABASE_URL = 'https://fbekhfsdxtvmqyfvzfdf.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZiZWtoZnNkeHR2bXF5ZnZ6ZmRmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNDczNjQsImV4cCI6MjExMTcyMzM2NH0.oGWYfeFzleSSK_YRV4n1-47I-s1ERh133WeGJBWXies';

// =========================================================
// FONCTIONS UTILITAIRES GLOBALES
// =========================================================

// Formater un nombre en Euros (€)
function formatEuro(val) {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR'
  }).format(val || 0);
}

// Formater une date ISO en format français lisible
function formatDate(dateString) {
  if (!dateString) return '-';
  return new Date(dateString).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

// Générer un numéro de compte au format C-xxxx (Client) ou S-xxxx (Staff)
function genererNumeroCompteAleatoire(typeCompte = 'Client') {
  const prefixe = typeCompte === 'Staff' ? 'S-' : 'C-';
  const chiffres = Math.floor(1000 + Math.random() * 9000);
  return `${prefixe}${chiffres}`;
}

// Générer un numéro de compte unique vérifié dans public.utilisateurs
async function genererNumeroCompteUnique(typeCompte = 'Client', maxTentatives = 20) {
  for (let i = 0; i < maxTentatives; i++) {
    const candidat = genererNumeroCompteAleatoire(typeCompte);
    const { data, error } = await db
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

// Récupérer le profil complet de l'utilisateur connecté (Auth + Table utilisateurs)
async function getUtilisateurConnecte() {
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

// Déconnexion globale
async function deconnexion() {
  await db.auth.signOut();
  window.location.href = 'index.html';
}
