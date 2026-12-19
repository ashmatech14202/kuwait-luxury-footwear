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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          created_at: string
          description: string | null
          details: Json | null
          entity_id: string | null
          entity_type: string | null
          id: string
          ip_address: string | null
          user_agent: string | null
          user_email: string | null
          user_id: string | null
          user_role: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          description?: string | null
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_id?: string | null
          user_role?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          description?: string | null
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_id?: string | null
          user_role?: string | null
        }
        Relationships: []
      }
      ads_report_cache: {
        Row: {
          cache_key: string
          fetched_at: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          fetched_at?: string
          payload: NonNullable<Json>
        }
        Update: {
          cache_key?: string
          fetched_at?: string
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      advertising_cost_entries: {
        Row: {
          amount_kwd: number | null
          created_at: string
          created_by: string | null
          entry_date: string
          id: string
          kind: string
          legacy_amount_usd: number | null
          note: string | null
        }
        ComputedFields: never
        Insert: {
          amount_kwd?: number | null
          created_at?: string
          created_by?: string | null
          entry_date?: string
          id?: string
          kind?: string
          legacy_amount_usd?: number | null
          note?: string | null
        }
        Update: {
          amount_kwd?: number | null
          created_at?: string
          created_by?: string | null
          entry_date?: string
          id?: string
          kind?: string
          legacy_amount_usd?: number | null
          note?: string | null
        }
        Relationships: []
      }
      banners: {
        Row: {
          created_at: string
          id: string
          image_url: string
          is_active: boolean | null
          link_url: string | null
          position: string
          subtitle: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url: string
          is_active?: boolean | null
          link_url?: string | null
          position?: string
          subtitle?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string
          is_active?: boolean | null
          link_url?: string | null
          position?: string
          subtitle?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      bi_reason_categories: {
        Row: {
          created_at: string
          is_active: boolean
          key: string
          label: string
          reason_group: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          is_active?: boolean
          key: string
          label: string
          reason_group?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          is_active?: boolean
          key?: string
          label?: string
          reason_group?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      bi_settings: {
        Row: {
          id: boolean
          thresholds: NonNullable<Json>
          updated_at: string
          updated_by_email: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          thresholds?: NonNullable<Json>
          updated_at?: string
          updated_by_email?: string | null
        }
        Update: {
          id?: boolean
          thresholds?: NonNullable<Json>
          updated_at?: string
          updated_by_email?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          name: string
          parent_id: string | null
          slug: string
          sort_order: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          name: string
          parent_id?: string | null
          slug: string
          sort_order?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          name?: string
          parent_id?: string | null
          slug?: string
          sort_order?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_leads: {
        Row: {
          area: string | null
          cart_items: Json | null
          cart_total: number | null
          contacted: boolean | null
          created_at: string
          customer_email: string | null
          customer_name: string | null
          customer_phone: string
          fbclid: string | null
          id: string
          notes: string | null
          session_id: string
          shipping_address: string | null
          status: string
          updated_at: string
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          cart_items?: Json | null
          cart_total?: number | null
          contacted?: boolean | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone: string
          fbclid?: string | null
          id?: string
          notes?: string | null
          session_id: string
          shipping_address?: string | null
          status?: string
          updated_at?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Update: {
          area?: string | null
          cart_items?: Json | null
          cart_total?: number | null
          contacted?: boolean | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string
          fbclid?: string | null
          id?: string
          notes?: string | null
          session_id?: string
          shipping_address?: string | null
          status?: string
          updated_at?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Relationships: []
      }
      coupons: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          id: string
          is_active: boolean | null
          max_uses: number | null
          min_order: number | null
          type: string
          updated_at: string
          used_count: number | null
          value: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          expires_at?: string
          id?: string
          is_active?: boolean | null
          max_uses?: number | null
          min_order?: number | null
          type?: string
          updated_at?: string
          used_count?: number | null
          value?: number
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          is_active?: boolean | null
          max_uses?: number | null
          min_order?: number | null
          type?: string
          updated_at?: string
          used_count?: number | null
          value?: number
        }
        Relationships: []
      }
      customer_profiles: {
        Row: {
          address: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string
          tag: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone: string
          tag?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string
          tag?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      driver_profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string
          phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          name?: string
          phone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string
          phone?: string
          updated_at?: string
        }
        Relationships: []
      }
      employees: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          monthly_salary: number
          name: string
          notes: string | null
          phone: string | null
          role: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          monthly_salary?: number
          name: string
          notes?: string | null
          phone?: string | null
          role?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          monthly_salary?: number
          name?: string
          notes?: string | null
          phone?: string | null
          role?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      imported_customers: {
        Row: {
          created_at: string
          id: string
          last_messaged_at: string | null
          message_count: number
          name: string
          notes: string | null
          phone: string
          source: string | null
          tag: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_messaged_at?: string | null
          message_count?: number
          name?: string
          notes?: string | null
          phone: string
          source?: string | null
          tag?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          last_messaged_at?: string | null
          message_count?: number
          name?: string
          notes?: string | null
          phone?: string
          source?: string | null
          tag?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      monthly_marketing_costs: {
        Row: {
          amount: number
          created_at: string
          id: string
          month: number
          note: string | null
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          month: number
          note?: string | null
          updated_at?: string
          year: number
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          month?: number
          note?: string | null
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      order_outcome_events: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_email: string | null
          event_type: string
          id: string
          is_partial: boolean
          items: NonNullable<Json>
          notes: string | null
          order_id: string
          reason_group: string
          reason_key: string
          reason_label: string
          refund_amount: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_email?: string | null
          event_type: string
          id?: string
          is_partial?: boolean
          items?: NonNullable<Json>
          notes?: string | null
          order_id: string
          reason_group?: string
          reason_key: string
          reason_label: string
          refund_amount?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_email?: string | null
          event_type?: string
          id?: string
          is_partial?: boolean
          items?: NonNullable<Json>
          notes?: string | null
          order_id?: string
          reason_group?: string
          reason_key?: string
          reason_label?: string
          refund_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_outcome_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "bi_order_facts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_outcome_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "bi_order_item_facts"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_outcome_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          changed_by: string | null
          changed_by_email: string | null
          created_at: string
          from_status: string | null
          id: string
          order_id: string
          to_status: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          changed_by_email?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          order_id: string
          to_status: string
        }
        Update: {
          changed_by?: string | null
          changed_by_email?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          order_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "bi_order_facts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "bi_order_item_facts"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          assigned_at: string | null
          assigned_driver_email: string | null
          cancellation_note: string | null
          cancelled_at: string | null
          cancelled_by_email: string | null
          cash_collected: boolean
          cash_collected_at: string | null
          cash_collected_by_email: string | null
          created_at: string
          customer_email: string | null
          customer_name: string
          customer_phone: string
          delivered_at: string | null
          delivered_by_email: string | null
          driver_commission: number
          driver_name: string | null
          driver_note: string | null
          driver_phone: string | null
          id: string
          items: NonNullable<Json>
          notes: string | null
          order_number: string
          payment_method: string
          products_returned: boolean
          products_returned_at: string | null
          products_returned_by_email: string | null
          receipt_url: string | null
          shipping_address: string
          source: string | null
          source_details: Json | null
          status: string
          status_updated_by_email: string | null
          total: number
          updated_at: string
          verification_note: string | null
          verification_status: string
          verification_updated_at: string | null
          verification_updated_by_email: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string | null
          assigned_driver_email?: string | null
          cancellation_note?: string | null
          cancelled_at?: string | null
          cancelled_by_email?: string | null
          cash_collected?: boolean
          cash_collected_at?: string | null
          cash_collected_by_email?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name: string
          customer_phone: string
          delivered_at?: string | null
          delivered_by_email?: string | null
          driver_commission?: number
          driver_name?: string | null
          driver_note?: string | null
          driver_phone?: string | null
          id?: string
          items?: NonNullable<Json>
          notes?: string | null
          order_number: string
          payment_method?: string
          products_returned?: boolean
          products_returned_at?: string | null
          products_returned_by_email?: string | null
          receipt_url?: string | null
          shipping_address: string
          source?: string | null
          source_details?: Json | null
          status?: string
          status_updated_by_email?: string | null
          total?: number
          updated_at?: string
          verification_note?: string | null
          verification_status?: string
          verification_updated_at?: string | null
          verification_updated_by_email?: string | null
        }
        Update: {
          assigned_at?: string | null
          assigned_driver_email?: string | null
          cancellation_note?: string | null
          cancelled_at?: string | null
          cancelled_by_email?: string | null
          cash_collected?: boolean
          cash_collected_at?: string | null
          cash_collected_by_email?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string
          customer_phone?: string
          delivered_at?: string | null
          delivered_by_email?: string | null
          driver_commission?: number
          driver_name?: string | null
          driver_note?: string | null
          driver_phone?: string | null
          id?: string
          items?: NonNullable<Json>
          notes?: string | null
          order_number?: string
          payment_method?: string
          products_returned?: boolean
          products_returned_at?: string | null
          products_returned_by_email?: string | null
          receipt_url?: string | null
          shipping_address?: string
          source?: string | null
          source_details?: Json | null
          status?: string
          status_updated_by_email?: string | null
          total?: number
          updated_at?: string
          verification_note?: string | null
          verification_status?: string
          verification_updated_at?: string | null
          verification_updated_by_email?: string | null
        }
        Relationships: []
      }
      page_contents: {
        Row: {
          content: string
          created_at: string
          id: string
          is_active: boolean
          meta_description: string | null
          meta_title: string | null
          page_slug: string
          page_title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          created_at?: string
          id?: string
          is_active?: boolean
          meta_description?: string | null
          meta_title?: string | null
          page_slug: string
          page_title?: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          is_active?: boolean
          meta_description?: string | null
          meta_title?: string | null
          page_slug?: string
          page_title?: string
          updated_at?: string
        }
        Relationships: []
      }
      page_views: {
        Row: {
          created_at: string
          id: string
          page_title: string | null
          page_url: string
          session_id: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          page_title?: string | null
          page_url: string
          session_id: string
          visitor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          page_title?: string | null
          page_url?: string
          session_id?: string
          visitor_id?: string
        }
        Relationships: []
      }
      payment_methods: {
        Row: {
          account_details: string
          created_at: string
          id: string
          instructions: string
          instructions_ar: string
          is_active: boolean
          is_cod: boolean
          name: string
          name_ar: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_details?: string
          created_at?: string
          id?: string
          instructions?: string
          instructions_ar?: string
          is_active?: boolean
          is_cod?: boolean
          name: string
          name_ar?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          account_details?: string
          created_at?: string
          id?: string
          instructions?: string
          instructions_ar?: string
          is_active?: boolean
          is_cod?: boolean
          name?: string
          name_ar?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      product_categories: {
        Row: {
          category_id: string
          created_at: string
          id: string
          product_id: string
          sort_order: number | null
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          product_id: string
          sort_order?: number | null
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          product_id?: string
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "product_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_categories_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_types: {
        Row: {
          created_at: string
          has_colors: boolean
          has_sizes: boolean
          id: string
          is_active: boolean
          name: string
          name_ar: string
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          has_colors?: boolean
          has_sizes?: boolean
          id?: string
          is_active?: boolean
          name: string
          name_ar?: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          has_colors?: boolean
          has_sizes?: boolean
          id?: string
          is_active?: boolean
          name?: string
          name_ar?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      product_variations: {
        Row: {
          color: string
          created_at: string
          id: string
          price: number | null
          product_id: string
          size: string
          sku: string | null
          stock: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          price?: number | null
          product_id: string
          size?: string
          sku?: string | null
          stock?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          price?: number | null
          product_id?: string
          size?: string
          sku?: string | null
          stock?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_variations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          brand: string
          category: string
          colors: string[] | null
          created_at: string
          description: string | null
          id: string
          image: string
          images: string[] | null
          is_active: boolean | null
          is_china: boolean
          is_new: boolean | null
          is_trending: boolean | null
          name: string
          original_price: number | null
          price: number
          product_type_id: string | null
          rating: number | null
          reviews: number | null
          sizes: number[] | null
          sku: string | null
          stock: number | null
          supplier_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand: string
          category?: string
          colors?: string[] | null
          created_at?: string
          description?: string | null
          id?: string
          image?: string
          images?: string[] | null
          is_active?: boolean | null
          is_china?: boolean
          is_new?: boolean | null
          is_trending?: boolean | null
          name: string
          original_price?: number | null
          price: number
          product_type_id?: string | null
          rating?: number | null
          reviews?: number | null
          sizes?: number[] | null
          sku?: string | null
          stock?: number | null
          supplier_price?: number | null
          updated_at?: string
        }
        Update: {
          brand?: string
          category?: string
          colors?: string[] | null
          created_at?: string
          description?: string | null
          id?: string
          image?: string
          images?: string[] | null
          is_active?: boolean | null
          is_china?: boolean
          is_new?: boolean | null
          is_trending?: boolean | null
          name?: string
          original_price?: number | null
          price?: number
          product_type_id?: string | null
          rating?: number | null
          reviews?: number | null
          sizes?: number[] | null
          sku?: string | null
          stock?: number | null
          supplier_price?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_product_type_id_fkey"
            columns: ["product_type_id"]
            isOneToOne: false
            referencedRelation: "product_types"
            referencedColumns: ["id"]
          },
        ]
      }
      push_campaigns: {
        Row: {
          body: string
          click_url: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          failed_count: number
          icon_url: string | null
          id: string
          image_url: string | null
          sent_count: number
          status: string
          title: string
          total_targets: number
        }
        ComputedFields: never
        Insert: {
          body: string
          click_url?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          failed_count?: number
          icon_url?: string | null
          id?: string
          image_url?: string | null
          sent_count?: number
          status?: string
          title: string
          total_targets?: number
        }
        Update: {
          body?: string
          click_url?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          failed_count?: number
          icon_url?: string | null
          id?: string
          image_url?: string | null
          sent_count?: number
          status?: string
          title?: string
          total_targets?: number
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          device_type: string | null
          endpoint: string
          id: string
          is_active: boolean
          language: string | null
          last_seen_at: string
          p256dh: string
          user_agent: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          device_type?: string | null
          endpoint: string
          id?: string
          is_active?: boolean
          language?: string | null
          last_seen_at?: string
          p256dh: string
          user_agent?: string | null
          visitor_id?: string | null
        }
        Update: {
          auth?: string
          created_at?: string
          device_type?: string | null
          endpoint?: string
          id?: string
          is_active?: boolean
          language?: string | null
          last_seen_at?: string
          p256dh?: string
          user_agent?: string | null
          visitor_id?: string | null
        }
        Relationships: []
      }
      reviews: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          product_id: string | null
          rating: number
          review_text: string
          reviewer_image: string | null
          reviewer_name: string
          show_for_all: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          product_id?: string | null
          rating?: number
          review_text?: string
          reviewer_image?: string | null
          reviewer_name: string
          show_for_all?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          product_id?: string | null
          rating?: number
          review_text?: string
          reviewer_image?: string | null
          reviewer_name?: string
          show_for_all?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_payments: {
        Row: {
          amount: number
          bonus: number
          created_at: string
          created_by: string | null
          deduction: number
          employee_id: string
          id: string
          net_amount: number
          notes: string | null
          paid_at: string | null
          payment_method: string | null
          period_month: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          bonus?: number
          created_at?: string
          created_by?: string | null
          deduction?: number
          employee_id: string
          id?: string
          net_amount?: number
          notes?: string | null
          paid_at?: string | null
          payment_method?: string | null
          period_month: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          bonus?: number
          created_at?: string
          created_by?: string | null
          deduction?: number
          employee_id?: string
          id?: string
          net_amount?: number
          notes?: string | null
          paid_at?: string | null
          payment_method?: string | null
          period_month?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_payments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_methods: {
        Row: {
          area_zone: string
          charge: number
          created_at: string
          description: string | null
          estimated_delivery: string | null
          id: string
          is_active: boolean
          name: string
          sort_order: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_zone?: string
          charge?: number
          created_at?: string
          description?: string | null
          estimated_delivery?: string | null
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number | null
          updated_at?: string
        }
        Update: {
          area_zone?: string
          charge?: number
          created_at?: string
          description?: string | null
          estimated_delivery?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          about_short: string | null
          auto_order_whatsapp_enabled: boolean
          auto_wa_include_product_links: boolean
          auto_wa_status_cancelled: boolean
          auto_wa_status_confirmed: boolean
          auto_wa_status_delivered: boolean
          auto_wa_status_no_answer: boolean
          auto_wa_status_pending: boolean
          auto_wa_status_shipped: boolean
          badge_authentic: string | null
          badge_cod: string | null
          badge_free_delivery: string | null
          badge_return_policy: string | null
          call_button_enabled: boolean
          call_button_number: string | null
          contact_address: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          currency: string | null
          default_content_type: string | null
          facebook_access_token: string | null
          facebook_api_version: string | null
          facebook_capi_enabled: boolean | null
          facebook_pixel_enabled: boolean | null
          facebook_pixel_id: string | null
          facebook_test_event_code: string | null
          facebook_url: string | null
          favicon_url: string | null
          footer_copyright: string | null
          footer_description: string | null
          footer_tagline: string | null
          free_shipping_threshold: number | null
          id: string
          instagram_handle: string | null
          instagram_url: string | null
          language: string | null
          logo_url: string | null
          meta_description: string | null
          meta_title: string | null
          promotion_cost_usd: number
          site_description: string | null
          site_name: string | null
          tiktok_access_token: string | null
          tiktok_pixel_enabled: boolean | null
          tiktok_pixel_id: string | null
          tracking_addtocart: boolean | null
          tracking_complete_registration: boolean | null
          tracking_initiatecheckout: boolean | null
          tracking_lead: boolean | null
          tracking_pageview: boolean | null
          tracking_purchase: boolean | null
          tracking_viewcontent: boolean | null
          twitter_url: string | null
          updated_at: string
          whatsapp_access_token: string | null
          whatsapp_app_secret: string | null
          whatsapp_auto_reply_enabled: boolean
          whatsapp_auto_reply_extra_prompt: string | null
          whatsapp_business_account_id: string | null
          whatsapp_callback_url: string | null
          whatsapp_cloud_enabled: boolean
          whatsapp_default_template: string | null
          whatsapp_number: string | null
          whatsapp_phone_number_id: string | null
          whatsapp_use_builtin_webhook: boolean | null
          whatsapp_verify_token: string | null
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          about_short?: string | null
          auto_order_whatsapp_enabled?: boolean
          auto_wa_include_product_links?: boolean
          auto_wa_status_cancelled?: boolean
          auto_wa_status_confirmed?: boolean
          auto_wa_status_delivered?: boolean
          auto_wa_status_no_answer?: boolean
          auto_wa_status_pending?: boolean
          auto_wa_status_shipped?: boolean
          badge_authentic?: string | null
          badge_cod?: string | null
          badge_free_delivery?: string | null
          badge_return_policy?: string | null
          call_button_enabled?: boolean
          call_button_number?: string | null
          contact_address?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string | null
          default_content_type?: string | null
          facebook_access_token?: string | null
          facebook_api_version?: string | null
          facebook_capi_enabled?: boolean | null
          facebook_pixel_enabled?: boolean | null
          facebook_pixel_id?: string | null
          facebook_test_event_code?: string | null
          facebook_url?: string | null
          favicon_url?: string | null
          footer_copyright?: string | null
          footer_description?: string | null
          footer_tagline?: string | null
          free_shipping_threshold?: number | null
          id?: string
          instagram_handle?: string | null
          instagram_url?: string | null
          language?: string | null
          logo_url?: string | null
          meta_description?: string | null
          meta_title?: string | null
          promotion_cost_usd?: number
          site_description?: string | null
          site_name?: string | null
          tiktok_access_token?: string | null
          tiktok_pixel_enabled?: boolean | null
          tiktok_pixel_id?: string | null
          tracking_addtocart?: boolean | null
          tracking_complete_registration?: boolean | null
          tracking_initiatecheckout?: boolean | null
          tracking_lead?: boolean | null
          tracking_pageview?: boolean | null
          tracking_purchase?: boolean | null
          tracking_viewcontent?: boolean | null
          twitter_url?: string | null
          updated_at?: string
          whatsapp_access_token?: string | null
          whatsapp_app_secret?: string | null
          whatsapp_auto_reply_enabled?: boolean
          whatsapp_auto_reply_extra_prompt?: string | null
          whatsapp_business_account_id?: string | null
          whatsapp_callback_url?: string | null
          whatsapp_cloud_enabled?: boolean
          whatsapp_default_template?: string | null
          whatsapp_number?: string | null
          whatsapp_phone_number_id?: string | null
          whatsapp_use_builtin_webhook?: boolean | null
          whatsapp_verify_token?: string | null
          youtube_url?: string | null
        }
        Update: {
          about_short?: string | null
          auto_order_whatsapp_enabled?: boolean
          auto_wa_include_product_links?: boolean
          auto_wa_status_cancelled?: boolean
          auto_wa_status_confirmed?: boolean
          auto_wa_status_delivered?: boolean
          auto_wa_status_no_answer?: boolean
          auto_wa_status_pending?: boolean
          auto_wa_status_shipped?: boolean
          badge_authentic?: string | null
          badge_cod?: string | null
          badge_free_delivery?: string | null
          badge_return_policy?: string | null
          call_button_enabled?: boolean
          call_button_number?: string | null
          contact_address?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string | null
          default_content_type?: string | null
          facebook_access_token?: string | null
          facebook_api_version?: string | null
          facebook_capi_enabled?: boolean | null
          facebook_pixel_enabled?: boolean | null
          facebook_pixel_id?: string | null
          facebook_test_event_code?: string | null
          facebook_url?: string | null
          favicon_url?: string | null
          footer_copyright?: string | null
          footer_description?: string | null
          footer_tagline?: string | null
          free_shipping_threshold?: number | null
          id?: string
          instagram_handle?: string | null
          instagram_url?: string | null
          language?: string | null
          logo_url?: string | null
          meta_description?: string | null
          meta_title?: string | null
          promotion_cost_usd?: number
          site_description?: string | null
          site_name?: string | null
          tiktok_access_token?: string | null
          tiktok_pixel_enabled?: boolean | null
          tiktok_pixel_id?: string | null
          tracking_addtocart?: boolean | null
          tracking_complete_registration?: boolean | null
          tracking_initiatecheckout?: boolean | null
          tracking_lead?: boolean | null
          tracking_pageview?: boolean | null
          tracking_purchase?: boolean | null
          tracking_viewcontent?: boolean | null
          twitter_url?: string | null
          updated_at?: string
          whatsapp_access_token?: string | null
          whatsapp_app_secret?: string | null
          whatsapp_auto_reply_enabled?: boolean
          whatsapp_auto_reply_extra_prompt?: string | null
          whatsapp_business_account_id?: string | null
          whatsapp_callback_url?: string | null
          whatsapp_cloud_enabled?: boolean
          whatsapp_default_template?: string | null
          whatsapp_number?: string | null
          whatsapp_phone_number_id?: string | null
          whatsapp_use_builtin_webhook?: boolean | null
          whatsapp_verify_token?: string | null
          youtube_url?: string | null
        }
        Relationships: []
      }
      staff_permissions: {
        Row: {
          created_at: string
          id: string
          permissions: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          permissions?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          permissions?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      supplier_bills: {
        Row: {
          amount: number
          bill_date: string
          created_at: string
          id: string
          note: string | null
          reference: string | null
          supplier_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bill_date?: string
          created_at?: string
          id?: string
          note?: string | null
          reference?: string | null
          supplier_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          bill_date?: string
          created_at?: string
          id?: string
          note?: string | null
          reference?: string | null
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_bills_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          method: string | null
          note: string | null
          payment_date: string
          reference: string | null
          supplier_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          method?: string | null
          note?: string | null
          payment_date?: string
          reference?: string | null
          supplier_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method?: string | null
          note?: string | null
          payment_date?: string
          reference?: string | null
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_payments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          company: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          note: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          company?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          note?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          company?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          note?: string | null
          phone?: string | null
          updated_at?: string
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
      visitor_sessions: {
        Row: {
          browser: string | null
          city: string | null
          country: string | null
          created_at: string
          device_type: string | null
          entry_page: string | null
          exit_page: string | null
          fbclid: string | null
          id: string
          ip_address: string | null
          is_online: boolean | null
          last_active_at: string
          os: string | null
          referrer: string | null
          session_id: string
          updated_at: string
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_type?: string | null
          entry_page?: string | null
          exit_page?: string | null
          fbclid?: string | null
          id?: string
          ip_address?: string | null
          is_online?: boolean | null
          last_active_at?: string
          os?: string | null
          referrer?: string | null
          session_id: string
          updated_at?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          visitor_id: string
        }
        Update: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_type?: string | null
          entry_page?: string | null
          exit_page?: string | null
          fbclid?: string | null
          id?: string
          ip_address?: string | null
          is_online?: boolean | null
          last_active_at?: string
          os?: string | null
          referrer?: string | null
          session_id?: string
          updated_at?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          visitor_id?: string
        }
        Relationships: []
      }
      whatsapp_conversations: {
        Row: {
          archived: boolean
          auto_reply_disabled: boolean
          channel: string
          contact_phone: string | null
          created_at: string
          customer_name: string | null
          fbclid: string | null
          id: string
          label: string | null
          last_direction: string | null
          last_inbound_at: string | null
          last_message_at: string
          last_message_preview: string | null
          phone: string
          source: string | null
          unread_count: number
          updated_at: string
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
          web_token: string | null
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          auto_reply_disabled?: boolean
          channel?: string
          contact_phone?: string | null
          created_at?: string
          customer_name?: string | null
          fbclid?: string | null
          id?: string
          label?: string | null
          last_direction?: string | null
          last_inbound_at?: string | null
          last_message_at?: string
          last_message_preview?: string | null
          phone: string
          source?: string | null
          unread_count?: number
          updated_at?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          web_token?: string | null
        }
        Update: {
          archived?: boolean
          auto_reply_disabled?: boolean
          channel?: string
          contact_phone?: string | null
          created_at?: string
          customer_name?: string | null
          fbclid?: string | null
          id?: string
          label?: string | null
          last_direction?: string | null
          last_inbound_at?: string | null
          last_message_at?: string
          last_message_preview?: string | null
          phone?: string
          source?: string | null
          unread_count?: number
          updated_at?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          web_token?: string | null
        }
        Relationships: []
      }
      whatsapp_messages: {
        Row: {
          body: string | null
          conversation_id: string
          created_at: string
          direction: string
          error: string | null
          id: string
          media_mime: string | null
          media_path: string | null
          media_url: string | null
          message_type: string
          phone: string
          raw: Json | null
          sent_by: string | null
          status: string
          template_name: string | null
          wa_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          conversation_id: string
          created_at?: string
          direction: string
          error?: string | null
          id?: string
          media_mime?: string | null
          media_path?: string | null
          media_url?: string | null
          message_type?: string
          phone: string
          raw?: Json | null
          sent_by?: string | null
          status?: string
          template_name?: string | null
          wa_message_id?: string | null
        }
        Update: {
          body?: string | null
          conversation_id?: string
          created_at?: string
          direction?: string
          error?: string | null
          id?: string
          media_mime?: string | null
          media_path?: string | null
          media_url?: string | null
          message_type?: string
          phone?: string
          raw?: Json | null
          sent_by?: string | null
          status?: string
          template_name?: string | null
          wa_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      bi_order_facts: {
        Row: {
          cancellation_note: string | null
          created_at: string | null
          customer_name: string | null
          customer_phone: string | null
          driver: string | null
          id: string | null
          items: Json | null
          order_number: string | null
          outcome: string | null
          phone_norm: string | null
          reason_group: string | null
          reason_key: string | null
          reason_label: string | null
          reason_notes: string | null
          refund_amount: number | null
          shipping_address: string | null
          source: string | null
          status: string | null
          total: number | null
          verification_status: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      bi_order_item_facts: {
        Row: {
          cancellation_note: string | null
          cancelled_qty: number | null
          color: string | null
          created_at: string | null
          customer_name: string | null
          delivered_qty: number | null
          line_index: number | null
          order_id: string | null
          order_number: string | null
          outcome: string | null
          partial_returned: number | null
          pending_qty: number | null
          phone_norm: string | null
          price: number | null
          product_id: string | null
          product_key: string | null
          product_name: string | null
          quantity: number | null
          reason_group: string | null
          reason_key: string | null
          reason_label: string | null
          returned_qty: number | null
          size: string | null
          status: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_site_settings: {
        Row: {
          about_short: string | null
          badge_authentic: string | null
          badge_cod: string | null
          badge_free_delivery: string | null
          badge_return_policy: string | null
          call_button_enabled: boolean | null
          call_button_number: string | null
          contact_address: string | null
          contact_email: string | null
          contact_phone: string | null
          currency: string | null
          default_content_type: string | null
          facebook_api_version: string | null
          facebook_capi_enabled: boolean | null
          facebook_pixel_enabled: boolean | null
          facebook_pixel_id: string | null
          facebook_url: string | null
          favicon_url: string | null
          footer_copyright: string | null
          footer_description: string | null
          footer_tagline: string | null
          free_shipping_threshold: number | null
          id: string | null
          instagram_handle: string | null
          instagram_url: string | null
          language: string | null
          logo_url: string | null
          meta_description: string | null
          meta_title: string | null
          site_description: string | null
          site_name: string | null
          tiktok_pixel_enabled: boolean | null
          tiktok_pixel_id: string | null
          tracking_addtocart: boolean | null
          tracking_complete_registration: boolean | null
          tracking_initiatecheckout: boolean | null
          tracking_lead: boolean | null
          tracking_pageview: boolean | null
          tracking_purchase: boolean | null
          tracking_viewcontent: boolean | null
          twitter_url: string | null
          whatsapp_number: string | null
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          about_short?: string | null
          badge_authentic?: string | null
          badge_cod?: string | null
          badge_free_delivery?: string | null
          badge_return_policy?: string | null
          call_button_enabled?: boolean | null
          call_button_number?: string | null
          contact_address?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          currency?: string | null
          default_content_type?: string | null
          facebook_api_version?: string | null
          facebook_capi_enabled?: boolean | null
          facebook_pixel_enabled?: boolean | null
          facebook_pixel_id?: string | null
          facebook_url?: string | null
          favicon_url?: string | null
          footer_copyright?: string | null
          footer_description?: string | null
          footer_tagline?: string | null
          free_shipping_threshold?: number | null
          id?: string | null
          instagram_handle?: string | null
          instagram_url?: string | null
          language?: string | null
          logo_url?: string | null
          meta_description?: string | null
          meta_title?: string | null
          site_description?: string | null
          site_name?: string | null
          tiktok_pixel_enabled?: boolean | null
          tiktok_pixel_id?: string | null
          tracking_addtocart?: boolean | null
          tracking_complete_registration?: boolean | null
          tracking_initiatecheckout?: boolean | null
          tracking_lead?: boolean | null
          tracking_pageview?: boolean | null
          tracking_purchase?: boolean | null
          tracking_viewcontent?: boolean | null
          twitter_url?: string | null
          whatsapp_number?: string | null
          youtube_url?: string | null
        }
        Update: {
          about_short?: string | null
          badge_authentic?: string | null
          badge_cod?: string | null
          badge_free_delivery?: string | null
          badge_return_policy?: string | null
          call_button_enabled?: boolean | null
          call_button_number?: string | null
          contact_address?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          currency?: string | null
          default_content_type?: string | null
          facebook_api_version?: string | null
          facebook_capi_enabled?: boolean | null
          facebook_pixel_enabled?: boolean | null
          facebook_pixel_id?: string | null
          facebook_url?: string | null
          favicon_url?: string | null
          footer_copyright?: string | null
          footer_description?: string | null
          footer_tagline?: string | null
          free_shipping_threshold?: number | null
          id?: string | null
          instagram_handle?: string | null
          instagram_url?: string | null
          language?: string | null
          logo_url?: string | null
          meta_description?: string | null
          meta_title?: string | null
          site_description?: string | null
          site_name?: string | null
          tiktok_pixel_enabled?: boolean | null
          tiktok_pixel_id?: string | null
          tracking_addtocart?: boolean | null
          tracking_complete_registration?: boolean | null
          tracking_initiatecheckout?: boolean | null
          tracking_lead?: boolean | null
          tracking_pageview?: boolean | null
          tracking_purchase?: boolean | null
          tracking_viewcontent?: boolean | null
          twitter_url?: string | null
          whatsapp_number?: string | null
          youtube_url?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      apply_order_stock_delta: {
        Args: { _items: Json; _sign: number }
        Returns: undefined
      }
      bi_customer_history: { Args: { _phone: string }; Returns: Json }
      bi_customers: {
        Args: {
          _limit?: number
          _min_cancelled?: number
          _min_delivered?: number
          _min_returned?: number
          _offset?: number
          _search?: string
          _sort?: string
        }
        Returns: {
          cancelled_orders: number
          customer_name: string
          customer_phone: string
          delivered_orders: number
          delivered_value: number
          first_order_at: string
          last_order_at: string
          pending_orders: number
          phone_norm: string
          refund_total: number
          returned_orders: number
          total_count: number
          total_orders: number
        }[]
      }
      bi_inventory: {
        Args: Record<PropertyKey, never>
        Returns: {
          category: string
          delivered_30d: number
          delivered_90d: number
          image: string
          is_active: boolean
          last_delivered_at: string
          open_qty: number
          product_id: string
          product_name: string
          sku: string
          stock: number
        }[]
      }
      bi_num: { Args: { _t: string }; Returns: number }
      bi_overview: { Args: { _from?: string; _to?: string }; Returns: Json }
      bi_product_performance: {
        Args: { _from?: string; _size?: string; _to?: string }
        Returns: {
          cancelled_qty: number
          category: string
          delivered_qty: number
          delivered_revenue: number
          image: string
          in_catalog: boolean
          is_active: boolean
          last_delivered_at: string
          order_count: number
          ordered_qty: number
          pending_qty: number
          product_id: string
          product_key: string
          product_name: string
          returned_after_delivery_value: number
          returned_qty: number
          sku: string
          stock: number
          top_cancel_reason: string
          top_return_reason: string
          unit_cost: number
        }[]
      }
      get_admin_display_names: {
        Args: { _ids: string[] }
        Returns: {
          display_name: string
          email: string
          user_id: string
        }[]
      }
      get_best_seller_items: {
        Args: { _days?: number }
        Returns: {
          items: Json
        }[]
      }
      get_lead_conversations: {
        Args: Record<PropertyKey, never>
        Returns: {
          conversation_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_staff_permission: {
        Args: { _key: string; _user_id: string }
        Returns: boolean
      }
      increment_coupon_usage: { Args: { _id: string }; Returns: undefined }
      is_admin_or_staff: { Args: { _perm: string }; Returns: boolean }
      normalize_customer_phone: { Args: { _p: string }; Returns: string }
      record_order_outcome: {
        Args: {
          _event_type: string
          _is_partial?: boolean
          _items?: Json
          _notes?: string
          _order_id: string
          _reason_key: string
          _refund_amount?: number
          _status: string
        }
        Returns: {
          assigned_at: string | null
          assigned_driver_email: string | null
          cancellation_note: string | null
          cancelled_at: string | null
          cancelled_by_email: string | null
          cash_collected: boolean
          cash_collected_at: string | null
          cash_collected_by_email: string | null
          created_at: string
          customer_email: string | null
          customer_name: string
          customer_phone: string
          delivered_at: string | null
          delivered_by_email: string | null
          driver_commission: number
          driver_name: string | null
          driver_note: string | null
          driver_phone: string | null
          id: string
          items: NonNullable<Json>
          notes: string | null
          order_number: string
          payment_method: string
          products_returned: boolean
          products_returned_at: string | null
          products_returned_by_email: string | null
          receipt_url: string | null
          shipping_address: string
          source: string | null
          source_details: Json | null
          status: string
          status_updated_by_email: string | null
          total: number
          updated_at: string
          verification_note: string | null
          verification_status: string
          verification_updated_at: string | null
          verification_updated_by_email: string | null
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      resolve_order_item_product_id: { Args: { _item: Json }; Returns: string }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user" | "driver" | "staff"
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
      app_role: ["admin", "moderator", "user", "driver", "staff"],
    },
  },
} as const
