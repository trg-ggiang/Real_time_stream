BEGIN;

CREATE FUNCTION clubspace_v2_private.notify_support_report_received()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.notifications(recipient_id, type, title, body, data, deduplication_key, created_at)
  VALUES (
    NEW.reporter_id,
    'support.report_received',
    'Đã tiếp nhận báo cáo sự cố',
    'Cảm ơn bạn đã gửi báo cáo. Đội ngũ uniCircle sẽ xem xét và khắc phục sự cố.',
    jsonb_build_object('href', '/help/reports/' || NEW.report_id),
    'support.report_received:' || NEW.report_id,
    clock_timestamp()
  );
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION clubspace_v2_private.notify_support_report_received() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER support_report_received AFTER INSERT ON public.support_reports
  FOR EACH ROW EXECUTE FUNCTION clubspace_v2_private.notify_support_report_received();

CREATE OR REPLACE FUNCTION public.clubspace_read_head_notifications(p_actor uuid, p_through timestamptz)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE n integer;
BEGIN
  UPDATE public.notifications SET read_at = greatest(clock_timestamp(), created_at)
  WHERE recipient_id = p_actor
    AND type IN ('department.head_assigned', 'recruitment.application', 'recruitment.accepted', 'recruitment.rejected',
      'post.published', 'activity.published', 'recruitment.published', 'support.report_received')
    AND read_at IS NULL AND created_at <= p_through;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.clubspace_read_head_notifications(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clubspace_read_head_notifications(uuid, timestamptz) TO service_role;

REVOKE UPDATE ON public.support_reports FROM service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
