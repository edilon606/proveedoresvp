import { createFileRoute, Outlet, Link, useNavigate, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ExistingPhoneGate } from "@/components/auth/ExistingPhoneGate";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { ShoppingCart, LogOut, LayoutDashboard, UserCheck, Building2, FolderTree, Package, Receipt, Tags, Gavel, ClipboardCheck, PackageCheck, Send, Star, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/_authenticated")({
  component: AuthLayout,
});

function AuthLayout() {
  const { session, profile, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [phoneSkipped, setPhoneSkipped] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!session) navigate({ to: "/auth", search: { next: undefined } });
    else if (profile) {
      const allowed =
        profile.estado === "aprobado" ||
        (profile.rol === "proveedor" && profile.estado === "licitante");
      if (!allowed) signOut().then(() => navigate({ to: "/auth", search: { next: undefined } }));
    }
  }, [session, profile, loading, navigate, signOut]);

  if (loading || !session || !profile) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Cargando…</div>;
  }

  const isAdmin = profile.rol === "admin";
  if (!profile.telefono_verificado_at && !(isAdmin && phoneSkipped)) {
    return <ExistingPhoneGate canSkip={isAdmin} onSkip={() => setPhoneSkipped(true)} />;
  }
  const isProveedor = profile.rol === "proveedor";

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card sticky top-0 z-10">
        <div className="mx-auto max-w-6xl px-4 min-h-14 py-2 flex items-center justify-between gap-x-4 gap-y-2 flex-wrap">
          <Link to="/dashboard" className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
              <ShoppingCart className="h-4 w-4" />
            </div>
            <span className="font-semibold">Compras</span>
          </Link>

          <nav className="order-3 w-full min-w-0 flex items-center gap-1 overflow-x-auto xl:order-none xl:w-auto xl:flex-1 [&>a]:shrink-0">
            <Link to="/dashboard">
              <Button variant={location.pathname === "/dashboard" ? "secondary" : "ghost"} size="sm">
                <LayoutDashboard className="h-4 w-4 mr-1.5" /> Dashboard
              </Button>
            </Link>
            {isAdmin && (
              <Link to="/approvals">
                <Button variant={location.pathname === "/approvals" ? "secondary" : "ghost"} size="sm">
                  <UserCheck className="h-4 w-4 mr-1.5" /> Aprobaciones
                </Button>
              </Link>
            )}
            {isAdmin && (
              <Link to="/registration-audit">
                <Button variant={location.pathname === "/registration-audit" ? "secondary" : "ghost"} size="sm">
                  <ShieldCheck className="h-4 w-4 mr-1.5" /> Seguridad
                </Button>
              </Link>
            )}
            {(isAdmin || profile.rol === "compras") && (
              <>
                <Link to="/suppliers">
                  <Button variant={location.pathname.startsWith("/suppliers") ? "secondary" : "ghost"} size="sm">
                    <Building2 className="h-4 w-4 mr-1.5" /> Proveedores
                  </Button>
                </Link>
                <Link to="/categories">
                  <Button variant={location.pathname === "/categories" ? "secondary" : "ghost"} size="sm">
                    <Tags className="h-4 w-4 mr-1.5" /> Categorías
                  </Button>
                </Link>
                <Link to="/departments">
                  <Button variant={location.pathname === "/departments" ? "secondary" : "ghost"} size="sm">
                    <FolderTree className="h-4 w-4 mr-1.5" /> Departamentos
                  </Button>
                </Link>
                <Link to="/materials">
                  <Button variant={location.pathname === "/materials" ? "secondary" : "ghost"} size="sm">
                    <Package className="h-4 w-4 mr-1.5" /> Insumos
                  </Button>
                </Link>
                <Link to="/purchases">
                  <Button variant={location.pathname.startsWith("/purchases") ? "secondary" : "ghost"} size="sm">
                    <Receipt className="h-4 w-4 mr-1.5" /> Pedidos
                  </Button>
                </Link>
                <Link to="/evaluations">
                  <Button variant={location.pathname === "/evaluations" ? "secondary" : "ghost"} size="sm">
                    <Star className="h-4 w-4 mr-1.5" /> Evaluaciones
                  </Button>
                </Link>
              </>
            )}
            <Link to="/tenders">
              <Button variant={location.pathname.startsWith("/tenders") ? "secondary" : "ghost"} size="sm">
                <Gavel className="h-4 w-4 mr-1.5" /> Licitaciones
              </Button>
            </Link>
            {isAdmin && (
              <Link to="/pending-approvals">
                <Button variant={location.pathname === "/pending-approvals" ? "secondary" : "ghost"} size="sm">
                  <ClipboardCheck className="h-4 w-4 mr-1.5" /> Aprobaciones pendientes
                </Button>
              </Link>
            )}
            {(isAdmin || profile.rol === "compras") && (
              <Link to="/samples">
                <Button variant={location.pathname === "/samples" ? "secondary" : "ghost"} size="sm">
                  <PackageCheck className="h-4 w-4 mr-1.5" /> Almacén de recepción
                </Button>
              </Link>
            )}
            {isProveedor && (
              <>
                <Link to="/my-samples">
                  <Button variant={location.pathname === "/my-samples" ? "secondary" : "ghost"} size="sm">
                    <Send className="h-4 w-4 mr-1.5" /> Envío de muestra
                  </Button>
                </Link>
                <Link to="/my-evaluations">
                  <Button variant={location.pathname === "/my-evaluations" ? "secondary" : "ghost"} size="sm">
                    <Star className="h-4 w-4 mr-1.5" /> Evaluaciones
                  </Button>
                </Link>
                <Link to="/my-profile">
                  <Button variant={location.pathname === "/my-profile" ? "secondary" : "ghost"} size="sm">
                    <Building2 className="h-4 w-4 mr-1.5" /> Mi perfil
                  </Button>
                </Link>
              </>
            )}
          </nav>


          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex flex-col text-right text-xs">
              <span className="font-medium leading-tight">{profile.nombre} {profile.apellido}</span>
              <span className="text-muted-foreground capitalize">{profile.rol}</span>
            </div>
            <Button variant="ghost" size="icon" onClick={() => { signOut().then(() => navigate({ to: "/auth", search: { next: undefined } })); }} aria-label="Cerrar sesión">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
