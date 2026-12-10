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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      appointment_history: {
        Row: {
          actor_id: string | null
          appointment_id: string
          comentarios: string | null
          created_at: string
          evento: string
          id: string
          payload: Json | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          appointment_id: string
          comentarios?: string | null
          created_at?: string
          evento: string
          id?: string
          payload?: Json | null
        }
        Update: {
          actor_id?: string | null
          appointment_id?: string
          comentarios?: string | null
          created_at?: string
          evento?: string
          id?: string
          payload?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "appointment_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_history_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "supplier_appointments"
            referencedColumns: ["id"]
          },
        ]
      }
      blocked_identities: {
        Row: {
          activo: boolean
          created_at: string
          created_by: string | null
          email: string | null
          estado: Database["public"]["Enums"]["user_status"]
          id: string
          lifted_at: string | null
          lifted_by: string | null
          razon_norm: string | null
          razon_social: string | null
          rfc_norm: string | null
          supplier_id: string | null
          telefono: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          created_by?: string | null
          email?: string | null
          estado: Database["public"]["Enums"]["user_status"]
          id?: string
          lifted_at?: string | null
          lifted_by?: string | null
          razon_norm?: string | null
          razon_social?: string | null
          rfc_norm?: string | null
          supplier_id?: string | null
          telefono?: string | null
        }
        Update: {
          activo?: boolean
          created_at?: string
          created_by?: string | null
          email?: string | null
          estado?: Database["public"]["Enums"]["user_status"]
          id?: string
          lifted_at?: string | null
          lifted_by?: string | null
          razon_norm?: string | null
          razon_social?: string | null
          rfc_norm?: string | null
          supplier_id?: string | null
          telefono?: string | null
        }
        Relationships: []
      }
      departments: {
        Row: {
          activo: boolean
          created_at: string
          descripcion: string | null
          id: string
          nombre: string
        }
        ComputedFields: never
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
          category_id: string | null
          created_at: string
          department_id: string
          descripcion: string | null
          id: string
          nombre: string
          unidad_default: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          category_id?: string | null
          created_at?: string
          department_id: string
          descripcion?: string | null
          id?: string
          nombre: string
          unidad_default: string
        }
        Update: {
          activo?: boolean
          category_id?: string | null
          created_at?: string
          department_id?: string
          descripcion?: string | null
          id?: string
          nombre?: string
          unidad_default?: string
        }
        Relationships: [
          {
            foreignKeyName: "materials_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "supplier_categories"
            referencedColumns: ["id"]
          },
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
      notifications: {
        Row: {
          created_at: string
          id: string
          leida: boolean
          mensaje: string
          ref_id: string | null
          tipo: string
          titulo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          leida?: boolean
          mensaje: string
          ref_id?: string | null
          tipo: string
          titulo: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          leida?: boolean
          mensaje?: string
          ref_id?: string | null
          tipo?: string
          titulo?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_verification_tokens: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          phone: string
          token_hash: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          phone: string
          token_hash: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          phone?: string
          token_hash?: string
          used_at?: string | null
        }
        Relationships: []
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
          revision_duplicado: string | null
          rfc: string | null
          rol: Database["public"]["Enums"]["app_role"]
          telefono: string | null
          telefono_verificado: string | null
          telefono_verificado_at: string | null
        }
        ComputedFields: never
        Insert: {
          apellido: string
          created_at?: string
          email: string
          empresa?: string | null
          estado?: Database["public"]["Enums"]["user_status"]
          id: string
          nombre: string
          revision_duplicado?: string | null
          rfc?: string | null
          rol: Database["public"]["Enums"]["app_role"]
          telefono?: string | null
          telefono_verificado?: string | null
          telefono_verificado_at?: string | null
        }
        Update: {
          apellido?: string
          created_at?: string
          email?: string
          empresa?: string | null
          estado?: Database["public"]["Enums"]["user_status"]
          id?: string
          nombre?: string
          revision_duplicado?: string | null
          rfc?: string | null
          rol?: Database["public"]["Enums"]["app_role"]
          telefono?: string | null
          telefono_verificado?: string | null
          telefono_verificado_at?: string | null
        }
        Relationships: []
      }
      purchase_evaluation_changes: {
        Row: {
          admin_id: string
          calificacion_anterior: number
          calificacion_nueva: number
          created_at: string
          evaluation_id: string
          id: string
          motivo: string
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          calificacion_anterior: number
          calificacion_nueva: number
          created_at?: string
          evaluation_id: string
          id?: string
          motivo: string
        }
        Update: {
          admin_id?: string
          calificacion_anterior?: number
          calificacion_nueva?: number
          created_at?: string
          evaluation_id?: string
          id?: string
          motivo?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_evaluation_changes_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_evaluation_changes_evaluation_id_fkey"
            columns: ["evaluation_id"]
            isOneToOne: false
            referencedRelation: "purchase_evaluations"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_evaluation_replies: {
        Row: {
          author_id: string
          created_at: string
          evaluation_id: string
          id: string
          mensaje: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          created_at?: string
          evaluation_id: string
          id?: string
          mensaje: string
        }
        Update: {
          author_id?: string
          created_at?: string
          evaluation_id?: string
          id?: string
          mensaje?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_evaluation_replies_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_evaluation_replies_evaluation_id_fkey"
            columns: ["evaluation_id"]
            isOneToOne: true
            referencedRelation: "purchase_evaluations"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_evaluations: {
        Row: {
          buyer_id: string
          calificacion: number
          calificacion_original: number
          comentario: string
          created_at: string
          id: string
          material_id: string
          purchase_id: string
          supplier_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          calificacion: number
          calificacion_original: number
          comentario: string
          created_at?: string
          id?: string
          material_id: string
          purchase_id: string
          supplier_id: string
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          calificacion?: number
          calificacion_original?: number
          comentario?: string
          created_at?: string
          id?: string
          material_id?: string
          purchase_id?: string
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_evaluations_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_evaluations_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_evaluations_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: true
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_evaluations_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_reschedules: {
        Row: {
          created_at: string
          created_by: string
          fecha_anterior: string
          fecha_nueva: string
          id: string
          motivo: string
          motivo_detalle: string | null
          purchase_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          fecha_anterior: string
          fecha_nueva: string
          id?: string
          motivo: string
          motivo_detalle?: string | null
          purchase_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          fecha_anterior?: string
          fecha_nueva?: string
          id?: string
          motivo?: string
          motivo_detalle?: string | null
          purchase_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_reschedules_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      purchases: {
        Row: {
          buyer_id: string
          cantidad: number
          costo_por_dia: number
          created_at: string
          department_id: string
          dias_abasto: number
          estado_pedido: Database["public"]["Enums"]["purchase_status"]
          factura_uploaded_at: string | null
          factura_uploaded_by: string | null
          factura_url: string | null
          fecha_compra: string
          fecha_entrega_comprometida: string | null
          fecha_entrega_original: string | null
          fecha_entrega_real: string | null
          id: string
          material_id: string
          observaciones: string | null
          precio_total: number
          precio_unitario: number
          received_at: string | null
          received_by: string | null
          supplier_id: string
          unidad: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          cantidad: number
          costo_por_dia: number
          created_at?: string
          department_id: string
          dias_abasto: number
          estado_pedido?: Database["public"]["Enums"]["purchase_status"]
          factura_uploaded_at?: string | null
          factura_uploaded_by?: string | null
          factura_url?: string | null
          fecha_compra: string
          fecha_entrega_comprometida?: string | null
          fecha_entrega_original?: string | null
          fecha_entrega_real?: string | null
          id?: string
          material_id: string
          observaciones?: string | null
          precio_total: number
          precio_unitario: number
          received_at?: string | null
          received_by?: string | null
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
          estado_pedido?: Database["public"]["Enums"]["purchase_status"]
          factura_uploaded_at?: string | null
          factura_uploaded_by?: string | null
          factura_url?: string | null
          fecha_compra?: string
          fecha_entrega_comprometida?: string | null
          fecha_entrega_original?: string | null
          fecha_entrega_real?: string | null
          id?: string
          material_id?: string
          observaciones?: string | null
          precio_total?: number
          precio_unitario?: number
          received_at?: string | null
          received_by?: string | null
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
      registration_audit: {
        Row: {
          created_at: string
          detalle: string | null
          email: string | null
          evento: string
          id: string
          nombre: string | null
          razon_social: string | null
          rfc: string | null
          telefono: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detalle?: string | null
          email?: string | null
          evento: string
          id?: string
          nombre?: string | null
          razon_social?: string | null
          rfc?: string | null
          telefono?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          detalle?: string | null
          email?: string | null
          evento?: string
          id?: string
          nombre?: string | null
          razon_social?: string | null
          rfc?: string | null
          telefono?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      supplier_appointments: {
        Row: {
          contacto: string | null
          created_at: string
          created_by: string | null
          estado: Database["public"]["Enums"]["appointment_status"]
          fecha: string
          hora: string
          id: string
          lugar: string | null
          observaciones: string | null
          quote_id: string
          supplier_id: string
          tender_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contacto?: string | null
          created_at?: string
          created_by?: string | null
          estado?: Database["public"]["Enums"]["appointment_status"]
          fecha: string
          hora: string
          id?: string
          lugar?: string | null
          observaciones?: string | null
          quote_id: string
          supplier_id: string
          tender_id: string
          updated_at?: string
        }
        Update: {
          contacto?: string | null
          created_at?: string
          created_by?: string | null
          estado?: Database["public"]["Enums"]["appointment_status"]
          fecha?: string
          hora?: string
          id?: string
          lugar?: string | null
          observaciones?: string | null
          quote_id?: string
          supplier_id?: string
          tender_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_appointments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_appointments_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "tender_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_appointments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_appointments_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_categories: {
        Row: {
          activo: boolean
          created_at: string
          descripcion: string | null
          id: string
          nombre: string
        }
        ComputedFields: never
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
      supplier_category_assignments: {
        Row: {
          category_id: string
          created_at: string
          id: string
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          supplier_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_category_assignments_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "supplier_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_category_assignments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_award_justifications: {
        Row: {
          awarded_price: number
          awarded_quote_id: string
          awarded_supplier_id: string
          created_at: string
          created_by: string
          id: string
          lowest_price: number
          lowest_quote_id: string
          lowest_supplier_id: string
          motivo: string
          price_difference: number
          tender_id: string
        }
        ComputedFields: never
        Insert: {
          awarded_price: number
          awarded_quote_id: string
          awarded_supplier_id: string
          created_at?: string
          created_by: string
          id?: string
          lowest_price: number
          lowest_quote_id: string
          lowest_supplier_id: string
          motivo: string
          price_difference: number
          tender_id: string
        }
        Update: {
          awarded_price?: number
          awarded_quote_id?: string
          awarded_supplier_id?: string
          created_at?: string
          created_by?: string
          id?: string
          lowest_price?: number
          lowest_quote_id?: string
          lowest_supplier_id?: string
          motivo?: string
          price_difference?: number
          tender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tender_award_justifications_awarded_quote_id_fkey"
            columns: ["awarded_quote_id"]
            isOneToOne: false
            referencedRelation: "tender_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tender_award_justifications_lowest_quote_id_fkey"
            columns: ["lowest_quote_id"]
            isOneToOne: false
            referencedRelation: "tender_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tender_award_justifications_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: true
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_award_replies: {
        Row: {
          author_id: string
          created_at: string
          evidencia_url: string | null
          id: string
          justification_id: string
          mensaje: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          created_at?: string
          evidencia_url?: string | null
          id?: string
          justification_id: string
          mensaje: string
        }
        Update: {
          author_id?: string
          created_at?: string
          evidencia_url?: string | null
          id?: string
          justification_id?: string
          mensaje?: string
        }
        Relationships: [
          {
            foreignKeyName: "tender_award_replies_justification_id_fkey"
            columns: ["justification_id"]
            isOneToOne: true
            referencedRelation: "tender_award_justifications"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_history: {
        Row: {
          actor_id: string | null
          created_at: string
          evento: string
          id: string
          payload: Json | null
          tender_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          evento: string
          id?: string
          payload?: Json | null
          tender_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          evento?: string
          id?: string
          payload?: Json | null
          tender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tender_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_quote_responses: {
        Row: {
          archivo_url: string | null
          created_at: string
          id: string
          quote_id: string
          requirement_id: string
          updated_at: string
          valor_bool: boolean | null
          valor_fecha: string | null
          valor_numero: number | null
          valor_texto: string | null
        }
        ComputedFields: never
        Insert: {
          archivo_url?: string | null
          created_at?: string
          id?: string
          quote_id: string
          requirement_id: string
          updated_at?: string
          valor_bool?: boolean | null
          valor_fecha?: string | null
          valor_numero?: number | null
          valor_texto?: string | null
        }
        Update: {
          archivo_url?: string | null
          created_at?: string
          id?: string
          quote_id?: string
          requirement_id?: string
          updated_at?: string
          valor_bool?: boolean | null
          valor_fecha?: string | null
          valor_numero?: number | null
          valor_texto?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tender_quote_responses_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "tender_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tender_quote_responses_requirement_id_fkey"
            columns: ["requirement_id"]
            isOneToOne: false
            referencedRelation: "tender_requirements"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_quotes: {
        Row: {
          aprobacion_estado:
            | Database["public"]["Enums"]["recommendation_status"]
            | null
          aprobado_at: string | null
          aprobado_por: string | null
          archivo_url: string | null
          comentarios: string | null
          comentarios_recomendacion: string | null
          created_at: string
          cumple_requisitos: boolean
          foto_url: string | null
          id: string
          motivo_rechazo: string | null
          precio_total: number
          precio_unitario: number
          recomendado: boolean
          recomendado_at: string | null
          recomendado_por: string | null
          supplier_id: string
          tender_id: string
          tiempo_entrega_dias: number
          updated_at: string
          vigencia_dias: number | null
        }
        ComputedFields: never
        Insert: {
          aprobacion_estado?:
            | Database["public"]["Enums"]["recommendation_status"]
            | null
          aprobado_at?: string | null
          aprobado_por?: string | null
          archivo_url?: string | null
          comentarios?: string | null
          comentarios_recomendacion?: string | null
          created_at?: string
          cumple_requisitos?: boolean
          foto_url?: string | null
          id?: string
          motivo_rechazo?: string | null
          precio_total: number
          precio_unitario: number
          recomendado?: boolean
          recomendado_at?: string | null
          recomendado_por?: string | null
          supplier_id: string
          tender_id: string
          tiempo_entrega_dias: number
          updated_at?: string
          vigencia_dias?: number | null
        }
        Update: {
          aprobacion_estado?:
            | Database["public"]["Enums"]["recommendation_status"]
            | null
          aprobado_at?: string | null
          aprobado_por?: string | null
          archivo_url?: string | null
          comentarios?: string | null
          comentarios_recomendacion?: string | null
          created_at?: string
          cumple_requisitos?: boolean
          foto_url?: string | null
          id?: string
          motivo_rechazo?: string | null
          precio_total?: number
          precio_unitario?: number
          recomendado?: boolean
          recomendado_at?: string | null
          recomendado_por?: string | null
          supplier_id?: string
          tender_id?: string
          tiempo_entrega_dias?: number
          updated_at?: string
          vigencia_dias?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tender_quotes_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tender_quotes_recomendado_por_fkey"
            columns: ["recomendado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tender_quotes_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tender_quotes_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_requirements: {
        Row: {
          created_at: string
          id: string
          nombre: string | null
          obligatorio: boolean
          opciones: string[] | null
          orden: number
          requisito: string | null
          tender_id: string
          tipo: Database["public"]["Enums"]["requirement_type"]
          updated_at: string
          valor_esperado: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nombre?: string | null
          obligatorio?: boolean
          opciones?: string[] | null
          orden?: number
          requisito?: string | null
          tender_id: string
          tipo?: Database["public"]["Enums"]["requirement_type"]
          updated_at?: string
          valor_esperado?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          nombre?: string | null
          obligatorio?: boolean
          opciones?: string[] | null
          orden?: number
          requisito?: string | null
          tender_id?: string
          tipo?: Database["public"]["Enums"]["requirement_type"]
          updated_at?: string
          valor_esperado?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tender_requirements_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
        ]
      }
      tender_samples: {
        Row: {
          created_at: string
          estado: string
          foto_path: string | null
          id: string
          quote_id: string
          received_at: string | null
          received_by: string | null
          sent_at: string | null
          sent_by: string | null
          supplier_id: string
          tender_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estado?: string
          foto_path?: string | null
          id?: string
          quote_id: string
          received_at?: string | null
          received_by?: string | null
          sent_at?: string | null
          sent_by?: string | null
          supplier_id: string
          tender_id: string
        }
        Update: {
          created_at?: string
          estado?: string
          foto_path?: string | null
          id?: string
          quote_id?: string
          received_at?: string | null
          received_by?: string | null
          sent_at?: string | null
          sent_by?: string | null
          supplier_id?: string
          tender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tender_samples_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: true
            referencedRelation: "tender_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tender_samples_received_by_fkey"
            columns: ["received_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tender_samples_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tender_samples_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tender_samples_tender_id_fkey"
            columns: ["tender_id"]
            isOneToOne: false
            referencedRelation: "tenders"
            referencedColumns: ["id"]
          },
        ]
      }
      tenders: {
        Row: {
          awarded_at: string | null
          awarded_by: string | null
          awarded_quote_id: string | null
          cantidad: number
          category_id: string
          comentarios: string | null
          created_at: string
          created_by: string | null
          estado: string
          fecha_limite: string
          id: string
          material_id: string
          unidad: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          awarded_at?: string | null
          awarded_by?: string | null
          awarded_quote_id?: string | null
          cantidad: number
          category_id: string
          comentarios?: string | null
          created_at?: string
          created_by?: string | null
          estado?: string
          fecha_limite: string
          id?: string
          material_id: string
          unidad: string
          updated_at?: string
        }
        Update: {
          awarded_at?: string | null
          awarded_by?: string | null
          awarded_quote_id?: string | null
          cantidad?: number
          category_id?: string
          comentarios?: string | null
          created_at?: string
          created_by?: string | null
          estado?: string
          fecha_limite?: string
          id?: string
          material_id?: string
          unidad?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenders_awarded_by_fkey"
            columns: ["awarded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenders_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "supplier_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenders_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenders_unidad_fkey"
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
        ComputedFields: never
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
        ComputedFields: never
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
      admin_delete_user: { Args: { _user_id: string }; Returns: undefined }
      admin_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          compradores_activos: number
          pendientes: number
          proveedores_activos: number
          total_usuarios: number
        }[]
      }
      admin_update_evaluation_rating: {
        Args: { _calificacion: number; _evaluation_id: string; _motivo: string }
        Returns: undefined
      }
      approve_recommendation: { Args: { _quote_id: string }; Returns: string }
      award_tender: {
        Args: { _justificacion?: string; _quote_id: string; _tender_id: string }
        Returns: undefined
      }
      can_receive_samples: { Args: { _user_id: string }; Returns: boolean }
      cancel_appointment: {
        Args: { _comentarios?: string; _id: string }
        Returns: undefined
      }
      claim_verified_phone: { Args: { _token: string }; Returns: undefined }
      close_tender: { Args: { _tender_id: string }; Returns: undefined }
      complete_appointment: {
        Args: { _comentarios?: string; _id: string }
        Returns: undefined
      }
      confirm_appointment: { Args: { _id: string }; Returns: undefined }
      consume_phone_token: { Args: { _token: string }; Returns: string }
      convert_supplier_after_visit: {
        Args: { _appointment_id: string }
        Returns: undefined
      }
      dashboard_price_comparison: {
        Args: Record<PropertyKey, never>
        Returns: {
          category_id: string
          category_nombre: string
          department_id: string
          department_nombre: string
          fecha_adjudicacion: string
          fecha_compra: string
          material_id: string
          material_nombre: string
          precio_actual: number
          precio_adjudicado: number
          proveedor_adjudicado: string
          proveedor_compra: string
          unidad: string
        }[]
      }
      delete_tender: { Args: { _tender_id: string }; Returns: undefined }
      evaluation_history: {
        Args: { _evaluation_id: string }
        Returns: {
          admin_id: string
          admin_nombre: string
          calificacion_anterior: number
          calificacion_nueva: number
          created_at: string
          id: string
          motivo: string
        }[]
      }
      get_my_profile: {
        Args: Record<PropertyKey, never>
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
      is_active_user: { Args: { _user_id: string }; Returns: boolean }
      is_approved_admin: { Args: { _user_id: string }; Returns: boolean }
      issue_phone_token: {
        Args: { _phone: string; _token_hash: string }
        Returns: undefined
      }
      list_evaluations: {
        Args: Record<PropertyKey, never>
        Returns: {
          buyer_email: string
          buyer_id: string
          buyer_nombre: string
          calificacion: number
          calificacion_original: number
          comentario: string
          created_at: string
          fecha_compra: string
          id: string
          material_nombre: string
          num_cambios: number
          precio_total: number
          purchase_id: string
          reply_created_at: string
          reply_id: string
          reply_mensaje: string
          supplier_contacto: string
          supplier_email: string
          supplier_empresa: string
          supplier_estado: Database["public"]["Enums"]["user_status"]
          supplier_id: string
          supplier_rfc: string
          supplier_telefono: string
          updated_at: string
        }[]
      }
      list_my_evaluations: {
        Args: Record<PropertyKey, never>
        Returns: {
          calificacion: number
          comentario: string
          contacto: string
          created_at: string
          email: string
          empresa: string
          fecha_compra: string
          id: string
          material_nombre: string
          reply_created_at: string
          reply_id: string
          reply_mensaje: string
          telefono: string
        }[]
      }
      list_pending_approvals: {
        Args: Record<PropertyKey, never>
        Returns: {
          archivo_url: string
          comentarios_recomendacion: string
          foto_url: string
          material_nombre: string
          precio_total: number
          precio_unitario: number
          quote_id: string
          recomendado_at: string
          recomendado_por: string
          recomendado_por_nombre: string
          supplier_id: string
          supplier_nombre: string
          tender_id: string
          tiempo_entrega_dias: number
        }[]
      }
      list_sample_tender_history: {
        Args: { _tender_id: string }
        Returns: {
          actor_id: string
          actor_nombre: string
          created_at: string
          evento: string
          id: string
          payload: Json
        }[]
      }
      list_suppliers: {
        Args: Record<PropertyKey, never>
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
      list_tender_samples: {
        Args: { _tender_id?: string }
        Returns: {
          approved_at: string
          approved_nombre: string
          can_send: boolean
          created_at: string
          department_nombre: string
          estado: string
          foto_path: string
          id: string
          material_nombre: string
          quote_id: string
          received_at: string
          received_by: string
          received_nombre: string
          recommended_at: string
          recommended_nombre: string
          sent_at: string
          sent_by: string
          sent_nombre: string
          supplier_id: string
          supplier_nombre: string
          tender_id: string
        }[]
      }
      mark_quote_recommended: {
        Args: { _quote_id: string; _recomendado: boolean }
        Returns: undefined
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
      my_supplier_score: {
        Args: Record<PropertyKey, never>
        Returns: {
          promedio: number
          total: number
        }[]
      }
      norm_razon: { Args: { t: string }; Returns: string }
      norm_rfc: { Args: { t: string }; Returns: string }
      precheck_supplier_rfc: { Args: { p_rfc: string }; Returns: boolean }
      promote_supplier_to_approved: {
        Args: { _supplier_id: string }
        Returns: undefined
      }
      purchases_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          insumo_top: string
          num_compras: number
          proveedor_top: string
          total_anio: number
          total_mes: number
        }[]
      }
      receive_tender_sample: {
        Args: { _sample_id: string }
        Returns: undefined
      }
      recommend_quote: {
        Args: { _comentarios: string; _quote_id: string }
        Returns: undefined
      }
      recover_first_admin: {
        Args: Record<PropertyKey, never>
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
          p_categorias?: string[]
          p_email: string
          p_empresa?: string
          p_nombre: string
          p_rfc?: string
          p_rol: Database["public"]["Enums"]["app_role"]
          p_telefono?: string
        }
        Returns: Database["public"]["Enums"]["user_status"]
      }
      register_verified_profile: {
        Args: {
          p_apellido: string
          p_categorias?: string[]
          p_email: string
          p_empresa?: string
          p_nombre: string
          p_phone_token: string
          p_rfc?: string
          p_rol: Database["public"]["Enums"]["app_role"]
        }
        Returns: Database["public"]["Enums"]["user_status"]
      }
      reject_recommendation: {
        Args: { _motivo: string; _quote_id: string }
        Returns: undefined
      }
      reply_purchase_evaluation: {
        Args: { _evaluation_id: string; _mensaje: string }
        Returns: string
      }
      request_appointment_change: {
        Args: { _comentarios: string; _id: string }
        Returns: undefined
      }
      reschedule_appointment: {
        Args: {
          _contacto: string
          _fecha: string
          _hora: string
          _id: string
          _lugar: string
          _observaciones: string
        }
        Returns: undefined
      }
      reschedule_pedido: {
        Args: {
          _fecha_nueva: string
          _motivo: string
          _motivo_detalle?: string
          _purchase_id: string
        }
        Returns: undefined
      }
      schedule_appointment: {
        Args: {
          _contacto: string
          _fecha: string
          _hora: string
          _lugar: string
          _observaciones: string
          _quote_id: string
        }
        Returns: string
      }
      send_tender_sample: {
        Args: { _foto_path: string; _sample_id: string }
        Returns: undefined
      }
      set_supplier_inactive: {
        Args: { _supplier_id: string }
        Returns: undefined
      }
      set_supplier_licitante: {
        Args: { _supplier_id: string }
        Returns: undefined
      }
      set_user_status: {
        Args: {
          _status: Database["public"]["Enums"]["user_status"]
          _user_id: string
        }
        Returns: undefined
      }
      submit_purchase_evaluation: {
        Args: {
          _calificacion: number
          _comentario: string
          _purchase_id: string
        }
        Returns: string
      }
      supplier_scores: {
        Args: Record<PropertyKey, never>
        Returns: {
          promedio: number
          supplier_id: string
          total: number
        }[]
      }
      suppliers_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          activos: number
          licitantes: number
          pendientes: number
          rechazados: number
          total: number
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "compras" | "proveedor"
      appointment_status:
        | "pendiente"
        | "confirmada"
        | "reagendada"
        | "realizada"
        | "cancelada"
      purchase_status:
        | "pendiente_entrega"
        | "reprogramado"
        | "entregado"
        | "facturado"
      recommendation_status: "pendiente" | "aprobada" | "rechazada"
      requirement_type:
        | "texto"
        | "numero"
        | "booleano"
        | "lista"
        | "archivo"
        | "fecha"
      user_status:
        | "pendiente"
        | "aprobado"
        | "rechazado"
        | "licitante"
        | "inactivo"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      appointment_status: [
        "pendiente",
        "confirmada",
        "reagendada",
        "realizada",
        "cancelada",
      ],
      purchase_status: [
        "pendiente_entrega",
        "reprogramado",
        "entregado",
        "facturado",
      ],
      recommendation_status: ["pendiente", "aprobada", "rechazada"],
      requirement_type: [
        "texto",
        "numero",
        "booleano",
        "lista",
        "archivo",
        "fecha",
      ],
      user_status: [
        "pendiente",
        "aprobado",
        "rechazado",
        "licitante",
        "inactivo",
      ],
    },
  },
} as const
