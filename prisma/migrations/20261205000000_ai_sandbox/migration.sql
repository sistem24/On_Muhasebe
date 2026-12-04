-- AI asistanının serbest SQL sorguları için veritabanı düzeyinde yalıtım (sandbox).
--
-- Model: uygulama her istekte, geri alınacak (ROLLBACK) bir transaction içinde yalnızca o firmanın satırlarını
-- gösteren geçici görünümler (pg_temp) oluşturur ve sorguyu `ai_sandbox.run_query` ile çalıştırır.
-- Fonksiyon SECURITY DEFINER olarak hiçbir tabloya yetkisi olmayan `onmuhasebe_ai_reader` rolüyle çalışır:
--   * ana tablolara (public.*) erişemez, yalnızca kendisine GRANT edilen geçici görünümleri okur;
--   * SECURITY DEFINER bağlamında SET ROLE / set_config('role') yasaktır, rol yükseltilemez;
--   * transaction salt-okunurdur ve zaman aşımı vardır; görünümler commit edilmediği için diğer oturumlar göremez.
-- Firma kimliği görünüm tanımına sabit yazıldığından sorgu içinden değiştirilemez (GUC tabanlı RLS'nin aksine).
--
-- Rol oluşturma yetkisi (CREATEROLE) yoksa blok uyarı verip atlanır; AI asistanı hazır sorgu kataloğuyla çalışmaya
-- devam eder. Kurulum için: docs/YOL-HARITASI.md → Faz 5, "AI sandbox rolü".

DO $migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'onmuhasebe_ai_reader') THEN
    CREATE ROLE onmuhasebe_ai_reader NOLOGIN NOINHERIT;
  END IF;
  EXECUTE format('GRANT onmuhasebe_ai_reader TO %I', current_user);

  CREATE SCHEMA IF NOT EXISTS ai_sandbox;
  REVOKE ALL ON SCHEMA ai_sandbox FROM PUBLIC;
  GRANT CREATE ON SCHEMA ai_sandbox TO onmuhasebe_ai_reader;

  CREATE OR REPLACE FUNCTION ai_sandbox.run_query(query text, max_rows integer)
    RETURNS SETOF json
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = pg_temp, pg_catalog
  AS $fn$
  BEGIN
    RETURN QUERY EXECUTE format(
      'SELECT row_to_json(q) FROM (%s) q LIMIT %s',
      query,
      least(greatest(max_rows, 1), 500)
    );
  END
  $fn$;

  ALTER FUNCTION ai_sandbox.run_query(text, integer) OWNER TO onmuhasebe_ai_reader;
  REVOKE CREATE ON SCHEMA ai_sandbox FROM onmuhasebe_ai_reader;
  REVOKE ALL ON FUNCTION ai_sandbox.run_query(text, integer) FROM PUBLIC;
  EXECUTE format('GRANT EXECUTE ON FUNCTION ai_sandbox.run_query(text, integer) TO %I', current_user);
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE WARNING 'AI sandbox kurulamadi (%). Serbest AI sorgusu kapali kalir.', SQLERRM;
END
$migration$;
