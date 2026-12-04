-- OnMuhasebe — sunucu PG 18 kümesinde (18/onmuhasebe, 127.0.0.1:5440) roller ve veritabanı.
-- Çalıştıran: kurulum-1-temel.sh (root → `sudo -u postgres`, `cd /`). Tekrar çalıştırılabilir; var olan parolayı değiştirmez.
-- Parolalar psql değişkeniyle standart girdiden gelir (\set), bu dosyada ve komut satırında görünmez.
-- Model:
--   onmuhasebe_migrator  veritabanının ve public şemasının sahibi; yalnız migration ve seed (yayin.sh) kullanır.
--   onmuhasebe_runtime   uygulamanın bağlandığı rol; tablolarda yalnız okuma/yazma, DDL yok.
--   onmuhasebe_ai_reader AI serbest sorgu sandbox'ının yetkisiz rolü (NOLOGIN; bkz. prisma/migrations/*_ai_sandbox).
--                        Migration rolü rol oluşturamaz (NOCREATEROLE); rol burada süper kullanıcıyla açılır ve migration'ın
--                        fonksiyon sahipliğini devredebilmesi için migrator'a ADMIN seçeneğiyle verilir.
-- Hiçbiri süper kullanıcı değil, RLS'i aşamaz, veritabanı/rol oluşturamaz.
\set ON_ERROR_STOP on
SELECT format('CREATE ROLE onmuhasebe_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', :'migrator_pw')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'onmuhasebe_migrator') \gexec
SELECT format('CREATE ROLE onmuhasebe_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 30 PASSWORD %L', :'runtime_pw')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'onmuhasebe_runtime') \gexec
SELECT 'CREATE ROLE onmuhasebe_ai_reader NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS'
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'onmuhasebe_ai_reader') \gexec
GRANT onmuhasebe_ai_reader TO onmuhasebe_migrator WITH ADMIN OPTION;
-- Var olan rolün yetkisi beklenenden yüksekse dur (sessizce düzeltme yok).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles
             WHERE rolname IN ('onmuhasebe_migrator', 'onmuhasebe_runtime', 'onmuhasebe_ai_reader')
               AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)) THEN
    RAISE EXCEPTION 'uygulama rollerinden birinin yetkisi beklenenden yüksek; değiştirilmedi';
  END IF;
END $$;
SELECT format('CREATE DATABASE %I OWNER onmuhasebe_migrator ENCODING ''UTF8'' TEMPLATE template0', :'db')
 WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db') \gexec
SELECT format('ALTER DATABASE %I SET timezone TO ''UTC''', :'db') \gexec
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', :'db') \gexec
-- TEMPORARY: AI sandbox her istekte geri alınan transaction içinde geçici görünüm açar.
SELECT format('GRANT CONNECT, TEMPORARY ON DATABASE %I TO onmuhasebe_runtime', :'db') \gexec
\connect :db
ALTER SCHEMA public OWNER TO onmuhasebe_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO onmuhasebe_runtime;
-- Migration'ların oluşturacağı tablo ve diziler çalışma rolüne otomatik açılır (DDL yetkisi verilmez).
ALTER DEFAULT PRIVILEGES FOR ROLE onmuhasebe_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO onmuhasebe_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE onmuhasebe_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO onmuhasebe_runtime;
