import { useAuth } from "@/hooks/use-auth";

export function usePermissions() {
  const { profile } = useAuth();
  const rol = profile?.rol;
  const isAdmin = rol === "admin";
  const isCompras = rol === "compras";
  const isProveedor = rol === "proveedor";
  return {
    rol,
    isAdmin,
    isCompras,
    isProveedor,
    canViewCatalogs: isAdmin || isCompras,
    canCreate: isAdmin || isCompras,
    canEdit: isAdmin || isCompras,
    canDelete: isAdmin,
    canManageSuppliers: isAdmin || isCompras,
  };
}
