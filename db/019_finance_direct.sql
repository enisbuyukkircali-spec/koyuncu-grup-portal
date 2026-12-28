-- Keep all submitted requests and their historical approval choices intact.
-- A newly submitted request without a first approver is a genuine single-stage request.
DO $$
DECLARE c record; removed integer := 0;
BEGIN
 IF EXISTS (SELECT 1 FROM finance_module_migrations WHERE key='finance-direct-v2') THEN RETURN; END IF;
 FOR c IN SELECT conname,pg_get_constraintdef(oid) AS def FROM pg_constraint
 WHERE conrelid='finance_payment_requests'::regclass AND contype='c'
 LOOP
  IF (c.def LIKE '%status%' AND c.def LIKE '%party_id%' AND c.def LIKE '%first_approver_id%')
  OR (c.def LIKE '%status%' AND c.def LIKE '%PENDING_FINAL%' AND c.def LIKE '%first_decision%')
  OR (c.def LIKE '%status%' AND c.def LIKE '%APPROVED%' AND c.def LIKE '%final_decision%')
  OR (c.def NOT LIKE '%status%' AND c.def LIKE '%final_decision IS NULL%' AND c.def LIKE '%first_decision%')
  THEN
   EXECUTE format('ALTER TABLE finance_payment_requests DROP CONSTRAINT %I',c.conname);
   removed := removed+1;
  END IF;
 END LOOP;
 IF removed<>4 THEN RAISE EXCEPTION 'Unexpected finance approval constraints: %',removed; END IF;
 ALTER TABLE finance_payment_requests
  ADD CONSTRAINT finance_submitted_fields CHECK(status='DRAFT' OR (party_id IS NOT NULL AND final_approver_id IS NOT NULL AND submitted_at IS NOT NULL)),
  ADD CONSTRAINT finance_first_required CHECK(status<>'PENDING_FIRST' OR first_approver_id IS NOT NULL),
  ADD CONSTRAINT finance_single_stage CHECK(first_approver_id IS NOT NULL OR (first_decision IS NULL AND first_decided_at IS NULL)),
  ADD CONSTRAINT finance_final_ready CHECK(status<>'PENDING_FINAL' OR first_approver_id IS NULL OR first_decision='APPROVED'),
  ADD CONSTRAINT finance_approved CHECK(status<>'APPROVED' OR ((first_approver_id IS NULL OR first_decision='APPROVED') AND final_decision='APPROVED')),
  ADD CONSTRAINT finance_final_decision CHECK(final_decision IS NULL OR first_approver_id IS NULL OR first_decision='APPROVED');
 INSERT INTO finance_module_migrations(key) VALUES('finance-direct-v2');
END $$;
