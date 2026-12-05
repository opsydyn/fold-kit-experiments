-- ADR 0136: owner-issued agent grants. Only the SHA-256 of a token is stored; the token is
-- shown once. Times are epoch milliseconds. A grant lives at most 7 days.
CREATE TABLE agentGrant (
  id TEXT NOT NULL PRIMARY KEY,
  organizationId TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  createdBy TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  tokenHash TEXT NOT NULL UNIQUE CHECK (length(tokenHash) = 64),
  capabilities TEXT NOT NULL,
  createdAt INTEGER NOT NULL,
  expiresAt INTEGER NOT NULL CHECK (expiresAt > createdAt AND expiresAt - createdAt <= 604800000),
  revokedAt INTEGER,
  lastUsedAt INTEGER
);

CREATE INDEX agentGrant_organization ON agentGrant(organizationId, createdAt);

-- At most ten grants that are neither revoked nor expired when a new one is issued.
CREATE TRIGGER agent_grant_capacity_on_insert
BEFORE INSERT ON agentGrant
WHEN (
  SELECT COUNT(*) FROM agentGrant
  WHERE organizationId = NEW.organizationId AND revokedAt IS NULL AND expiresAt > NEW.createdAt
) >= 10
BEGIN
  SELECT RAISE(ABORT, 'zloz_agent_grants_full');
END;

-- A grant's identity, team, creator, token and expiry never change; only revocation and
-- last use are recorded after issue.
CREATE TRIGGER agent_grant_immutable_on_update
BEFORE UPDATE OF id, organizationId, createdBy, name, tokenHash, capabilities, createdAt, expiresAt ON agentGrant
BEGIN
  SELECT RAISE(ABORT, 'zloz_agent_grant_immutable');
END;
