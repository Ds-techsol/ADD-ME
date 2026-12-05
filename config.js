// Ces deux valeurs sont des identifiants publics Supabase.
// Ne jamais mettre une clé service_role ou un mot de passe ici.
export const SUPABASE_URL = "https://ofvkscdmizansqchdfxk.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_T6oka9iT5dApb__m2TIhHQ_em-6vhNA";

// Effet de chaque type de transaction sur les soldes, en multiples du montant.
// +1 = le solde augmente du montant, -1 = il diminue du montant.
// La fonction SQL add_transaction reçoit ces deltas ; elle ne les calcule pas.
// À VÉRIFIER avec ton activité réelle, puis modifier ici si besoin.
export const DELTA_RULES = {
  "Dépôt":     { electronic: -1, cash: +1 }, // le client donne du cash, tu envoies de l'e-money
  "Retrait":   { electronic: +1, cash: -1 }, // tu donnes du cash, tu reçois de l'e-money
  "Transfert": { electronic: -1, cash: +1 }, // le client donne du cash, tu envoies l'e-money
  "Paiement":  { electronic: -1, cash: +1 }  // le client donne du cash, tu paies par e-money
};
