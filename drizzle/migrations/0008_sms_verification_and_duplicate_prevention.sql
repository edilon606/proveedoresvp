CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.norm_rfc(t text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS
$$ SELECT nullif(upper(regexp_replace(coalesce(t,''), '[^A-Za-z0-9Ññ&]', '', 'g')), '') $$;

CREATE OR REPLACE FUNCTION public.norm_razon(t text) RETURNS text LANGUAGE sql STABLE SET search_path = public, extensions AS
$$ SELECT nullif(regexp_replace(
     regexp_replace(lower(extensions.unaccent(coalesce(t,''))),
       '\m(s\.?\s*a\.?\s*p\.?\s*i\.?|s\.?\s*a\.?|s\.?\s*de\s*r\.?\s*l\.?|s\.?\s*c\.?|de\s*c\.?\s*v\.?|sociedad anonima|sapi|sas)\M', ' ', 'g'),
     '[^a-z0-9]', '', 'g'), '') $$;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS telefono_verificado text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS telefono_verificado_at timestamptz;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS revision_duplicado text;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_telefono_verificado_uniq ON public.profiles (telefono_verificado) WHERE telefono_verificado IS NOT NULL;

CREATE OR REPLACE FUNCTION public.profiles_guard_phone() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF current_setting('app.phone_rpc', true) = 'on' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.telefono_verificado IS NOT NULL OR NEW.telefono_verificado_at IS NOT NULL OR NEW.revision_duplicado IS NOT NULL THEN
      RAISE EXCEPTION 'No permitido';
    END IF;
  ELSIF NEW.telefono_verificado IS DISTINCT FROM OLD.telefono_verificado
     OR NEW.telefono_verificado_at IS DISTINCT FROM OLD.telefono_verificado_at
     OR (NEW.revision_duplicado IS DISTINCT FROM OLD.revision_duplicado AND NOT public.is_approved_admin(auth.uid())) THEN
    RAISE EXCEPTION 'No permitido';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS profiles_guard_phone ON public.profiles;
CREATE TRIGGER profiles_guard_phone BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.profiles_guard_phone();

CREATE TABLE public.phone_verification_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  phone text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.phone_verification_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.phone_verification_tokens FROM anon, authenticated;

CREATE TABLE public.blocked_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid,
  rfc_norm text,
  razon_norm text,
  razon_social text,
  telefono text,
  email text,
  estado public.user_status NOT NULL,
  activo boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  lifted_at timestamptz,
  lifted_by uuid
);
ALTER TABLE public.blocked_identities ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.blocked_identities FROM anon, authenticated;
GRANT SELECT ON public.blocked_identities TO authenticated;
CREATE POLICY blocked_identities_admin_read ON public.blocked_identities FOR SELECT TO authenticated USING (public.is_approved_admin(auth.uid()));

CREATE TABLE public.registration_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evento text NOT NULL,
  user_id uuid,
  email text,
  nombre text,
  rfc text,
  razon_social text,
  telefono text,
  detalle text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.registration_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.registration_audit FROM anon, authenticated;
GRANT SELECT ON public.registration_audit TO authenticated;
CREATE POLICY registration_audit_admin_read ON public.registration_audit FOR SELECT TO authenticated USING (public.is_approved_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.record_supplier_block() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.rol <> 'proveedor' OR NEW.estado IS NOT DISTINCT FROM OLD.estado THEN RETURN NEW; END IF;
  IF NEW.estado IN ('inactivo','rechazado') THEN
    INSERT INTO public.blocked_identities (supplier_id, rfc_norm, razon_norm, razon_social, telefono, email, estado, created_by)
    VALUES (NEW.id, public.norm_rfc(NEW.rfc), public.norm_razon(NEW.empresa), NEW.empresa, coalesce(NEW.telefono_verificado, NEW.telefono), NEW.email, NEW.estado, auth.uid());
    INSERT INTO public.registration_audit (evento, user_id, email, rfc, razon_social, telefono, detalle)
    VALUES ('proveedor_bloqueado', NEW.id, NEW.email, NEW.rfc, NEW.empresa, coalesce(NEW.telefono_verificado, NEW.telefono), 'Estado: ' || NEW.estado);
  ELSIF OLD.estado IN ('inactivo','rechazado') THEN
    UPDATE public.blocked_identities SET activo = false, lifted_at = now(), lifted_by = auth.uid()
      WHERE supplier_id = NEW.id AND activo;
    INSERT INTO public.registration_audit (evento, user_id, email, rfc, razon_social, detalle)
    VALUES ('proveedor_habilitado', NEW.id, NEW.email, NEW.rfc, NEW.empresa, 'Estado: ' || NEW.estado);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS profiles_record_block ON public.profiles;
CREATE TRIGGER profiles_record_block AFTER UPDATE OF estado ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.record_supplier_block();

INSERT INTO public.blocked_identities (supplier_id, rfc_norm, razon_norm, razon_social, telefono, email, estado)
SELECT id, public.norm_rfc(rfc), public.norm_razon(empresa), empresa, telefono, email, estado
FROM public.profiles WHERE rol='proveedor' AND estado IN ('inactivo','rechazado');

CREATE OR REPLACE FUNCTION public.issue_phone_token(_token_hash text, _phone text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.phone_verification_tokens (token_hash, phone, expires_at) VALUES (_token_hash, _phone, now() + interval '30 minutes');
  INSERT INTO public.registration_audit (evento, telefono) VALUES ('telefono_verificado_sms', _phone);
END $$;
REVOKE ALL ON FUNCTION public.issue_phone_token(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_phone_token(text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_phone_token(_token text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_phone text;
BEGIN
  UPDATE public.phone_verification_tokens SET used_at = now()
   WHERE token_hash = encode(extensions.digest(coalesce(_token,''), 'sha256'), 'hex')
     AND used_at IS NULL AND expires_at > now()
  RETURNING phone INTO v_phone;
  IF v_phone IS NULL THEN RAISE EXCEPTION 'La verificación del celular expiró o no es válida. Verifica tu número de nuevo.'; END IF;
  RETURN v_phone;
END $$;
REVOKE ALL ON FUNCTION public.consume_phone_token(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.claim_verified_phone(_token text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_phone text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  v_phone := public.consume_phone_token(_token);
  PERFORM pg_advisory_xact_lock(hashtext('phone:' || v_phone));
  IF EXISTS (SELECT 1 FROM public.profiles WHERE telefono_verificado = v_phone AND id <> v_uid)
     OR EXISTS (SELECT 1 FROM public.blocked_identities b WHERE b.activo AND b.telefono = v_phone AND b.supplier_id IS DISTINCT FROM v_uid) THEN
    INSERT INTO public.registration_audit (evento, user_id, telefono, detalle) VALUES ('telefono_rechazado_duplicado', v_uid, v_phone, 'Actualización de cuenta existente');
    RAISE EXCEPTION 'No fue posible verificar este número. Si necesitas ayuda, comunícate con el administrador.';
  END IF;
  PERFORM set_config('app.phone_rpc', 'on', true);
  UPDATE public.profiles SET telefono_verificado = v_phone, telefono_verificado_at = now() WHERE id = v_uid;
  PERFORM set_config('app.phone_rpc', 'off', true);
  INSERT INTO public.registration_audit (evento, user_id, telefono) VALUES ('telefono_vinculado', v_uid, v_phone);
END $$;
REVOKE ALL ON FUNCTION public.claim_verified_phone(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_verified_phone(text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.register_profile(text, text, text, public.app_role, text, text, text, uuid[]) FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.register_profile(text, text, text, public.app_role, text, text, text, uuid[]) IS 'DEPRECATED: replaced by register_verified_profile';

CREATE OR REPLACE FUNCTION public.register_verified_profile(p_nombre text, p_apellido text, p_email text, p_rol app_role, p_phone_token text, p_empresa text DEFAULT NULL, p_rfc text DEFAULT NULL, p_categorias uuid[] DEFAULT NULL)
RETURNS user_status LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_status public.user_status := 'pendiente';
  v_recovery record;
  v_cat uuid;
  v_phone text;
  v_rfc text := public.norm_rfc(p_rfc);
  v_razon text := public.norm_razon(p_empresa);
  v_review text[] := '{}';
  v_dup_msg constant text := 'Esta empresa ya se encuentra registrada en la plataforma. Si necesitas recuperar el acceso, comunícate con el administrador.';
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid) THEN RAISE EXCEPTION 'Profile already exists'; END IF;

  v_phone := public.consume_phone_token(p_phone_token);
  PERFORM pg_advisory_xact_lock(hashtext('registration'));

  IF EXISTS (SELECT 1 FROM public.profiles WHERE telefono_verificado = v_phone)
     OR EXISTS (SELECT 1 FROM public.blocked_identities WHERE activo AND telefono = v_phone) THEN
    INSERT INTO public.registration_audit (evento, user_id, email, nombre, rfc, razon_social, telefono, detalle)
    VALUES ('registro_rechazado', v_uid, p_email, p_nombre || ' ' || p_apellido, p_rfc, p_empresa, v_phone, 'Teléfono ya utilizado o bloqueado');
    RAISE EXCEPTION 'No fue posible completar el registro con estos datos. Si necesitas ayuda, comunícate con el administrador.';
  END IF;

  IF p_rol = 'proveedor' THEN
    IF v_rfc IS NULL OR length(v_rfc) NOT BETWEEN 12 AND 13 THEN RAISE EXCEPTION 'RFC inválido (debe tener 12 o 13 caracteres)'; END IF;
    IF v_razon IS NULL THEN RAISE EXCEPTION 'Razón social es obligatoria'; END IF;
    IF p_categorias IS NULL OR array_length(p_categorias,1) IS NULL THEN RAISE EXCEPTION 'Debe seleccionar al menos una categoría'; END IF;

    IF EXISTS (SELECT 1 FROM public.profiles WHERE public.norm_rfc(rfc) = v_rfc)
       OR EXISTS (SELECT 1 FROM public.blocked_identities WHERE rfc_norm = v_rfc) THEN
      INSERT INTO public.registration_audit (evento, user_id, email, nombre, rfc, razon_social, telefono, detalle)
      VALUES ('registro_rechazado', v_uid, p_email, p_nombre || ' ' || p_apellido, p_rfc, p_empresa, v_phone,
        CASE WHEN EXISTS (SELECT 1 FROM public.blocked_identities WHERE rfc_norm = v_rfc AND activo) THEN 'RFC bloqueado' ELSE 'RFC ya registrado' END);
      RAISE EXCEPTION '%', v_dup_msg;
    END IF;

    IF EXISTS (SELECT 1 FROM public.profiles WHERE rol='proveedor' AND public.norm_razon(empresa) = v_razon)
       OR EXISTS (SELECT 1 FROM public.blocked_identities WHERE razon_norm = v_razon) THEN
      v_review := v_review || 'Razón social coincide con otra empresa registrada'::text;
    END IF;
    IF EXISTS (SELECT 1 FROM public.profiles WHERE rol='proveedor'
               AND lower(extensions.unaccent(trim(nombre)||' '||trim(apellido))) = lower(extensions.unaccent(trim(p_nombre)||' '||trim(p_apellido)))) THEN
      v_review := v_review || 'Nombre de contacto coincide con otro proveedor'::text;
    END IF;
    IF EXISTS (SELECT 1 FROM public.profiles WHERE regexp_replace(coalesce(telefono,''),'\D','','g') <> ''
               AND right(regexp_replace(telefono,'\D','','g'),10) = right(v_phone,10)) THEN
      v_review := v_review || 'Teléfono coincide con datos de otra cuenta'::text;
    END IF;

    v_status := CASE WHEN array_length(v_review,1) IS NULL THEN 'licitante'::public.user_status ELSE 'pendiente'::public.user_status END;
  END IF;

  PERFORM set_config('app.phone_rpc', 'on', true);
  INSERT INTO public.profiles (id, nombre, apellido, email, rol, estado, empresa, rfc, telefono, telefono_verificado, telefono_verificado_at, revision_duplicado)
  VALUES (v_uid, p_nombre, p_apellido, p_email, p_rol, v_status,
          CASE WHEN p_rol='proveedor' THEN trim(p_empresa) END,
          CASE WHEN p_rol='proveedor' THEN v_rfc END,
          v_phone, v_phone, now(), nullif(array_to_string(v_review, '; '), ''));
  PERFORM set_config('app.phone_rpc', 'off', true);
  INSERT INTO public.user_roles (user_id, role) VALUES (v_uid, p_rol);

  IF p_rol = 'proveedor' THEN
    FOREACH v_cat IN ARRAY p_categorias LOOP
      INSERT INTO public.supplier_category_assignments (supplier_id, category_id) VALUES (v_uid, v_cat) ON CONFLICT DO NOTHING;
    END LOOP;
  END IF;

  INSERT INTO public.registration_audit (evento, user_id, email, nombre, rfc, razon_social, telefono, detalle)
  VALUES (CASE WHEN array_length(v_review,1) IS NULL THEN 'registro_completado' ELSE 'registro_en_revision' END,
          v_uid, p_email, p_nombre || ' ' || p_apellido, v_rfc, p_empresa, v_phone, nullif(array_to_string(v_review, '; '), ''));

  IF p_rol = 'admin' THEN
    SELECT * INTO v_recovery FROM public.recover_first_admin() LIMIT 1;
    SELECT estado INTO v_status FROM public.profiles WHERE id = v_uid;
  END IF;
  RETURN v_status;
END $$;
REVOKE ALL ON FUNCTION public.register_verified_profile(text, text, text, app_role, text, text, text, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_verified_profile(text, text, text, app_role, text, text, text, uuid[]) TO authenticated;