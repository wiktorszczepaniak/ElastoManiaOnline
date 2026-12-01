CREATE TABLE IF NOT EXISTS players (id bigserial PRIMARY KEY, nick text NOT NULL, password_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), settings jsonb NOT NULL DEFAULT '{}');
CREATE UNIQUE INDEX IF NOT EXISTS players_nick_lower ON players(lower(nick));
CREATE TABLE IF NOT EXISTS sessions (token_hash text PRIMARY KEY, player_id bigint REFERENCES players ON DELETE CASCADE, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS attempts (id uuid PRIMARY KEY, player_id bigint NOT NULL REFERENCES players, level text NOT NULL, level_hash text NOT NULL, engine text NOT NULL, time_cs integer NOT NULL CHECK(time_cs>0), verified boolean NOT NULL DEFAULT false, improved boolean NOT NULL DEFAULT false, replay jsonb, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS bests (player_id bigint NOT NULL REFERENCES players, level text NOT NULL, level_hash text NOT NULL, engine text NOT NULL, verified boolean NOT NULL, time_cs integer NOT NULL, attempt_id uuid NOT NULL REFERENCES attempts, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(player_id,level,level_hash,engine,verified));
CREATE INDEX IF NOT EXISTS bests_lookup ON bests(level,level_hash,engine,verified,time_cs,created_at);
CREATE TABLE IF NOT EXISTS gates (token_hash text PRIMARY KEY, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS tickets (id uuid PRIMARY KEY, player_id bigint NOT NULL REFERENCES players, started_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS game_assets (name text PRIMARY KEY CHECK(name IN ('elma.res','default.lgr')), data bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
