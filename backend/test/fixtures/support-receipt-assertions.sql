DO $$ BEGIN
  IF EXISTS (SELECT FROM public.notifications) THEN RAISE EXCEPTION 'Legacy reports received a notification'; END IF;
  IF NOT EXISTS (SELECT FROM public.support_reports WHERE status = 'resolved') THEN RAISE EXCEPTION 'Legacy report data changed'; END IF;
END $$;

SET ROLE service_role;
INSERT INTO public.support_reports(report_id, reporter_id, category, title, description)
VALUES ('44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111', 'meetings', 'Camera không bật', 'Camera không bật được khi chuẩn bị vào họp.'),
       ('55555555-5555-4555-8555-555555555555', '22222222-2222-4222-8222-222222222222', 'account', 'Không mở được hồ sơ', 'Trang hồ sơ không mở được khi vừa đăng nhập.');
DO $$ BEGIN
  BEGIN
    INSERT INTO public.support_reports SELECT * FROM public.support_reports WHERE report_id = '44444444-4444-4444-8444-444444444444';
    RAISE EXCEPTION 'Duplicate ID accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    UPDATE public.support_reports SET status = 'in_progress';
    RAISE EXCEPTION 'Service role update allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF public.clubspace_read_head_notifications('11111111-1111-4111-8111-111111111111', '-infinity') <> 0 THEN
    RAISE EXCEPTION 'Read beyond snapshot';
  END IF;
  IF public.clubspace_read_head_notifications('11111111-1111-4111-8111-111111111111', clock_timestamp()) <> 1 THEN
    RAISE EXCEPTION 'Expected to mark exactly one receipt read';
  END IF;
END $$;
RESET ROLE;

DO $$ BEGIN
  IF (SELECT count(*) FROM public.notifications WHERE type = 'support.report_received') <> 2 THEN RAISE EXCEPTION 'Expected one receipt per new report'; END IF;
  IF NOT EXISTS (
    SELECT FROM public.notifications WHERE recipient_id = '11111111-1111-4111-8111-111111111111'
      AND data->>'href' = '/help/reports/44444444-4444-4444-8444-444444444444' AND read_at IS NOT NULL
  ) THEN RAISE EXCEPTION 'Expected receipt with report link to be read'; END IF;
  IF NOT EXISTS (
    SELECT FROM public.notifications WHERE recipient_id = '22222222-2222-4222-8222-222222222222' AND read_at IS NULL
  ) THEN RAISE EXCEPTION 'Another recipient was affected'; END IF;
END $$;

ALTER TABLE public.notifications ADD CHECK (data->>'href' <> '/help/reports/66666666-6666-4666-8666-666666666666');
SET ROLE service_role;
DO $$ BEGIN
  BEGIN
    INSERT INTO public.support_reports(report_id, reporter_id, category, title, description)
    VALUES ('66666666-6666-4666-8666-666666666666', '11111111-1111-4111-8111-111111111111', 'other', 'Không mở được trang', 'Trang không mở được khi vừa đăng nhập.');
    RAISE EXCEPTION 'Report accepted without a receipt';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  IF EXISTS (SELECT FROM public.support_reports WHERE report_id = '66666666-6666-4666-8666-666666666666') THEN
    RAISE EXCEPTION 'Report did not roll back';
  END IF;
END $$;
RESET ROLE;
