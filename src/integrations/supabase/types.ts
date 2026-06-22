export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      departments: {
        Row: {
          activo: boolean
          created_at: string
          descripcion: string | null
          id: string
          nombre: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          descripcion?: string | null
          id?: string
          nombre: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          descripcion?: string | null
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      materials: {
        Row: {
          activo: boolean
          created_at: string
          department_id: string
          descripcion: string | null
          id: string
          nombre: string
          unidad_default: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          department_id: string
          descripcion?: string | null
          id?: string
          nombre: string
          unidad_default: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          department_id?: string
          descripcion?: string | null
          id?: string
          nombre?: string
          unidad_default?: string
        }
        Relationships: [
          {
            foreignKeyName: "materials_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "materials_unidad_default_fkey"
            columns: ["unidad_default"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["code"]
          },
        ]
      }
      profiles: {
        Row: {
          apellido: string
          created_at: string
          email: string
          empresa: string | null
          estado: Database["public"]["Enums"]["user_status"]
          id: string
          nombre: string
          rfc: string | null
          rol: Database["public"]["Enums"]["app_role"]
          telefono: string | null
        }
        Insert: {
          apellido: string
          created_at?: string
          email: string
          empresa?: string | null
          estado?: Database["public"]["Enums"]["user_status"]
          id: string
          nombre: string
          rfc?: string | null
          rol: Database["public"]["Enums"]["app_role"]
          telefono?: string | null
        }
        Update: {
          apellido?: string
          created_at?: string
          email?: string
          empresa?: string | null
          estado?: Database["public"]["Enums"]["user_status"]
          id?: string
          nombre?: string
          rfc?: string | null
          rol?: Database["public"]["Enums"]["app_role"]
          telefono?: string | null
        }
        Relationships: []
      }
      purchases: {
        Row: {
          buyer_id: string
          cantidad: number
          costo_por_dia: number
          created_at: string
          department_id: string
          dias_abasto: number
          factura_url: string | null
          fecha_compra: string
          id: string
          material_id: string
          observaciones: string | null
          precio_total: number
          precio_unitario: number
          supplier_id: string
          unidad: string
        }
        Insert: {
          buyer_id: string
          cantidad: number
          costo_por_dia: number
          created_at?: string
          department_id: string
          dias_abasto: number
          factura_url?: string | null
          fecha_compra: string
          id?: string
          material_id: string
          observaciones?: string | null
          precio_total: number
          precio_unitario: number
          supplier_id: string
          unidad: string
        }
        Update: {
          buyer_id?: string
          cantidad?: number
          costo_por_dia?: number
          created_at?: string
          department_id?: string
          dias_abasto?: number
          factura_url?: string | null
          fecha_compra?: string
          id?: string
          material_id?: string
          observaciones?: string | null
          precio_total?: number
          precio_unitario?: number
          supplier_id?: string
          unidad?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchases_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_unidad_fkey"
            columns: ["unidad"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["code"]
          },
        ]
      }
      units: {
        Row: {
          code: string
          label: string
        }
        Insert: {
          code: string
          label: string
        }
        Update: {
          code?: string
          label?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_stats: {
        Args: never
        Returns: {
          compradores_activos: number
          pendientes: number
          proveedores_activos: number
          total_usuarios: number
        }[]
      }
      get_my_profile: {
        Args: never
        Returns: {
          apellido: string
          email: string
          empresa: string
          estado: Database["public"]["Enums"]["user_status"]
          id: string
          nombre: string
          rfc: string
          rol: Database["public"]["Enums"]["app_role"]
          telefono: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_approved_admin: { Args: { _user_id: string }; Returns: boolean }
      list_suppliers: {
        Args: never
        Returns: {
          apellido: string
          created_at: string
          email: string
          empresa: string
          estado: Database["public"]["Enums"]["user_status"]
          id: string
          nombre: string
          rfc: string
          telefono: string
        }[]
      }
      material_price_analysis: {
        Args: { _material_id: string }
        Returns: {
          maximo: number
          minimo: number
          num_compras: number
          promedio: number
          ultimo: number
          variacion_pct: number
        }[]
      }
      purchases_stats: {
        Args: never
        Returns: {
          insumo_top: string
          num_compras: number
          proveedor_top: string
          total_anio: number
          total_mes: number
        }[]
      }
      recover_first_admin: {
        Args: never
        Returns: {
          approved_admins: number
          message: string
          promoted_admin_id: string
          recovered: boolean
        }[]
      }
      register_profile: {
        Args: {
          p_apellido: string
          p_email: string
          p_empresa?: string
          p_nombre: string
          p_rfc?: string
          p_rol: Database["public"]["Enums"]["app_role"]
          p_telefono?: string
        }
        Returns: Database["public"]["Enums"]["user_status"]
      }
      set_user_status: {
        Args: {
          _status: Database["public"]["Enums"]["user_status"]
          _user_id: string
        }
        Returns: undefined
      }
      suppliers_stats: {
        Args: never
        Returns: {
          activos: number
          pendientes: number
          rechazados: number
          total: number
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "compras" | "proveedor"
      user_status: "pendiente" | "aprobado" | "rechazado"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "compras", "proveedor"],
      user_status: ["pendiente", "aprobado", "rechazado"],
    },
  },
} as const
