import { pageHead } from "@/lib/page-head";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { recoverFirstAdminIfNeeded } from "@/lib/admin-recovery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { ShoppingCart } from "lucide-react";
import { PhoneVerifier } from "@/components/auth/PhoneVerifier";

export const Route = createFileRoute("/auth")({
  head: () => pageHead("Acceso — Compras", "Inicia sesión o crea una cuenta en el sistema Compras."),
  validateSearch: (s: Record<string, unknown>) => ({
    next: typeof s.next === "string" ? s.next : undefined,
  }),
  component: AuthPage,
});

function safeNext(next: string | undefined): string {
  if (!next) return "/dashboard";
  // same-origin relative path only
  if (!next.startsWith("/") || next.startsWith("//")) return "/dashboard";
  return next;
}

type Rol = "admin" | "compras" | "proveedor";

const STATUS_MESSAGES: Record<string, string> = {
  pendiente: "Tu cuenta está pendiente de aprobación por un administrador.",
  rechazado: "Tu solicitud fue rechazada.",
  inactivo: "Tu cuenta de proveedor está inactiva. Contacta a un administrador.",
};

function AuthPage() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const { next } = Route.useSearch();
  const nextPath = safeNext(next);
  const [tab, setTab] = useState<"login" | "register">("login");

  // Login state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  // Register state
  const [rol, setRol] = useState<Rol>("compras");
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [rfc, setRfc] = useState("");
  const [phoneToken, setPhoneToken] = useState<string | null>(null);
  const [regLoading, setRegLoading] = useState(false);
  const [categories, setCategories] = useState<{ id: string; nombre: string }[]>([]);
  const [selectedCats, setSelectedCats] = useState<string[]>([]);

  useEffect(() => {
    supabase.from("supplier_categories").select("id,nombre").eq("activo", true).order("nombre")
      .then(({ data }) => setCategories((data as { id: string; nombre: string }[]) ?? []));
  }, []);

  const toggleCat = (id: string) => {
    setSelectedCats((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPass,
      });
      if (error) throw error;
      const uid = data.user?.id;
      if (!uid) throw new Error("No se pudo iniciar sesión.");

      await recoverFirstAdminIfNeeded();

      const { data: profile, error: pErr } = await supabase
        .from("profiles")
        .select("estado")
        .eq("id", uid)
        .maybeSingle();
      if (pErr) throw pErr;

      if (!profile) {
        await supabase.auth.signOut();
        toast.error("No se encontró un perfil asociado.");
        return;
      }

      const allowed = profile.estado === "aprobado" || profile.estado === "licitante";
      if (!allowed) {
        await supabase.auth.signOut();
        toast.error(STATUS_MESSAGES[profile.estado] ?? "Acceso no permitido.");
        return;
      }

      await refresh();
      toast.success("Bienvenido");
      window.location.assign(nextPath);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error al iniciar sesión";
      toast.error(msg);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegLoading(true);
    try {
      const baseSchema = z.object({
        nombre: z.string().trim().min(1, "Nombre requerido").max(80),
        apellido: z.string().trim().min(1, "Apellido requerido").max(80),
        email: z.string().trim().email("Correo inválido").max(255),
        pass: z.string().min(4, "Mínimo 4 caracteres").max(72),
        pass2: z.string(),
      }).refine((d) => d.pass === d.pass2, { message: "Las contraseñas no coinciden", path: ["pass2"] });

      baseSchema.parse({ nombre, apellido, email, pass, pass2 });

      if (rol === "proveedor") {
        const provSchema = z.object({
          empresa: z.string().trim().min(1, "Empresa requerida").max(120),
          rfc: z.string().trim().min(12, "RFC inválido").max(20),
        });
        provSchema.parse({ empresa, rfc });
        if (selectedCats.length === 0) throw new Error("Selecciona al menos una categoría");
      }

      if (!phoneToken) throw new Error("Verifica tu teléfono celular antes de crear la cuenta");

      if (rol === "proveedor") {
        const { data: rfcFree, error: preErr } = await supabase.rpc("precheck_supplier_rfc", { p_rfc: rfc.trim() });
        if (preErr) throw new Error("No fue posible validar el RFC. Inténtalo de nuevo.");
        if (rfcFree === false) throw new Error("Esta empresa ya se encuentra registrada en la plataforma. Si necesitas recuperar el acceso, comunícate con el administrador.");
      }

      const redirectUrl = `${window.location.origin}${nextPath}`;
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: pass,
        options: { emailRedirectTo: redirectUrl, data: { nombre, apellido } },
      });
      let userId = data?.user?.id;
      if (error) {
        // A previous attempt may have created the login but not the profile.
        // Resume it only if the same password proves ownership and no profile exists.
        const already = (error as { code?: string }).code === "user_already_exists" || /already registered/i.test(error.message);
        if (!already) throw error;
        const { data: si, error: siErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass });
        if (siErr || !si.user) throw new Error("Este correo ya está registrado. Inicia sesión o comunícate con el administrador.");
        const { data: existing } = await supabase.from("profiles").select("id").eq("id", si.user.id).maybeSingle();
        if (existing) {
          await supabase.auth.signOut();
          throw new Error("Este correo ya está registrado. Inicia sesión con tu cuenta.");
        }
        userId = si.user.id;
      }
      if (!userId) throw new Error("No se pudo crear la cuenta.");

      const { data: statusData, error: rpcError } = await supabase.rpc("register_verified_profile", {
        p_nombre: nombre.trim(),
        p_apellido: apellido.trim(),
        p_email: email.trim(),
        p_rol: rol,
        p_empresa: rol === "proveedor" ? empresa.trim() : undefined,
        p_rfc: rol === "proveedor" ? rfc.trim() : undefined,
        p_phone_token: phoneToken,
        p_categorias: rol === "proveedor" ? selectedCats : undefined,
      } as never);
      if (rpcError) {
        await supabase.auth.signOut();
        setPhoneToken(null);
        throw rpcError;
      }

      const status = statusData as "pendiente" | "aprobado" | "licitante";

      if (status === "aprobado" || status === "licitante") {
        await refresh();
        if (status === "licitante") {
          toast.success("Cuenta creada como Licitante. Ya puedes participar en licitaciones de tus categorías.");
        } else {
          toast.success("Cuenta creada y aprobada. ¡Bienvenido!");
        }
        window.location.assign(nextPath);
      } else {
        await supabase.auth.signOut();
        toast.success("Cuenta creada. Pendiente de aprobación por un administrador.");
        setTab("login");
      }
    } catch (err) {
      if (err instanceof z.ZodError) {
        toast.error(err.issues[0]?.message ?? "Datos inválidos");
      } else {
        const msg = err instanceof Error ? err.message : "Error al registrar";
        toast.error(msg);
      }
    } finally {
      setRegLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-accent/40 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-3 justify-center mb-6">
          <div className="h-11 w-11 rounded-xl bg-primary text-primary-foreground flex items-center justify-center">
            <ShoppingCart className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Compras</h1>
            <p className="text-sm text-muted-foreground">Sistema de gestión</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Acceso</CardTitle>
            <CardDescription>Inicia sesión o crea una cuenta nueva</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={tab} onValueChange={(v) => setTab(v as "login" | "register")}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">Iniciar sesión</TabsTrigger>
                <TabsTrigger value="register">Registro</TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="mt-4">
                <form onSubmit={handleLogin} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="le">Correo</Label>
                    <Input id="le" type="email" required value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} autoComplete="email" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="lp">Contraseña</Label>
                    <Input id="lp" type="password" required value={loginPass} onChange={(e) => setLoginPass(e.target.value)} autoComplete="current-password" />
                  </div>
                  <Button type="submit" className="w-full" disabled={loginLoading}>
                    {loginLoading ? "Entrando…" : "Entrar"}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="register" className="mt-4">
                <form onSubmit={handleRegister} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Tipo de usuario</Label>
                    <Select value={rol} onValueChange={(v) => setRol(v as Rol)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Administrador</SelectItem>
                        <SelectItem value="compras">Compras</SelectItem>
                        <SelectItem value="proveedor">Proveedor</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="n">Nombre</Label>
                      <Input id="n" required value={nombre} onChange={(e) => setNombre(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="a">Apellido</Label>
                      <Input id="a" required value={apellido} onChange={(e) => setApellido(e.target.value)} />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="re">Correo</Label>
                    <Input id="re" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="rp">Contraseña</Label>
                      <Input id="rp" type="password" required value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="rp2">Confirmar</Label>
                      <Input id="rp2" type="password" required value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" />
                    </div>
                  </div>

                  {rol === "proveedor" && (
                    <div className="space-y-3 pt-1 border-t pt-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="emp">Razón social *</Label>
                        <Input id="emp" required value={empresa} onChange={(e) => setEmpresa(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="rfc">RFC *</Label>
                        <Input id="rfc" required value={rfc} onChange={(e) => setRfc(e.target.value.toUpperCase())} />
                      </div>
                      <div className="space-y-2">
                        <Label>Categorías *</Label>
                        {categories.length === 0 ? (
                          <p className="text-xs text-muted-foreground">No hay categorías disponibles. Solicita a un administrador que cree categorías.</p>
                        ) : (
                          <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto border rounded p-2">
                            {categories.map((c) => (
                              <label key={c.id} className="flex items-center gap-2 text-sm cursor-pointer">
                                <Checkbox checked={selectedCats.includes(c.id)} onCheckedChange={() => toggleCat(c.id)} />
                                {c.nombre}
                              </label>
                            ))}
                          </div>
                        )}
                        <p className="text-xs text-muted-foreground">Como proveedor podrás participar en licitaciones de las categorías que elijas. Tu cuenta quedará como Licitante.</p>
                      </div>
                    </div>
                  )}

                  <PhoneVerifier verified={!!phoneToken} onVerified={(t) => setPhoneToken(t)} />

                  <Button type="submit" className="w-full" disabled={regLoading || !phoneToken}>
                    {regLoading ? "Creando cuenta…" : "Crear cuenta"}
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">
                    El primer administrador queda aprobado automáticamente. Todos los demás usuarios requieren aprobación.
                  </p>
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
