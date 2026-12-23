/* Configuracio publica de Supabase per al mode online de PopToy.
   Aquests dos valors son publics: la clau "anon" no es cap secret. La seguretat
   la posen les regles RLS i les funcions de supabase/setup.sql.
   Passos:
   1. Crea un projecte a supabase.com.
   2. Al SQL Editor, executa el fitxer supabase/setup.sql.
   3. Copia aqui la Project URL i la clau anon publica (Project Settings > API).
   4. Fes el primer administrador amb l'ordre SQL que surt al final de setup.sql. */
export const ONLINE = {
  url: '',
  anonKey: ''
};
