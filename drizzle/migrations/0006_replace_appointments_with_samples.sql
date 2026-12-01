CREATE FUNCTION public.can_receive_samples(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT public.is_approved_admin(_user_id) OR (public.has_role(_user_id, 'compras') AND EXISTS (SELECT 1 FROM public.profiles WHERE id=_user_id AND estado='aprobado')) $$;
REVOKE ALL ON FUNCTION public.can_receive_samples(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_receive_samples(uuid) TO authenticated, service_role;

CREATE TABLE public.tender_samples (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 quote_id uuid NOT NULL UNIQUE REFERENCES public.tender_quotes(id),
 tender_id uuid NOT NULL REFERENCES public.tenders(id),
 supplier_id uuid NOT NULL REFERENCES public.profiles(id),
 estado text NOT NULL DEFAULT 'pendiente_envio' CHECK (estado IN ('pendiente_envio','enviada','recibida')),
 foto_path text,
 sent_at timestamptz,
 sent_by uuid REFERENCES public.profiles(id),
 received_at timestamptz,
 received_by uuid REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((estado='pendiente_envio' AND foto_path IS NULL AND sent_at IS NULL AND sent_by IS NULL AND received_at IS NULL AND received_by IS NULL) OR (estado='enviada' AND foto_path IS NOT NULL AND sent_at IS NOT NULL AND sent_by=supplier_id AND received_at IS NULL AND received_by IS NULL) OR (estado='recibida' AND foto_path IS NOT NULL AND sent_at IS NOT NULL AND sent_by=supplier_id AND received_at IS NOT NULL AND received_by IS NOT NULL))
);
GRANT SELECT ON public.tender_samples TO authenticated;
GRANT ALL ON public.tender_samples TO service_role;
ALTER TABLE public.tender_samples ENABLE ROW LEVEL SECURITY;
CREATE POLICY samples_read ON public.tender_samples FOR SELECT TO authenticated USING (public.can_receive_samples(auth.uid()) OR (supplier_id=auth.uid() AND public.is_active_user(auth.uid())));
CREATE INDEX tender_samples_tender ON public.tender_samples(tender_id);

CREATE FUNCTION public.record_sample_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_event text; v_actor uuid;
BEGIN
 IF TG_OP='INSERT' THEN v_event:='muestra_pendiente_envio'; SELECT aprobado_por INTO v_actor FROM public.tender_quotes WHERE id=NEW.quote_id;
 ELSIF NEW.estado IS DISTINCT FROM OLD.estado THEN
  IF NEW.estado='enviada' THEN v_event:='muestra_enviada'; v_actor:=NEW.sent_by;
  ELSIF NEW.estado='recibida' THEN v_event:='muestra_recibida'; v_actor:=NEW.received_by;
  ELSE RAISE EXCEPTION 'Transición de muestra inválida'; END IF;
 ELSE RETURN NEW; END IF;
 INSERT INTO public.tender_history(tender_id,evento,actor_id,payload) VALUES (NEW.tender_id,v_event,v_actor,jsonb_build_object('sample_id',NEW.id,'quote_id',NEW.quote_id,'estado',NEW.estado,'foto_path',NEW.foto_path));
 IF v_event='muestra_pendiente_envio' THEN
  INSERT INTO public.notifications(user_id,tipo,titulo,mensaje,ref_id) VALUES (NEW.supplier_id,v_event,'Muestra pendiente de envío','Tu recomendación fue aprobada. Puedes enviar la muestra con su fotografía.',NEW.tender_id);
 ELSIF v_event='muestra_enviada' THEN
  INSERT INTO public.notifications(user_id,tipo,titulo,mensaje,ref_id) SELECT p.id,v_event,'Muestra pendiente de recepción','Hay una muestra enviada pendiente de confirmar físicamente en almacén.',NEW.tender_id FROM public.profiles p WHERE public.can_receive_samples(p.id);
 ELSE
  INSERT INTO public.notifications(user_id,tipo,titulo,mensaje,ref_id) VALUES (NEW.supplier_id,v_event,'Muestra recibida','Almacén confirmó la recepción física de tu muestra.',NEW.tender_id);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER tender_samples_history AFTER INSERT OR UPDATE ON public.tender_samples FOR EACH ROW EXECUTE FUNCTION public.record_sample_event();

CREATE FUNCTION public.prepare_approved_sample() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.recomendado AND NEW.aprobacion_estado='aprobada' AND EXISTS (SELECT 1 FROM public.tenders WHERE id=NEW.tender_id AND estado='abierta') THEN
  INSERT INTO public.tender_samples(quote_id,tender_id,supplier_id) VALUES (NEW.id,NEW.tender_id,NEW.supplier_id) ON CONFLICT(quote_id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER tender_quotes_prepare_sample AFTER INSERT OR UPDATE OF aprobacion_estado,recomendado ON public.tender_quotes FOR EACH ROW EXECUTE FUNCTION public.prepare_approved_sample();
INSERT INTO public.tender_samples(quote_id,tender_id,supplier_id) SELECT q.id,q.tender_id,q.supplier_id FROM public.tender_quotes q JOIN public.tenders t ON t.id=q.tender_id WHERE q.recomendado AND q.aprobacion_estado='aprobada' AND t.estado='abierta';

CREATE POLICY samples_photo_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='muestras' AND (storage.foldername(name))[1]=auth.uid()::text AND EXISTS (SELECT 1 FROM public.tender_samples s JOIN public.tender_quotes q ON q.id=s.quote_id JOIN public.tenders t ON t.id=s.tender_id WHERE s.supplier_id=auth.uid() AND public.is_active_user(auth.uid()) AND public.has_role(auth.uid(),'proveedor') AND s.estado='pendiente_envio' AND q.recomendado AND q.aprobacion_estado='aprobada' AND t.estado='abierta' AND (storage.foldername(name))[2]=s.quote_id::text));
CREATE POLICY samples_photo_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id='muestras' AND (public.can_receive_samples(auth.uid()) OR ((storage.foldername(name))[1]=auth.uid()::text AND public.is_active_user(auth.uid()))));

CREATE FUNCTION public.send_tender_sample(_sample_id uuid,_foto_path text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.tender_samples%ROWTYPE;
BEGIN
 SELECT * INTO s FROM public.tender_samples WHERE id=_sample_id FOR UPDATE;
 IF NOT FOUND OR s.supplier_id IS DISTINCT FROM auth.uid() OR NOT public.is_active_user(auth.uid()) OR NOT public.has_role(auth.uid(),'proveedor') THEN RAISE EXCEPTION 'Solo el proveedor recomendado puede enviar esta muestra'; END IF;
 IF s.estado<>'pendiente_envio' THEN RAISE EXCEPTION 'La muestra ya fue enviada'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.tender_quotes q JOIN public.tenders t ON t.id=q.tender_id WHERE q.id=s.quote_id AND q.recomendado AND q.aprobacion_estado='aprobada' AND t.estado='abierta') THEN RAISE EXCEPTION 'La recomendación debe estar aprobada y la licitación abierta'; END IF;
 IF _foto_path IS NULL OR split_part(_foto_path,'/',1)<>auth.uid()::text OR split_part(_foto_path,'/',2)<>s.quote_id::text OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='muestras' AND name=_foto_path AND metadata->>'mimetype' IN ('image/jpeg','image/png','image/webp')) THEN RAISE EXCEPTION 'Debes cargar una fotografía válida de la muestra'; END IF;
 UPDATE public.tender_samples SET estado='enviada',foto_path=_foto_path,sent_at=now(),sent_by=auth.uid() WHERE id=s.id;
END $$;
REVOKE ALL ON FUNCTION public.send_tender_sample(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.send_tender_sample(uuid,text) TO authenticated,service_role;

CREATE FUNCTION public.receive_tender_sample(_sample_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.tender_samples%ROWTYPE;
BEGIN
 IF NOT public.can_receive_samples(auth.uid()) THEN RAISE EXCEPTION 'No autorizado para recepción de muestras'; END IF;
 SELECT * INTO s FROM public.tender_samples WHERE id=_sample_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Muestra no encontrada'; END IF;
 IF s.estado<>'enviada' THEN RAISE EXCEPTION 'Solo puedes recibir una muestra enviada pendiente de recepción'; END IF;
 UPDATE public.tender_samples SET estado='recibida',received_at=now(),received_by=auth.uid() WHERE id=s.id;
END $$;
REVOKE ALL ON FUNCTION public.receive_tender_sample(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.receive_tender_sample(uuid) TO authenticated,service_role;

CREATE FUNCTION public.list_tender_samples(_tender_id uuid DEFAULT NULL) RETURNS TABLE(id uuid,quote_id uuid,tender_id uuid,supplier_id uuid,estado text,foto_path text,sent_at timestamptz,sent_by uuid,received_at timestamptz,received_by uuid,created_at timestamptz,supplier_nombre text,material_nombre text,department_nombre text,sent_nombre text,received_nombre text,approved_at timestamptz,approved_nombre text,recommended_at timestamptz,recommended_nombre text,can_send boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT s.id,s.quote_id,s.tender_id,s.supplier_id,s.estado,s.foto_path,s.sent_at,s.sent_by,s.received_at,s.received_by,s.created_at,COALESCE(NULLIF(p.empresa,''),concat_ws(' ',p.nombre,p.apellido)),m.nombre,d.nombre,concat_ws(' ',sp.nombre,sp.apellido),concat_ws(' ',rp.nombre,rp.apellido),q.aprobado_at,concat_ws(' ',ap.nombre,ap.apellido),q.recomendado_at,concat_ws(' ',cp.nombre,cp.apellido),(s.estado='pendiente_envio' AND q.recomendado AND q.aprobacion_estado='aprobada' AND t.estado='abierta' AND s.supplier_id=auth.uid() AND public.has_role(auth.uid(),'proveedor'))
 FROM public.tender_samples s JOIN public.tender_quotes q ON q.id=s.quote_id JOIN public.tenders t ON t.id=s.tender_id JOIN public.materials m ON m.id=t.material_id JOIN public.departments d ON d.id=m.department_id JOIN public.profiles p ON p.id=s.supplier_id LEFT JOIN public.profiles sp ON sp.id=s.sent_by LEFT JOIN public.profiles rp ON rp.id=s.received_by LEFT JOIN public.profiles ap ON ap.id=q.aprobado_por LEFT JOIN public.profiles cp ON cp.id=q.recomendado_por
 WHERE (_tender_id IS NULL OR s.tender_id=_tender_id) AND (public.can_receive_samples(auth.uid()) OR (s.supplier_id=auth.uid() AND public.is_active_user(auth.uid()))) AND (s.estado<>'pendiente_envio' OR (q.recomendado AND q.aprobacion_estado='aprobada' AND t.estado='abierta')) ORDER BY s.created_at DESC
$$;
REVOKE ALL ON FUNCTION public.list_tender_samples(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.list_tender_samples(uuid) TO authenticated,service_role;

COMMENT ON TABLE public.supplier_appointments IS 'DEPRECATED: historical appointments retained; new operations use public.tender_samples.';
COMMENT ON TABLE public.appointment_history IS 'DEPRECATED: historical appointment events retained; sample events use public.tender_history.';
REVOKE INSERT,UPDATE,DELETE ON public.supplier_appointments FROM authenticated,anon;
REVOKE EXECUTE ON FUNCTION public.schedule_appointment(uuid,date,time,text,text,text), public.reschedule_appointment(uuid,date,time,text,text,text), public.confirm_appointment(uuid), public.request_appointment_change(uuid,text), public.cancel_appointment(uuid,text), public.complete_appointment(uuid,text), public.convert_supplier_after_visit(uuid) FROM PUBLIC,anon,authenticated;