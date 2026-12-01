-- Reusable, advisory extraction cache keyed to the exact indexed Source revision.
CREATE TABLE frontend_ask.surfer_section_policy_candidates (
    project_id text NOT NULL,
    source_version_id uuid NOT NULL REFERENCES asset.source_versions(source_version_id) ON DELETE CASCADE,
    revision_id text NOT NULL,
    indexing_result_id text NOT NULL,
    evidence_id text NOT NULL,
    extractor_revision text NOT NULL,
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object' AND length(payload::text) <= 32000),
    digest text NOT NULL CHECK (digest ~ '^sha256:[a-f0-9]{64}$'),
    PRIMARY KEY (project_id, source_version_id, revision_id, indexing_result_id, evidence_id, extractor_revision)
);
CREATE INDEX surfer_section_policy_candidates_source_version
    ON frontend_ask.surfer_section_policy_candidates (source_version_id);
CREATE TRIGGER surfer_section_policy_candidates_t3_write_fence
    BEFORE INSERT ON frontend_ask.surfer_section_policy_candidates
    FOR EACH ROW EXECUTE FUNCTION project_admin.t3_guard_project_knowledge_write();
REVOKE ALL ON frontend_ask.surfer_section_policy_candidates FROM PUBLIC, shotgun_runtime;
GRANT SELECT, INSERT ON frontend_ask.surfer_section_policy_candidates TO shotgun_runtime;
