// =========================================================
// CONFIGURATION SUPABASE - GREEDLAND FINANCE CORP.
// =========================================================
const SUPABASE_URL = 'https://fbekhfsdxtvmqyfvzfdf.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZiZWtoZnNkeHR2bXF5ZnZ6ZmRmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNDczNjQsImV4cCI6MjExMTcyMzM2NH0.oGWYfeFzleSSK_YRV4n1-47I-s1ERh133WeGJBWXies';

// Initialisation du client global
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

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
