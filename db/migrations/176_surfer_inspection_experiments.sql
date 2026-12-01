CREATE TABLE frontend_ask.surfer_inspection_experiments (
    project_id text NOT NULL REFERENCES project_admin.projects(id),
    experiment_id text NOT NULL,
    selection_key text NOT NULL,
    meaning_digest text NOT NULL,
    state text NOT NULL CHECK (state IN ('RUNNING', 'SUCCEEDED', 'FAILED', 'OUTCOME_UNKNOWN')),
    receipt jsonb,
    PRIMARY KEY (project_id, experiment_id),
    UNIQUE (project_id, selection_key),
    CHECK ((state = 'SUCCEEDED') = (receipt IS NOT NULL))
);
CREATE TRIGGER surfer_inspection_experiments_t3_write_fence
    BEFORE INSERT OR UPDATE ON frontend_ask.surfer_inspection_experiments
    FOR EACH ROW EXECUTE FUNCTION project_admin.t3_guard_project_knowledge_write();
ALTER TABLE frontend_ask.surfer_inspection_experiments OWNER TO shotgun_schema_owner;
REVOKE ALL ON frontend_ask.surfer_inspection_experiments FROM PUBLIC, shotgun_runtime;
GRANT SELECT, INSERT, UPDATE (state, receipt) ON frontend_ask.surfer_inspection_experiments TO shotgun_runtime;

ALTER FUNCTION frontend_ask.t3_erase_project_ask(text, uuid) RENAME TO t3_erase_project_ask_before_inspections;
REVOKE ALL ON FUNCTION frontend_ask.t3_erase_project_ask_before_inspections(text, uuid) FROM PUBLIC, shotgun_erasure_executor;
CREATE FUNCTION frontend_ask.t3_erase_project_ask(target_project_id text, reset_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, frontend_ask AS $$
DECLARE
    result jsonb;
    deleted bigint;
BEGIN
    result := frontend_ask.t3_erase_project_ask_before_inspections(target_project_id, reset_request_id);
    DELETE FROM frontend_ask.surfer_inspection_experiments WHERE project_id = target_project_id;
    GET DIAGNOSTICS deleted = ROW_COUNT;
    RETURN result || jsonb_build_object('surferInspectionExperiments', deleted);
END
$$;
ALTER FUNCTION frontend_ask.t3_erase_project_ask(text, uuid) OWNER TO shotgun_schema_owner;
REVOKE ALL ON FUNCTION frontend_ask.t3_erase_project_ask(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION frontend_ask.t3_erase_project_ask(text, uuid) TO shotgun_erasure_executor;
