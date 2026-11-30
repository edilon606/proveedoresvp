import { useAuth } from "@/hooks/use-auth";
import type { AppRole } from "@/hooks/use-auth";

export function canCreateCatalogEntries(role: AppRole | undefined) {
  return role === "admin";
}

export function usePermissions() {
  const { profile } = useAuth();
  const rol = profile?.rol;
  const estado = profile?.estado;
  const isAdmin = rol === "admin";
  const isCompras = rol === "compras";
  const isProveedor = rol === "proveedor";
  const isLicitante = isProveedor && estado === "licitante";
  const isProveedorAprobado = isProveedor && estado === "aprobado";
  return {
    rol,
    estado,
    isAdmin,
    isCompras,
    isProveedor,
    isLicitante,
    isProveedorAprobado,
    canViewCatalogs: isAdmin || isCompras,
    canCreate: isAdmin || isCompras,
    canCreateCatalogEntries: canCreateCatalogEntries(rol),
    canEdit: isAdmin || isCompras,
    canDelete: isAdmin,
    canManageSuppliers: isAdmin || isCompras,
    canSubmitQuotes: isLicitante || isProveedorAprobado,
    canPromoteSupplier: isAdmin,
  };
}
