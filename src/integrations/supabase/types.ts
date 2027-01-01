export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      abandoned_cart_dispatch_logs: {
        Row: {
          brand_id: string;
          cart_id: string;
          channel: string;
          created_at: string;
          discount_code: string | null;
          error_message: string | null;
          id: string;
          idempotency_key: string;
          recipient: string;
          sent_at: string;
          status: string;
          step_number: number;
        };
        Insert: {
          brand_id: string;
          cart_id: string;
          channel: string;
          created_at?: string;
          discount_code?: string | null;
          error_message?: string | null;
          id?: string;
          idempotency_key: string;
          recipient: string;
          sent_at?: string;
          status?: string;
          step_number: number;
        };
        Update: {
          brand_id?: string;
          cart_id?: string;
          channel?: string;
          created_at?: string;
          discount_code?: string | null;
          error_message?: string | null;
          id?: string;
          idempotency_key?: string;
          recipient?: string;
          sent_at?: string;
          status?: string;
          step_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "abandoned_cart_dispatch_logs_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "abandoned_cart_dispatch_logs_cart_id_fkey";
            columns: ["cart_id"];
            isOneToOne: false;
            referencedRelation: "abandoned_carts";
            referencedColumns: ["id"];
          },
        ];
      };
      abandoned_cart_sequences: {
        Row: {
          brand_id: string;
          channel: string;
          created_at: string;
          delay_hours: number;
          discount_percent: number;
          id: string;
          include_discount: boolean;
          is_active: boolean;
          message_template_ar: string;
          message_template_en: string;
          step_number: number;
          subject_ar: string;
          subject_en: string;
          updated_at: string;
        };
        Insert: {
          brand_id: string;
          channel?: string;
          created_at?: string;
          delay_hours?: number;
          discount_percent?: number;
          id?: string;
          include_discount?: boolean;
          is_active?: boolean;
          message_template_ar: string;
          message_template_en: string;
          step_number: number;
          subject_ar: string;
          subject_en: string;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          channel?: string;
          created_at?: string;
          delay_hours?: number;
          discount_percent?: number;
          id?: string;
          include_discount?: boolean;
          is_active?: boolean;
          message_template_ar?: string;
          message_template_en?: string;
          step_number?: number;
          subject_ar?: string;
          subject_en?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "abandoned_cart_sequences_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      abandoned_carts: {
        Row: {
          abandoned_at: string | null;
          brand_id: string;
          cart_items: Json;
          created_at: string;
          currency: string;
          customer_id: string | null;
          guest_email: string | null;
          guest_name: string | null;
          guest_phone: string | null;
          id: string;
          last_activity_at: string;
          last_recovery_sent_at: string | null;
          marketing_consent: boolean;
          recovered_at: string | null;
          recovered_order_id: string | null;
          recovery_attempts_count: number;
          recovery_discount_code: string | null;
          recovery_token: string;
          session_id: string;
          status: string;
          subtotal: number;
          updated_at: string;
        };
        Insert: {
          abandoned_at?: string | null;
          brand_id: string;
          cart_items?: Json;
          created_at?: string;
          currency?: string;
          customer_id?: string | null;
          guest_email?: string | null;
          guest_name?: string | null;
          guest_phone?: string | null;
          id?: string;
          last_activity_at?: string;
          last_recovery_sent_at?: string | null;
          marketing_consent?: boolean;
          recovered_at?: string | null;
          recovered_order_id?: string | null;
          recovery_attempts_count?: number;
          recovery_discount_code?: string | null;
          recovery_token?: string;
          session_id: string;
          status?: string;
          subtotal?: number;
          updated_at?: string;
        };
        Update: {
          abandoned_at?: string | null;
          brand_id?: string;
          cart_items?: Json;
          created_at?: string;
          currency?: string;
          customer_id?: string | null;
          guest_email?: string | null;
          guest_name?: string | null;
          guest_phone?: string | null;
          id?: string;
          last_activity_at?: string;
          last_recovery_sent_at?: string | null;
          marketing_consent?: boolean;
          recovered_at?: string | null;
          recovered_order_id?: string | null;
          recovery_attempts_count?: number;
          recovery_discount_code?: string | null;
          recovery_token?: string;
          session_id?: string;
          status?: string;
          subtotal?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "abandoned_carts_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "abandoned_carts_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "abandoned_carts_recovered_order_id_fkey";
            columns: ["recovered_order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      account_transactions: {
        Row: {
          amount: number;
          brand_id: string;
          created_at: string;
          id: string;
          notes: string | null;
          reference_id: string | null;
          source_account_id: string | null;
          target_account_id: string | null;
          transaction_type: string;
        };
        Insert: {
          amount: number;
          brand_id: string;
          created_at?: string;
          id?: string;
          notes?: string | null;
          reference_id?: string | null;
          source_account_id?: string | null;
          target_account_id?: string | null;
          transaction_type: string;
        };
        Update: {
          amount?: number;
          brand_id?: string;
          created_at?: string;
          id?: string;
          notes?: string | null;
          reference_id?: string | null;
          source_account_id?: string | null;
          target_account_id?: string | null;
          transaction_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "account_transactions_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "account_transactions_source_account_id_fkey";
            columns: ["source_account_id"];
            isOneToOne: false;
            referencedRelation: "cash_flow_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "account_transactions_target_account_id_fkey";
            columns: ["target_account_id"];
            isOneToOne: false;
            referencedRelation: "cash_flow_accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      activity_logs: {
        Row: {
          action: string;
          brand_id: string;
          created_at: string;
          id: string;
          message_ar: string;
          message_en: string;
          metadata: Json;
          order_id: string | null;
          product_id: string | null;
          user_id: string | null;
          variant_id: string | null;
        };
        Insert: {
          action: string;
          brand_id: string;
          created_at?: string;
          id?: string;
          message_ar: string;
          message_en: string;
          metadata?: Json;
          order_id?: string | null;
          product_id?: string | null;
          user_id?: string | null;
          variant_id?: string | null;
        };
        Update: {
          action?: string;
          brand_id?: string;
          created_at?: string;
          id?: string;
          message_ar?: string;
          message_en?: string;
          metadata?: Json;
          order_id?: string | null;
          product_id?: string | null;
          user_id?: string | null;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "activity_logs_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activity_logs_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activity_logs_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activity_logs_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      advance_payment_rules: {
        Row: {
          amount_kind: string;
          amount_value: number;
          brand_id: string;
          category_slugs: string[];
          created_at: string;
          customer_kind: string;
          destination_countries: string[];
          destination_kind: string;
          fulfillment: string[];
          id: string;
          include_delivery_fee: boolean;
          is_active: boolean;
          made_to_order: boolean | null;
          max_amount: number | null;
          max_order_total: number | null;
          min_amount: number | null;
          min_order_total: number | null;
          name_ar: string | null;
          name_en: string | null;
          product_ids: string[];
          sort_order: number;
        };
        Insert: {
          amount_kind?: string;
          amount_value: number;
          brand_id: string;
          category_slugs?: string[];
          created_at?: string;
          customer_kind?: string;
          destination_countries?: string[];
          destination_kind?: string;
          fulfillment?: string[];
          id?: string;
          include_delivery_fee?: boolean;
          is_active?: boolean;
          made_to_order?: boolean | null;
          max_amount?: number | null;
          max_order_total?: number | null;
          min_amount?: number | null;
          min_order_total?: number | null;
          name_ar?: string | null;
          name_en?: string | null;
          product_ids?: string[];
          sort_order?: number;
        };
        Update: {
          amount_kind?: string;
          amount_value?: number;
          brand_id?: string;
          category_slugs?: string[];
          created_at?: string;
          customer_kind?: string;
          destination_countries?: string[];
          destination_kind?: string;
          fulfillment?: string[];
          id?: string;
          include_delivery_fee?: boolean;
          is_active?: boolean;
          made_to_order?: boolean | null;
          max_amount?: number | null;
          max_order_total?: number | null;
          min_amount?: number | null;
          min_order_total?: number | null;
          name_ar?: string | null;
          name_en?: string | null;
          product_ids?: string[];
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "advance_payment_rules_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      api_quota_usage: {
        Row: {
          action: string;
          request_count: number;
          user_id: string;
          window_start: string;
        };
        Insert: {
          action: string;
          request_count?: number;
          user_id: string;
          window_start: string;
        };
        Update: {
          action?: string;
          request_count?: number;
          user_id?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      app_config: {
        Row: {
          created_at: string | null;
          id: string;
          updated_at: string | null;
        };
        Insert: {
          created_at?: string | null;
          id?: string;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      back_in_stock_requests: {
        Row: {
          brand_id: string;
          channel: string;
          contact: string;
          created_at: string;
          id: string;
          lang: string;
          notified_at: string | null;
          product_id: string;
          variant_id: string | null;
        };
        Insert: {
          brand_id: string;
          channel: string;
          contact: string;
          created_at?: string;
          id?: string;
          lang?: string;
          notified_at?: string | null;
          product_id: string;
          variant_id?: string | null;
        };
        Update: {
          brand_id?: string;
          channel?: string;
          contact?: string;
          created_at?: string;
          id?: string;
          lang?: string;
          notified_at?: string | null;
          product_id?: string;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "back_in_stock_requests_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_area_fees: {
        Row: {
          area_code: string;
          brand_id: string;
          fee: number;
          updated_at: string;
        };
        Insert: {
          area_code: string;
          brand_id: string;
          fee: number;
          updated_at?: string;
        };
        Update: {
          area_code?: string;
          brand_id?: string;
          fee?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "booking_area_fees_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_blocks: {
        Row: {
          brand_id: string;
          created_at: string;
          created_by: string | null;
          ends_on: string;
          id: string;
          reason: string | null;
          starts_on: string;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          created_by?: string | null;
          ends_on: string;
          id?: string;
          reason?: string | null;
          starts_on: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          created_by?: string | null;
          ends_on?: string;
          id?: string;
          reason?: string | null;
          starts_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: "booking_blocks_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_discount_rules: {
        Row: {
          brand_id: string;
          created_at: string;
          event_from: string | null;
          event_to: string | null;
          id: string;
          is_active: boolean;
          kind: string;
          max_days: number | null;
          min_days: number;
          name_ar: string | null;
          name_en: string | null;
          product_ids: string[] | null;
          requires_product_ids: string[] | null;
          stackable: boolean;
          updated_at: string;
          valid_from: string | null;
          valid_to: string | null;
          value: number;
          weekdays: number[] | null;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          event_from?: string | null;
          event_to?: string | null;
          id?: string;
          is_active?: boolean;
          kind?: string;
          max_days?: number | null;
          min_days?: number;
          name_ar?: string | null;
          name_en?: string | null;
          product_ids?: string[] | null;
          requires_product_ids?: string[] | null;
          stackable?: boolean;
          updated_at?: string;
          valid_from?: string | null;
          valid_to?: string | null;
          value: number;
          weekdays?: number[] | null;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          event_from?: string | null;
          event_to?: string | null;
          id?: string;
          is_active?: boolean;
          kind?: string;
          max_days?: number | null;
          min_days?: number;
          name_ar?: string | null;
          name_en?: string | null;
          product_ids?: string[] | null;
          requires_product_ids?: string[] | null;
          stackable?: boolean;
          updated_at?: string;
          valid_from?: string | null;
          valid_to?: string | null;
          value?: number;
          weekdays?: number[] | null;
        };
        Relationships: [
          {
            foreignKeyName: "booking_discount_rules_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_items: {
        Row: {
          booking_id: string;
          brand_id: string;
          id: string;
          line_total: number | null;
          name_ar: string | null;
          name_en: string | null;
          option_id: string | null;
          option_quantity: number | null;
          parent_item_id: string | null;
          product_id: string | null;
          quantity: number;
          unit_price: number;
          variant_id: string | null;
        };
        Insert: {
          booking_id: string;
          brand_id: string;
          id?: string;
          line_total?: number | null;
          name_ar?: string | null;
          name_en?: string | null;
          option_id?: string | null;
          option_quantity?: number | null;
          parent_item_id?: string | null;
          product_id?: string | null;
          quantity?: number;
          unit_price?: number;
          variant_id?: string | null;
        };
        Update: {
          booking_id?: string;
          brand_id?: string;
          id?: string;
          line_total?: number | null;
          name_ar?: string | null;
          name_en?: string | null;
          option_id?: string | null;
          option_quantity?: number | null;
          parent_item_id?: string | null;
          product_id?: string | null;
          quantity?: number;
          unit_price?: number;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "booking_items_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_items_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_items_option_id_fkey";
            columns: ["option_id"];
            isOneToOne: false;
            referencedRelation: "service_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_items_parent_item_id_fkey";
            columns: ["parent_item_id"];
            isOneToOne: false;
            referencedRelation: "booking_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_page_options: {
        Row: {
          brand_id: string;
          package_style: string;
          updated_at: string;
        };
        Insert: {
          brand_id: string;
          package_style?: string;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          package_style?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "booking_page_options_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_policies: {
        Row: {
          balance_due_days: number | null;
          brand_id: string;
          deposit_refundable: boolean;
          reschedule_months: number | null;
          terms_ar: string | null;
          terms_en: string | null;
          updated_at: string;
        };
        Insert: {
          balance_due_days?: number | null;
          brand_id: string;
          deposit_refundable?: boolean;
          reschedule_months?: number | null;
          terms_ar?: string | null;
          terms_en?: string | null;
          updated_at?: string;
        };
        Update: {
          balance_due_days?: number | null;
          brand_id?: string;
          deposit_refundable?: boolean;
          reschedule_months?: number | null;
          terms_ar?: string | null;
          terms_en?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "booking_policies_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_settings: {
        Row: {
          brand_id: string;
          calendar_token: string | null;
          closed_weekdays: number[];
          daily_capacity: number;
          deposit_percent: number;
          duration_step_minutes: number;
          hold_minutes: number;
          horizon_days: number;
          last_start_time: string;
          lead_days: number;
          max_duration_minutes: number;
          min_duration_minutes: number;
          open_time: string;
          slot_minutes: number;
          timezone: string;
          travel_fee_default: number | null;
          updated_at: string;
        };
        Insert: {
          brand_id: string;
          calendar_token?: string | null;
          closed_weekdays?: number[];
          daily_capacity?: number;
          deposit_percent?: number;
          duration_step_minutes?: number;
          hold_minutes?: number;
          horizon_days?: number;
          last_start_time?: string;
          lead_days?: number;
          max_duration_minutes?: number;
          min_duration_minutes?: number;
          open_time?: string;
          slot_minutes?: number;
          timezone?: string;
          travel_fee_default?: number | null;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          calendar_token?: string | null;
          closed_weekdays?: number[];
          daily_capacity?: number;
          deposit_percent?: number;
          duration_step_minutes?: number;
          hold_minutes?: number;
          horizon_days?: number;
          last_start_time?: string;
          lead_days?: number;
          max_duration_minutes?: number;
          min_duration_minutes?: number;
          open_time?: string;
          slot_minutes?: number;
          timezone?: string;
          travel_fee_default?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "booking_settings_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      bookings: {
        Row: {
          brand_id: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          confirmed_at: string | null;
          confirmed_by: string | null;
          created_at: string;
          created_by: string | null;
          customer_email: string | null;
          customer_id: string | null;
          customer_name: string | null;
          customer_phone: string | null;
          deposit_amount: number | null;
          discount_amount: number;
          discount_label_ar: string | null;
          discount_label_en: string | null;
          discount_offer_id: string | null;
          discount_rule_id: string | null;
          ends_at: string;
          event_date: string;
          hold_expires_at: string | null;
          hold_token: string | null;
          id: string;
          late_payment_slot_taken_at: string | null;
          location: Json;
          notes: string | null;
          order_id: string | null;
          reference: string;
          source: string;
          starts_at: string;
          status: string;
          total: number;
          travel_fee: number | null;
          updated_at: string;
        };
        Insert: {
          brand_id: string;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_email?: string | null;
          customer_id?: string | null;
          customer_name?: string | null;
          customer_phone?: string | null;
          deposit_amount?: number | null;
          discount_amount?: number;
          discount_label_ar?: string | null;
          discount_label_en?: string | null;
          discount_offer_id?: string | null;
          discount_rule_id?: string | null;
          ends_at: string;
          event_date: string;
          hold_expires_at?: string | null;
          hold_token?: string | null;
          id?: string;
          late_payment_slot_taken_at?: string | null;
          location?: Json;
          notes?: string | null;
          order_id?: string | null;
          reference: string;
          source: string;
          starts_at: string;
          status: string;
          total?: number;
          travel_fee?: number | null;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_email?: string | null;
          customer_id?: string | null;
          customer_name?: string | null;
          customer_phone?: string | null;
          deposit_amount?: number | null;
          discount_amount?: number;
          discount_label_ar?: string | null;
          discount_label_en?: string | null;
          discount_offer_id?: string | null;
          discount_rule_id?: string | null;
          ends_at?: string;
          event_date?: string;
          hold_expires_at?: string | null;
          hold_token?: string | null;
          id?: string;
          late_payment_slot_taken_at?: string | null;
          location?: Json;
          notes?: string | null;
          order_id?: string | null;
          reference?: string;
          source?: string;
          starts_at?: string;
          status?: string;
          total?: number;
          travel_fee?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bookings_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_discount_offer_id_fkey";
            columns: ["discount_offer_id"];
            isOneToOne: false;
            referencedRelation: "store_offers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_discount_rule_id_fkey";
            columns: ["discount_rule_id"];
            isOneToOne: false;
            referencedRelation: "booking_discount_rules";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      branches: {
        Row: {
          address_ar: string | null;
          address_en: string | null;
          brand_id: string;
          created_at: string;
          id: string;
          is_active: boolean;
          location_ar: string | null;
          location_en: string | null;
          name_ar: string | null;
          name_en: string | null;
          notes_ar: string | null;
          notes_en: string | null;
          phone: string | null;
          sort_order: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          address_ar?: string | null;
          address_en?: string | null;
          brand_id: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          location_ar?: string | null;
          location_en?: string | null;
          name_ar?: string | null;
          name_en?: string | null;
          notes_ar?: string | null;
          notes_en?: string | null;
          phone?: string | null;
          sort_order?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          address_ar?: string | null;
          address_en?: string | null;
          brand_id?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          location_ar?: string | null;
          location_en?: string | null;
          name_ar?: string | null;
          name_en?: string | null;
          notes_ar?: string | null;
          notes_en?: string | null;
          phone?: string | null;
          sort_order?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "branches_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_abandoned_cart_settings: {
        Row: {
          abandonment_threshold_minutes: number;
          brand_id: string;
          cooldown_hours_between_messages: number;
          created_at: string;
          default_discount_type: string;
          default_discount_value: number;
          discount_expiry_hours: number;
          enable_email: boolean;
          enable_push: boolean;
          enable_whatsapp: boolean;
          is_enabled: boolean;
          max_recovery_messages: number;
          updated_at: string;
        };
        Insert: {
          abandonment_threshold_minutes?: number;
          brand_id: string;
          cooldown_hours_between_messages?: number;
          created_at?: string;
          default_discount_type?: string;
          default_discount_value?: number;
          discount_expiry_hours?: number;
          enable_email?: boolean;
          enable_push?: boolean;
          enable_whatsapp?: boolean;
          is_enabled?: boolean;
          max_recovery_messages?: number;
          updated_at?: string;
        };
        Update: {
          abandonment_threshold_minutes?: number;
          brand_id?: string;
          cooldown_hours_between_messages?: number;
          created_at?: string;
          default_discount_type?: string;
          default_discount_value?: number;
          discount_expiry_hours?: number;
          enable_email?: boolean;
          enable_push?: boolean;
          enable_whatsapp?: boolean;
          is_enabled?: boolean;
          max_recovery_messages?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brand_abandoned_cart_settings_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_addon_events: {
        Row: {
          action: string;
          actor_user_id: string | null;
          addon_id: string;
          brand_id: string;
          created_at: string;
          details: Json;
          id: string;
          source: string;
        };
        Insert: {
          action: string;
          actor_user_id?: string | null;
          addon_id: string;
          brand_id: string;
          created_at?: string;
          details?: Json;
          id?: string;
          source?: string;
        };
        Update: {
          action?: string;
          actor_user_id?: string | null;
          addon_id?: string;
          brand_id?: string;
          created_at?: string;
          details?: Json;
          id?: string;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brand_addon_events_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_addons: {
        Row: {
          addon_id: string;
          brand_id: string;
          installed_at: string;
          public_settings: Json;
          seeded_keys: string[];
          settings: Json;
          source: string;
          status: string;
          updated_at: string;
          version: number;
        };
        Insert: {
          addon_id: string;
          brand_id: string;
          installed_at?: string;
          public_settings?: Json;
          seeded_keys?: string[];
          settings?: Json;
          source?: string;
          status: string;
          updated_at?: string;
          version?: number;
        };
        Update: {
          addon_id?: string;
          brand_id?: string;
          installed_at?: string;
          public_settings?: Json;
          seeded_keys?: string[];
          settings?: Json;
          source?: string;
          status?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "brand_addons_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_code_numbering: {
        Row: {
          brand_id: string;
          next_number: number;
          prefix: string;
          updated_at: string;
        };
        Insert: {
          brand_id: string;
          next_number: number;
          prefix?: string;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          next_number?: number;
          prefix?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brand_code_numbering_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_email_notifications: {
        Row: {
          brand_id: string;
          channel: string;
          created_at: string;
          error_message: string | null;
          event_type: string;
          id: string;
          order_id: string | null;
          provider: string | null;
          recipient: string | null;
          status: string;
        };
        Insert: {
          brand_id: string;
          channel: string;
          created_at?: string;
          error_message?: string | null;
          event_type: string;
          id?: string;
          order_id?: string | null;
          provider?: string | null;
          recipient?: string | null;
          status: string;
        };
        Update: {
          brand_id?: string;
          channel?: string;
          created_at?: string;
          error_message?: string | null;
          event_type?: string;
          id?: string;
          order_id?: string | null;
          provider?: string | null;
          recipient?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brand_email_notifications_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "brand_email_notifications_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_entitlement_overrides: {
        Row: {
          boolean_value: boolean | null;
          brand_id: string;
          created_at: string;
          created_by: string | null;
          expires_at: string | null;
          feature_key: string;
          id: string;
          numeric_value: number | null;
          override_type: string;
          reason: string;
          updated_at: string;
        };
        Insert: {
          boolean_value?: boolean | null;
          brand_id: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string | null;
          feature_key: string;
          id?: string;
          numeric_value?: number | null;
          override_type: string;
          reason: string;
          updated_at?: string;
        };
        Update: {
          boolean_value?: boolean | null;
          brand_id?: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string | null;
          feature_key?: string;
          id?: string;
          numeric_value?: number | null;
          override_type?: string;
          reason?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brand_entitlement_overrides_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "brand_entitlement_overrides_feature_key_fkey";
            columns: ["feature_key"];
            isOneToOne: false;
            referencedRelation: "saas_features";
            referencedColumns: ["key"];
          },
        ];
      };
      brand_instagram_connections: {
        Row: {
          brand_id: string;
          created_at: string;
          expires_at: string;
          id: string;
          instagram_user_id: string | null;
          instagram_username: string | null;
          is_active: boolean;
          last_refreshed_at: string | null;
          refresh_error: string | null;
          scope: string | null;
          token_secret_id: string | null;
          token_type: string | null;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          expires_at: string;
          id?: string;
          instagram_user_id?: string | null;
          instagram_username?: string | null;
          is_active?: boolean;
          last_refreshed_at?: string | null;
          refresh_error?: string | null;
          scope?: string | null;
          token_secret_id?: string | null;
          token_type?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          instagram_user_id?: string | null;
          instagram_username?: string | null;
          is_active?: boolean;
          last_refreshed_at?: string | null;
          refresh_error?: string | null;
          scope?: string | null;
          token_secret_id?: string | null;
          token_type?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "brand_instagram_connections_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_loyalty_programs: {
        Row: {
          brand_id: string;
          created_at: string;
          first_order_bonus_points: number;
          holding_period_days: number;
          include_discounted_items: boolean;
          include_shipping: boolean;
          include_tax: boolean;
          is_enabled: boolean;
          max_redemption_percentage: number;
          min_points_to_redeem: number;
          points_expiry_days: number;
          points_per_currency_unit: number;
          redemption_rate: number;
          referral_bonus_points: number;
          review_bonus_points: number;
          tier_multipliers_enabled: boolean;
          updated_at: string;
          welcome_bonus_points: number;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          first_order_bonus_points?: number;
          holding_period_days?: number;
          include_discounted_items?: boolean;
          include_shipping?: boolean;
          include_tax?: boolean;
          is_enabled?: boolean;
          max_redemption_percentage?: number;
          min_points_to_redeem?: number;
          points_expiry_days?: number;
          points_per_currency_unit?: number;
          redemption_rate?: number;
          referral_bonus_points?: number;
          review_bonus_points?: number;
          tier_multipliers_enabled?: boolean;
          updated_at?: string;
          welcome_bonus_points?: number;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          first_order_bonus_points?: number;
          holding_period_days?: number;
          include_discounted_items?: boolean;
          include_shipping?: boolean;
          include_tax?: boolean;
          is_enabled?: boolean;
          max_redemption_percentage?: number;
          min_points_to_redeem?: number;
          points_expiry_days?: number;
          points_per_currency_unit?: number;
          redemption_rate?: number;
          referral_bonus_points?: number;
          review_bonus_points?: number;
          tier_multipliers_enabled?: boolean;
          updated_at?: string;
          welcome_bonus_points?: number;
        };
        Relationships: [
          {
            foreignKeyName: "brand_loyalty_programs_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_loyalty_tiers: {
        Row: {
          badge_color: string;
          brand_id: string;
          created_at: string;
          discount_percent: number;
          free_shipping: boolean;
          id: string;
          min_points: number;
          min_spend: number;
          name_ar: string;
          name_en: string;
          perks_ar: string[];
          perks_en: string[];
          points_multiplier: number;
          tier_key: string;
          updated_at: string;
        };
        Insert: {
          badge_color?: string;
          brand_id: string;
          created_at?: string;
          discount_percent?: number;
          free_shipping?: boolean;
          id?: string;
          min_points?: number;
          min_spend?: number;
          name_ar: string;
          name_en: string;
          perks_ar?: string[];
          perks_en?: string[];
          points_multiplier?: number;
          tier_key: string;
          updated_at?: string;
        };
        Update: {
          badge_color?: string;
          brand_id?: string;
          created_at?: string;
          discount_percent?: number;
          free_shipping?: boolean;
          id?: string;
          min_points?: number;
          min_spend?: number;
          name_ar?: string;
          name_en?: string;
          perks_ar?: string[];
          perks_en?: string[];
          points_multiplier?: number;
          tier_key?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brand_loyalty_tiers_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_notification_recipients: {
        Row: {
          active: boolean;
          brand_id: string;
          created_at: string;
          email: string;
          id: string;
          name: string | null;
          receive_benefit_payment_approved: boolean;
          receive_benefit_payment_rejected: boolean;
          receive_order_cancelled: boolean;
          receive_order_delivered: boolean;
          receive_order_placed: boolean;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          brand_id: string;
          created_at?: string;
          email: string;
          id?: string;
          name?: string | null;
          receive_benefit_payment_approved?: boolean;
          receive_benefit_payment_rejected?: boolean;
          receive_order_cancelled?: boolean;
          receive_order_delivered?: boolean;
          receive_order_placed?: boolean;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          brand_id?: string;
          created_at?: string;
          email?: string;
          id?: string;
          name?: string | null;
          receive_benefit_payment_approved?: boolean;
          receive_benefit_payment_rejected?: boolean;
          receive_order_cancelled?: boolean;
          receive_order_delivered?: boolean;
          receive_order_placed?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brand_notification_recipients_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_return_policies: {
        Row: {
          allow_discounted_items: boolean;
          allow_partial_returns: boolean;
          allowed_compensation_methods: string[];
          auto_approve_policy: boolean;
          brand_id: string;
          created_at: string;
          customer_shipping_fee_borne_by: string;
          excluded_category_ids: string[] | null;
          excluded_product_ids: string[] | null;
          id: string;
          notify_on_status_change: boolean;
          policy_terms_ar: string | null;
          policy_terms_en: string | null;
          require_images: boolean;
          return_shipping_fee: number;
          return_window_days: number;
          updated_at: string;
        };
        Insert: {
          allow_discounted_items?: boolean;
          allow_partial_returns?: boolean;
          allowed_compensation_methods?: string[];
          auto_approve_policy?: boolean;
          brand_id: string;
          created_at?: string;
          customer_shipping_fee_borne_by?: string;
          excluded_category_ids?: string[] | null;
          excluded_product_ids?: string[] | null;
          id?: string;
          notify_on_status_change?: boolean;
          policy_terms_ar?: string | null;
          policy_terms_en?: string | null;
          require_images?: boolean;
          return_shipping_fee?: number;
          return_window_days?: number;
          updated_at?: string;
        };
        Update: {
          allow_discounted_items?: boolean;
          allow_partial_returns?: boolean;
          allowed_compensation_methods?: string[];
          auto_approve_policy?: boolean;
          brand_id?: string;
          created_at?: string;
          customer_shipping_fee_borne_by?: string;
          excluded_category_ids?: string[] | null;
          excluded_product_ids?: string[] | null;
          id?: string;
          notify_on_status_change?: boolean;
          policy_terms_ar?: string | null;
          policy_terms_en?: string | null;
          require_images?: boolean;
          return_shipping_fee?: number;
          return_window_days?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brand_return_policies_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_subscription_addons: {
        Row: {
          addon_id: string;
          brand_id: string;
          created_at: string;
          id: string;
          quantity: number;
          status: string;
          subscription_id: string;
          updated_at: string;
        };
        Insert: {
          addon_id: string;
          brand_id: string;
          created_at?: string;
          id?: string;
          quantity?: number;
          status?: string;
          subscription_id: string;
          updated_at?: string;
        };
        Update: {
          addon_id?: string;
          brand_id?: string;
          created_at?: string;
          id?: string;
          quantity?: number;
          status?: string;
          subscription_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brand_subscription_addons_addon_id_fkey";
            columns: ["addon_id"];
            isOneToOne: false;
            referencedRelation: "saas_addons";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "brand_subscription_addons_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "brand_subscription_addons_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "brand_subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_subscriptions: {
        Row: {
          billing_interval: string;
          brand_id: string;
          cancel_at_period_end: boolean;
          cancelled_at: string | null;
          created_at: string;
          current_period_end: string;
          current_period_start: string;
          grace_period_ends_at: string | null;
          id: string;
          paused_at: string | null;
          plan_id: string;
          plan_version_id: string;
          renewal_intent: string | null;
          renewal_target_plan_id: string | null;
          status: string;
          trial_ends_at: string | null;
          updated_at: string;
        };
        Insert: {
          billing_interval: string;
          brand_id: string;
          cancel_at_period_end?: boolean;
          cancelled_at?: string | null;
          created_at?: string;
          current_period_end?: string;
          current_period_start?: string;
          grace_period_ends_at?: string | null;
          id?: string;
          paused_at?: string | null;
          plan_id: string;
          plan_version_id: string;
          renewal_intent?: string | null;
          renewal_target_plan_id?: string | null;
          status: string;
          trial_ends_at?: string | null;
          updated_at?: string;
        };
        Update: {
          billing_interval?: string;
          brand_id?: string;
          cancel_at_period_end?: boolean;
          cancelled_at?: string | null;
          created_at?: string;
          current_period_end?: string;
          current_period_start?: string;
          grace_period_ends_at?: string | null;
          id?: string;
          paused_at?: string | null;
          plan_id?: string;
          plan_version_id?: string;
          renewal_intent?: string | null;
          renewal_target_plan_id?: string | null;
          status?: string;
          trial_ends_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brand_subscriptions_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "brand_subscriptions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "saas_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "brand_subscriptions_plan_version_id_fkey";
            columns: ["plan_version_id"];
            isOneToOne: false;
            referencedRelation: "saas_plan_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "brand_subscriptions_renewal_target_plan_id_fkey";
            columns: ["renewal_target_plan_id"];
            isOneToOne: false;
            referencedRelation: "saas_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_tracking_settings: {
        Row: {
          brand_id: string;
          consent_required: boolean;
          google_analytics_enabled: boolean;
          google_analytics_id: string | null;
          meta_pixel_enabled: boolean;
          meta_pixel_id: string | null;
          snap_pixel_enabled: boolean;
          snap_pixel_id: string | null;
          tiktok_pixel_enabled: boolean;
          tiktok_pixel_id: string | null;
          updated_at: string;
        };
        Insert: {
          brand_id: string;
          consent_required?: boolean;
          google_analytics_enabled?: boolean;
          google_analytics_id?: string | null;
          meta_pixel_enabled?: boolean;
          meta_pixel_id?: string | null;
          snap_pixel_enabled?: boolean;
          snap_pixel_id?: string | null;
          tiktok_pixel_enabled?: boolean;
          tiktok_pixel_id?: string | null;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          consent_required?: boolean;
          google_analytics_enabled?: boolean;
          google_analytics_id?: string | null;
          meta_pixel_enabled?: boolean;
          meta_pixel_id?: string | null;
          snap_pixel_enabled?: boolean;
          snap_pixel_id?: string | null;
          tiktok_pixel_enabled?: boolean;
          tiktok_pixel_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brand_tracking_settings_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_vertical_changes: {
        Row: {
          applied: Json;
          brand_id: string;
          changed_by: string | null;
          created_at: string;
          from_vertical: string;
          id: string;
          reason: string;
          to_vertical: string;
        };
        Insert: {
          applied?: Json;
          brand_id: string;
          changed_by?: string | null;
          created_at?: string;
          from_vertical: string;
          id?: string;
          reason: string;
          to_vertical: string;
        };
        Update: {
          applied?: Json;
          brand_id?: string;
          changed_by?: string | null;
          created_at?: string;
          from_vertical?: string;
          id?: string;
          reason?: string;
          to_vertical?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brand_vertical_changes_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      brands: {
        Row: {
          about_ar: string | null;
          about_en: string | null;
          business_type: string | null;
          created_at: string;
          created_by: string | null;
          custom_domain: string | null;
          google_site_verification: string | null;
          hero_media: Json;
          id: string;
          is_active: boolean;
          logo_url: string | null;
          meta_description: string | null;
          meta_description_en: string | null;
          meta_title: string | null;
          meta_title_en: string | null;
          name_ar: string | null;
          name_en: string;
          payment_receipt_uploaded_at: string | null;
          payment_receipt_url: string | null;
          plan_type: string;
          primary_color: string | null;
          renewal_intent: string | null;
          renewal_intent_recorded_at: string | null;
          slug: string;
          subscription_expires_at: string | null;
          subscription_status: string | null;
          subscription_tier: string | null;
          support_access_enabled: boolean;
          trial_ends_at: string | null;
          updated_at: string;
        };
        Insert: {
          about_ar?: string | null;
          about_en?: string | null;
          business_type?: string | null;
          created_at?: string;
          created_by?: string | null;
          custom_domain?: string | null;
          google_site_verification?: string | null;
          hero_media?: Json;
          id?: string;
          is_active?: boolean;
          logo_url?: string | null;
          meta_description?: string | null;
          meta_description_en?: string | null;
          meta_title?: string | null;
          meta_title_en?: string | null;
          name_ar?: string | null;
          name_en: string;
          payment_receipt_uploaded_at?: string | null;
          payment_receipt_url?: string | null;
          plan_type?: string;
          primary_color?: string | null;
          renewal_intent?: string | null;
          renewal_intent_recorded_at?: string | null;
          slug: string;
          subscription_expires_at?: string | null;
          subscription_status?: string | null;
          subscription_tier?: string | null;
          support_access_enabled?: boolean;
          trial_ends_at?: string | null;
          updated_at?: string;
        };
        Update: {
          about_ar?: string | null;
          about_en?: string | null;
          business_type?: string | null;
          created_at?: string;
          created_by?: string | null;
          custom_domain?: string | null;
          google_site_verification?: string | null;
          hero_media?: Json;
          id?: string;
          is_active?: boolean;
          logo_url?: string | null;
          meta_description?: string | null;
          meta_description_en?: string | null;
          meta_title?: string | null;
          meta_title_en?: string | null;
          name_ar?: string | null;
          name_en?: string;
          payment_receipt_uploaded_at?: string | null;
          payment_receipt_url?: string | null;
          plan_type?: string;
          primary_color?: string | null;
          renewal_intent?: string | null;
          renewal_intent_recorded_at?: string | null;
          slug?: string;
          subscription_expires_at?: string | null;
          subscription_status?: string | null;
          subscription_tier?: string | null;
          support_access_enabled?: boolean;
          trial_ends_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      business_settings: {
        Row: {
          address: string | null;
          admin_typography: Json;
          advance_allow_full_payment: boolean;
          advance_payment_enabled: boolean;
          advance_payment_percent: number;
          advance_payment_scope: string;
          announcement_audience: string;
          announcement_bg: string;
          announcement_bold: boolean;
          announcement_dismissible: boolean;
          announcement_enabled: boolean;
          announcement_fg: string;
          announcement_italic: boolean;
          announcement_scope: string;
          announcement_text_ar: string | null;
          announcement_text_en: string | null;
          back_in_stock_enabled: boolean;
          background_color: string;
          badge_accent: string | null;
          benefit_account_number: string | null;
          benefit_enabled: boolean;
          benefit_processing_fee: number;
          benefit_qr_url: string | null;
          best_sellers_title_ar: string | null;
          best_sellers_title_en: string | null;
          bom_enabled: boolean | null;
          brand_id: string;
          brand_palette: Json;
          brand_story_enabled: boolean;
          brand_story_image_url: string | null;
          btn_checkout_bg: string | null;
          btn_checkout_fg: string | null;
          btn_primary_bg: string | null;
          btn_primary_fg: string | null;
          btn_secondary_bg: string | null;
          btn_secondary_fg: string | null;
          bundle_discount_percent: number | null;
          business_hours_ar: string | null;
          business_hours_en: string | null;
          business_name: string;
          card_enabled: boolean;
          card_processing_fee: number;
          card_public_key: string | null;
          card_secret_key: string | null;
          cart_drawer_checkout_bg: string | null;
          cart_drawer_checkout_fg: string | null;
          catalog_inquiry_message_ar: string | null;
          catalog_inquiry_message_en: string | null;
          catalog_show_prices: boolean;
          category_banner_background_url: string | null;
          category_filters_enabled: boolean;
          cod_enabled: boolean;
          courier_out_for_delivery_message_ar: string | null;
          courier_out_for_delivery_message_en: string | null;
          created_at: string;
          currency: string;
          default_tax_rate: number;
          delivery_enabled: boolean;
          delivery_estimate_ar: string | null;
          delivery_estimate_en: string | null;
          delivery_estimate_enabled: boolean | null;
          delivery_estimate_tailored_ar: string | null;
          delivery_estimate_tailored_en: string | null;
          delivery_fee: number;
          delivery_schedule: Json;
          digital_delivery_enabled: boolean;
          display_currencies: string[];
          email: string | null;
          email_footer_ar: string | null;
          email_footer_en: string | null;
          email_intro_ar: string | null;
          email_intro_en: string | null;
          email_sender_name: string | null;
          fabric_care_ar: string | null;
          fabric_care_en: string | null;
          favicon_url: string | null;
          fit_profiles: Json | null;
          font_family: string;
          font_size: number;
          font_url: string | null;
          footer_bg: string | null;
          footer_fg: string | null;
          footer_layout: string;
          footer_logo_size: number | null;
          footer_note: string | null;
          footer_show_payment_methods: boolean;
          global_sale_badges_enabled: boolean;
          header_bg: string | null;
          header_fg: string | null;
          header_glass: boolean | null;
          heading_color: string | null;
          hero_aspect_mobile: string;
          hero_height_desktop: string;
          hero_layout: string;
          hero_overlay_strength: number;
          hero_show_arrows: boolean;
          hero_title_align: string;
          hero_title_ar: string | null;
          hero_title_color: string | null;
          hero_title_color_v2: string | null;
          hero_title_en: string | null;
          hero_title_size: number;
          hero_video_fit: string | null;
          home_promo_cards: Json;
          homepage_editorial_sections: Json;
          invoice_arabic_font_family: string | null;
          invoice_divider_color: string | null;
          invoice_inherit_brand_color: boolean;
          invoice_inherit_brand_font: boolean;
          invoice_secondary_color: string | null;
          invoice_show_business_details: boolean;
          invoice_show_business_name: boolean | null;
          invoice_show_customer_contact: boolean;
          invoice_show_fulfillment: boolean;
          invoice_show_notes: boolean;
          invoice_show_terms: boolean | null;
          invoice_status_paid_color: string | null;
          invoice_status_progress_color: string | null;
          invoice_status_unpaid_color: string | null;
          invoice_table_header_bg: string | null;
          invoice_table_header_fg: string | null;
          invoice_template: string;
          invoice_terms_ar: string | null;
          invoice_terms_en: string | null;
          invoice_title_ar: string | null;
          invoice_title_en: string | null;
          link_color: string | null;
          logo_align: string;
          logo_height: number;
          logo_size: number;
          logo_url: string | null;
          logo_width: number;
          logo_x: number;
          logo_y: number;
          low_stock_threshold: number;
          menu_bg: string | null;
          menu_fg: string | null;
          menu_show_account: boolean;
          menu_show_home: boolean;
          menu_show_orders: boolean;
          menu_show_pages: boolean;
          menu_title_ar: string | null;
          menu_title_en: string | null;
          motion_enabled: boolean;
          new_arrivals_title_ar: string | null;
          new_arrivals_title_en: string | null;
          new_badge_days: number;
          newsletter_enabled: boolean;
          newsletter_title_ar: string | null;
          newsletter_title_en: string | null;
          next_invoice_number: number;
          offers_alterations: boolean;
          offers_combine: string;
          opening_hours: Json;
          order_number_digits: number | null;
          order_number_prefix: string | null;
          orders_paused_until: string | null;
          pages: Json;
          pdp_gallery_aspect_ratio: string;
          pdp_image_zoom: boolean;
          pdp_layout: string;
          phone: string | null;
          pickup_enabled: boolean;
          price_color: string | null;
          primary_color: string;
          product_card_aspect_ratio: string | null;
          product_card_color_dots: boolean;
          product_card_hover_image: boolean;
          product_card_quick_add: boolean;
          product_title_color: string | null;
          quick_view_enabled: boolean;
          recently_viewed_enabled: boolean;
          review_reward_points: boolean;
          review_reward_promo_id: string | null;
          secondary_banner_parallax_breakpoint: number;
          secondary_banner_parallax_enabled: boolean;
          secondary_banner_parallax_mobile_enabled: boolean;
          shipping_returns_ar: string | null;
          shipping_returns_en: string | null;
          shipping_zones: Json;
          show_best_sellers: boolean;
          show_footer_name: boolean;
          show_header_name: boolean;
          show_hero_about: boolean;
          show_hero_title: boolean;
          show_new_arrivals: boolean;
          social_proof_enabled: boolean;
          socials: Json;
          store_country: string;
          store_modules: Json;
          store_vertical: string;
          storefront_accent_color: string | null;
          storefront_background_color: string | null;
          storefront_banner_size: string;
          storefront_design_version: number;
          storefront_font_ar: string;
          storefront_font_ar_url: string | null;
          storefront_font_en: string;
          storefront_font_en_url: string | null;
          storefront_home_layout: string | null;
          storefront_loader_text_ar: string | null;
          storefront_loader_text_en: string | null;
          storefront_mode: string;
          storefront_radius: string | null;
          storefront_text_color: string | null;
          storefront_typography: Json;
          text_color: string;
          trending_banner_background_url: string | null;
          trust_badges: Json | null;
          trust_bar_enabled: boolean;
          trust_bar_position: string;
          updated_at: string;
          user_id: string | null;
          vat_inclusive: boolean;
          vat_number: string | null;
          whatsapp_enabled: boolean;
          whatsapp_number: string | null;
        };
        Insert: {
          address?: string | null;
          admin_typography?: Json;
          advance_allow_full_payment?: boolean;
          advance_payment_enabled?: boolean;
          advance_payment_percent?: number;
          advance_payment_scope?: string;
          announcement_audience?: string;
          announcement_bg?: string;
          announcement_bold?: boolean;
          announcement_dismissible?: boolean;
          announcement_enabled?: boolean;
          announcement_fg?: string;
          announcement_italic?: boolean;
          announcement_scope?: string;
          announcement_text_ar?: string | null;
          announcement_text_en?: string | null;
          back_in_stock_enabled?: boolean;
          background_color?: string;
          badge_accent?: string | null;
          benefit_account_number?: string | null;
          benefit_enabled?: boolean;
          benefit_processing_fee?: number;
          benefit_qr_url?: string | null;
          best_sellers_title_ar?: string | null;
          best_sellers_title_en?: string | null;
          bom_enabled?: boolean | null;
          brand_id: string;
          brand_palette?: Json;
          brand_story_enabled?: boolean;
          brand_story_image_url?: string | null;
          btn_checkout_bg?: string | null;
          btn_checkout_fg?: string | null;
          btn_primary_bg?: string | null;
          btn_primary_fg?: string | null;
          btn_secondary_bg?: string | null;
          btn_secondary_fg?: string | null;
          bundle_discount_percent?: number | null;
          business_hours_ar?: string | null;
          business_hours_en?: string | null;
          business_name?: string;
          card_enabled?: boolean;
          card_processing_fee?: number;
          card_public_key?: string | null;
          card_secret_key?: string | null;
          cart_drawer_checkout_bg?: string | null;
          cart_drawer_checkout_fg?: string | null;
          catalog_inquiry_message_ar?: string | null;
          catalog_inquiry_message_en?: string | null;
          catalog_show_prices?: boolean;
          category_banner_background_url?: string | null;
          category_filters_enabled?: boolean;
          cod_enabled?: boolean;
          courier_out_for_delivery_message_ar?: string | null;
          courier_out_for_delivery_message_en?: string | null;
          created_at?: string;
          currency?: string;
          default_tax_rate?: number;
          delivery_enabled?: boolean;
          delivery_estimate_ar?: string | null;
          delivery_estimate_en?: string | null;
          delivery_estimate_enabled?: boolean | null;
          delivery_estimate_tailored_ar?: string | null;
          delivery_estimate_tailored_en?: string | null;
          delivery_fee?: number;
          delivery_schedule?: Json;
          digital_delivery_enabled?: boolean;
          display_currencies?: string[];
          email?: string | null;
          email_footer_ar?: string | null;
          email_footer_en?: string | null;
          email_intro_ar?: string | null;
          email_intro_en?: string | null;
          email_sender_name?: string | null;
          fabric_care_ar?: string | null;
          fabric_care_en?: string | null;
          favicon_url?: string | null;
          fit_profiles?: Json | null;
          font_family?: string;
          font_size?: number;
          font_url?: string | null;
          footer_bg?: string | null;
          footer_fg?: string | null;
          footer_layout?: string;
          footer_logo_size?: number | null;
          footer_note?: string | null;
          footer_show_payment_methods?: boolean;
          global_sale_badges_enabled?: boolean;
          header_bg?: string | null;
          header_fg?: string | null;
          header_glass?: boolean | null;
          heading_color?: string | null;
          hero_aspect_mobile?: string;
          hero_height_desktop?: string;
          hero_layout?: string;
          hero_overlay_strength?: number;
          hero_show_arrows?: boolean;
          hero_title_align?: string;
          hero_title_ar?: string | null;
          hero_title_color?: string | null;
          hero_title_color_v2?: string | null;
          hero_title_en?: string | null;
          hero_title_size?: number;
          hero_video_fit?: string | null;
          home_promo_cards?: Json;
          homepage_editorial_sections?: Json;
          invoice_arabic_font_family?: string | null;
          invoice_divider_color?: string | null;
          invoice_inherit_brand_color?: boolean;
          invoice_inherit_brand_font?: boolean;
          invoice_secondary_color?: string | null;
          invoice_show_business_details?: boolean;
          invoice_show_business_name?: boolean | null;
          invoice_show_customer_contact?: boolean;
          invoice_show_fulfillment?: boolean;
          invoice_show_notes?: boolean;
          invoice_show_terms?: boolean | null;
          invoice_status_paid_color?: string | null;
          invoice_status_progress_color?: string | null;
          invoice_status_unpaid_color?: string | null;
          invoice_table_header_bg?: string | null;
          invoice_table_header_fg?: string | null;
          invoice_template?: string;
          invoice_terms_ar?: string | null;
          invoice_terms_en?: string | null;
          invoice_title_ar?: string | null;
          invoice_title_en?: string | null;
          link_color?: string | null;
          logo_align?: string;
          logo_height?: number;
          logo_size?: number;
          logo_url?: string | null;
          logo_width?: number;
          logo_x?: number;
          logo_y?: number;
          low_stock_threshold?: number;
          menu_bg?: string | null;
          menu_fg?: string | null;
          menu_show_account?: boolean;
          menu_show_home?: boolean;
          menu_show_orders?: boolean;
          menu_show_pages?: boolean;
          menu_title_ar?: string | null;
          menu_title_en?: string | null;
          motion_enabled?: boolean;
          new_arrivals_title_ar?: string | null;
          new_arrivals_title_en?: string | null;
          new_badge_days?: number;
          newsletter_enabled?: boolean;
          newsletter_title_ar?: string | null;
          newsletter_title_en?: string | null;
          next_invoice_number?: number;
          offers_alterations: boolean;
          offers_combine?: string;
          opening_hours?: Json;
          order_number_digits?: number | null;
          order_number_prefix?: string | null;
          orders_paused_until?: string | null;
          pages?: Json;
          pdp_gallery_aspect_ratio?: string;
          pdp_image_zoom?: boolean;
          pdp_layout?: string;
          phone?: string | null;
          pickup_enabled?: boolean;
          price_color?: string | null;
          primary_color?: string;
          product_card_aspect_ratio?: string | null;
          product_card_color_dots?: boolean;
          product_card_hover_image?: boolean;
          product_card_quick_add?: boolean;
          product_title_color?: string | null;
          quick_view_enabled?: boolean;
          recently_viewed_enabled?: boolean;
          review_reward_points?: boolean;
          review_reward_promo_id?: string | null;
          secondary_banner_parallax_breakpoint?: number;
          secondary_banner_parallax_enabled?: boolean;
          secondary_banner_parallax_mobile_enabled?: boolean;
          shipping_returns_ar?: string | null;
          shipping_returns_en?: string | null;
          shipping_zones?: Json;
          show_best_sellers?: boolean;
          show_footer_name?: boolean;
          show_header_name?: boolean;
          show_hero_about?: boolean;
          show_hero_title?: boolean;
          show_new_arrivals?: boolean;
          social_proof_enabled?: boolean;
          socials?: Json;
          store_country?: string;
          store_modules?: Json;
          store_vertical?: string;
          storefront_accent_color?: string | null;
          storefront_background_color?: string | null;
          storefront_banner_size?: string;
          storefront_design_version?: number;
          storefront_font_ar?: string;
          storefront_font_ar_url?: string | null;
          storefront_font_en?: string;
          storefront_font_en_url?: string | null;
          storefront_home_layout?: string | null;
          storefront_loader_text_ar?: string | null;
          storefront_loader_text_en?: string | null;
          storefront_mode?: string;
          storefront_radius?: string | null;
          storefront_text_color?: string | null;
          storefront_typography?: Json;
          text_color?: string;
          trending_banner_background_url?: string | null;
          trust_badges?: Json | null;
          trust_bar_enabled?: boolean;
          trust_bar_position?: string;
          updated_at?: string;
          user_id?: string | null;
          vat_inclusive?: boolean;
          vat_number?: string | null;
          whatsapp_enabled?: boolean;
          whatsapp_number?: string | null;
        };
        Update: {
          address?: string | null;
          admin_typography?: Json;
          advance_allow_full_payment?: boolean;
          advance_payment_enabled?: boolean;
          advance_payment_percent?: number;
          advance_payment_scope?: string;
          announcement_audience?: string;
          announcement_bg?: string;
          announcement_bold?: boolean;
          announcement_dismissible?: boolean;
          announcement_enabled?: boolean;
          announcement_fg?: string;
          announcement_italic?: boolean;
          announcement_scope?: string;
          announcement_text_ar?: string | null;
          announcement_text_en?: string | null;
          back_in_stock_enabled?: boolean;
          background_color?: string;
          badge_accent?: string | null;
          benefit_account_number?: string | null;
          benefit_enabled?: boolean;
          benefit_processing_fee?: number;
          benefit_qr_url?: string | null;
          best_sellers_title_ar?: string | null;
          best_sellers_title_en?: string | null;
          bom_enabled?: boolean | null;
          brand_id?: string;
          brand_palette?: Json;
          brand_story_enabled?: boolean;
          brand_story_image_url?: string | null;
          btn_checkout_bg?: string | null;
          btn_checkout_fg?: string | null;
          btn_primary_bg?: string | null;
          btn_primary_fg?: string | null;
          btn_secondary_bg?: string | null;
          btn_secondary_fg?: string | null;
          bundle_discount_percent?: number | null;
          business_hours_ar?: string | null;
          business_hours_en?: string | null;
          business_name?: string;
          card_enabled?: boolean;
          card_processing_fee?: number;
          card_public_key?: string | null;
          card_secret_key?: string | null;
          cart_drawer_checkout_bg?: string | null;
          cart_drawer_checkout_fg?: string | null;
          catalog_inquiry_message_ar?: string | null;
          catalog_inquiry_message_en?: string | null;
          catalog_show_prices?: boolean;
          category_banner_background_url?: string | null;
          category_filters_enabled?: boolean;
          cod_enabled?: boolean;
          courier_out_for_delivery_message_ar?: string | null;
          courier_out_for_delivery_message_en?: string | null;
          created_at?: string;
          currency?: string;
          default_tax_rate?: number;
          delivery_enabled?: boolean;
          delivery_estimate_ar?: string | null;
          delivery_estimate_en?: string | null;
          delivery_estimate_enabled?: boolean | null;
          delivery_estimate_tailored_ar?: string | null;
          delivery_estimate_tailored_en?: string | null;
          delivery_fee?: number;
          delivery_schedule?: Json;
          digital_delivery_enabled?: boolean;
          display_currencies?: string[];
          email?: string | null;
          email_footer_ar?: string | null;
          email_footer_en?: string | null;
          email_intro_ar?: string | null;
          email_intro_en?: string | null;
          email_sender_name?: string | null;
          fabric_care_ar?: string | null;
          fabric_care_en?: string | null;
          favicon_url?: string | null;
          fit_profiles?: Json | null;
          font_family?: string;
          font_size?: number;
          font_url?: string | null;
          footer_bg?: string | null;
          footer_fg?: string | null;
          footer_layout?: string;
          footer_logo_size?: number | null;
          footer_note?: string | null;
          footer_show_payment_methods?: boolean;
          global_sale_badges_enabled?: boolean;
          header_bg?: string | null;
          header_fg?: string | null;
          header_glass?: boolean | null;
          heading_color?: string | null;
          hero_aspect_mobile?: string;
          hero_height_desktop?: string;
          hero_layout?: string;
          hero_overlay_strength?: number;
          hero_show_arrows?: boolean;
          hero_title_align?: string;
          hero_title_ar?: string | null;
          hero_title_color?: string | null;
          hero_title_color_v2?: string | null;
          hero_title_en?: string | null;
          hero_title_size?: number;
          hero_video_fit?: string | null;
          home_promo_cards?: Json;
          homepage_editorial_sections?: Json;
          invoice_arabic_font_family?: string | null;
          invoice_divider_color?: string | null;
          invoice_inherit_brand_color?: boolean;
          invoice_inherit_brand_font?: boolean;
          invoice_secondary_color?: string | null;
          invoice_show_business_details?: boolean;
          invoice_show_business_name?: boolean | null;
          invoice_show_customer_contact?: boolean;
          invoice_show_fulfillment?: boolean;
          invoice_show_notes?: boolean;
          invoice_show_terms?: boolean | null;
          invoice_status_paid_color?: string | null;
          invoice_status_progress_color?: string | null;
          invoice_status_unpaid_color?: string | null;
          invoice_table_header_bg?: string | null;
          invoice_table_header_fg?: string | null;
          invoice_template?: string;
          invoice_terms_ar?: string | null;
          invoice_terms_en?: string | null;
          invoice_title_ar?: string | null;
          invoice_title_en?: string | null;
          link_color?: string | null;
          logo_align?: string;
          logo_height?: number;
          logo_size?: number;
          logo_url?: string | null;
          logo_width?: number;
          logo_x?: number;
          logo_y?: number;
          low_stock_threshold?: number;
          menu_bg?: string | null;
          menu_fg?: string | null;
          menu_show_account?: boolean;
          menu_show_home?: boolean;
          menu_show_orders?: boolean;
          menu_show_pages?: boolean;
          menu_title_ar?: string | null;
          menu_title_en?: string | null;
          motion_enabled?: boolean;
          new_arrivals_title_ar?: string | null;
          new_arrivals_title_en?: string | null;
          new_badge_days?: number;
          newsletter_enabled?: boolean;
          newsletter_title_ar?: string | null;
          newsletter_title_en?: string | null;
          next_invoice_number?: number;
          offers_alterations?: boolean;
          offers_combine?: string;
          opening_hours?: Json;
          order_number_digits?: number | null;
          order_number_prefix?: string | null;
          orders_paused_until?: string | null;
          pages?: Json;
          pdp_gallery_aspect_ratio?: string;
          pdp_image_zoom?: boolean;
          pdp_layout?: string;
          phone?: string | null;
          pickup_enabled?: boolean;
          price_color?: string | null;
          primary_color?: string;
          product_card_aspect_ratio?: string | null;
          product_card_color_dots?: boolean;
          product_card_hover_image?: boolean;
          product_card_quick_add?: boolean;
          product_title_color?: string | null;
          quick_view_enabled?: boolean;
          recently_viewed_enabled?: boolean;
          review_reward_points?: boolean;
          review_reward_promo_id?: string | null;
          secondary_banner_parallax_breakpoint?: number;
          secondary_banner_parallax_enabled?: boolean;
          secondary_banner_parallax_mobile_enabled?: boolean;
          shipping_returns_ar?: string | null;
          shipping_returns_en?: string | null;
          shipping_zones?: Json;
          show_best_sellers?: boolean;
          show_footer_name?: boolean;
          show_header_name?: boolean;
          show_hero_about?: boolean;
          show_hero_title?: boolean;
          show_new_arrivals?: boolean;
          social_proof_enabled?: boolean;
          socials?: Json;
          store_country?: string;
          store_modules?: Json;
          store_vertical?: string;
          storefront_accent_color?: string | null;
          storefront_background_color?: string | null;
          storefront_banner_size?: string;
          storefront_design_version?: number;
          storefront_font_ar?: string;
          storefront_font_ar_url?: string | null;
          storefront_font_en?: string;
          storefront_font_en_url?: string | null;
          storefront_home_layout?: string | null;
          storefront_loader_text_ar?: string | null;
          storefront_loader_text_en?: string | null;
          storefront_mode?: string;
          storefront_radius?: string | null;
          storefront_text_color?: string | null;
          storefront_typography?: Json;
          text_color?: string;
          trending_banner_background_url?: string | null;
          trust_badges?: Json | null;
          trust_bar_enabled?: boolean;
          trust_bar_position?: string;
          updated_at?: string;
          user_id?: string | null;
          vat_inclusive?: boolean;
          vat_number?: string | null;
          whatsapp_enabled?: boolean;
          whatsapp_number?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "business_settings_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_settings_review_reward_promo_id_fkey";
            columns: ["review_reward_promo_id"];
            isOneToOne: false;
            referencedRelation: "promo_codes";
            referencedColumns: ["id"];
          },
        ];
      };
      cash_flow_accounts: {
        Row: {
          account_type: string;
          balance: number;
          brand_id: string;
          created_at: string;
          id: string;
          name_ar: string;
          name_en: string;
        };
        Insert: {
          account_type?: string;
          balance?: number;
          brand_id: string;
          created_at?: string;
          id?: string;
          name_ar: string;
          name_en: string;
        };
        Update: {
          account_type?: string;
          balance?: number;
          brand_id?: string;
          created_at?: string;
          id?: string;
          name_ar?: string;
          name_en?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cash_flow_accounts_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      categories: {
        Row: {
          brand_id: string | null;
          created_at: string;
          id: string;
          image_url: string | null;
          is_active: boolean;
          menu_icon_url: string | null;
          name_ar: string | null;
          name_en: string | null;
          parent_id: string | null;
          seo_description_ar: string | null;
          seo_description_en: string | null;
          seo_title_ar: string | null;
          seo_title_en: string | null;
          size_guide_id: string | null;
          slug: string | null;
          sort_order: number;
          unavailable_until: string | null;
          updated_at: string;
        };
        Insert: {
          brand_id?: string | null;
          created_at?: string;
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          menu_icon_url?: string | null;
          name_ar?: string | null;
          name_en?: string | null;
          parent_id?: string | null;
          seo_description_ar?: string | null;
          seo_description_en?: string | null;
          seo_title_ar?: string | null;
          seo_title_en?: string | null;
          size_guide_id?: string | null;
          slug?: string | null;
          sort_order?: number;
          unavailable_until?: string | null;
          updated_at?: string;
        };
        Update: {
          brand_id?: string | null;
          created_at?: string;
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          menu_icon_url?: string | null;
          name_ar?: string | null;
          name_en?: string | null;
          parent_id?: string | null;
          seo_description_ar?: string | null;
          seo_description_en?: string | null;
          seo_title_ar?: string | null;
          seo_title_en?: string | null;
          size_guide_id?: string | null;
          slug?: string | null;
          sort_order?: number;
          unavailable_until?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "categories_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "categories_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "categories_size_guide_id_fkey";
            columns: ["size_guide_id"];
            isOneToOne: false;
            referencedRelation: "size_guides";
            referencedColumns: ["id"];
          },
        ];
      };
      content_studio_drafts: {
        Row: {
          brand_id: string;
          created_at: string;
          created_by: string | null;
          format: string;
          id: string;
          name: string;
          product_id: string | null;
          settings: Json;
          template_id: string;
          updated_at: string;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          created_by?: string | null;
          format: string;
          id?: string;
          name: string;
          product_id?: string | null;
          settings?: Json;
          template_id: string;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          created_by?: string | null;
          format?: string;
          id?: string;
          name?: string;
          product_id?: string | null;
          settings?: Json;
          template_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "content_studio_drafts_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_studio_drafts_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_addresses: {
        Row: {
          block: string | null;
          brand_id: string;
          created_at: string;
          customer_id: string;
          delivery_notes: string | null;
          flat: string | null;
          floor: string | null;
          formatted_address: string | null;
          house: string | null;
          id: string;
          is_default: boolean;
          label: string | null;
          landmark: string | null;
          latitude: number | null;
          longitude: number | null;
          place_id: string | null;
          region: string | null;
          road: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          block?: string | null;
          brand_id: string;
          created_at?: string;
          customer_id: string;
          delivery_notes?: string | null;
          flat?: string | null;
          floor?: string | null;
          formatted_address?: string | null;
          house?: string | null;
          id?: string;
          is_default?: boolean;
          label?: string | null;
          landmark?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          place_id?: string | null;
          region?: string | null;
          road?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          block?: string | null;
          brand_id?: string;
          created_at?: string;
          customer_id?: string;
          delivery_notes?: string | null;
          flat?: string | null;
          floor?: string | null;
          formatted_address?: string | null;
          house?: string | null;
          id?: string;
          is_default?: boolean;
          label?: string | null;
          landmark?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          place_id?: string | null;
          region?: string | null;
          road?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_addresses_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_addresses_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_fit_passport_history: {
        Row: {
          brand_id: string;
          changed_at: string;
          changed_by: string | null;
          customer_id: string;
          id: string;
          passport_id: string;
          snapshot: Json;
          version: number;
        };
        Insert: {
          brand_id: string;
          changed_at?: string;
          changed_by?: string | null;
          customer_id: string;
          id?: string;
          passport_id: string;
          snapshot: Json;
          version: number;
        };
        Update: {
          brand_id?: string;
          changed_at?: string;
          changed_by?: string | null;
          customer_id?: string;
          id?: string;
          passport_id?: string;
          snapshot?: Json;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "customer_fit_passport_history_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_fit_passport_history_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_fit_passport_history_passport_id_fkey";
            columns: ["passport_id"];
            isOneToOne: false;
            referencedRelation: "customer_fit_passports";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_fit_passports: {
        Row: {
          brand_id: string;
          consent_to_store: boolean;
          created_at: string;
          customer_id: string;
          fit_preference: string;
          id: string;
          measurements: Json;
          preferred_length_unit: string;
          tailoring_notes: string | null;
          updated_at: string;
          verified_at: string | null;
          verified_by: string | null;
          version: number;
        };
        Insert: {
          brand_id: string;
          consent_to_store?: boolean;
          created_at?: string;
          customer_id: string;
          fit_preference?: string;
          id?: string;
          measurements?: Json;
          preferred_length_unit?: string;
          tailoring_notes?: string | null;
          updated_at?: string;
          verified_at?: string | null;
          verified_by?: string | null;
          version?: number;
        };
        Update: {
          brand_id?: string;
          consent_to_store?: boolean;
          created_at?: string;
          customer_id?: string;
          fit_preference?: string;
          id?: string;
          measurements?: Json;
          preferred_length_unit?: string;
          tailoring_notes?: string | null;
          updated_at?: string;
          verified_at?: string | null;
          verified_by?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "customer_fit_passports_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_fit_passports_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_push_delivery_log: {
        Row: {
          created_at: string;
          device_id: string;
          error_message: string | null;
          event_id: string;
          id: string;
          provider_ticket_id: string | null;
          status: string;
        };
        Insert: {
          created_at?: string;
          device_id: string;
          error_message?: string | null;
          event_id: string;
          id?: string;
          provider_ticket_id?: string | null;
          status: string;
        };
        Update: {
          created_at?: string;
          device_id?: string;
          error_message?: string | null;
          event_id?: string;
          id?: string;
          provider_ticket_id?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_push_delivery_log_device_id_fkey";
            columns: ["device_id"];
            isOneToOne: false;
            referencedRelation: "customer_push_devices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_push_delivery_log_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "customer_push_events";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_push_devices: {
        Row: {
          brand_id: string;
          created_at: string;
          customer_id: string;
          device_name: string | null;
          enabled: boolean;
          expo_push_token: string;
          id: string;
          last_seen_at: string;
          marketing_enabled: boolean;
          order_updates_enabled: boolean;
          platform: string;
          token_provider: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          customer_id: string;
          device_name?: string | null;
          enabled?: boolean;
          expo_push_token: string;
          id?: string;
          last_seen_at?: string;
          marketing_enabled?: boolean;
          order_updates_enabled?: boolean;
          platform?: string;
          token_provider?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          customer_id?: string;
          device_name?: string | null;
          enabled?: boolean;
          expo_push_token?: string;
          id?: string;
          last_seen_at?: string;
          marketing_enabled?: boolean;
          order_updates_enabled?: boolean;
          platform?: string;
          token_provider?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_push_devices_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_push_devices_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_push_events: {
        Row: {
          accepted_count: number;
          attempts: number;
          available_at: string;
          body: string;
          brand_id: string;
          created_at: string;
          created_by: string | null;
          customer_id: string | null;
          dedupe_key: string;
          event_type: string;
          failed_count: number;
          id: string;
          last_error: string | null;
          order_id: string | null;
          payload: Json;
          processed_at: string | null;
          recipient_count: number;
          status: string;
          target_url: string | null;
          title: string;
        };
        Insert: {
          accepted_count?: number;
          attempts?: number;
          available_at?: string;
          body: string;
          brand_id: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          dedupe_key: string;
          event_type: string;
          failed_count?: number;
          id?: string;
          last_error?: string | null;
          order_id?: string | null;
          payload?: Json;
          processed_at?: string | null;
          recipient_count?: number;
          status?: string;
          target_url?: string | null;
          title: string;
        };
        Update: {
          accepted_count?: number;
          attempts?: number;
          available_at?: string;
          body?: string;
          brand_id?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          dedupe_key?: string;
          event_type?: string;
          failed_count?: number;
          id?: string;
          last_error?: string | null;
          order_id?: string | null;
          payload?: Json;
          processed_at?: string | null;
          recipient_count?: number;
          status?: string;
          target_url?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_push_events_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_push_events_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_push_events_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      customers: {
        Row: {
          address: string | null;
          auth_user_id: string | null;
          block: string | null;
          brand_id: string;
          city: string | null;
          created_at: string;
          email: string | null;
          flat: string | null;
          house: string | null;
          id: string;
          marketing_consent: boolean;
          name: string;
          notes: string | null;
          opted_out_at: string | null;
          phone: string | null;
          region: string | null;
          road: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          address?: string | null;
          auth_user_id?: string | null;
          block?: string | null;
          brand_id: string;
          city?: string | null;
          created_at?: string;
          email?: string | null;
          flat?: string | null;
          house?: string | null;
          id?: string;
          marketing_consent?: boolean;
          name: string;
          notes?: string | null;
          opted_out_at?: string | null;
          phone?: string | null;
          region?: string | null;
          road?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          address?: string | null;
          auth_user_id?: string | null;
          block?: string | null;
          brand_id?: string;
          city?: string | null;
          created_at?: string;
          email?: string | null;
          flat?: string | null;
          house?: string | null;
          id?: string;
          marketing_consent?: boolean;
          name?: string;
          notes?: string | null;
          opted_out_at?: string | null;
          phone?: string | null;
          region?: string | null;
          road?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customers_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      customization_options: {
        Row: {
          brand_id: string;
          created_at: string;
          id: string;
          name: string;
          price_delta: number;
          product_ids: string[] | null;
          user_id: string;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          id?: string;
          name: string;
          price_delta?: number;
          product_ids?: string[] | null;
          user_id: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          price_delta?: number;
          product_ids?: string[] | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customization_options_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      exchange_rates: {
        Row: {
          currency: string;
          per_usd: number;
          source: string;
          updated_at: string;
        };
        Insert: {
          currency: string;
          per_usd: number;
          source?: string;
          updated_at?: string;
        };
        Update: {
          currency?: string;
          per_usd?: number;
          source?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      expense_budgets: {
        Row: {
          brand_id: string;
          category: string;
          created_at: string;
          id: string;
          monthly_amount: number;
          updated_at: string;
        };
        Insert: {
          brand_id: string;
          category: string;
          created_at?: string;
          id?: string;
          monthly_amount: number;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          category?: string;
          created_at?: string;
          id?: string;
          monthly_amount?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expense_budgets_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      expenses: {
        Row: {
          amount: number;
          brand_id: string;
          category: string;
          created_at: string;
          currency: string;
          description: string | null;
          expense_date: string;
          expense_type: string | null;
          id: string;
          is_recurring: boolean | null;
          line_items: Json | null;
          next_recurrence_date: string | null;
          notes: string | null;
          quantity: number | null;
          receipt_time: string | null;
          receipt_url: string | null;
          recurrence_period: string | null;
          recurring_generated: number;
          recurring_source_id: string | null;
          store_name: string | null;
          tax_amount: number | null;
          tax_rate: number | null;
          unit_cost: number | null;
          unit_type: string | null;
          updated_at: string;
          user_id: string;
          vendor_id: string | null;
        };
        Insert: {
          amount?: number;
          brand_id: string;
          category: string;
          created_at?: string;
          currency?: string;
          description?: string | null;
          expense_date?: string;
          expense_type?: string | null;
          id?: string;
          is_recurring?: boolean | null;
          line_items?: Json | null;
          next_recurrence_date?: string | null;
          notes?: string | null;
          quantity?: number | null;
          receipt_time?: string | null;
          receipt_url?: string | null;
          recurrence_period?: string | null;
          recurring_generated?: number;
          recurring_source_id?: string | null;
          store_name?: string | null;
          tax_amount?: number | null;
          tax_rate?: number | null;
          unit_cost?: number | null;
          unit_type?: string | null;
          updated_at?: string;
          user_id: string;
          vendor_id?: string | null;
        };
        Update: {
          amount?: number;
          brand_id?: string;
          category?: string;
          created_at?: string;
          currency?: string;
          description?: string | null;
          expense_date?: string;
          expense_type?: string | null;
          id?: string;
          is_recurring?: boolean | null;
          line_items?: Json | null;
          next_recurrence_date?: string | null;
          notes?: string | null;
          quantity?: number | null;
          receipt_time?: string | null;
          receipt_url?: string | null;
          recurrence_period?: string | null;
          recurring_generated?: number;
          recurring_source_id?: string | null;
          store_name?: string | null;
          tax_amount?: number | null;
          tax_rate?: number | null;
          unit_cost?: number | null;
          unit_type?: string | null;
          updated_at?: string;
          user_id?: string;
          vendor_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "expenses_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_recurring_source_id_fkey";
            columns: ["recurring_source_id"];
            isOneToOne: false;
            referencedRelation: "expenses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_vendor_id_fkey";
            columns: ["vendor_id"];
            isOneToOne: false;
            referencedRelation: "vendors";
            referencedColumns: ["id"];
          },
        ];
      };
      export_runs: {
        Row: {
          brand_id: string;
          created_at: string;
          created_by: string;
          entity_type: string;
          file_format: string;
          file_name: string;
          file_size_bytes: number | null;
          id: string;
          preset: string;
          record_count: number;
          session_id: string;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          created_by: string;
          entity_type: string;
          file_format: string;
          file_name: string;
          file_size_bytes?: number | null;
          id?: string;
          preset: string;
          record_count?: number;
          session_id: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          created_by?: string;
          entity_type?: string;
          file_format?: string;
          file_name?: string;
          file_size_bytes?: number | null;
          id?: string;
          preset?: string;
          record_count?: number;
          session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "export_runs_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      gift_addons: {
        Row: {
          archived_at: string | null;
          brand_id: string;
          created_at: string;
          description_ar: string | null;
          description_en: string | null;
          id: string;
          image_url: string | null;
          is_available: boolean;
          name_ar: string;
          name_en: string;
          price: number;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          archived_at?: string | null;
          brand_id: string;
          created_at?: string;
          description_ar?: string | null;
          description_en?: string | null;
          id?: string;
          image_url?: string | null;
          is_available?: boolean;
          name_ar: string;
          name_en: string;
          price: number;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          brand_id?: string;
          created_at?: string;
          description_ar?: string | null;
          description_en?: string | null;
          id?: string;
          image_url?: string | null;
          is_available?: boolean;
          name_ar?: string;
          name_en?: string;
          price?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gift_addons_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      gift_card_movements: {
        Row: {
          amount: number;
          brand_id: string;
          created_at: string;
          created_by: string | null;
          gift_card_id: string;
          id: string;
          kind: string;
          note: string | null;
          order_id: string | null;
        };
        Insert: {
          amount: number;
          brand_id: string;
          created_at?: string;
          created_by?: string | null;
          gift_card_id: string;
          id?: string;
          kind: string;
          note?: string | null;
          order_id?: string | null;
        };
        Update: {
          amount?: number;
          brand_id?: string;
          created_at?: string;
          created_by?: string | null;
          gift_card_id?: string;
          id?: string;
          kind?: string;
          note?: string | null;
          order_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "gift_card_movements_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gift_card_movements_gift_card_id_fkey";
            columns: ["gift_card_id"];
            isOneToOne: false;
            referencedRelation: "gift_cards";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gift_card_movements_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      gift_card_purchase_events: {
        Row: {
          attempts: number;
          brand_id: string;
          claimed_at: string | null;
          created_at: string;
          customer_done: boolean;
          event: string;
          id: string;
          last_error: string | null;
          next_attempt_at: string | null;
          processed_at: string | null;
          purchase_id: string;
          status: string;
          store_done: boolean;
        };
        Insert: {
          attempts?: number;
          brand_id: string;
          claimed_at?: string | null;
          created_at?: string;
          customer_done?: boolean;
          event: string;
          id?: string;
          last_error?: string | null;
          next_attempt_at?: string | null;
          processed_at?: string | null;
          purchase_id: string;
          status?: string;
          store_done?: boolean;
        };
        Update: {
          attempts?: number;
          brand_id?: string;
          claimed_at?: string | null;
          created_at?: string;
          customer_done?: boolean;
          event?: string;
          id?: string;
          last_error?: string | null;
          next_attempt_at?: string | null;
          processed_at?: string | null;
          purchase_id?: string;
          status?: string;
          store_done?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "gift_card_purchase_events_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gift_card_purchase_events_purchase_id_fkey";
            columns: ["purchase_id"];
            isOneToOne: false;
            referencedRelation: "gift_card_purchases";
            referencedColumns: ["id"];
          },
        ];
      };
      gift_card_purchases: {
        Row: {
          addons: Json;
          addons_total: number;
          amount: number;
          brand_id: string;
          buyer_email: string | null;
          buyer_name: string;
          buyer_phone: string | null;
          buyer_user_id: string | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          code_sent_at: string | null;
          code_sent_by: string | null;
          created_at: string;
          currency: string;
          delivery_channel: string;
          design: Json | null;
          gateway_reference: string | null;
          gift_card_id: string | null;
          id: string;
          lang: string;
          message: string | null;
          paid_at: string | null;
          payment_method: string;
          print_address: string | null;
          print_by_store: boolean;
          print_delivered_at: string | null;
          print_delivered_by: string | null;
          print_fee: number;
          print_phone: string | null;
          print_tax_rate: number;
          printed_at: string | null;
          printed_by: string | null;
          receipt_key: string | null;
          recipient_email: string | null;
          recipient_name: string | null;
          recipient_phone: string | null;
          recipient_sent_at: string | null;
          send_at: string | null;
          send_channel: string | null;
          settled_by: string | null;
          status: string;
          token: string;
          total_due: number | null;
        };
        Insert: {
          addons?: Json;
          addons_total?: number;
          amount: number;
          brand_id: string;
          buyer_email?: string | null;
          buyer_name: string;
          buyer_phone?: string | null;
          buyer_user_id?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          code_sent_at?: string | null;
          code_sent_by?: string | null;
          created_at?: string;
          currency: string;
          delivery_channel?: string;
          design?: Json | null;
          gateway_reference?: string | null;
          gift_card_id?: string | null;
          id?: string;
          lang?: string;
          message?: string | null;
          paid_at?: string | null;
          payment_method: string;
          print_address?: string | null;
          print_by_store?: boolean;
          print_delivered_at?: string | null;
          print_delivered_by?: string | null;
          print_fee?: number;
          print_phone?: string | null;
          print_tax_rate?: number;
          printed_at?: string | null;
          printed_by?: string | null;
          receipt_key?: string | null;
          recipient_email?: string | null;
          recipient_name?: string | null;
          recipient_phone?: string | null;
          recipient_sent_at?: string | null;
          send_at?: string | null;
          send_channel?: string | null;
          settled_by?: string | null;
          status?: string;
          token?: string;
          total_due?: number | null;
        };
        Update: {
          addons?: Json;
          addons_total?: number;
          amount?: number;
          brand_id?: string;
          buyer_email?: string | null;
          buyer_name?: string;
          buyer_phone?: string | null;
          buyer_user_id?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          code_sent_at?: string | null;
          code_sent_by?: string | null;
          created_at?: string;
          currency?: string;
          delivery_channel?: string;
          design?: Json | null;
          gateway_reference?: string | null;
          gift_card_id?: string | null;
          id?: string;
          lang?: string;
          message?: string | null;
          paid_at?: string | null;
          payment_method?: string;
          print_address?: string | null;
          print_by_store?: boolean;
          print_delivered_at?: string | null;
          print_delivered_by?: string | null;
          print_fee?: number;
          print_phone?: string | null;
          print_tax_rate?: number;
          printed_at?: string | null;
          printed_by?: string | null;
          receipt_key?: string | null;
          recipient_email?: string | null;
          recipient_name?: string | null;
          recipient_phone?: string | null;
          recipient_sent_at?: string | null;
          send_at?: string | null;
          send_channel?: string | null;
          settled_by?: string | null;
          status?: string;
          token?: string;
          total_due?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "gift_card_purchases_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gift_card_purchases_gift_card_id_fkey";
            columns: ["gift_card_id"];
            isOneToOne: false;
            referencedRelation: "gift_cards";
            referencedColumns: ["id"];
          },
        ];
      };
      gift_card_settings: {
        Row: {
          amounts: number[];
          brand_id: string;
          card_designs: Json;
          max_amount: number | null;
          min_amount: number | null;
          print_enabled: boolean;
          print_fee: number;
          sell_online: boolean;
          updated_at: string;
          updated_by: string | null;
          valid_months: number | null;
        };
        Insert: {
          amounts?: number[];
          brand_id: string;
          card_designs?: Json;
          max_amount?: number | null;
          min_amount?: number | null;
          print_enabled?: boolean;
          print_fee?: number;
          sell_online?: boolean;
          updated_at?: string;
          updated_by?: string | null;
          valid_months?: number | null;
        };
        Update: {
          amounts?: number[];
          brand_id?: string;
          card_designs?: Json;
          max_amount?: number | null;
          min_amount?: number | null;
          print_enabled?: boolean;
          print_fee?: number;
          sell_online?: boolean;
          updated_at?: string;
          updated_by?: string | null;
          valid_months?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "gift_card_settings_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      gift_cards: {
        Row: {
          balance: number;
          brand_id: string;
          code: string;
          currency: string;
          expires_on: string | null;
          id: string;
          initial_amount: number;
          issued_at: string;
          issued_by: string | null;
          note: string | null;
          opened_at: string | null;
          paid_with: string | null;
          purchaser_name: string | null;
          recipient_name: string | null;
          share_token: string;
          source_order_id: string | null;
          status: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        Insert: {
          balance: number;
          brand_id: string;
          code: string;
          currency: string;
          expires_on?: string | null;
          id?: string;
          initial_amount: number;
          issued_at?: string;
          issued_by?: string | null;
          note?: string | null;
          opened_at?: string | null;
          paid_with?: string | null;
          purchaser_name?: string | null;
          recipient_name?: string | null;
          share_token?: string;
          source_order_id?: string | null;
          status?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          balance?: number;
          brand_id?: string;
          code?: string;
          currency?: string;
          expires_on?: string | null;
          id?: string;
          initial_amount?: number;
          issued_at?: string;
          issued_by?: string | null;
          note?: string | null;
          opened_at?: string | null;
          paid_with?: string | null;
          purchaser_name?: string | null;
          recipient_name?: string | null;
          share_token?: string;
          source_order_id?: string | null;
          status?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "gift_cards_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gift_cards_source_order_id_fkey";
            columns: ["source_order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      gift_item_costs: {
        Row: {
          addon_id: string | null;
          brand_id: string;
          cost: number;
          id: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          addon_id?: string | null;
          brand_id: string;
          cost: number;
          id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          addon_id?: string | null;
          brand_id?: string;
          cost?: number;
          id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "gift_item_costs_addon_id_fkey";
            columns: ["addon_id"];
            isOneToOne: false;
            referencedRelation: "gift_addons";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gift_item_costs_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      gift_order_settings: {
        Row: {
          brand_id: string;
          card_enabled: boolean;
          card_price: number;
          enabled: boolean;
          prepaid_only: boolean;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          brand_id: string;
          card_enabled?: boolean;
          card_price?: number;
          enabled?: boolean;
          prepaid_only?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          brand_id?: string;
          card_enabled?: boolean;
          card_price?: number;
          enabled?: boolean;
          prepaid_only?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "gift_order_settings_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      giveaway_comments: {
        Row: {
          body: string;
          brand_id: string;
          comment_id: string;
          commented_at: string | null;
          giveaway_id: string;
          like_count: number;
          username: string;
        };
        Insert: {
          body?: string;
          brand_id: string;
          comment_id: string;
          commented_at?: string | null;
          giveaway_id: string;
          like_count?: number;
          username: string;
        };
        Update: {
          body?: string;
          brand_id?: string;
          comment_id?: string;
          commented_at?: string | null;
          giveaway_id?: string;
          like_count?: number;
          username?: string;
        };
        Relationships: [
          {
            foreignKeyName: "giveaway_comments_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "giveaway_comments_giveaway_id_fkey";
            columns: ["giveaway_id"];
            isOneToOne: false;
            referencedRelation: "giveaways";
            referencedColumns: ["id"];
          },
        ];
      };
      giveaway_winners: {
        Row: {
          brand_id: string;
          comment_body: string;
          comment_id: string;
          created_at: string;
          follow_checked: boolean;
          giveaway_id: string;
          id: string;
          kind: string;
          like_checked: boolean;
          note: string | null;
          position: number;
          status: string;
          username: string;
        };
        Insert: {
          brand_id: string;
          comment_body?: string;
          comment_id: string;
          created_at?: string;
          follow_checked?: boolean;
          giveaway_id: string;
          id?: string;
          kind: string;
          like_checked?: boolean;
          note?: string | null;
          position: number;
          status?: string;
          username: string;
        };
        Update: {
          brand_id?: string;
          comment_body?: string;
          comment_id?: string;
          created_at?: string;
          follow_checked?: boolean;
          giveaway_id?: string;
          id?: string;
          kind?: string;
          like_checked?: boolean;
          note?: string | null;
          position?: number;
          status?: string;
          username?: string;
        };
        Relationships: [
          {
            foreignKeyName: "giveaway_winners_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "giveaway_winners_giveaway_id_fkey";
            columns: ["giveaway_id"];
            isOneToOne: false;
            referencedRelation: "giveaways";
            referencedColumns: ["id"];
          },
        ];
      };
      giveaways: {
        Row: {
          brand_id: string;
          comments_total: number;
          created_at: string;
          created_by: string | null;
          draw_seed: string | null;
          drawn_at: string | null;
          fetch_cursor: string | null;
          fetch_done: boolean;
          id: string;
          media_caption: string | null;
          media_id: string;
          media_permalink: string | null;
          media_posted_at: string | null;
          media_thumbnail_url: string | null;
          rules: Json;
          status: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          brand_id: string;
          comments_total?: number;
          created_at?: string;
          created_by?: string | null;
          draw_seed?: string | null;
          drawn_at?: string | null;
          fetch_cursor?: string | null;
          fetch_done?: boolean;
          id?: string;
          media_caption?: string | null;
          media_id: string;
          media_permalink?: string | null;
          media_posted_at?: string | null;
          media_thumbnail_url?: string | null;
          rules?: Json;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          comments_total?: number;
          created_at?: string;
          created_by?: string | null;
          draw_seed?: string | null;
          drawn_at?: string | null;
          fetch_cursor?: string | null;
          fetch_done?: boolean;
          id?: string;
          media_caption?: string | null;
          media_id?: string;
          media_permalink?: string | null;
          media_posted_at?: string | null;
          media_thumbnail_url?: string | null;
          rules?: Json;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "giveaways_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      idempotency_claims: {
        Row: {
          brand_id: string;
          created_at: string;
          idempotency_key: string;
          order_id: string | null;
          request_hash: string;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          idempotency_key: string;
          order_id?: string | null;
          request_hash: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          idempotency_key?: string;
          order_id?: string | null;
          request_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "idempotency_claims_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "idempotency_claims_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      import_runs: {
        Row: {
          batch_index: number;
          brand_id: string;
          completed_at: string | null;
          created_at: string;
          created_by: string;
          entity_type: string;
          failed_count: number;
          id: string;
          issues: Json;
          session_id: string;
          skipped_count: number;
          source: string;
          started_at: string;
          status: string;
          success_count: number;
          total_count: number;
        };
        Insert: {
          batch_index?: number;
          brand_id: string;
          completed_at?: string | null;
          created_at?: string;
          created_by: string;
          entity_type?: string;
          failed_count?: number;
          id?: string;
          issues?: Json;
          session_id: string;
          skipped_count?: number;
          source: string;
          started_at?: string;
          status: string;
          success_count?: number;
          total_count?: number;
        };
        Update: {
          batch_index?: number;
          brand_id?: string;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string;
          entity_type?: string;
          failed_count?: number;
          id?: string;
          issues?: Json;
          session_id?: string;
          skipped_count?: number;
          source?: string;
          started_at?: string;
          status?: string;
          success_count?: number;
          total_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "import_runs_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      incubator_code_models: {
        Row: {
          brand_id: string;
          color_key: string;
          created_at: string;
          id: string;
          incubator_id: string;
          product_id: string;
          serial: number;
        };
        Insert: {
          brand_id: string;
          color_key?: string;
          created_at?: string;
          id?: string;
          incubator_id: string;
          product_id: string;
          serial: number;
        };
        Update: {
          brand_id?: string;
          color_key?: string;
          created_at?: string;
          id?: string;
          incubator_id?: string;
          product_id?: string;
          serial?: number;
        };
        Relationships: [
          {
            foreignKeyName: "incubator_code_models_incubator_id_fkey";
            columns: ["incubator_id"];
            isOneToOne: false;
            referencedRelation: "incubators";
            referencedColumns: ["id"];
          },
        ];
      };
      incubator_inventory: {
        Row: {
          brand_id: string;
          commission_type: string;
          commission_value: number;
          consignment_price: number;
          created_at: string;
          external_code: string | null;
          id: string;
          incubator_id: string;
          quantity: number;
          updated_at: string;
          variant_id: string;
        };
        Insert: {
          brand_id: string;
          commission_type?: string;
          commission_value?: number;
          consignment_price?: number;
          created_at?: string;
          external_code?: string | null;
          id?: string;
          incubator_id: string;
          quantity?: number;
          updated_at?: string;
          variant_id: string;
        };
        Update: {
          brand_id?: string;
          commission_type?: string;
          commission_value?: number;
          consignment_price?: number;
          created_at?: string;
          external_code?: string | null;
          id?: string;
          incubator_id?: string;
          quantity?: number;
          updated_at?: string;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "incubator_inventory_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incubator_inventory_incubator_id_fkey";
            columns: ["incubator_id"];
            isOneToOne: false;
            referencedRelation: "incubators";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incubator_inventory_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      incubator_movements: {
        Row: {
          brand_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          incubator_id: string;
          movement_type: string;
          notes: string | null;
          occurred_at: string;
          quantity_delta: number;
          reference_id: string | null;
          reference_type: string | null;
          variant_id: string;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          incubator_id: string;
          movement_type: string;
          notes?: string | null;
          occurred_at?: string;
          quantity_delta: number;
          reference_id?: string | null;
          reference_type?: string | null;
          variant_id: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          incubator_id?: string;
          movement_type?: string;
          notes?: string | null;
          occurred_at?: string;
          quantity_delta?: number;
          reference_id?: string | null;
          reference_type?: string | null;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "incubator_movements_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incubator_movements_incubator_id_fkey";
            columns: ["incubator_id"];
            isOneToOne: false;
            referencedRelation: "incubators";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incubator_movements_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      incubator_payment_allocations: {
        Row: {
          amount: number;
          created_at: string;
          id: string;
          payment_id: string;
          sale_id: string;
        };
        Insert: {
          amount: number;
          created_at?: string;
          id?: string;
          payment_id: string;
          sale_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          id?: string;
          payment_id?: string;
          sale_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "incubator_payment_allocations_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "incubator_payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incubator_payment_allocations_sale_id_fkey";
            columns: ["sale_id"];
            isOneToOne: false;
            referencedRelation: "incubator_sales";
            referencedColumns: ["id"];
          },
        ];
      };
      incubator_payments: {
        Row: {
          amount: number;
          brand_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          incubator_id: string;
          notes: string | null;
          payment_date: string;
          payment_method: string | null;
          reference: string | null;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        Insert: {
          amount: number;
          brand_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          incubator_id: string;
          notes?: string | null;
          payment_date?: string;
          payment_method?: string | null;
          reference?: string | null;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          amount?: number;
          brand_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          incubator_id?: string;
          notes?: string | null;
          payment_date?: string;
          payment_method?: string | null;
          reference?: string | null;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "incubator_payments_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incubator_payments_incubator_id_fkey";
            columns: ["incubator_id"];
            isOneToOne: false;
            referencedRelation: "incubators";
            referencedColumns: ["id"];
          },
        ];
      };
      incubator_sales: {
        Row: {
          brand_id: string;
          commission_amount: number;
          created_at: string;
          created_by: string | null;
          gross_amount: number;
          id: string;
          incubator_id: string;
          net_due: number;
          packaging_cost_snapshot: number;
          packaging_materials_snapshot: Json;
          packaging_policy_snapshot: string;
          paid_amount: number;
          product_cost_snapshot: number;
          quantity: number;
          reversal_reason: string | null;
          reversed_at: string | null;
          reversed_by: string | null;
          sold_at: string;
          status: string;
          unit_price: number;
          variant_id: string;
        };
        Insert: {
          brand_id: string;
          commission_amount: number;
          created_at?: string;
          created_by?: string | null;
          gross_amount: number;
          id?: string;
          incubator_id: string;
          net_due: number;
          packaging_cost_snapshot?: number;
          packaging_materials_snapshot?: Json;
          packaging_policy_snapshot?: string;
          paid_amount?: number;
          product_cost_snapshot?: number;
          quantity: number;
          reversal_reason?: string | null;
          reversed_at?: string | null;
          reversed_by?: string | null;
          sold_at?: string;
          status?: string;
          unit_price: number;
          variant_id: string;
        };
        Update: {
          brand_id?: string;
          commission_amount?: number;
          created_at?: string;
          created_by?: string | null;
          gross_amount?: number;
          id?: string;
          incubator_id?: string;
          net_due?: number;
          packaging_cost_snapshot?: number;
          packaging_materials_snapshot?: Json;
          packaging_policy_snapshot?: string;
          paid_amount?: number;
          product_cost_snapshot?: number;
          quantity?: number;
          reversal_reason?: string | null;
          reversed_at?: string | null;
          reversed_by?: string | null;
          sold_at?: string;
          status?: string;
          unit_price?: number;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "incubator_sales_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incubator_sales_incubator_id_fkey";
            columns: ["incubator_id"];
            isOneToOne: false;
            referencedRelation: "incubators";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incubator_sales_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      incubator_transfer_items: {
        Row: {
          barcode: string | null;
          brand_id: string;
          color: string | null;
          commission_type: string | null;
          commission_value: number | null;
          created_at: string;
          external_code: string | null;
          id: string;
          previous_code: string | null;
          price: number | null;
          product_name: string | null;
          product_name_ar: string | null;
          product_name_en: string | null;
          quantity: number;
          size: string | null;
          sku: string | null;
          transfer_id: string;
          variant_id: string;
        };
        Insert: {
          barcode?: string | null;
          brand_id: string;
          color?: string | null;
          commission_type?: string | null;
          commission_value?: number | null;
          created_at?: string;
          external_code?: string | null;
          id?: string;
          previous_code?: string | null;
          price?: number | null;
          product_name?: string | null;
          product_name_ar?: string | null;
          product_name_en?: string | null;
          quantity: number;
          size?: string | null;
          sku?: string | null;
          transfer_id: string;
          variant_id: string;
        };
        Update: {
          barcode?: string | null;
          brand_id?: string;
          color?: string | null;
          commission_type?: string | null;
          commission_value?: number | null;
          created_at?: string;
          external_code?: string | null;
          id?: string;
          previous_code?: string | null;
          price?: number | null;
          product_name?: string | null;
          product_name_ar?: string | null;
          product_name_en?: string | null;
          quantity?: number;
          size?: string | null;
          sku?: string | null;
          transfer_id?: string;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "incubator_transfer_items_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incubator_transfer_items_transfer_id_fkey";
            columns: ["transfer_id"];
            isOneToOne: false;
            referencedRelation: "incubator_transfers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incubator_transfer_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      incubator_transfers: {
        Row: {
          brand_id: string;
          created_at: string;
          created_by: string | null;
          from_incubator_id: string | null;
          id: string;
          kind: string;
          notes: string | null;
          number: number;
          pieces: number;
          to_incubator_id: string | null;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          created_by?: string | null;
          from_incubator_id?: string | null;
          id?: string;
          kind: string;
          notes?: string | null;
          number: number;
          pieces?: number;
          to_incubator_id?: string | null;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          created_by?: string | null;
          from_incubator_id?: string | null;
          id?: string;
          kind?: string;
          notes?: string | null;
          number?: number;
          pieces?: number;
          to_incubator_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "incubator_transfers_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incubator_transfers_from_incubator_id_fkey";
            columns: ["from_incubator_id"];
            isOneToOne: false;
            referencedRelation: "incubators";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incubator_transfers_to_incubator_id_fkey";
            columns: ["to_incubator_id"];
            isOneToOne: false;
            referencedRelation: "incubators";
            referencedColumns: ["id"];
          },
        ];
      };
      incubators: {
        Row: {
          brand_id: string;
          code_prefix: string | null;
          commission_type: string;
          commission_value: number;
          contact_name: string | null;
          created_at: string;
          created_by: string | null;
          currency: string;
          email: string | null;
          fixed_packaging_cost: number;
          id: string;
          is_active: boolean;
          name: string;
          notes: string | null;
          packaging_policy: string;
          phone: string | null;
          pickup_address_ar: string | null;
          pickup_address_en: string | null;
          pickup_enabled: boolean;
          pickup_location_url: string | null;
          pickup_notes_ar: string | null;
          pickup_notes_en: string | null;
          settlement_day: number | null;
          sheet_category: string | null;
          transfer_days: number | null;
          updated_at: string;
        };
        Insert: {
          brand_id: string;
          code_prefix?: string | null;
          commission_type?: string;
          commission_value?: number;
          contact_name?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          email?: string | null;
          fixed_packaging_cost?: number;
          id?: string;
          is_active?: boolean;
          name: string;
          notes?: string | null;
          packaging_policy?: string;
          phone?: string | null;
          pickup_address_ar?: string | null;
          pickup_address_en?: string | null;
          pickup_enabled?: boolean;
          pickup_location_url?: string | null;
          pickup_notes_ar?: string | null;
          pickup_notes_en?: string | null;
          settlement_day?: number | null;
          sheet_category?: string | null;
          transfer_days?: number | null;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          code_prefix?: string | null;
          commission_type?: string;
          commission_value?: number;
          contact_name?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          email?: string | null;
          fixed_packaging_cost?: number;
          id?: string;
          is_active?: boolean;
          name?: string;
          notes?: string | null;
          packaging_policy?: string;
          phone?: string | null;
          pickup_address_ar?: string | null;
          pickup_address_en?: string | null;
          pickup_enabled?: boolean;
          pickup_location_url?: string | null;
          pickup_notes_ar?: string | null;
          pickup_notes_en?: string | null;
          settlement_day?: number | null;
          sheet_category?: string | null;
          transfer_days?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "incubators_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      integration_credentials: {
        Row: {
          api_key: string | null;
          api_key_secret_id: string | null;
          base_url: string | null;
          brand_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          is_active: boolean;
          last_rotated_at: string | null;
          notes: string | null;
          provider: string;
          rotated_by: string | null;
          updated_at: string;
          webhook_secret: string | null;
          webhook_secret_secret_id: string | null;
        };
        Insert: {
          api_key?: string | null;
          api_key_secret_id?: string | null;
          base_url?: string | null;
          brand_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          last_rotated_at?: string | null;
          notes?: string | null;
          provider: string;
          rotated_by?: string | null;
          updated_at?: string;
          webhook_secret?: string | null;
          webhook_secret_secret_id?: string | null;
        };
        Update: {
          api_key?: string | null;
          api_key_secret_id?: string | null;
          base_url?: string | null;
          brand_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          last_rotated_at?: string | null;
          notes?: string | null;
          provider?: string;
          rotated_by?: string | null;
          updated_at?: string;
          webhook_secret?: string | null;
          webhook_secret_secret_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "integration_credentials_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_movement_logs: {
        Row: {
          branch_id: string | null;
          brand_id: string;
          created_at: string;
          handled_by: string | null;
          id: string;
          item_condition: string;
          movement_type: string;
          quantity_after: number;
          quantity_before: number;
          quantity_changed: number;
          reference_code: string;
          return_id: string | null;
          return_item_id: string | null;
          variant_id: string;
        };
        Insert: {
          branch_id?: string | null;
          brand_id: string;
          created_at?: string;
          handled_by?: string | null;
          id?: string;
          item_condition: string;
          movement_type: string;
          quantity_after: number;
          quantity_before: number;
          quantity_changed: number;
          reference_code: string;
          return_id?: string | null;
          return_item_id?: string | null;
          variant_id: string;
        };
        Update: {
          branch_id?: string | null;
          brand_id?: string;
          created_at?: string;
          handled_by?: string | null;
          id?: string;
          item_condition?: string;
          movement_type?: string;
          quantity_after?: number;
          quantity_before?: number;
          quantity_changed?: number;
          reference_code?: string;
          return_id?: string | null;
          return_item_id?: string | null;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_movement_logs_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_movement_logs_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_movement_logs_return_id_fkey";
            columns: ["return_id"];
            isOneToOne: false;
            referencedRelation: "return_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_movement_logs_return_item_id_fkey";
            columns: ["return_item_id"];
            isOneToOne: false;
            referencedRelation: "return_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_movement_logs_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_movements: {
        Row: {
          actor_id: string | null;
          balance_after: number;
          brand_id: string;
          created_at: string;
          delta: number;
          id: string;
          idempotency_key: string;
          location: string;
          note: string | null;
          reason: string;
          reference_id: string | null;
          reference_type: string | null;
          variant_id: string;
        };
        Insert: {
          actor_id?: string | null;
          balance_after: number;
          brand_id: string;
          created_at?: string;
          delta: number;
          id?: string;
          idempotency_key: string;
          location: string;
          note?: string | null;
          reason: string;
          reference_id?: string | null;
          reference_type?: string | null;
          variant_id: string;
        };
        Update: {
          actor_id?: string | null;
          balance_after?: number;
          brand_id?: string;
          created_at?: string;
          delta?: number;
          id?: string;
          idempotency_key?: string;
          location?: string;
          note?: string | null;
          reason?: string;
          reference_id?: string | null;
          reference_type?: string | null;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_movements_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_movements_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_reconciliation_runs: {
        Row: {
          brand_id: string | null;
          details: Json | null;
          drift_count: number;
          finished_at: string | null;
          id: string;
          started_at: string;
          variants_checked: number;
        };
        Insert: {
          brand_id?: string | null;
          details?: Json | null;
          drift_count?: number;
          finished_at?: string | null;
          id?: string;
          started_at?: string;
          variants_checked?: number;
        };
        Update: {
          brand_id?: string | null;
          details?: Json | null;
          drift_count?: number;
          finished_at?: string | null;
          id?: string;
          started_at?: string;
          variants_checked?: number;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_reconciliation_runs_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      journal_entries: {
        Row: {
          brand_id: string;
          created_at: string;
          entry_date: string;
          id: string;
          narration: string;
          reference_id: string | null;
          reference_type: string | null;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          entry_date?: string;
          id?: string;
          narration: string;
          reference_id?: string | null;
          reference_type?: string | null;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          entry_date?: string;
          id?: string;
          narration?: string;
          reference_id?: string | null;
          reference_type?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "journal_entries_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      journal_entry_lines: {
        Row: {
          account_id: string;
          credit: number;
          debit: number;
          entry_id: string;
          id: string;
        };
        Insert: {
          account_id: string;
          credit?: number;
          debit?: number;
          entry_id: string;
          id?: string;
        };
        Update: {
          account_id?: string;
          credit?: number;
          debit?: number;
          entry_id?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "journal_entry_lines_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "ledger_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "journal_entry_lines_entry_id_fkey";
            columns: ["entry_id"];
            isOneToOne: false;
            referencedRelation: "journal_entries";
            referencedColumns: ["id"];
          },
        ];
      };
      ledger_accounts: {
        Row: {
          brand_id: string;
          category: string;
          code: string;
          created_at: string;
          id: string;
          name_ar: string;
          name_en: string;
        };
        Insert: {
          brand_id: string;
          category: string;
          code: string;
          created_at?: string;
          id?: string;
          name_ar: string;
          name_en: string;
        };
        Update: {
          brand_id?: string;
          category?: string;
          code?: string;
          created_at?: string;
          id?: string;
          name_ar?: string;
          name_en?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ledger_accounts_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      loyalty_accounts: {
        Row: {
          active_points: number;
          brand_id: string;
          created_at: string;
          current_tier_key: string;
          customer_id: string;
          id: string;
          lifetime_points: number;
          lifetime_spent_points: number;
          pending_points: number;
          tier_achieved_at: string;
          updated_at: string;
        };
        Insert: {
          active_points?: number;
          brand_id: string;
          created_at?: string;
          current_tier_key?: string;
          customer_id: string;
          id?: string;
          lifetime_points?: number;
          lifetime_spent_points?: number;
          pending_points?: number;
          tier_achieved_at?: string;
          updated_at?: string;
        };
        Update: {
          active_points?: number;
          brand_id?: string;
          created_at?: string;
          current_tier_key?: string;
          customer_id?: string;
          id?: string;
          lifetime_points?: number;
          lifetime_spent_points?: number;
          pending_points?: number;
          tier_achieved_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "loyalty_accounts_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loyalty_accounts_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      loyalty_ledger: {
        Row: {
          account_id: string;
          balance_after: number;
          brand_id: string;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          effective_at: string;
          event_type: string;
          expires_at: string | null;
          id: string;
          idempotency_key: string;
          order_id: string | null;
          points: number;
          points_status: string;
          reference_note_ar: string | null;
          reference_note_en: string | null;
          review_id: string | null;
        };
        Insert: {
          account_id: string;
          balance_after?: number;
          brand_id: string;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          effective_at?: string;
          event_type: string;
          expires_at?: string | null;
          id?: string;
          idempotency_key: string;
          order_id?: string | null;
          points: number;
          points_status?: string;
          reference_note_ar?: string | null;
          reference_note_en?: string | null;
          review_id?: string | null;
        };
        Update: {
          account_id?: string;
          balance_after?: number;
          brand_id?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          effective_at?: string;
          event_type?: string;
          expires_at?: string | null;
          id?: string;
          idempotency_key?: string;
          order_id?: string | null;
          points?: number;
          points_status?: string;
          reference_note_ar?: string | null;
          reference_note_en?: string | null;
          review_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "loyalty_ledger_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "loyalty_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loyalty_ledger_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loyalty_ledger_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loyalty_ledger_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loyalty_ledger_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loyalty_ledger_review_id_fkey";
            columns: ["review_id"];
            isOneToOne: false;
            referencedRelation: "order_reviews";
            referencedColumns: ["id"];
          },
        ];
      };
      loyalty_referral_codes: {
        Row: {
          brand_id: string;
          code: string;
          created_at: string;
          customer_id: string;
        };
        Insert: {
          brand_id: string;
          code: string;
          created_at?: string;
          customer_id: string;
        };
        Update: {
          brand_id?: string;
          code?: string;
          created_at?: string;
          customer_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "loyalty_referral_codes_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loyalty_referral_codes_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      loyalty_referrals: {
        Row: {
          brand_id: string;
          cancelled_at: string | null;
          created_at: string;
          id: string;
          order_id: string | null;
          referred_customer_id: string;
          referrer_customer_id: string;
          rewarded_at: string | null;
          status: string;
        };
        Insert: {
          brand_id: string;
          cancelled_at?: string | null;
          created_at?: string;
          id?: string;
          order_id?: string | null;
          referred_customer_id: string;
          referrer_customer_id: string;
          rewarded_at?: string | null;
          status?: string;
        };
        Update: {
          brand_id?: string;
          cancelled_at?: string | null;
          created_at?: string;
          id?: string;
          order_id?: string | null;
          referred_customer_id?: string;
          referrer_customer_id?: string;
          rewarded_at?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "loyalty_referrals_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loyalty_referrals_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loyalty_referrals_referred_customer_id_fkey";
            columns: ["referred_customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loyalty_referrals_referrer_customer_id_fkey";
            columns: ["referrer_customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      made_to_order_movements: {
        Row: {
          actor_id: string | null;
          available_after: number | null;
          available_before: number | null;
          brand_id: string;
          created_at: string;
          id: string;
          order_id: string | null;
          product_id: string;
          reason: string;
        };
        Insert: {
          actor_id?: string | null;
          available_after?: number | null;
          available_before?: number | null;
          brand_id: string;
          created_at?: string;
          id?: string;
          order_id?: string | null;
          product_id: string;
          reason: string;
        };
        Update: {
          actor_id?: string | null;
          available_after?: number | null;
          available_before?: number | null;
          brand_id?: string;
          created_at?: string;
          id?: string;
          order_id?: string | null;
          product_id?: string;
          reason?: string;
        };
        Relationships: [
          {
            foreignKeyName: "made_to_order_movements_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "made_to_order_movements_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "made_to_order_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      merchant_grant_applications: {
        Row: {
          admin_notes: string | null;
          biggest_challenge: string | null;
          business_name: string;
          created_at: string;
          current_sales_channel: string;
          id: string;
          instagram_handle: string;
          offered_grant: string;
          product_category: string;
          readiness_status: string;
          status: string;
          updated_at: string;
          whatsapp_number: string;
        };
        Insert: {
          admin_notes?: string | null;
          biggest_challenge?: string | null;
          business_name: string;
          created_at?: string;
          current_sales_channel: string;
          id?: string;
          instagram_handle: string;
          offered_grant?: string;
          product_category: string;
          readiness_status: string;
          status?: string;
          updated_at?: string;
          whatsapp_number: string;
        };
        Update: {
          admin_notes?: string | null;
          biggest_challenge?: string | null;
          business_name?: string;
          created_at?: string;
          current_sales_channel?: string;
          id?: string;
          instagram_handle?: string;
          offered_grant?: string;
          product_category?: string;
          readiness_status?: string;
          status?: string;
          updated_at?: string;
          whatsapp_number?: string;
        };
        Relationships: [];
      };
      message_templates: {
        Row: {
          body: string;
          brand_id: string;
          channel: string;
          created_at: string;
          id: string;
          is_default: boolean;
          name: string;
          subject: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          body: string;
          brand_id: string;
          channel?: string;
          created_at?: string;
          id?: string;
          is_default?: boolean;
          name: string;
          subject?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          body?: string;
          brand_id?: string;
          channel?: string;
          created_at?: string;
          id?: string;
          is_default?: boolean;
          name?: string;
          subject?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_templates_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      mobile_app_releases: {
        Row: {
          app_key: string;
          artifact_url: string;
          build_number: number;
          created_at: string;
          id: string;
          install_method: string;
          is_active: boolean;
          object_key: string;
          platform: string;
          release_notes: string | null;
          sha256: string;
          size_bytes: number;
          version_name: string;
        };
        Insert: {
          app_key: string;
          artifact_url: string;
          build_number: number;
          created_at?: string;
          id?: string;
          install_method: string;
          is_active?: boolean;
          object_key: string;
          platform: string;
          release_notes?: string | null;
          sha256: string;
          size_bytes: number;
          version_name: string;
        };
        Update: {
          app_key?: string;
          artifact_url?: string;
          build_number?: number;
          created_at?: string;
          id?: string;
          install_method?: string;
          is_active?: boolean;
          object_key?: string;
          platform?: string;
          release_notes?: string | null;
          sha256?: string;
          size_bytes?: number;
          version_name?: string;
        };
        Relationships: [];
      };
      newsletter_subscribers: {
        Row: {
          brand_id: string;
          channel: string;
          contact: string;
          created_at: string;
          id: string;
          lang: string;
          source: string;
        };
        Insert: {
          brand_id: string;
          channel: string;
          contact: string;
          created_at?: string;
          id?: string;
          lang?: string;
          source?: string;
        };
        Update: {
          brand_id?: string;
          channel?: string;
          contact?: string;
          created_at?: string;
          id?: string;
          lang?: string;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "newsletter_subscribers_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      order_alterations: {
        Row: {
          back_at: string | null;
          brand_id: string;
          cancelled_at: string | null;
          changes: Json;
          charge_item_id: string | null;
          created_at: string;
          created_by: string | null;
          customer_charge: number;
          due_at: string | null;
          handed_over_at: string | null;
          id: string;
          kind: string;
          made_by: string;
          note: string | null;
          order_id: string;
          purchase_order_item_id: string | null;
          request_id: string | null;
          source_item_id: string;
          source_order_id: string;
          status: string;
        };
        Insert: {
          back_at?: string | null;
          brand_id: string;
          cancelled_at?: string | null;
          changes?: Json;
          charge_item_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_charge?: number;
          due_at?: string | null;
          handed_over_at?: string | null;
          id?: string;
          kind: string;
          made_by: string;
          note?: string | null;
          order_id: string;
          purchase_order_item_id?: string | null;
          request_id?: string | null;
          source_item_id: string;
          source_order_id: string;
          status?: string;
        };
        Update: {
          back_at?: string | null;
          brand_id?: string;
          cancelled_at?: string | null;
          changes?: Json;
          charge_item_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_charge?: number;
          due_at?: string | null;
          handed_over_at?: string | null;
          id?: string;
          kind?: string;
          made_by?: string;
          note?: string | null;
          order_id?: string;
          purchase_order_item_id?: string | null;
          request_id?: string | null;
          source_item_id?: string;
          source_order_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_alterations_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_alterations_charge_item_id_fkey";
            columns: ["charge_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_alterations_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_alterations_purchase_order_item_id_fkey";
            columns: ["purchase_order_item_id"];
            isOneToOne: false;
            referencedRelation: "purchase_order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_alterations_source_item_id_fkey";
            columns: ["source_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_alterations_source_order_id_fkey";
            columns: ["source_order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      order_delivery_attempts: {
        Row: {
          brand_id: string;
          courier_id: string | null;
          created_at: string;
          id: string;
          note: string | null;
          order_id: string;
          reason: string;
          recorded_by: string | null;
        };
        Insert: {
          brand_id: string;
          courier_id?: string | null;
          created_at?: string;
          id?: string;
          note?: string | null;
          order_id: string;
          reason: string;
          recorded_by?: string | null;
        };
        Update: {
          brand_id?: string;
          courier_id?: string | null;
          created_at?: string;
          id?: string;
          note?: string | null;
          order_id?: string;
          reason?: string;
          recorded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "order_delivery_attempts_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_delivery_attempts_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      order_email_events: {
        Row: {
          attempts: number;
          brand_id: string;
          created_at: string;
          event_type: string;
          id: string;
          language: string;
          last_error: string | null;
          order_id: string;
          processed_at: string | null;
          status: string;
        };
        Insert: {
          attempts?: number;
          brand_id: string;
          created_at?: string;
          event_type: string;
          id?: string;
          language?: string;
          last_error?: string | null;
          order_id: string;
          processed_at?: string | null;
          status?: string;
        };
        Update: {
          attempts?: number;
          brand_id?: string;
          created_at?: string;
          event_type?: string;
          id?: string;
          language?: string;
          last_error?: string | null;
          order_id?: string;
          processed_at?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_email_events_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_email_events_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      order_incubator_allocations: {
        Row: {
          brand_id: string;
          created_at: string;
          incubator_id: string;
          order_id: string;
          quantity: number;
          updated_at: string;
          variant_id: string;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          incubator_id: string;
          order_id: string;
          quantity: number;
          updated_at?: string;
          variant_id: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          incubator_id?: string;
          order_id?: string;
          quantity?: number;
          updated_at?: string;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_incubator_allocations_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_incubator_allocations_incubator_id_fkey";
            columns: ["incubator_id"];
            isOneToOne: false;
            referencedRelation: "incubators";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_incubator_allocations_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_incubator_allocations_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      order_inventory_allocations: {
        Row: {
          brand_id: string;
          created_at: string;
          location: string;
          order_id: string;
          quantity: number;
          variant_id: string;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          location: string;
          order_id: string;
          quantity: number;
          variant_id: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          location?: string;
          order_id?: string;
          quantity?: number;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_inventory_allocations_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_inventory_allocations_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_inventory_allocations_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      order_items: {
        Row: {
          brand_id: string;
          created_at: string;
          custom_field_values: Json;
          customization_total: number;
          customizations: Json;
          description: string;
          gift_line: string | null;
          id: string;
          line_total: number;
          location: string;
          name_ar: string | null;
          name_en: string | null;
          order_id: string;
          original_price: number | null;
          packaging_cost_snapshot: number | null;
          product_id: string | null;
          quantity: number;
          revision: number;
          selected_variant: Json | null;
          unit_cost: number | null;
          unit_price: number;
          user_id: string | null;
          variant_id: string | null;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          custom_field_values?: Json;
          customization_total?: number;
          customizations?: Json;
          description: string;
          gift_line?: string | null;
          id?: string;
          line_total?: number;
          location?: string;
          name_ar?: string | null;
          name_en?: string | null;
          order_id: string;
          original_price?: number | null;
          packaging_cost_snapshot?: number | null;
          product_id?: string | null;
          quantity?: number;
          revision?: number;
          selected_variant?: Json | null;
          unit_cost?: number | null;
          unit_price?: number;
          user_id?: string | null;
          variant_id?: string | null;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          custom_field_values?: Json;
          customization_total?: number;
          customizations?: Json;
          description?: string;
          gift_line?: string | null;
          id?: string;
          line_total?: number;
          location?: string;
          name_ar?: string | null;
          name_en?: string | null;
          order_id?: string;
          original_price?: number | null;
          packaging_cost_snapshot?: number | null;
          product_id?: string | null;
          quantity?: number;
          revision?: number;
          selected_variant?: Json | null;
          unit_cost?: number | null;
          unit_price?: number;
          user_id?: string | null;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      order_line_revisions: {
        Row: {
          brand_id: string;
          changed_at: string;
          changed_by: string | null;
          changes: Json;
          id: string;
          note: string | null;
          order_id: string;
          order_item_id: string;
          request_id: string | null;
          revision: number;
          told_by: string | null;
          told_supplier_at: string | null;
        };
        Insert: {
          brand_id: string;
          changed_at?: string;
          changed_by?: string | null;
          changes: Json;
          id?: string;
          note?: string | null;
          order_id: string;
          order_item_id: string;
          request_id?: string | null;
          revision: number;
          told_by?: string | null;
          told_supplier_at?: string | null;
        };
        Update: {
          brand_id?: string;
          changed_at?: string;
          changed_by?: string | null;
          changes?: Json;
          id?: string;
          note?: string | null;
          order_id?: string;
          order_item_id?: string;
          request_id?: string | null;
          revision?: number;
          told_by?: string | null;
          told_supplier_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "order_line_revisions_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_line_revisions_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_line_revisions_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
        ];
      };
      order_made_to_order_allocations: {
        Row: {
          brand_id: string;
          created_at: string;
          order_id: string;
          product_id: string;
          quantity: number;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          order_id: string;
          product_id: string;
          quantity: number;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          order_id?: string;
          product_id?: string;
          quantity?: number;
        };
        Relationships: [
          {
            foreignKeyName: "order_made_to_order_allocations_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_made_to_order_allocations_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_made_to_order_allocations_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      order_parcel_lines: {
        Row: {
          order_item_id: string;
          parcel_id: string;
          quantity: number;
        };
        Insert: {
          order_item_id: string;
          parcel_id: string;
          quantity: number;
        };
        Update: {
          order_item_id?: string;
          parcel_id?: string;
          quantity?: number;
        };
        Relationships: [
          {
            foreignKeyName: "order_parcel_lines_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_parcel_lines_parcel_id_fkey";
            columns: ["parcel_id"];
            isOneToOne: false;
            referencedRelation: "order_parcels";
            referencedColumns: ["id"];
          },
        ];
      };
      order_parcel_removed_requests: {
        Row: { order_id: string; request_id: string };
        Insert: { order_id: string; request_id: string };
        Update: { order_id?: string; request_id?: string };
        Relationships: [
          {
            foreignKeyName: "order_parcel_removed_requests_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      order_parcels: {
        Row: {
          brand_id: string;
          carrier: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          number: number;
          order_id: string;
          request_id: string | null;
          tracking_number: string | null;
          tracking_url: string | null;
        };
        Insert: {
          brand_id: string;
          carrier?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          number: number;
          order_id: string;
          request_id?: string | null;
          tracking_number?: string | null;
          tracking_url?: string | null;
        };
        Update: {
          brand_id?: string;
          carrier?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          number?: number;
          order_id?: string;
          request_id?: string | null;
          tracking_number?: string | null;
          tracking_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "order_parcels_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_parcels_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      order_refunds: {
        Row: {
          amount: number;
          brand_id: string;
          created_at: string;
          created_by: string | null;
          currency: string | null;
          failure: string | null;
          id: string;
          method: string;
          note: string | null;
          order_id: string;
          provider_refund_id: string | null;
          provider_status: string | null;
          reference: string | null;
          request_id: string | null;
          settled_at: string | null;
          status: string;
        };
        Insert: {
          amount: number;
          brand_id: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string | null;
          failure?: string | null;
          id?: string;
          method: string;
          note?: string | null;
          order_id: string;
          provider_refund_id?: string | null;
          provider_status?: string | null;
          reference?: string | null;
          request_id?: string | null;
          settled_at?: string | null;
          status?: string;
        };
        Update: {
          amount?: number;
          brand_id?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string | null;
          failure?: string | null;
          id?: string;
          method?: string;
          note?: string | null;
          order_id?: string;
          provider_refund_id?: string | null;
          provider_status?: string | null;
          reference?: string | null;
          request_id?: string | null;
          settled_at?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_refunds_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_refunds_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      order_review_requests: {
        Row: {
          brand_id: string;
          completed_at: string | null;
          created_at: string;
          dismissed_at: string | null;
          eligible_at: string;
          id: string;
          order_id: string;
          public_token: string;
          sent_at: string | null;
          sent_by: string | null;
          status: string;
          updated_at: string;
          whatsapp_opened_at: string | null;
        };
        Insert: {
          brand_id: string;
          completed_at?: string | null;
          created_at?: string;
          dismissed_at?: string | null;
          eligible_at: string;
          id?: string;
          order_id: string;
          public_token?: string;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: string;
          updated_at?: string;
          whatsapp_opened_at?: string | null;
        };
        Update: {
          brand_id?: string;
          completed_at?: string | null;
          created_at?: string;
          dismissed_at?: string | null;
          eligible_at?: string;
          id?: string;
          order_id?: string;
          public_token?: string;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: string;
          updated_at?: string;
          whatsapp_opened_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "order_review_requests_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_review_requests_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: true;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_review_requests_sent_by_fkey";
            columns: ["sent_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      order_reviews: {
        Row: {
          brand_id: string;
          comment: string | null;
          created_at: string;
          hidden_at: string | null;
          hidden_by: string | null;
          highlights: string[];
          id: string;
          order_id: string;
          rating: number;
          request_id: string;
          reward_code: string | null;
          reward_points: number | null;
          show_on_store: boolean;
        };
        Insert: {
          brand_id: string;
          comment?: string | null;
          created_at?: string;
          hidden_at?: string | null;
          hidden_by?: string | null;
          highlights?: string[];
          id?: string;
          order_id: string;
          rating: number;
          request_id: string;
          reward_code?: string | null;
          reward_points?: number | null;
          show_on_store?: boolean;
        };
        Update: {
          brand_id?: string;
          comment?: string | null;
          created_at?: string;
          hidden_at?: string | null;
          hidden_by?: string | null;
          highlights?: string[];
          id?: string;
          order_id?: string;
          rating?: number;
          request_id?: string;
          reward_code?: string | null;
          reward_points?: number | null;
          show_on_store?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "order_reviews_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_reviews_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: true;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_reviews_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: true;
            referencedRelation: "order_review_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: {
          advance_paid: number;
          advance_percent: number | null;
          advance_returning: boolean | null;
          advance_rules: Json | null;
          advance_scope: string | null;
          applied_offers: Json;
          assigned_at: string | null;
          assigned_by: string | null;
          assigned_to: string | null;
          benefit_receipt_delete_after: string | null;
          benefit_receipt_deleted_at: string | null;
          benefit_receipt_key: string | null;
          benefit_receipt_rejected_at: string | null;
          benefit_receipt_rejected_by: string | null;
          benefit_receipt_rejection_reason: string | null;
          benefit_receipt_uploaded_at: string | null;
          benefit_receipt_url: string | null;
          benefit_verified_at: string | null;
          benefit_verified_by: string | null;
          branch_id: string | null;
          brand_id: string;
          channel: string;
          cod_collected_amount: number | null;
          cod_collected_at: string | null;
          cod_collected_by: string | null;
          completed_at: string | null;
          confirmation_email_error: string | null;
          confirmation_email_sent_at: string | null;
          confirmation_email_status: string | null;
          confirmation_email_token: string;
          courier_notified_at: string | null;
          created_at: string;
          currency: string;
          customer_email_snapshot: string | null;
          customer_id: string | null;
          customer_name_snapshot: string | null;
          customer_phone_snapshot: string | null;
          delivered_at: string | null;
          delivery_address_snapshot: Json | null;
          delivery_notes: string | null;
          delivery_status_updated_at: string | null;
          delivery_status_updated_by: string | null;
          destination_country: string | null;
          digital_delivery_channel: string | null;
          digital_delivery_contact: string | null;
          discount: number;
          fulfillment_method: string;
          fulfillment_status: string;
          gift: Json | null;
          gift_card_paid: number;
          id: string;
          idempotency_key: string | null;
          inventory_revision: number;
          inventory_state: string;
          invoice_number: number;
          language: string | null;
          loyalty_discount: number;
          loyalty_points_redeemed: number;
          notes: string | null;
          offer_discount: number;
          order_date: string;
          payment_account: string | null;
          payment_gateway_reference: string | null;
          payment_method: string | null;
          payment_reference: string | null;
          payment_status: string;
          pickup_incubator_id: string | null;
          promo_code: string | null;
          promo_code_id: string | null;
          public_invoice_token: string;
          reconciliation_status: string | null;
          refunded_amount: number;
          related_order_id: string | null;
          relation: string | null;
          request_hash: string | null;
          requested_date: string | null;
          requested_slot: string | null;
          shipping: number;
          shipping_address_id: string | null;
          stage_changed_at: string | null;
          status: string;
          subtotal: number;
          tap_terminal_failure_reference: string | null;
          tax_amount: number;
          tax_rate: number;
          tier_discount: number;
          total: number;
          updated_at: string;
          user_id: string | null;
          whatsapp_transactional_opt_in_at: string | null;
        };
        Insert: {
          advance_paid?: number;
          advance_percent?: number | null;
          advance_returning?: boolean | null;
          advance_rules?: Json | null;
          advance_scope?: string | null;
          applied_offers?: Json;
          assigned_at?: string | null;
          assigned_by?: string | null;
          assigned_to?: string | null;
          benefit_receipt_delete_after?: string | null;
          benefit_receipt_deleted_at?: string | null;
          benefit_receipt_key?: string | null;
          benefit_receipt_rejected_at?: string | null;
          benefit_receipt_rejected_by?: string | null;
          benefit_receipt_rejection_reason?: string | null;
          benefit_receipt_uploaded_at?: string | null;
          benefit_receipt_url?: string | null;
          benefit_verified_at?: string | null;
          benefit_verified_by?: string | null;
          branch_id?: string | null;
          brand_id: string;
          channel?: string;
          cod_collected_amount?: number | null;
          cod_collected_at?: string | null;
          cod_collected_by?: string | null;
          completed_at?: string | null;
          confirmation_email_error?: string | null;
          confirmation_email_sent_at?: string | null;
          confirmation_email_status?: string | null;
          confirmation_email_token?: string;
          courier_notified_at?: string | null;
          created_at?: string;
          currency?: string;
          customer_email_snapshot?: string | null;
          customer_id?: string | null;
          customer_name_snapshot?: string | null;
          customer_phone_snapshot?: string | null;
          delivered_at?: string | null;
          delivery_address_snapshot?: Json | null;
          delivery_notes?: string | null;
          delivery_status_updated_at?: string | null;
          delivery_status_updated_by?: string | null;
          destination_country?: string | null;
          digital_delivery_channel?: string | null;
          digital_delivery_contact?: string | null;
          discount?: number;
          fulfillment_method?: string;
          fulfillment_status?: string;
          gift?: Json | null;
          gift_card_paid?: number;
          id?: string;
          idempotency_key?: string | null;
          inventory_revision?: number;
          inventory_state?: string;
          invoice_number: number;
          language?: string | null;
          loyalty_discount?: number;
          loyalty_points_redeemed?: number;
          notes?: string | null;
          offer_discount?: number;
          order_date?: string;
          payment_account?: string | null;
          payment_gateway_reference?: string | null;
          payment_method?: string | null;
          payment_reference?: string | null;
          payment_status?: string;
          pickup_incubator_id?: string | null;
          promo_code?: string | null;
          promo_code_id?: string | null;
          public_invoice_token?: string;
          reconciliation_status?: string | null;
          refunded_amount?: number;
          related_order_id?: string | null;
          relation?: string | null;
          request_hash?: string | null;
          requested_date?: string | null;
          requested_slot?: string | null;
          shipping?: number;
          shipping_address_id?: string | null;
          stage_changed_at?: string | null;
          status?: string;
          subtotal?: number;
          tap_terminal_failure_reference?: string | null;
          tax_amount?: number;
          tax_rate?: number;
          tier_discount?: number;
          total?: number;
          updated_at?: string;
          user_id?: string | null;
          whatsapp_transactional_opt_in_at?: string | null;
        };
        Update: {
          advance_paid?: number;
          advance_percent?: number | null;
          advance_returning?: boolean | null;
          advance_rules?: Json | null;
          advance_scope?: string | null;
          applied_offers?: Json;
          assigned_at?: string | null;
          assigned_by?: string | null;
          assigned_to?: string | null;
          benefit_receipt_delete_after?: string | null;
          benefit_receipt_deleted_at?: string | null;
          benefit_receipt_key?: string | null;
          benefit_receipt_rejected_at?: string | null;
          benefit_receipt_rejected_by?: string | null;
          benefit_receipt_rejection_reason?: string | null;
          benefit_receipt_uploaded_at?: string | null;
          benefit_receipt_url?: string | null;
          benefit_verified_at?: string | null;
          benefit_verified_by?: string | null;
          branch_id?: string | null;
          brand_id?: string;
          channel?: string;
          cod_collected_amount?: number | null;
          cod_collected_at?: string | null;
          cod_collected_by?: string | null;
          completed_at?: string | null;
          confirmation_email_error?: string | null;
          confirmation_email_sent_at?: string | null;
          confirmation_email_status?: string | null;
          confirmation_email_token?: string;
          courier_notified_at?: string | null;
          created_at?: string;
          currency?: string;
          customer_email_snapshot?: string | null;
          customer_id?: string | null;
          customer_name_snapshot?: string | null;
          customer_phone_snapshot?: string | null;
          delivered_at?: string | null;
          delivery_address_snapshot?: Json | null;
          delivery_notes?: string | null;
          delivery_status_updated_at?: string | null;
          delivery_status_updated_by?: string | null;
          destination_country?: string | null;
          digital_delivery_channel?: string | null;
          digital_delivery_contact?: string | null;
          discount?: number;
          fulfillment_method?: string;
          fulfillment_status?: string;
          gift?: Json | null;
          gift_card_paid?: number;
          id?: string;
          idempotency_key?: string | null;
          inventory_revision?: number;
          inventory_state?: string;
          invoice_number?: number;
          language?: string | null;
          loyalty_discount?: number;
          loyalty_points_redeemed?: number;
          notes?: string | null;
          offer_discount?: number;
          order_date?: string;
          payment_account?: string | null;
          payment_gateway_reference?: string | null;
          payment_method?: string | null;
          payment_reference?: string | null;
          payment_status?: string;
          pickup_incubator_id?: string | null;
          promo_code?: string | null;
          promo_code_id?: string | null;
          public_invoice_token?: string;
          reconciliation_status?: string | null;
          refunded_amount?: number;
          related_order_id?: string | null;
          relation?: string | null;
          request_hash?: string | null;
          requested_date?: string | null;
          requested_slot?: string | null;
          shipping?: number;
          shipping_address_id?: string | null;
          stage_changed_at?: string | null;
          status?: string;
          subtotal?: number;
          tap_terminal_failure_reference?: string | null;
          tax_amount?: number;
          tax_rate?: number;
          tier_discount?: number;
          total?: number;
          updated_at?: string;
          user_id?: string | null;
          whatsapp_transactional_opt_in_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "orders_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_cod_collected_by_fkey";
            columns: ["cod_collected_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_delivery_status_updated_by_fkey";
            columns: ["delivery_status_updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_pickup_incubator_id_fkey";
            columns: ["pickup_incubator_id"];
            isOneToOne: false;
            referencedRelation: "incubators";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_promo_code_id_fkey";
            columns: ["promo_code_id"];
            isOneToOne: false;
            referencedRelation: "promo_codes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_related_order_id_fkey";
            columns: ["related_order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_shipping_address_id_fkey";
            columns: ["shipping_address_id"];
            isOneToOne: false;
            referencedRelation: "customer_addresses";
            referencedColumns: ["id"];
          },
        ];
      };
      packaging_materials: {
        Row: {
          brand_id: string;
          created_at: string;
          deduction_rule: string | null;
          id: string;
          name: string;
          name_ar: string | null;
          reorder_level: number | null;
          sku: string | null;
          stock_quantity: number;
          unit_cost: number;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          deduction_rule?: string | null;
          id?: string;
          name: string;
          name_ar?: string | null;
          reorder_level?: number | null;
          sku?: string | null;
          stock_quantity?: number;
          unit_cost?: number;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          deduction_rule?: string | null;
          id?: string;
          name?: string;
          name_ar?: string | null;
          reorder_level?: number | null;
          sku?: string | null;
          stock_quantity?: number;
          unit_cost?: number;
        };
        Relationships: [
          {
            foreignKeyName: "packaging_materials_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      pending_benefit_receipts: {
        Row: {
          brand_id: string;
          consumed_at: string | null;
          content_type: string;
          created_at: string;
          expires_at: string;
          file_size: number;
          id: string;
          object_key: string;
          public_url: string | null;
          uploaded_at: string | null;
        };
        Insert: {
          brand_id: string;
          consumed_at?: string | null;
          content_type: string;
          created_at?: string;
          expires_at?: string;
          file_size: number;
          id?: string;
          object_key: string;
          public_url?: string | null;
          uploaded_at?: string | null;
        };
        Update: {
          brand_id?: string;
          consumed_at?: string | null;
          content_type?: string;
          created_at?: string;
          expires_at?: string;
          file_size?: number;
          id?: string;
          object_key?: string;
          public_url?: string | null;
          uploaded_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "pending_benefit_receipts_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_addon_policies: {
        Row: {
          addon_id: string;
          allowed_brand_ids: string[] | null;
          availability: string;
          created_at: string;
          default_for_activities: string[] | null;
          entitlement_key: string | null;
          updated_at: string;
        };
        Insert: {
          addon_id: string;
          allowed_brand_ids?: string[] | null;
          availability?: string;
          created_at?: string;
          default_for_activities?: string[] | null;
          entitlement_key?: string | null;
          updated_at?: string;
        };
        Update: {
          addon_id?: string;
          allowed_brand_ids?: string[] | null;
          availability?: string;
          created_at?: string;
          default_for_activities?: string[] | null;
          entitlement_key?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_page_responses: {
        Row: {
          admin_notes: string | null;
          answers: Json;
          created_at: string;
          id: string;
          page_id: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          admin_notes?: string | null;
          answers: Json;
          created_at?: string;
          id?: string;
          page_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          admin_notes?: string | null;
          answers?: Json;
          created_at?: string;
          id?: string;
          page_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "platform_page_responses_page_id_fkey";
            columns: ["page_id"];
            isOneToOne: false;
            referencedRelation: "platform_pages";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_pages: {
        Row: {
          content: Json;
          created_at: string;
          form: Json;
          id: string;
          settings: Json;
          slug: string;
          status: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          content?: Json;
          created_at?: string;
          form?: Json;
          id?: string;
          settings?: Json;
          slug: string;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          content?: Json;
          created_at?: string;
          form?: Json;
          id?: string;
          settings?: Json;
          slug?: string;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      post_kit_edits: {
        Row: {
          brand_id: string;
          post: Json;
          post_key: string;
          updated_at: string;
        };
        Insert: {
          brand_id: string;
          post: Json;
          post_key: string;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          post?: Json;
          post_key?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "post_kit_edits_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      post_kit_photos: {
        Row: {
          brand_id: string;
          created_at: string;
          height: number | null;
          id: string;
          kind: string;
          name: string;
          source_id: string | null;
          url: string;
          width: number | null;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          height?: number | null;
          id?: string;
          kind?: string;
          name: string;
          source_id?: string | null;
          url: string;
          width?: number | null;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          height?: number | null;
          id?: string;
          kind?: string;
          name?: string;
          source_id?: string | null;
          url?: string;
          width?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "post_kit_photos_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "post_kit_photos_source_fkey";
            columns: ["brand_id", "source_id"];
            isOneToOne: false;
            referencedRelation: "post_kit_photos";
            referencedColumns: ["brand_id", "id"];
          },
        ];
      };
      product_attribute_definitions: {
        Row: {
          brand_id: string;
          code: string;
          created_at: string;
          id: string;
          name_ar: string | null;
          name_en: string;
          type: string;
          updated_at: string;
        };
        Insert: {
          brand_id: string;
          code: string;
          created_at?: string;
          id?: string;
          name_ar?: string | null;
          name_en: string;
          type?: string;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          code?: string;
          created_at?: string;
          id?: string;
          name_ar?: string | null;
          name_en?: string;
          type?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_attribute_definitions_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      product_barcodes: {
        Row: {
          code: string;
          created_at: string | null;
          id: string;
          product_id: string | null;
          variant_id: string | null;
        };
        Insert: {
          code: string;
          created_at?: string | null;
          id?: string;
          product_id?: string | null;
          variant_id?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string | null;
          id?: string;
          product_id?: string | null;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "product_barcodes_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_barcodes_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      product_bom_items: {
        Row: {
          brand_id: string;
          created_at: string;
          id: string;
          packaging_material_id: string;
          product_id: string;
          quantity_per_unit: number;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          id?: string;
          packaging_material_id: string;
          product_id: string;
          quantity_per_unit?: number;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          id?: string;
          packaging_material_id?: string;
          product_id?: string;
          quantity_per_unit?: number;
        };
        Relationships: [
          {
            foreignKeyName: "product_bom_items_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_bom_items_packaging_material_id_fkey";
            columns: ["packaging_material_id"];
            isOneToOne: false;
            referencedRelation: "packaging_materials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_bom_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      product_costs: {
        Row: {
          brand_id: string;
          cost_parts: Json | null;
          cost_price: number;
          direct_packaging_cost: number;
          product_id: string;
          updated_at: string;
          vendor_id: string | null;
        };
        Insert: {
          brand_id: string;
          cost_parts?: Json | null;
          cost_price?: number;
          direct_packaging_cost?: number;
          product_id: string;
          updated_at?: string;
          vendor_id?: string | null;
        };
        Update: {
          brand_id?: string;
          cost_parts?: Json | null;
          cost_price?: number;
          direct_packaging_cost?: number;
          product_id?: string;
          updated_at?: string;
          vendor_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "product_costs_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_costs_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: true;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      product_engagement_daily: {
        Row: {
          brand_id: string;
          click_count: number;
          event_date: string;
          inquiry_count: number;
          product_id: string;
          view_count: number;
        };
        Insert: {
          brand_id: string;
          click_count?: number;
          event_date?: string;
          inquiry_count?: number;
          product_id: string;
          view_count?: number;
        };
        Update: {
          brand_id?: string;
          click_count?: number;
          event_date?: string;
          inquiry_count?: number;
          product_id?: string;
          view_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "product_engagement_daily_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_engagement_daily_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      product_variant_attributes: {
        Row: {
          attribute_definition_id: string;
          created_at: string;
          id: string;
          updated_at: string;
          value_ar: string | null;
          value_en: string;
          variant_id: string;
        };
        Insert: {
          attribute_definition_id: string;
          created_at?: string;
          id?: string;
          updated_at?: string;
          value_ar?: string | null;
          value_en: string;
          variant_id: string;
        };
        Update: {
          attribute_definition_id?: string;
          created_at?: string;
          id?: string;
          updated_at?: string;
          value_ar?: string | null;
          value_en?: string;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_variant_attributes_attribute_definition_id_fkey";
            columns: ["attribute_definition_id"];
            isOneToOne: false;
            referencedRelation: "product_attribute_definitions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_variant_attributes_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      product_variants: {
        Row: {
          archived_at: string | null;
          barcode: string | null;
          brand_id: string;
          color: string | null;
          cost_price: number;
          created_at: string;
          duration_minutes: number | null;
          fabric: string | null;
          id: string;
          image_url: string | null;
          option_five: string | null;
          option_four: string | null;
          original_price: number | null;
          product_id: string;
          selling_price: number;
          size: string | null;
          size_unit: string | null;
          sku: string | null;
          stock: number;
          stock_incubator: number;
          stock_main: number;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          archived_at?: string | null;
          barcode?: string | null;
          brand_id: string;
          color?: string | null;
          cost_price?: number;
          created_at?: string;
          duration_minutes?: number | null;
          fabric?: string | null;
          id?: string;
          image_url?: string | null;
          option_five?: string | null;
          option_four?: string | null;
          original_price?: number | null;
          product_id: string;
          selling_price?: number;
          size?: string | null;
          size_unit?: string | null;
          sku?: string | null;
          stock?: number;
          stock_incubator?: number;
          stock_main?: number;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          archived_at?: string | null;
          barcode?: string | null;
          brand_id?: string;
          color?: string | null;
          cost_price?: number;
          created_at?: string;
          duration_minutes?: number | null;
          fabric?: string | null;
          id?: string;
          image_url?: string | null;
          option_five?: string | null;
          option_four?: string | null;
          original_price?: number | null;
          product_id?: string;
          selling_price?: number;
          size?: string | null;
          size_unit?: string | null;
          sku?: string | null;
          stock?: number;
          stock_incubator?: number;
          stock_main?: number;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "product_variants_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_variants_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          archived_at: string | null;
          auto_deactivated_out_of_stock: boolean | null;
          base_price: number | null;
          booking_buffer_minutes: number;
          booking_capacity: number | null;
          booking_notice_hours: number | null;
          booking_scope: string;
          brand_id: string;
          category: string | null;
          category_unavailable_until: string | null;
          cost_price: number;
          created_at: string;
          custom_fields: Json;
          description: string | null;
          description_ar: string | null;
          description_en: string | null;
          details: Json;
          direct_packaging_cost: number | null;
          extra_hour_price: number | null;
          fabric_type: string | null;
          featured_trending: boolean;
          id: string;
          image_url: string | null;
          is_active: boolean;
          is_made_to_order: boolean;
          is_package: boolean;
          item_kind: string;
          made_to_order_available: number | null;
          made_to_order_limit_set_at: string | null;
          made_to_order_paused_at: string | null;
          media: Json;
          name: string;
          name_ar: string | null;
          name_en: string | null;
          occasion: string | null;
          seo_description_ar: string | null;
          seo_description_en: string | null;
          seo_title_ar: string | null;
          seo_title_en: string | null;
          service_includes: Json;
          service_location: string | null;
          show_sale_badge: boolean;
          size_guide_hidden: boolean;
          size_guide_id: string | null;
          tracks_inventory: boolean | null;
          unavailable_until: string | null;
          updated_at: string;
          user_id: string | null;
          variant_label_color: string | null;
          variant_label_color_ar: string | null;
          variant_label_color_en: string | null;
          variant_label_fabric: string | null;
          variant_label_fabric_ar: string | null;
          variant_label_fabric_en: string | null;
          variant_label_five_ar: string | null;
          variant_label_five_en: string | null;
          variant_label_four_ar: string | null;
          variant_label_four_en: string | null;
          variant_label_size: string | null;
          variant_label_size_ar: string | null;
          variant_label_size_en: string | null;
          vendor_id: string | null;
        };
        Insert: {
          archived_at?: string | null;
          auto_deactivated_out_of_stock?: boolean | null;
          base_price?: number | null;
          booking_buffer_minutes?: number;
          booking_capacity?: number | null;
          booking_notice_hours?: number | null;
          booking_scope?: string;
          brand_id: string;
          category?: string | null;
          category_unavailable_until?: string | null;
          cost_price?: number;
          created_at?: string;
          custom_fields?: Json;
          description?: string | null;
          description_ar?: string | null;
          description_en?: string | null;
          details?: Json;
          direct_packaging_cost?: number | null;
          extra_hour_price?: number | null;
          fabric_type?: string | null;
          featured_trending?: boolean;
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          is_made_to_order?: boolean;
          is_package?: boolean;
          item_kind?: string;
          made_to_order_available?: number | null;
          made_to_order_limit_set_at?: string | null;
          made_to_order_paused_at?: string | null;
          media?: Json;
          name: string;
          name_ar?: string | null;
          name_en?: string | null;
          occasion?: string | null;
          seo_description_ar?: string | null;
          seo_description_en?: string | null;
          seo_title_ar?: string | null;
          seo_title_en?: string | null;
          service_includes?: Json;
          service_location?: string | null;
          show_sale_badge?: boolean;
          size_guide_hidden?: boolean;
          size_guide_id?: string | null;
          tracks_inventory?: boolean | null;
          unavailable_until?: string | null;
          updated_at?: string;
          user_id?: string | null;
          variant_label_color?: string | null;
          variant_label_color_ar?: string | null;
          variant_label_color_en?: string | null;
          variant_label_fabric?: string | null;
          variant_label_fabric_ar?: string | null;
          variant_label_fabric_en?: string | null;
          variant_label_five_ar?: string | null;
          variant_label_five_en?: string | null;
          variant_label_four_ar?: string | null;
          variant_label_four_en?: string | null;
          variant_label_size?: string | null;
          variant_label_size_ar?: string | null;
          variant_label_size_en?: string | null;
          vendor_id?: string | null;
        };
        Update: {
          archived_at?: string | null;
          auto_deactivated_out_of_stock?: boolean | null;
          base_price?: number | null;
          booking_buffer_minutes?: number;
          booking_capacity?: number | null;
          booking_notice_hours?: number | null;
          booking_scope?: string;
          brand_id?: string;
          category?: string | null;
          category_unavailable_until?: string | null;
          cost_price?: number;
          created_at?: string;
          custom_fields?: Json;
          description?: string | null;
          description_ar?: string | null;
          description_en?: string | null;
          details?: Json;
          direct_packaging_cost?: number | null;
          extra_hour_price?: number | null;
          fabric_type?: string | null;
          featured_trending?: boolean;
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          is_made_to_order?: boolean;
          is_package?: boolean;
          item_kind?: string;
          made_to_order_available?: number | null;
          made_to_order_limit_set_at?: string | null;
          made_to_order_paused_at?: string | null;
          media?: Json;
          name?: string;
          name_ar?: string | null;
          name_en?: string | null;
          occasion?: string | null;
          seo_description_ar?: string | null;
          seo_description_en?: string | null;
          seo_title_ar?: string | null;
          seo_title_en?: string | null;
          service_includes?: Json;
          service_location?: string | null;
          show_sale_badge?: boolean;
          size_guide_hidden?: boolean;
          size_guide_id?: string | null;
          tracks_inventory?: boolean | null;
          unavailable_until?: string | null;
          updated_at?: string;
          user_id?: string | null;
          variant_label_color?: string | null;
          variant_label_color_ar?: string | null;
          variant_label_color_en?: string | null;
          variant_label_fabric?: string | null;
          variant_label_fabric_ar?: string | null;
          variant_label_fabric_en?: string | null;
          variant_label_five_ar?: string | null;
          variant_label_five_en?: string | null;
          variant_label_four_ar?: string | null;
          variant_label_four_en?: string | null;
          variant_label_size?: string | null;
          variant_label_size_ar?: string | null;
          variant_label_size_en?: string | null;
          vendor_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "products_size_guide_id_fkey";
            columns: ["size_guide_id"];
            isOneToOne: false;
            referencedRelation: "size_guides";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          brand_id: string | null;
          created_at: string | null;
          display_name: string | null;
          email: string | null;
          email_verified_at: string | null;
          full_name: string | null;
          id: string;
          must_change_password: boolean;
          name: string | null;
          permissions: Json | null;
          phone: string | null;
          role: string | null;
          status: string | null;
          updated_at: string | null;
        };
        Insert: {
          avatar_url?: string | null;
          brand_id?: string | null;
          created_at?: string | null;
          display_name?: string | null;
          email?: string | null;
          email_verified_at?: string | null;
          full_name?: string | null;
          id: string;
          must_change_password?: boolean;
          name?: string | null;
          permissions?: Json | null;
          phone?: string | null;
          role?: string | null;
          status?: string | null;
          updated_at?: string | null;
        };
        Update: {
          avatar_url?: string | null;
          brand_id?: string | null;
          created_at?: string | null;
          display_name?: string | null;
          email?: string | null;
          email_verified_at?: string | null;
          full_name?: string | null;
          id?: string;
          must_change_password?: boolean;
          name?: string | null;
          permissions?: Json | null;
          phone?: string | null;
          role?: string | null;
          status?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      promo_codes: {
        Row: {
          brand_id: string;
          category_slugs: string[];
          code: string;
          created_at: string;
          discount_type: string;
          discount_value: number;
          end_date: string | null;
          exclude_low_margin: boolean;
          exclude_sale_items: boolean;
          first_time_customers_only: boolean;
          id: string;
          is_active: boolean;
          margin_threshold: number;
          max_redemptions: number | null;
          maximum_discount_amount: number | null;
          minimum_order_amount: number | null;
          product_ids: string[];
          returning_customers_only: boolean;
          start_date: string | null;
          updated_at: string;
          usage_limit_per_customer: number | null;
        };
        Insert: {
          brand_id: string;
          category_slugs?: string[];
          code: string;
          created_at?: string;
          discount_type: string;
          discount_value: number;
          end_date?: string | null;
          exclude_low_margin?: boolean;
          exclude_sale_items?: boolean;
          first_time_customers_only?: boolean;
          id?: string;
          is_active?: boolean;
          margin_threshold?: number;
          max_redemptions?: number | null;
          maximum_discount_amount?: number | null;
          minimum_order_amount?: number | null;
          product_ids?: string[];
          returning_customers_only?: boolean;
          start_date?: string | null;
          updated_at?: string;
          usage_limit_per_customer?: number | null;
        };
        Update: {
          brand_id?: string;
          category_slugs?: string[];
          code?: string;
          created_at?: string;
          discount_type?: string;
          discount_value?: number;
          end_date?: string | null;
          exclude_low_margin?: boolean;
          exclude_sale_items?: boolean;
          first_time_customers_only?: boolean;
          id?: string;
          is_active?: boolean;
          margin_threshold?: number;
          max_redemptions?: number | null;
          maximum_discount_amount?: number | null;
          minimum_order_amount?: number | null;
          product_ids?: string[];
          returning_customers_only?: boolean;
          start_date?: string | null;
          updated_at?: string;
          usage_limit_per_customer?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "promo_codes_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_order_items: {
        Row: {
          description: string;
          id: string;
          line_total: number;
          order_item_id: string | null;
          po_id: string;
          price_pending: boolean;
          product_id: string | null;
          purpose: string;
          quantity: number;
          received_quantity: number;
          released_order_item_id: string | null;
          sheet_revision: number | null;
          sort_order: number;
          unit_cost: number;
          variant_id: string | null;
          work_note: string | null;
        };
        Insert: {
          description: string;
          id?: string;
          line_total?: number;
          order_item_id?: string | null;
          po_id: string;
          price_pending?: boolean;
          product_id?: string | null;
          purpose?: string;
          quantity?: number;
          received_quantity?: number;
          released_order_item_id?: string | null;
          sheet_revision?: number | null;
          sort_order?: number;
          unit_cost?: number;
          variant_id?: string | null;
          work_note?: string | null;
        };
        Update: {
          description?: string;
          id?: string;
          line_total?: number;
          order_item_id?: string | null;
          po_id?: string;
          price_pending?: boolean;
          product_id?: string | null;
          purpose?: string;
          quantity?: number;
          received_quantity?: number;
          released_order_item_id?: string | null;
          sheet_revision?: number | null;
          sort_order?: number;
          unit_cost?: number;
          variant_id?: string | null;
          work_note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_items_po_id_fkey";
            columns: ["po_id"];
            isOneToOne: false;
            referencedRelation: "purchase_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_items_released_order_item_id_fkey";
            columns: ["released_order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_order_payments: {
        Row: {
          amount: number;
          brand_id: string;
          created_at: string;
          id: string;
          note: string | null;
          paid_on: string;
          po_id: string;
          recorded_by: string | null;
          request_id: string;
          supplier_payment_id: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        Insert: {
          amount: number;
          brand_id: string;
          created_at?: string;
          id?: string;
          note?: string | null;
          paid_on?: string;
          po_id: string;
          recorded_by?: string | null;
          request_id: string;
          supplier_payment_id: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          amount?: number;
          brand_id?: string;
          created_at?: string;
          id?: string;
          note?: string | null;
          paid_on?: string;
          po_id?: string;
          recorded_by?: string | null;
          request_id?: string;
          supplier_payment_id?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_order_payments_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_payments_po_id_fkey";
            columns: ["po_id"];
            isOneToOne: false;
            referencedRelation: "purchase_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_payments_supplier_payment_id_fkey";
            columns: ["supplier_payment_id"];
            isOneToOne: false;
            referencedRelation: "supplier_payments";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_order_receipts: {
        Row: {
          brand_id: string;
          cost_after: number;
          cost_before: number;
          id: string;
          item_id: string;
          note: string | null;
          po_id: string;
          quantity: number;
          received_at: string;
          received_by: string | null;
          request_id: string;
          stock_before: number;
          undo_mode: string | null;
          undo_request_id: string | null;
          undo_taken_out: number | null;
          undone_at: string | null;
          undone_by: string | null;
          unit_cost: number;
          variant_id: string | null;
        };
        Insert: {
          brand_id: string;
          cost_after: number;
          cost_before: number;
          id?: string;
          item_id: string;
          note?: string | null;
          po_id: string;
          quantity: number;
          received_at?: string;
          received_by?: string | null;
          request_id: string;
          stock_before: number;
          undo_mode?: string | null;
          undo_request_id?: string | null;
          undo_taken_out?: number | null;
          undone_at?: string | null;
          undone_by?: string | null;
          unit_cost: number;
          variant_id?: string | null;
        };
        Update: {
          brand_id?: string;
          cost_after?: number;
          cost_before?: number;
          id?: string;
          item_id?: string;
          note?: string | null;
          po_id?: string;
          quantity?: number;
          received_at?: string;
          received_by?: string | null;
          request_id?: string;
          stock_before?: number;
          undo_mode?: string | null;
          undo_request_id?: string | null;
          undo_taken_out?: number | null;
          undone_at?: string | null;
          undone_by?: string | null;
          unit_cost?: number;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_order_receipts_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_receipts_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "purchase_order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_receipts_po_id_fkey";
            columns: ["po_id"];
            isOneToOne: false;
            referencedRelation: "purchase_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_receipts_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_orders: {
        Row: {
          brand_id: string;
          created_at: string;
          created_by: string | null;
          due_date: string | null;
          expected_at: string | null;
          id: string;
          notes: string | null;
          paid_amount: number;
          po_number: string;
          received_at: string | null;
          status: string;
          total_amount: number;
          updated_at: string;
          vendor_id: string;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          created_by?: string | null;
          due_date?: string | null;
          expected_at?: string | null;
          id?: string;
          notes?: string | null;
          paid_amount?: number;
          po_number: string;
          received_at?: string | null;
          status?: string;
          total_amount?: number;
          updated_at?: string;
          vendor_id: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          created_by?: string | null;
          due_date?: string | null;
          expected_at?: string | null;
          id?: string;
          notes?: string | null;
          paid_amount?: number;
          po_number?: string;
          received_at?: string | null;
          status?: string;
          total_amount?: number;
          updated_at?: string;
          vendor_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_orders_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_orders_vendor_id_fkey";
            columns: ["vendor_id"];
            isOneToOne: false;
            referencedRelation: "vendors";
            referencedColumns: ["id"];
          },
        ];
      };
      push_delivery_log: {
        Row: {
          created_at: string;
          device_id: string;
          error_message: string | null;
          event_id: string;
          id: string;
          provider_ticket_id: string | null;
          status: string;
        };
        Insert: {
          created_at?: string;
          device_id: string;
          error_message?: string | null;
          event_id: string;
          id?: string;
          provider_ticket_id?: string | null;
          status: string;
        };
        Update: {
          created_at?: string;
          device_id?: string;
          error_message?: string | null;
          event_id?: string;
          id?: string;
          provider_ticket_id?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_delivery_log_device_id_fkey";
            columns: ["device_id"];
            isOneToOne: false;
            referencedRelation: "push_devices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "push_delivery_log_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "push_notification_events";
            referencedColumns: ["id"];
          },
        ];
      };
      push_devices: {
        Row: {
          brand_id: string | null;
          created_at: string;
          device_name: string | null;
          enabled: boolean;
          expo_push_token: string;
          id: string;
          last_seen_at: string;
          platform: string;
          preferences: Json;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          brand_id?: string | null;
          created_at?: string;
          device_name?: string | null;
          enabled?: boolean;
          expo_push_token: string;
          id?: string;
          last_seen_at?: string;
          platform?: string;
          preferences?: Json;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          brand_id?: string | null;
          created_at?: string;
          device_name?: string | null;
          enabled?: boolean;
          expo_push_token?: string;
          id?: string;
          last_seen_at?: string;
          platform?: string;
          preferences?: Json;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_devices_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      push_notification_events: {
        Row: {
          attempts: number;
          available_at: string;
          body: string;
          brand_id: string;
          created_at: string;
          dedupe_key: string;
          entity_id: string | null;
          entity_type: string;
          event_type: string;
          id: string;
          last_error: string | null;
          payload: Json;
          processed_at: string | null;
          status: string;
          target_url: string | null;
          title: string;
        };
        Insert: {
          attempts?: number;
          available_at?: string;
          body: string;
          brand_id: string;
          created_at?: string;
          dedupe_key: string;
          entity_id?: string | null;
          entity_type: string;
          event_type: string;
          id?: string;
          last_error?: string | null;
          payload?: Json;
          processed_at?: string | null;
          status?: string;
          target_url?: string | null;
          title: string;
        };
        Update: {
          attempts?: number;
          available_at?: string;
          body?: string;
          brand_id?: string;
          created_at?: string;
          dedupe_key?: string;
          entity_id?: string | null;
          entity_type?: string;
          event_type?: string;
          id?: string;
          last_error?: string | null;
          payload?: Json;
          processed_at?: string | null;
          status?: string;
          target_url?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_notification_events_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      return_items: {
        Row: {
          action_type: string;
          brand_id: string;
          condition: string;
          created_at: string;
          id: string;
          inspection_notes: string | null;
          item_images: string[] | null;
          order_item_id: string;
          product_id: string | null;
          quantity: number;
          reason: string | null;
          replacement_product_id: string | null;
          replacement_unit_price: number | null;
          replacement_variant_id: string | null;
          restocked: boolean;
          restocked_at: string | null;
          restocked_by: string | null;
          restocked_quantity: number;
          restocked_to_branch_id: string | null;
          return_id: string;
          total_price: number;
          unit_price: number;
          variant_id: string | null;
        };
        Insert: {
          action_type?: string;
          brand_id: string;
          condition?: string;
          created_at?: string;
          id?: string;
          inspection_notes?: string | null;
          item_images?: string[] | null;
          order_item_id: string;
          product_id?: string | null;
          quantity: number;
          reason?: string | null;
          replacement_product_id?: string | null;
          replacement_unit_price?: number | null;
          replacement_variant_id?: string | null;
          restocked?: boolean;
          restocked_at?: string | null;
          restocked_by?: string | null;
          restocked_quantity?: number;
          restocked_to_branch_id?: string | null;
          return_id: string;
          total_price?: number;
          unit_price?: number;
          variant_id?: string | null;
        };
        Update: {
          action_type?: string;
          brand_id?: string;
          condition?: string;
          created_at?: string;
          id?: string;
          inspection_notes?: string | null;
          item_images?: string[] | null;
          order_item_id?: string;
          product_id?: string | null;
          quantity?: number;
          reason?: string | null;
          replacement_product_id?: string | null;
          replacement_unit_price?: number | null;
          replacement_variant_id?: string | null;
          restocked?: boolean;
          restocked_at?: string | null;
          restocked_by?: string | null;
          restocked_quantity?: number;
          restocked_to_branch_id?: string | null;
          return_id?: string;
          total_price?: number;
          unit_price?: number;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "return_items_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_items_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_items_replacement_product_id_fkey";
            columns: ["replacement_product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_items_replacement_variant_id_fkey";
            columns: ["replacement_variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_items_restocked_to_branch_id_fkey";
            columns: ["restocked_to_branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_items_return_id_fkey";
            columns: ["return_id"];
            isOneToOne: false;
            referencedRelation: "return_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      return_notification_events: {
        Row: {
          attempts: number;
          brand_id: string;
          channel: string;
          created_at: string;
          event_type: string;
          id: string;
          last_error: string | null;
          payload: Json | null;
          recipient: string;
          return_id: string;
          sent_at: string | null;
          status: string;
        };
        Insert: {
          attempts?: number;
          brand_id: string;
          channel?: string;
          created_at?: string;
          event_type: string;
          id?: string;
          last_error?: string | null;
          payload?: Json | null;
          recipient: string;
          return_id: string;
          sent_at?: string | null;
          status?: string;
        };
        Update: {
          attempts?: number;
          brand_id?: string;
          channel?: string;
          created_at?: string;
          event_type?: string;
          id?: string;
          last_error?: string | null;
          payload?: Json | null;
          recipient?: string;
          return_id?: string;
          sent_at?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "return_notification_events_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_notification_events_return_id_fkey";
            columns: ["return_id"];
            isOneToOne: false;
            referencedRelation: "return_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      return_requests: {
        Row: {
          admin_notes: string | null;
          brand_id: string;
          completed_at: string | null;
          courier_name: string | null;
          created_at: string;
          customer_id: string | null;
          exchange_difference_direction: string | null;
          exchange_difference_status: string | null;
          exchange_price_difference: number;
          id: string;
          images: string[] | null;
          inspected_at: string | null;
          inspected_by: string | null;
          net_refund_amount: number;
          order_id: string;
          pickup_address: Json | null;
          preferred_compensation: string;
          pro_rated_discount_deduction: number;
          reason: string;
          reason_details: string | null;
          received_at: string | null;
          received_by: string | null;
          refund_method: string | null;
          refund_processed_at: string | null;
          refund_reference: string | null;
          refund_status: string;
          rejection_reason: string | null;
          replacement_order_id: string | null;
          requested_by: string;
          requested_by_user_id: string | null;
          return_fee: number;
          return_number: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          tax_refund: number;
          total_item_refund: number;
          tracking_number: string | null;
          type: string;
          updated_at: string;
        };
        Insert: {
          admin_notes?: string | null;
          brand_id: string;
          completed_at?: string | null;
          courier_name?: string | null;
          created_at?: string;
          customer_id?: string | null;
          exchange_difference_direction?: string | null;
          exchange_difference_status?: string | null;
          exchange_price_difference?: number;
          id?: string;
          images?: string[] | null;
          inspected_at?: string | null;
          inspected_by?: string | null;
          net_refund_amount?: number;
          order_id: string;
          pickup_address?: Json | null;
          preferred_compensation?: string;
          pro_rated_discount_deduction?: number;
          reason: string;
          reason_details?: string | null;
          received_at?: string | null;
          received_by?: string | null;
          refund_method?: string | null;
          refund_processed_at?: string | null;
          refund_reference?: string | null;
          refund_status?: string;
          rejection_reason?: string | null;
          replacement_order_id?: string | null;
          requested_by?: string;
          requested_by_user_id?: string | null;
          return_fee?: number;
          return_number: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          tax_refund?: number;
          total_item_refund?: number;
          tracking_number?: string | null;
          type?: string;
          updated_at?: string;
        };
        Update: {
          admin_notes?: string | null;
          brand_id?: string;
          completed_at?: string | null;
          courier_name?: string | null;
          created_at?: string;
          customer_id?: string | null;
          exchange_difference_direction?: string | null;
          exchange_difference_status?: string | null;
          exchange_price_difference?: number;
          id?: string;
          images?: string[] | null;
          inspected_at?: string | null;
          inspected_by?: string | null;
          net_refund_amount?: number;
          order_id?: string;
          pickup_address?: Json | null;
          preferred_compensation?: string;
          pro_rated_discount_deduction?: number;
          reason?: string;
          reason_details?: string | null;
          received_at?: string | null;
          received_by?: string | null;
          refund_method?: string | null;
          refund_processed_at?: string | null;
          refund_reference?: string | null;
          refund_status?: string;
          rejection_reason?: string | null;
          replacement_order_id?: string | null;
          requested_by?: string;
          requested_by_user_id?: string | null;
          return_fee?: number;
          return_number?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          tax_refund?: number;
          total_item_refund?: number;
          tracking_number?: string | null;
          type?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "return_requests_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_requests_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_requests_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_requests_replacement_order_id_fkey";
            columns: ["replacement_order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      saas_addons: {
        Row: {
          code: string;
          created_at: string;
          currency: string;
          description_ar: string | null;
          description_en: string | null;
          grant_numeric_amount: number;
          grant_type: string;
          id: string;
          is_active: boolean;
          name_ar: string;
          name_en: string;
          price_annual: number;
          price_monthly: number;
          sort_order: number;
          target_feature_key: string;
          updated_at: string;
        };
        Insert: {
          code: string;
          created_at?: string;
          currency?: string;
          description_ar?: string | null;
          description_en?: string | null;
          grant_numeric_amount?: number;
          grant_type: string;
          id?: string;
          is_active?: boolean;
          name_ar: string;
          name_en: string;
          price_annual?: number;
          price_monthly?: number;
          sort_order?: number;
          target_feature_key: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          currency?: string;
          description_ar?: string | null;
          description_en?: string | null;
          grant_numeric_amount?: number;
          grant_type?: string;
          id?: string;
          is_active?: boolean;
          name_ar?: string;
          name_en?: string;
          price_annual?: number;
          price_monthly?: number;
          sort_order?: number;
          target_feature_key?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "saas_addons_target_feature_key_fkey";
            columns: ["target_feature_key"];
            isOneToOne: false;
            referencedRelation: "saas_features";
            referencedColumns: ["key"];
          },
        ];
      };
      saas_audit_logs: {
        Row: {
          action: string;
          actor_email: string | null;
          actor_id: string | null;
          brand_id: string | null;
          changes: Json;
          created_at: string;
          id: string;
          target_id: string;
          target_type: string;
        };
        Insert: {
          action: string;
          actor_email?: string | null;
          actor_id?: string | null;
          brand_id?: string | null;
          changes?: Json;
          created_at?: string;
          id?: string;
          target_id: string;
          target_type: string;
        };
        Update: {
          action?: string;
          actor_email?: string | null;
          actor_id?: string | null;
          brand_id?: string | null;
          changes?: Json;
          created_at?: string;
          id?: string;
          target_id?: string;
          target_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "saas_audit_logs_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      saas_features: {
        Row: {
          category: string;
          created_at: string;
          description_ar: string | null;
          description_en: string | null;
          key: string;
          name_ar: string;
          name_en: string;
          sort_order: number;
          unit: string | null;
          value_type: string;
        };
        Insert: {
          category: string;
          created_at?: string;
          description_ar?: string | null;
          description_en?: string | null;
          key: string;
          name_ar: string;
          name_en: string;
          sort_order?: number;
          unit?: string | null;
          value_type: string;
        };
        Update: {
          category?: string;
          created_at?: string;
          description_ar?: string | null;
          description_en?: string | null;
          key?: string;
          name_ar?: string;
          name_en?: string;
          sort_order?: number;
          unit?: string | null;
          value_type?: string;
        };
        Relationships: [];
      };
      saas_plan_features: {
        Row: {
          boolean_value: boolean | null;
          created_at: string;
          feature_key: string;
          id: string;
          numeric_value: number | null;
          plan_version_id: string;
        };
        Insert: {
          boolean_value?: boolean | null;
          created_at?: string;
          feature_key: string;
          id?: string;
          numeric_value?: number | null;
          plan_version_id: string;
        };
        Update: {
          boolean_value?: boolean | null;
          created_at?: string;
          feature_key?: string;
          id?: string;
          numeric_value?: number | null;
          plan_version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "saas_plan_features_feature_key_fkey";
            columns: ["feature_key"];
            isOneToOne: false;
            referencedRelation: "saas_features";
            referencedColumns: ["key"];
          },
          {
            foreignKeyName: "saas_plan_features_plan_version_id_fkey";
            columns: ["plan_version_id"];
            isOneToOne: false;
            referencedRelation: "saas_plan_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      saas_plan_versions: {
        Row: {
          change_summary: string | null;
          created_at: string;
          created_by: string | null;
          currency: string;
          effective_from: string;
          effective_until: string | null;
          id: string;
          is_current: boolean;
          plan_id: string;
          price_annual: number;
          price_monthly: number;
          version_number: number;
        };
        Insert: {
          change_summary?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          effective_from?: string;
          effective_until?: string | null;
          id?: string;
          is_current?: boolean;
          plan_id: string;
          price_annual?: number;
          price_monthly?: number;
          version_number?: number;
        };
        Update: {
          change_summary?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          effective_from?: string;
          effective_until?: string | null;
          id?: string;
          is_current?: boolean;
          plan_id?: string;
          price_annual?: number;
          price_monthly?: number;
          version_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "saas_plan_versions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "saas_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      saas_plans: {
        Row: {
          badge_color: string | null;
          billing_interval_mode: string;
          code: string;
          created_at: string;
          description_ar: string | null;
          description_en: string | null;
          id: string;
          is_active: boolean;
          is_public: boolean;
          name_ar: string;
          name_en: string;
          sort_order: number;
          trial_days: number;
          updated_at: string;
        };
        Insert: {
          badge_color?: string | null;
          billing_interval_mode?: string;
          code: string;
          created_at?: string;
          description_ar?: string | null;
          description_en?: string | null;
          id?: string;
          is_active?: boolean;
          is_public?: boolean;
          name_ar: string;
          name_en: string;
          sort_order?: number;
          trial_days?: number;
          updated_at?: string;
        };
        Update: {
          badge_color?: string | null;
          billing_interval_mode?: string;
          code?: string;
          created_at?: string;
          description_ar?: string | null;
          description_en?: string | null;
          id?: string;
          is_active?: boolean;
          is_public?: boolean;
          name_ar?: string;
          name_en?: string;
          sort_order?: number;
          trial_days?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      saas_usage_events: {
        Row: {
          brand_id: string;
          id: string;
          idempotency_key: string | null;
          metadata: Json;
          metric_key: string;
          quantity: number;
          recorded_at: string;
        };
        Insert: {
          brand_id: string;
          id?: string;
          idempotency_key?: string | null;
          metadata?: Json;
          metric_key: string;
          quantity?: number;
          recorded_at?: string;
        };
        Update: {
          brand_id?: string;
          id?: string;
          idempotency_key?: string | null;
          metadata?: Json;
          metric_key?: string;
          quantity?: number;
          recorded_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "saas_usage_events_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      saas_usage_snapshots: {
        Row: {
          brand_id: string;
          created_at: string;
          current_usage: number;
          id: string;
          last_consumed_at: string;
          limit_100_sent_at: string | null;
          metric_key: string;
          period_end: string;
          period_start: string;
          updated_at: string;
          warning_80_sent_at: string | null;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          current_usage?: number;
          id?: string;
          last_consumed_at?: string;
          limit_100_sent_at?: string | null;
          metric_key: string;
          period_end: string;
          period_start: string;
          updated_at?: string;
          warning_80_sent_at?: string | null;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          current_usage?: number;
          id?: string;
          last_consumed_at?: string;
          limit_100_sent_at?: string | null;
          metric_key?: string;
          period_end?: string;
          period_start?: string;
          updated_at?: string;
          warning_80_sent_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "saas_usage_snapshots_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      scheduled_runs: {
        Row: {
          claimed_at: string;
          cron: string;
          run_minute: string;
        };
        Insert: {
          claimed_at?: string;
          cron: string;
          run_minute: string;
        };
        Update: {
          claimed_at?: string;
          cron?: string;
          run_minute?: string;
        };
        Relationships: [];
      };
      service_options: {
        Row: {
          brand_id: string;
          created_at: string;
          description_ar: string | null;
          description_en: string | null;
          extra_hour_price: number | null;
          id: string;
          is_active: boolean;
          max_quantity: number | null;
          mode: string;
          name_ar: string | null;
          name_en: string | null;
          price: number;
          product_id: string;
          requires_option_id: string | null;
          sort_order: number;
          tiers: Json | null;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          description_ar?: string | null;
          description_en?: string | null;
          extra_hour_price?: number | null;
          id?: string;
          is_active?: boolean;
          max_quantity?: number | null;
          mode?: string;
          name_ar?: string | null;
          name_en?: string | null;
          price?: number;
          product_id: string;
          requires_option_id?: string | null;
          sort_order?: number;
          tiers?: Json | null;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          description_ar?: string | null;
          description_en?: string | null;
          extra_hour_price?: number | null;
          id?: string;
          is_active?: boolean;
          max_quantity?: number | null;
          mode?: string;
          name_ar?: string | null;
          name_en?: string | null;
          price?: number;
          product_id?: string;
          requires_option_id?: string | null;
          sort_order?: number;
          tiers?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "service_options_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_options_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_options_requires_option_id_fkey";
            columns: ["requires_option_id"];
            isOneToOne: false;
            referencedRelation: "service_options";
            referencedColumns: ["id"];
          },
        ];
      };
      service_package_items: {
        Row: {
          brand_id: string;
          created_at: string;
          id: string;
          package_id: string;
          product_id: string;
          quantity: number;
          sort_order: number;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          id?: string;
          package_id: string;
          product_id: string;
          quantity?: number;
          sort_order?: number;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          id?: string;
          package_id?: string;
          product_id?: string;
          quantity?: number;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "service_package_items_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_package_items_package_id_fkey";
            columns: ["package_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_package_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      shared_carts: {
        Row: {
          brand_id: string | null;
          brand_slug: string;
          code: string;
          created_at: string;
          expires_at: string;
          id: string;
          items: Json;
        };
        Insert: {
          brand_id?: string | null;
          brand_slug: string;
          code: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          items: Json;
        };
        Update: {
          brand_id?: string | null;
          brand_slug?: string;
          code?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          items?: Json;
        };
        Relationships: [
          {
            foreignKeyName: "shared_carts_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      size_guides: {
        Row: {
          base_unit: string;
          brand_id: string;
          columns: Json;
          created_at: string;
          diagram_url: string | null;
          how_to_measure: Json;
          id: string;
          is_active: boolean;
          is_default: boolean;
          name_ar: string;
          name_en: string;
          notes_ar: string | null;
          notes_en: string | null;
          placement: string;
          recommender_enabled: boolean;
          rows: Json;
          sort_order: number;
          template_key: string | null;
          updated_at: string;
          video_url: string | null;
        };
        Insert: {
          base_unit?: string;
          brand_id: string;
          columns?: Json;
          created_at?: string;
          diagram_url?: string | null;
          how_to_measure?: Json;
          id?: string;
          is_active?: boolean;
          is_default?: boolean;
          name_ar: string;
          name_en: string;
          notes_ar?: string | null;
          notes_en?: string | null;
          placement?: string;
          recommender_enabled?: boolean;
          rows?: Json;
          sort_order?: number;
          template_key?: string | null;
          updated_at?: string;
          video_url?: string | null;
        };
        Update: {
          base_unit?: string;
          brand_id?: string;
          columns?: Json;
          created_at?: string;
          diagram_url?: string | null;
          how_to_measure?: Json;
          id?: string;
          is_active?: boolean;
          is_default?: boolean;
          name_ar?: string;
          name_en?: string;
          notes_ar?: string | null;
          notes_en?: string | null;
          placement?: string;
          recommender_enabled?: boolean;
          rows?: Json;
          sort_order?: number;
          template_key?: string | null;
          updated_at?: string;
          video_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "size_guides_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_count_lines: {
        Row: {
          applied_delta: number | null;
          brand_id: string;
          count_id: string;
          counted: number | null;
          counted_at: string | null;
          counted_by: string | null;
          expected: number;
          moved_during: number | null;
          product_id: string | null;
          variant_id: string;
        };
        Insert: {
          applied_delta?: number | null;
          brand_id: string;
          count_id: string;
          counted?: number | null;
          counted_at?: string | null;
          counted_by?: string | null;
          expected: number;
          moved_during?: number | null;
          product_id?: string | null;
          variant_id: string;
        };
        Update: {
          applied_delta?: number | null;
          brand_id?: string;
          count_id?: string;
          counted?: number | null;
          counted_at?: string | null;
          counted_by?: string | null;
          expected?: number;
          moved_during?: number | null;
          product_id?: string | null;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_count_lines_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_count_lines_count_id_fkey";
            columns: ["count_id"];
            isOneToOne: false;
            referencedRelation: "stock_counts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_count_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_count_lines_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_counts: {
        Row: {
          brand_id: string;
          category: string | null;
          finished_at: string | null;
          finished_by: string | null;
          id: string;
          note: string | null;
          number: number;
          started_at: string;
          started_by: string | null;
          status: string;
        };
        Insert: {
          brand_id: string;
          category?: string | null;
          finished_at?: string | null;
          finished_by?: string | null;
          id?: string;
          note?: string | null;
          number: number;
          started_at?: string;
          started_by?: string | null;
          status?: string;
        };
        Update: {
          brand_id?: string;
          category?: string | null;
          finished_at?: string | null;
          finished_by?: string | null;
          id?: string;
          note?: string | null;
          number?: number;
          started_at?: string;
          started_by?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_counts_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      store_credits: {
        Row: {
          amount: number;
          brand_id: string;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          id: string;
          notes: string | null;
          order_id: string | null;
          return_id: string | null;
          type: string;
        };
        Insert: {
          amount: number;
          brand_id: string;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          id?: string;
          notes?: string | null;
          order_id?: string | null;
          return_id?: string | null;
          type: string;
        };
        Update: {
          amount?: number;
          brand_id?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          id?: string;
          notes?: string | null;
          order_id?: string | null;
          return_id?: string | null;
          type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "store_credits_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "store_credits_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "store_credits_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "store_credits_return_id_fkey";
            columns: ["return_id"];
            isOneToOne: false;
            referencedRelation: "return_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      store_faq_items: {
        Row: {
          answer_ar: string | null;
          answer_en: string | null;
          brand_id: string;
          created_at: string;
          group_ar: string | null;
          group_en: string | null;
          id: string;
          is_active: boolean;
          question_ar: string | null;
          question_en: string | null;
          sort_order: number;
        };
        Insert: {
          answer_ar?: string | null;
          answer_en?: string | null;
          brand_id: string;
          created_at?: string;
          group_ar?: string | null;
          group_en?: string | null;
          id?: string;
          is_active?: boolean;
          question_ar?: string | null;
          question_en?: string | null;
          sort_order?: number;
        };
        Update: {
          answer_ar?: string | null;
          answer_en?: string | null;
          brand_id?: string;
          created_at?: string;
          group_ar?: string | null;
          group_en?: string | null;
          id?: string;
          is_active?: boolean;
          question_ar?: string | null;
          question_en?: string | null;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "store_faq_items_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      store_gallery_items: {
        Row: {
          brand_id: string;
          caption_ar: string | null;
          caption_en: string | null;
          created_at: string;
          id: string;
          image_url: string;
          is_active: boolean;
          sort_order: number;
        };
        Insert: {
          brand_id: string;
          caption_ar?: string | null;
          caption_en?: string | null;
          created_at?: string;
          id?: string;
          image_url: string;
          is_active?: boolean;
          sort_order?: number;
        };
        Update: {
          brand_id?: string;
          caption_ar?: string | null;
          caption_en?: string | null;
          created_at?: string;
          id?: string;
          image_url?: string;
          is_active?: boolean;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "store_gallery_items_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      store_offers: {
        Row: {
          brand_id: string;
          bundle_price: number | null;
          bundle_quantity: number | null;
          buy_quantity: number | null;
          category_slugs: string[];
          created_at: string;
          discount_type: string | null;
          discount_value: number | null;
          ends_at: string | null;
          exclude_sale_items: boolean;
          get_category_slugs: string[];
          get_percent: number | null;
          get_product_ids: string[];
          get_quantity: number | null;
          id: string;
          is_active: boolean;
          kind: string;
          local_only: boolean;
          max_discount: number | null;
          max_sets: number | null;
          min_items: number | null;
          min_subtotal: number | null;
          name_ar: string;
          name_en: string;
          pieces: string;
          product_ids: string[];
          regions: string[];
          starts_at: string | null;
          terms_ar: string;
          terms_en: string;
          updated_at: string;
        };
        Insert: {
          brand_id: string;
          bundle_price?: number | null;
          bundle_quantity?: number | null;
          buy_quantity?: number | null;
          category_slugs?: string[];
          created_at?: string;
          discount_type?: string | null;
          discount_value?: number | null;
          ends_at?: string | null;
          exclude_sale_items?: boolean;
          get_category_slugs?: string[];
          get_percent?: number | null;
          get_product_ids?: string[];
          get_quantity?: number | null;
          id?: string;
          is_active?: boolean;
          kind: string;
          local_only?: boolean;
          max_discount?: number | null;
          max_sets?: number | null;
          min_items?: number | null;
          min_subtotal?: number | null;
          name_ar?: string;
          name_en?: string;
          pieces?: string;
          product_ids?: string[];
          regions?: string[];
          starts_at?: string | null;
          terms_ar?: string;
          terms_en?: string;
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          bundle_price?: number | null;
          bundle_quantity?: number | null;
          buy_quantity?: number | null;
          category_slugs?: string[];
          created_at?: string;
          discount_type?: string | null;
          discount_value?: number | null;
          ends_at?: string | null;
          exclude_sale_items?: boolean;
          get_category_slugs?: string[];
          get_percent?: number | null;
          get_product_ids?: string[];
          get_quantity?: number | null;
          id?: string;
          is_active?: boolean;
          kind?: string;
          local_only?: boolean;
          max_discount?: number | null;
          max_sets?: number | null;
          min_items?: number | null;
          min_subtotal?: number | null;
          name_ar?: string;
          name_en?: string;
          pieces?: string;
          product_ids?: string[];
          regions?: string[];
          starts_at?: string | null;
          terms_ar?: string;
          terms_en?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "store_offers_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      storefront_sessions: {
        Row: {
          brand_id: string;
          campaign: string | null;
          checkout_problem: string | null;
          checkout_step: number | null;
          first_seen: string;
          last_seen: string;
          reached: number;
          session_id: string;
          source: string | null;
        };
        Insert: {
          brand_id: string;
          campaign?: string | null;
          checkout_problem?: string | null;
          checkout_step?: number | null;
          first_seen?: string;
          last_seen?: string;
          reached?: number;
          session_id: string;
          source?: string | null;
        };
        Update: {
          brand_id?: string;
          campaign?: string | null;
          checkout_problem?: string | null;
          checkout_step?: number | null;
          first_seen?: string;
          last_seen?: string;
          reached?: number;
          session_id?: string;
          source?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "storefront_sessions_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      subcategories: {
        Row: {
          category_id: string | null;
          created_at: string | null;
          id: string;
          name: string;
          slug: string;
        };
        Insert: {
          category_id?: string | null;
          created_at?: string | null;
          id?: string;
          name: string;
          slug: string;
        };
        Update: {
          category_id?: string | null;
          created_at?: string | null;
          id?: string;
          name?: string;
          slug?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subcategories_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      supplier_payments: {
        Row: {
          amount: number;
          brand_id: string;
          created_at: string;
          id: string;
          kind: string;
          method: string | null;
          note: string | null;
          paid_on: string;
          recorded_by: string | null;
          reference: string | null;
          request_id: string;
          vendor_id: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        Insert: {
          amount: number;
          brand_id: string;
          created_at?: string;
          id?: string;
          kind?: string;
          method?: string | null;
          note?: string | null;
          paid_on?: string;
          recorded_by?: string | null;
          reference?: string | null;
          request_id: string;
          vendor_id: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          amount?: number;
          brand_id?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          method?: string | null;
          note?: string | null;
          paid_on?: string;
          recorded_by?: string | null;
          reference?: string | null;
          request_id?: string;
          vendor_id?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "supplier_payments_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_payments_vendor_id_fkey";
            columns: ["vendor_id"];
            isOneToOne: false;
            referencedRelation: "vendors";
            referencedColumns: ["id"];
          },
        ];
      };
      system_audit_logs: {
        Row: {
          action_type: string;
          created_at: string;
          id: string;
          operator_id: string;
          reason: string | null;
          target_tenant_id: string;
        };
        Insert: {
          action_type: string;
          created_at?: string;
          id?: string;
          operator_id: string;
          reason?: string | null;
          target_tenant_id: string;
        };
        Update: {
          action_type?: string;
          created_at?: string;
          id?: string;
          operator_id?: string;
          reason?: string | null;
          target_tenant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "system_audit_logs_operator_id_fkey";
            columns: ["operator_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "system_audit_logs_target_tenant_id_fkey";
            columns: ["target_tenant_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      system_health_events: {
        Row: {
          correlation_id: string | null;
          created_at: string;
          duration_ms: number | null;
          error_code: string | null;
          id: string;
          metrics: Json;
          service: string;
          status: string;
        };
        Insert: {
          correlation_id?: string | null;
          created_at?: string;
          duration_ms?: number | null;
          error_code?: string | null;
          id?: string;
          metrics?: Json;
          service: string;
          status: string;
        };
        Update: {
          correlation_id?: string | null;
          created_at?: string;
          duration_ms?: number | null;
          error_code?: string | null;
          id?: string;
          metrics?: Json;
          service?: string;
          status?: string;
        };
        Relationships: [];
      };
      system_settings: {
        Row: {
          base_price_bhd: number;
          benefit_pay_qr_url: string | null;
          billing_interval_mode: string;
          discount_price_bhd: number | null;
          id: number;
          merchant_account_name: string;
          platform_icon_url: string | null;
          subscription_iban: string;
          superadmin_impersonation_mutation_allowed: boolean;
          updated_at: string;
          whatsapp_support_number: string;
        };
        Insert: {
          base_price_bhd?: number;
          benefit_pay_qr_url?: string | null;
          billing_interval_mode?: string;
          discount_price_bhd?: number | null;
          id?: number;
          merchant_account_name?: string;
          platform_icon_url?: string | null;
          subscription_iban?: string;
          superadmin_impersonation_mutation_allowed?: boolean;
          updated_at?: string;
          whatsapp_support_number?: string;
        };
        Update: {
          base_price_bhd?: number;
          benefit_pay_qr_url?: string | null;
          billing_interval_mode?: string;
          discount_price_bhd?: number | null;
          id?: number;
          merchant_account_name?: string;
          platform_icon_url?: string | null;
          subscription_iban?: string;
          superadmin_impersonation_mutation_allowed?: boolean;
          updated_at?: string;
          whatsapp_support_number?: string;
        };
        Relationships: [];
      };
      tenant_requests: {
        Row: {
          benefit_receipt_url: string | null;
          billing_interval: string | null;
          business_type: string | null;
          contact_number: string;
          created_at: string;
          desired_subdomain: string;
          email: string;
          full_name: string;
          id: string;
          payment_verified: boolean;
          quoted_currency: string | null;
          quoted_price: number | null;
          request_type: string;
          selected_plan_id: string | null;
          selected_plan_snapshot: Json | null;
          selected_plan_version_id: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          benefit_receipt_url?: string | null;
          billing_interval?: string | null;
          business_type?: string | null;
          contact_number: string;
          created_at?: string;
          desired_subdomain: string;
          email: string;
          full_name: string;
          id?: string;
          payment_verified?: boolean;
          quoted_currency?: string | null;
          quoted_price?: number | null;
          request_type: string;
          selected_plan_id?: string | null;
          selected_plan_snapshot?: Json | null;
          selected_plan_version_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          benefit_receipt_url?: string | null;
          billing_interval?: string | null;
          business_type?: string | null;
          contact_number?: string;
          created_at?: string;
          desired_subdomain?: string;
          email?: string;
          full_name?: string;
          id?: string;
          payment_verified?: boolean;
          quoted_currency?: string | null;
          quoted_price?: number | null;
          request_type?: string;
          selected_plan_id?: string | null;
          selected_plan_snapshot?: Json | null;
          selected_plan_version_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tenant_requests_selected_plan_id_fkey";
            columns: ["selected_plan_id"];
            isOneToOne: false;
            referencedRelation: "saas_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tenant_requests_selected_plan_version_id_fkey";
            columns: ["selected_plan_version_id"];
            isOneToOne: false;
            referencedRelation: "saas_plan_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      translation_cache: {
        Row: {
          context: string;
          created_at: string;
          id: string;
          source_lang: string;
          source_text: string;
          target_lang: string;
          translated_text: string;
          updated_at: string;
        };
        Insert: {
          context?: string;
          created_at?: string;
          id?: string;
          source_lang: string;
          source_text: string;
          target_lang: string;
          translated_text: string;
          updated_at?: string;
        };
        Update: {
          context?: string;
          created_at?: string;
          id?: string;
          source_lang?: string;
          source_text?: string;
          target_lang?: string;
          translated_text?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_subscriptions: {
        Row: {
          created_at: string;
          customer_email: string | null;
          expires_at: string | null;
          id: string;
          payhip_customer_id: string | null;
          payhip_subscription_id: string | null;
          plan_type: string;
          started_at: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          customer_email?: string | null;
          expires_at?: string | null;
          id?: string;
          payhip_customer_id?: string | null;
          payhip_subscription_id?: string | null;
          plan_type?: string;
          started_at?: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          customer_email?: string | null;
          expires_at?: string | null;
          id?: string;
          payhip_customer_id?: string | null;
          payhip_subscription_id?: string | null;
          plan_type?: string;
          started_at?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      variant_costs: {
        Row: {
          brand_id: string;
          cost_price: number;
          updated_at: string;
          variant_id: string;
        };
        Insert: {
          brand_id: string;
          cost_price?: number;
          updated_at?: string;
          variant_id: string;
        };
        Update: {
          brand_id?: string;
          cost_price?: number;
          updated_at?: string;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "variant_costs_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "variant_costs_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: true;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      vendors: {
        Row: {
          brand_id: string;
          contact_person: string | null;
          created_at: string;
          email: string | null;
          id: string;
          name: string;
          phone: string | null;
          preferred_language: string | null;
          tax_number: string | null;
        };
        Insert: {
          brand_id: string;
          contact_person?: string | null;
          created_at?: string;
          email?: string | null;
          id?: string;
          name: string;
          phone?: string | null;
          preferred_language?: string | null;
          tax_number?: string | null;
        };
        Update: {
          brand_id?: string;
          contact_person?: string | null;
          created_at?: string;
          email?: string | null;
          id?: string;
          name?: string;
          phone?: string | null;
          preferred_language?: string | null;
          tax_number?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "vendors_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      web_push_deliveries: {
        Row: {
          attempts: number;
          created_at: string;
          event_id: string;
          last_error: string | null;
          last_status: number | null;
          status: string;
          subscription_id: string;
          updated_at: string;
        };
        Insert: {
          attempts?: number;
          created_at?: string;
          event_id: string;
          last_error?: string | null;
          last_status?: number | null;
          status: string;
          subscription_id: string;
          updated_at?: string;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          event_id?: string;
          last_error?: string | null;
          last_status?: number | null;
          status?: string;
          subscription_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "web_push_deliveries_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "push_notification_events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "web_push_deliveries_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "web_push_subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      web_push_subscriptions: {
        Row: {
          auth: string;
          brand_id: string;
          created_at: string;
          device_name: string | null;
          endpoint: string;
          gone_at: string | null;
          id: string;
          last_error: string | null;
          last_failed_at: string | null;
          last_sent_at: string | null;
          p256dh: string;
          preferences: Json;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          auth: string;
          brand_id: string;
          created_at?: string;
          device_name?: string | null;
          endpoint: string;
          gone_at?: string | null;
          id?: string;
          last_error?: string | null;
          last_failed_at?: string | null;
          last_sent_at?: string | null;
          p256dh: string;
          preferences?: Json;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          auth?: string;
          brand_id?: string;
          created_at?: string;
          device_name?: string | null;
          endpoint?: string;
          gone_at?: string | null;
          id?: string;
          last_error?: string | null;
          last_failed_at?: string | null;
          last_sent_at?: string | null;
          p256dh?: string;
          preferences?: Json;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "web_push_subscriptions_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      whatsapp_integrations: {
        Row: {
          brand_id: string;
          business_phone: string | null;
          created_at: string;
          default_language: string;
          display_name: string | null;
          enabled: boolean;
          graph_api_version: string;
          id: string;
          last_inbound_at: string | null;
          phone_number_id: string | null;
          provider: string;
          updated_at: string;
          waba_id: string | null;
        };
        Insert: {
          brand_id: string;
          business_phone?: string | null;
          created_at?: string;
          default_language?: string;
          display_name?: string | null;
          enabled?: boolean;
          graph_api_version?: string;
          id?: string;
          last_inbound_at?: string | null;
          phone_number_id?: string | null;
          provider?: string;
          updated_at?: string;
          waba_id?: string | null;
        };
        Update: {
          brand_id?: string;
          business_phone?: string | null;
          created_at?: string;
          default_language?: string;
          display_name?: string | null;
          enabled?: boolean;
          graph_api_version?: string;
          id?: string;
          last_inbound_at?: string | null;
          phone_number_id?: string | null;
          provider?: string;
          updated_at?: string;
          waba_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "whatsapp_integrations_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      whatsapp_outbox: {
        Row: {
          attempts: number;
          brand_id: string;
          created_at: string;
          event_type: string;
          id: string;
          language: string;
          last_error: string | null;
          next_attempt_at: string;
          order_id: string | null;
          parameters: Json;
          provider_message_id: string | null;
          provider_status_at: string | null;
          recipient: string;
          status: string;
          template_name: string;
          updated_at: string;
        };
        Insert: {
          attempts?: number;
          brand_id: string;
          created_at?: string;
          event_type: string;
          id?: string;
          language: string;
          last_error?: string | null;
          next_attempt_at?: string;
          order_id?: string | null;
          parameters?: Json;
          provider_message_id?: string | null;
          provider_status_at?: string | null;
          recipient: string;
          status?: string;
          template_name: string;
          updated_at?: string;
        };
        Update: {
          attempts?: number;
          brand_id?: string;
          created_at?: string;
          event_type?: string;
          id?: string;
          language?: string;
          last_error?: string | null;
          next_attempt_at?: string;
          order_id?: string | null;
          parameters?: Json;
          provider_message_id?: string | null;
          provider_status_at?: string | null;
          recipient?: string;
          status?: string;
          template_name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "whatsapp_outbox_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "whatsapp_outbox_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      whatsapp_templates: {
        Row: {
          active: boolean;
          brand_id: string;
          created_at: string;
          event_type: string;
          id: string;
          language: string;
          meta_template_name: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          brand_id: string;
          created_at?: string;
          event_type: string;
          id?: string;
          language: string;
          meta_template_name: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          brand_id?: string;
          created_at?: string;
          event_type?: string;
          id?: string;
          language?: string;
          meta_template_name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "whatsapp_templates_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      whatsapp_webhook_events: {
        Row: {
          brand_id: string | null;
          event_key: string;
          event_kind: string;
          received_at: string;
        };
        Insert: {
          brand_id?: string | null;
          event_key: string;
          event_kind: string;
          received_at?: string;
        };
        Update: {
          brand_id?: string | null;
          event_key?: string;
          event_kind?: string;
          received_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "whatsapp_webhook_events_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      white_label_app_builds: {
        Row: {
          apk_object_key: string | null;
          apk_sha256: string | null;
          apk_size_bytes: number | null;
          apk_url: string | null;
          app_id: string;
          brand_id: string;
          build_token_expires_at: string | null;
          build_token_hash: string | null;
          completed_at: string | null;
          created_at: string;
          error_message: string | null;
          id: string;
          provider: string;
          provider_run_id: string | null;
          provider_run_url: string | null;
          release_notes: string | null;
          requested_by: string | null;
          started_at: string | null;
          status: string;
          validation_results: Json;
          version_code: number;
          version_name: string;
        };
        Insert: {
          apk_object_key?: string | null;
          apk_sha256?: string | null;
          apk_size_bytes?: number | null;
          apk_url?: string | null;
          app_id: string;
          brand_id: string;
          build_token_expires_at?: string | null;
          build_token_hash?: string | null;
          completed_at?: string | null;
          created_at?: string;
          error_message?: string | null;
          id?: string;
          provider?: string;
          provider_run_id?: string | null;
          provider_run_url?: string | null;
          release_notes?: string | null;
          requested_by?: string | null;
          started_at?: string | null;
          status?: string;
          validation_results?: Json;
          version_code: number;
          version_name: string;
        };
        Update: {
          apk_object_key?: string | null;
          apk_sha256?: string | null;
          apk_size_bytes?: number | null;
          apk_url?: string | null;
          app_id?: string;
          brand_id?: string;
          build_token_expires_at?: string | null;
          build_token_hash?: string | null;
          completed_at?: string | null;
          created_at?: string;
          error_message?: string | null;
          id?: string;
          provider?: string;
          provider_run_id?: string | null;
          provider_run_url?: string | null;
          release_notes?: string | null;
          requested_by?: string | null;
          started_at?: string | null;
          status?: string;
          validation_results?: Json;
          version_code?: number;
          version_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "white_label_app_builds_app_id_fkey";
            columns: ["app_id"];
            isOneToOne: false;
            referencedRelation: "white_label_apps";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "white_label_app_builds_app_id_fkey";
            columns: ["app_id"];
            isOneToOne: false;
            referencedRelation: "white_label_apps_public";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "white_label_app_builds_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      white_label_apps: {
        Row: {
          android_package: string;
          app_name: string;
          background_color: string;
          brand_id: string;
          created_at: string;
          firebase_android_app_id: string | null;
          firebase_config: Json | null;
          firebase_project_id: string | null;
          icon_url: string | null;
          id: string;
          last_error: string | null;
          latest_apk_url: string | null;
          latest_build_id: string | null;
          primary_color: string;
          provisioned_at: string | null;
          splash_logo_url: string | null;
          status: string;
          storefront_url: string;
          updated_at: string;
          version_code: number;
          version_name: string;
        };
        Insert: {
          android_package: string;
          app_name: string;
          background_color?: string;
          brand_id: string;
          created_at?: string;
          firebase_android_app_id?: string | null;
          firebase_config?: Json | null;
          firebase_project_id?: string | null;
          icon_url?: string | null;
          id?: string;
          last_error?: string | null;
          latest_apk_url?: string | null;
          latest_build_id?: string | null;
          primary_color?: string;
          provisioned_at?: string | null;
          splash_logo_url?: string | null;
          status?: string;
          storefront_url: string;
          updated_at?: string;
          version_code?: number;
          version_name?: string;
        };
        Update: {
          android_package?: string;
          app_name?: string;
          background_color?: string;
          brand_id?: string;
          created_at?: string;
          firebase_android_app_id?: string | null;
          firebase_config?: Json | null;
          firebase_project_id?: string | null;
          icon_url?: string | null;
          id?: string;
          last_error?: string | null;
          latest_apk_url?: string | null;
          latest_build_id?: string | null;
          primary_color?: string;
          provisioned_at?: string | null;
          splash_logo_url?: string | null;
          status?: string;
          storefront_url?: string;
          updated_at?: string;
          version_code?: number;
          version_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "white_label_apps_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      brand_public_addons: {
        Row: {
          addon_id: string | null;
          brand_id: string | null;
          public_settings: Json | null;
          status: string | null;
          version: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "brand_addons_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      brand_public_settings: {
        Row: {
          advance_allow_full_payment: boolean | null;
          advance_payment_enabled: boolean | null;
          advance_payment_percent: number | null;
          advance_payment_scope: string | null;
          announcement_audience: string | null;
          announcement_bg: string | null;
          announcement_bold: boolean | null;
          announcement_dismissible: boolean | null;
          announcement_enabled: boolean | null;
          announcement_fg: string | null;
          announcement_italic: boolean | null;
          announcement_scope: string | null;
          announcement_text_ar: string | null;
          announcement_text_en: string | null;
          back_in_stock_enabled: boolean | null;
          background_color: string | null;
          badge_accent: string | null;
          benefit_enabled: boolean | null;
          benefit_qr_url: string | null;
          best_sellers_title_ar: string | null;
          best_sellers_title_en: string | null;
          brand_id: string | null;
          brand_palette: Json | null;
          brand_story_enabled: boolean | null;
          brand_story_image_url: string | null;
          btn_checkout_bg: string | null;
          btn_checkout_fg: string | null;
          btn_primary_bg: string | null;
          btn_primary_fg: string | null;
          btn_secondary_bg: string | null;
          btn_secondary_fg: string | null;
          bundle_discount_percent: number | null;
          business_hours_ar: string | null;
          business_hours_en: string | null;
          business_name: string | null;
          card_enabled: boolean | null;
          cart_drawer_checkout_bg: string | null;
          cart_drawer_checkout_fg: string | null;
          catalog_inquiry_message_ar: string | null;
          catalog_inquiry_message_en: string | null;
          catalog_show_prices: boolean | null;
          category_banner_background_url: string | null;
          category_filters_enabled: boolean | null;
          cod_enabled: boolean | null;
          currency: string | null;
          default_tax_rate: number | null;
          delivery_enabled: boolean | null;
          delivery_estimate_ar: string | null;
          delivery_estimate_en: string | null;
          delivery_estimate_enabled: boolean | null;
          delivery_estimate_tailored_ar: string | null;
          delivery_estimate_tailored_en: string | null;
          delivery_fee: number | null;
          delivery_schedule: Json | null;
          digital_delivery_enabled: boolean | null;
          fabric_care_ar: string | null;
          fabric_care_en: string | null;
          favicon_url: string | null;
          fit_profiles: Json | null;
          font_family: string | null;
          font_url: string | null;
          footer_bg: string | null;
          footer_fg: string | null;
          footer_layout: string | null;
          footer_logo_size: number | null;
          footer_note: string | null;
          footer_show_payment_methods: boolean | null;
          global_sale_badges_enabled: boolean | null;
          header_bg: string | null;
          header_fg: string | null;
          header_glass: boolean | null;
          heading_color: string | null;
          hero_aspect_mobile: string | null;
          hero_height_desktop: string | null;
          hero_layout: string | null;
          hero_overlay_strength: number | null;
          hero_show_arrows: boolean | null;
          hero_title_align: string | null;
          hero_title_ar: string | null;
          hero_title_color: string | null;
          hero_title_color_v2: string | null;
          hero_title_en: string | null;
          hero_title_size: number | null;
          hero_video_fit: string | null;
          home_promo_cards: Json | null;
          homepage_editorial_sections: Json | null;
          invoice_inherit_brand_color: boolean | null;
          invoice_inherit_brand_font: boolean | null;
          link_color: string | null;
          logo_align: string | null;
          logo_size: number | null;
          logo_url: string | null;
          low_stock_threshold: number | null;
          menu_bg: string | null;
          menu_fg: string | null;
          menu_show_account: boolean | null;
          menu_show_home: boolean | null;
          menu_show_orders: boolean | null;
          menu_show_pages: boolean | null;
          menu_title_ar: string | null;
          menu_title_en: string | null;
          motion_enabled: boolean | null;
          new_arrivals_title_ar: string | null;
          new_arrivals_title_en: string | null;
          new_badge_days: number | null;
          newsletter_enabled: boolean | null;
          newsletter_title_ar: string | null;
          newsletter_title_en: string | null;
          opening_hours: Json | null;
          order_number_digits: number | null;
          order_number_prefix: string | null;
          orders_paused_until: string | null;
          pages: Json | null;
          pdp_gallery_aspect_ratio: string | null;
          pdp_image_zoom: boolean | null;
          pdp_layout: string | null;
          pickup_enabled: boolean | null;
          price_color: string | null;
          primary_color: string | null;
          product_card_aspect_ratio: string | null;
          product_card_color_dots: boolean | null;
          product_card_hover_image: boolean | null;
          product_card_quick_add: boolean | null;
          product_title_color: string | null;
          quick_view_enabled: boolean | null;
          recently_viewed_enabled: boolean | null;
          secondary_banner_parallax_breakpoint: number | null;
          secondary_banner_parallax_enabled: boolean | null;
          secondary_banner_parallax_mobile_enabled: boolean | null;
          shipping_returns_ar: string | null;
          shipping_returns_en: string | null;
          shipping_zones: Json | null;
          show_best_sellers: boolean | null;
          show_footer_name: boolean | null;
          show_header_name: boolean | null;
          show_hero_about: boolean | null;
          show_hero_title: boolean | null;
          show_new_arrivals: boolean | null;
          social_proof_enabled: boolean | null;
          socials: Json | null;
          store_country: string | null;
          store_modules: Json | null;
          store_vertical: string | null;
          storefront_accent_color: string | null;
          storefront_background_color: string | null;
          storefront_banner_size: string | null;
          storefront_design_version: number | null;
          storefront_font_ar: string | null;
          storefront_font_ar_url: string | null;
          storefront_font_en: string | null;
          storefront_font_en_url: string | null;
          storefront_home_layout: string | null;
          storefront_loader_text_ar: string | null;
          storefront_loader_text_en: string | null;
          storefront_mode: string | null;
          storefront_radius: string | null;
          storefront_text_color: string | null;
          storefront_typography: Json | null;
          text_color: string | null;
          trending_banner_background_url: string | null;
          trust_badges: Json | null;
          trust_bar_enabled: boolean | null;
          trust_bar_position: string | null;
          vat_inclusive: boolean | null;
          whatsapp_enabled: boolean | null;
          whatsapp_number: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "business_settings_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      mobile_app_releases_public: {
        Row: {
          app_key: string | null;
          artifact_url: string | null;
          build_number: number | null;
          created_at: string | null;
          id: string | null;
          install_method: string | null;
          platform: string | null;
          release_notes: string | null;
          sha256: string | null;
          size_bytes: number | null;
          version_name: string | null;
        };
        Insert: {
          app_key?: string | null;
          artifact_url?: string | null;
          build_number?: number | null;
          created_at?: string | null;
          id?: string | null;
          install_method?: string | null;
          platform?: string | null;
          release_notes?: string | null;
          sha256?: string | null;
          size_bytes?: number | null;
          version_name?: string | null;
        };
        Update: {
          app_key?: string | null;
          artifact_url?: string | null;
          build_number?: number | null;
          created_at?: string | null;
          id?: string | null;
          install_method?: string | null;
          platform?: string | null;
          release_notes?: string | null;
          sha256?: string | null;
          size_bytes?: number | null;
          version_name?: string | null;
        };
        Relationships: [];
      };
      white_label_app_builds_public: {
        Row: {
          apk_sha256: string | null;
          apk_size_bytes: number | null;
          apk_url: string | null;
          app_id: string | null;
          brand_id: string | null;
          completed_at: string | null;
          created_at: string | null;
          error_message: string | null;
          id: string | null;
          provider: string | null;
          provider_run_id: string | null;
          provider_run_url: string | null;
          release_notes: string | null;
          started_at: string | null;
          status: string | null;
          validation_results: Json | null;
          version_code: number | null;
          version_name: string | null;
        };
        Insert: {
          apk_sha256?: string | null;
          apk_size_bytes?: number | null;
          apk_url?: string | null;
          app_id?: string | null;
          brand_id?: string | null;
          completed_at?: string | null;
          created_at?: string | null;
          error_message?: string | null;
          id?: string | null;
          provider?: string | null;
          provider_run_id?: string | null;
          provider_run_url?: string | null;
          release_notes?: string | null;
          started_at?: string | null;
          status?: string | null;
          validation_results?: Json | null;
          version_code?: number | null;
          version_name?: string | null;
        };
        Update: {
          apk_sha256?: string | null;
          apk_size_bytes?: number | null;
          apk_url?: string | null;
          app_id?: string | null;
          brand_id?: string | null;
          completed_at?: string | null;
          created_at?: string | null;
          error_message?: string | null;
          id?: string | null;
          provider?: string | null;
          provider_run_id?: string | null;
          provider_run_url?: string | null;
          release_notes?: string | null;
          started_at?: string | null;
          status?: string | null;
          validation_results?: Json | null;
          version_code?: number | null;
          version_name?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "white_label_app_builds_app_id_fkey";
            columns: ["app_id"];
            isOneToOne: false;
            referencedRelation: "white_label_apps";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "white_label_app_builds_app_id_fkey";
            columns: ["app_id"];
            isOneToOne: false;
            referencedRelation: "white_label_apps_public";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "white_label_app_builds_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
      white_label_apps_public: {
        Row: {
          android_package: string | null;
          app_name: string | null;
          background_color: string | null;
          brand_id: string | null;
          created_at: string | null;
          icon_url: string | null;
          id: string | null;
          latest_apk_url: string | null;
          latest_build_id: string | null;
          primary_color: string | null;
          provisioned_at: string | null;
          splash_logo_url: string | null;
          status: string | null;
          storefront_url: string | null;
          updated_at: string | null;
          version_code: number | null;
          version_name: string | null;
        };
        Insert: {
          android_package?: string | null;
          app_name?: string | null;
          background_color?: string | null;
          brand_id?: string | null;
          created_at?: string | null;
          icon_url?: string | null;
          id?: string | null;
          latest_apk_url?: string | null;
          latest_build_id?: string | null;
          primary_color?: string | null;
          provisioned_at?: string | null;
          splash_logo_url?: string | null;
          status?: string | null;
          storefront_url?: string | null;
          updated_at?: string | null;
          version_code?: number | null;
          version_name?: string | null;
        };
        Update: {
          android_package?: string | null;
          app_name?: string | null;
          background_color?: string | null;
          brand_id?: string | null;
          created_at?: string | null;
          icon_url?: string | null;
          id?: string | null;
          latest_apk_url?: string | null;
          latest_build_id?: string | null;
          primary_color?: string | null;
          provisioned_at?: string | null;
          splash_logo_url?: string | null;
          status?: string | null;
          storefront_url?: string | null;
          updated_at?: string | null;
          version_code?: number | null;
          version_name?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "white_label_apps_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: true;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      activate_storefront_membership: {
        Args: { p_brand_slug: string; p_name?: string; p_phone?: string };
        Returns: Json;
      };
      activate_white_label_build: {
        Args: { p_build_id: string };
        Returns: undefined;
      };
      advance_customer_is_returning: {
        Args: { p_brand_id: string; p_customer_id: string };
        Returns: boolean;
      };
      advance_customer_is_returning_rpc: {
        Args: { p_brand_slug: string };
        Returns: boolean;
      };
      advance_order_after_parcels: {
        Args: { p_expected_stage: string; p_order_id: string };
        Returns: Json;
      };
      advance_default_rules: {
        Args: { p_percent: number; p_scope: string };
        Returns: Json;
      };
      advance_full_payment_rules: { Args: never; Returns: Json };
      advance_rules_due: {
        Args: { p_order_id: string; p_rules: Json };
        Returns: number;
      };
      advance_rules_for_brand: { Args: { p_brand_id: string }; Returns: Json };
      amend_order_line_details: {
        Args: {
          p_item_id: string;
          p_note?: string;
          p_request_id?: string;
          p_values: Json;
        };
        Returns: Json;
      };
      apply_bom_to_all_products: {
        Args: {
          p_brand_id: string;
          p_direct_packaging_cost: number;
          p_lines: Json;
        };
        Returns: number;
      };
      apply_booking_discount: {
        Args: { p_booking_id: string };
        Returns: number;
      };
      apply_booking_options: {
        Args: {
          p_booking_id: string;
          p_explicit: boolean;
          p_parent_item_id: string;
          p_product_id: string;
          p_selected: Json;
        };
        Returns: number;
      };
      apply_brand_vertical_change: {
        Args: {
          p_add_categories?: Json;
          p_brand_id: string;
          p_disable_addons?: string[];
          p_installed_addons?: string[];
          p_reason: string;
          p_remove_category_ids?: string[];
          p_to_vertical: string;
        };
        Returns: Json;
      };
      apply_inventory_movement: {
        Args: {
          p_actor_id?: string;
          p_brand_id: string;
          p_delta: number;
          p_idempotency_key: string;
          p_location: string;
          p_note?: string;
          p_reason: string;
          p_reference_id: string;
          p_reference_type: string;
          p_variant_id: string;
        };
        Returns: {
          actor_id: string | null;
          balance_after: number;
          brand_id: string;
          created_at: string;
          delta: number;
          id: string;
          idempotency_key: string;
          location: string;
          note: string | null;
          reason: string;
          reference_id: string | null;
          reference_type: string | null;
          variant_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "inventory_movements";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      apply_order_gift: {
        Args: { p_gift: Json; p_order_id: string };
        Returns: number;
      };
      apply_stock_count: { Args: { p_count_id: string }; Returns: Json };
      apply_store_offers: {
        Args: { p_country: string; p_fulfillment: string; p_order_id: string };
        Returns: Json;
      };
      apply_whatsapp_delivery_status: {
        Args: {
          p_error?: string;
          p_provider_message_id: string;
          p_status: string;
          p_status_at: string;
        };
        Returns: string;
      };
      approve_benefit_payment: { Args: { p_order_id: string }; Returns: Json };
      approve_gift_card_purchase: {
        Args: { p_purchase_id: string };
        Returns: Json;
      };
      archive_gift_addon: { Args: { p_id: string }; Returns: undefined };
      assert_booking_items_notice: {
        Args: { p_brand_id: string; p_items: Json; p_starts_at: string };
        Returns: undefined;
      };
      assert_booking_services_free: {
        Args: { p_booking_id: string };
        Returns: undefined;
      };
      assign_order_courier: {
        Args: { p_courier_id: string; p_order_id: string };
        Returns: undefined;
      };
      assign_order_pickup_partner: {
        Args: { p_order_id: string; p_partner_id: string };
        Returns: undefined;
      };
      assign_variant_codes: {
        Args: { p_fill_partner_codes?: boolean; p_items: Json };
        Returns: Json;
      };
      attach_order_transfer_receipt: {
        Args: { p_invoice_token: string; p_receipt_id: string };
        Returns: Json;
      };
      award_past_order_loyalty_points: {
        Args: { p_brand_id: string };
        Returns: Json;
      };
      booking_calendar_feed: { Args: { p_token: string }; Returns: Json };
      begin_order_tap_refund: {
        Args: { p_amount: number; p_note?: string; p_order_id: string; p_request_id?: string };
        Returns: Json;
      };
      booking_day_state: {
        Args: {
          p_day: string;
          p_except?: string;
          p_settings: Database["public"]["Tables"]["booking_settings"]["Row"];
          p_staff?: boolean;
        };
        Returns: {
          remaining: number;
          state: string;
        }[];
      };
      booking_day_state_for: {
        Args: {
          p_day: string;
          p_except: string;
          p_governed?: boolean;
          p_notice_hours: number;
          p_settings: Database["public"]["Tables"]["booking_settings"]["Row"];
          p_staff: boolean;
        };
        Returns: {
          remaining: number;
          state: string;
        }[];
      };
      booking_expand_product_ids: {
        Args: { p_brand_id: string; p_ids: string[] };
        Returns: string[];
      };
      booking_is_governed: { Args: { p_booking_id: string }; Returns: boolean };
      booking_items_all_governed: {
        Args: { p_brand_id: string; p_items: Json };
        Returns: boolean;
      };
      booking_items_notice_hours: {
        Args: { p_brand_id: string; p_items: Json };
        Returns: number;
      };
      booking_places_taken: {
        Args: { p_brand_id: string; p_day: string; p_except?: string };
        Returns: number;
      };
      booking_rule_items: {
        Args: { p_brand_id: string; p_items: Json };
        Returns: Json;
      };
      booking_service_free_starts: {
        Args: {
          p_day: string;
          p_duration_minutes: number;
          p_product_id: string;
          p_settings: Database["public"]["Tables"]["booking_settings"]["Row"];
        };
        Returns: {
          free: boolean;
          reason: string;
          start_time: string;
        }[];
      };
      booking_service_has_room: {
        Args: {
          p_brand_id: string;
          p_day: string;
          p_end: string;
          p_except?: string;
          p_product_id: string;
          p_quantity?: number;
          p_start: string;
        };
        Returns: boolean;
      };
      booking_service_units_used: {
        Args: {
          p_brand_id: string;
          p_day: string;
          p_end: string;
          p_except?: string;
          p_product_id: string;
          p_start: string;
        };
        Returns: number;
      };
      booking_travel_fee: {
        Args: { p_area_code: string; p_brand_id: string };
        Returns: number;
      };
      booking_window: {
        Args: {
          p_day: string;
          p_duration_minutes: number;
          p_settings: Database["public"]["Tables"]["booking_settings"]["Row"];
          p_start: string;
        };
        Returns: {
          ends_at: string;
          starts_at: string;
        }[];
      };
      booking_windows_overlap: {
        Args: {
          p_buffer_minutes: number;
          p_end_a: string;
          p_end_b: string;
          p_start_a: string;
          p_start_b: string;
        };
        Returns: boolean;
      };
      bookings_enabled: { Args: { p_brand_id: string }; Returns: boolean };
      brand_highest_code_number: {
        Args: { p_brand_id: string };
        Returns: number;
      };
      brand_staff_two_factor: {
        Args: { p_brand_id: string };
        Returns: {
          user_id: string;
        }[];
      };
      can_access_brand: { Args: { _brand_id: string }; Returns: boolean };
      can_view_brand_costs: { Args: { _brand_id: string }; Returns: boolean };
      cancel_gift_card_purchase: {
        Args: { p_purchase_id: string; p_reason: string };
        Returns: Json;
      };
      cancel_stock_count: { Args: { p_count_id: string }; Returns: undefined };
      cash_account_type_for_payment: {
        Args: { p_payment_method: string };
        Returns: string;
      };
      catalog_option_values: { Args: { p_terms: string[] }; Returns: string[] };
      category_product_on_sale: {
        Args: { p_product_id: string };
        Returns: boolean;
      };
      check_registered_customer_exists: {
        Args: { p_brand_id: string; p_email: string; p_phone: string };
        Returns: boolean;
      };
      claim_gift_card_purchase_events: {
        Args: { p_limit?: number };
        Returns: Json;
      };
      claim_order_email_event: {
        Args: { p_event_id: string };
        Returns: {
          event_type: string;
          language: string;
          order_id: string;
        }[];
      };
      claim_scheduled_run: {
        Args: { p_cron: string; p_run_minute: string };
        Returns: boolean;
      };
      claim_whatsapp_outbox_event: {
        Args: { p_event_id: string };
        Returns: {
          brand_id: string;
          event_id: string;
          graph_api_version: string;
          language: string;
          parameters: Json;
          phone_number_id: string;
          recipient: string;
          template_name: string;
        }[];
      };
      clean_seo_text: {
        Args: { p_max: number; p_value: string };
        Returns: string;
      };
      complete_first_sign_in_password_change: { Args: never; Returns: boolean };
      consume_api_quota: {
        Args: { p_action: string; p_limit: number; p_window_minutes: number };
        Returns: boolean;
      };
      copy_brand_packaging_bom_to_product: {
        Args: { p_brand_id: string; p_product_id: string };
        Returns: undefined;
      };
      correct_order_parcel_tracking: {
        Args: {
          p_carrier?: string;
          p_parcel_id: string;
          p_tracking_number?: string;
          p_tracking_url?: string;
        };
        Returns: undefined;
      };
      courier_can_read_address: {
        Args: { p_address_id: string; p_customer_id: string };
        Returns: boolean;
      };
      courier_can_read_customer: {
        Args: { p_customer_id: string };
        Returns: boolean;
      };
      courier_can_read_order: { Args: { p_order_id: string }; Returns: boolean };
      courier_complete_delivery: {
        Args: {
          p_collected_amount?: number;
          p_notes?: string;
          p_order_id: string;
        };
        Returns: Json;
      };
      courier_update_delivery:
        | {
            Args: {
              p_cod_collected: boolean;
              p_collected_amount?: number;
              p_courier_id: string;
              p_notes?: string;
              p_order_id: string;
            };
            Returns: Json;
          }
        | {
            Args: {
              p_cod_amount?: number;
              p_cod_collected?: boolean;
              p_notes?: string;
              p_order_id: string;
              p_status: string;
            };
            Returns: Json;
          };
      create_booking_order: { Args: { p_booking_id: string }; Returns: string };
      create_customer_push_campaign: {
        Args: {
          p_body: string;
          p_brand_id: string;
          p_customer_id?: string;
          p_target_url?: string;
          p_title: string;
        };
        Returns: string;
      };
      create_gift_card_purchase: {
        Args: {
          p_amount: number;
          p_buyer: Json;
          p_method: string;
          p_receipt_id?: string;
          p_slug: string;
          p_user_id?: string;
        };
        Returns: Json;
      };
      create_order_alteration: {
        Args: {
          p_changes: Json;
          p_customer_charge: number;
          p_expected_at: string;
          p_kind: string;
          p_made_by: string;
          p_note: string;
          p_po_id: string;
          p_request_id: string;
          p_source_item_id: string;
          p_supplier_cost: number;
          p_vendor_id: string;
        };
        Returns: Json;
      };
      create_staff_booking: {
        Args: {
          p_allow_overbook?: boolean;
          p_brand_id: string;
          p_customer: Json;
          p_day: string;
          p_duration_minutes: number;
          p_items: Json;
          p_location?: Json;
          p_notes?: string;
          p_source?: string;
          p_start: string;
          p_status?: string;
        };
        Returns: {
          brand_id: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          confirmed_at: string | null;
          confirmed_by: string | null;
          created_at: string;
          created_by: string | null;
          customer_email: string | null;
          customer_id: string | null;
          customer_name: string | null;
          customer_phone: string | null;
          deposit_amount: number | null;
          discount_amount: number;
          discount_label_ar: string | null;
          discount_label_en: string | null;
          discount_offer_id: string | null;
          discount_rule_id: string | null;
          ends_at: string;
          event_date: string;
          hold_expires_at: string | null;
          hold_token: string | null;
          id: string;
          late_payment_slot_taken_at: string | null;
          location: Json;
          notes: string | null;
          order_id: string | null;
          reference: string;
          source: string;
          starts_at: string;
          status: string;
          total: number;
          travel_fee: number | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "bookings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_tenant_with_defaults: {
        Args: {
          p_business_type?: string;
          p_name_ar: string;
          p_name_en: string;
          p_owner_id: string;
          p_primary_color: string;
          p_slug: string;
        };
        Returns: string;
      };
      create_tenant_with_defaults_v2: {
        Args: {
          p_brand_palette?: Json;
          p_business_type?: string;
          p_name_ar: string;
          p_name_en: string;
          p_owner_id: string;
          p_slug: string;
          p_store_vertical?: string;
          p_storefront_accent_color?: string;
          p_storefront_background_color?: string;
          p_storefront_font_ar?: string;
          p_storefront_font_en?: string;
          p_storefront_radius?: string;
          p_template_defaults?: Json;
        };
        Returns: string;
      };
      current_brand_id: { Args: never; Returns: string };
      delete_brand: {
        Args: { p_brand_id: string; p_hard?: boolean };
        Returns: Json;
      };
      delete_brand_customers: {
        Args: { p_brand_id: string; p_customer_ids: string[] };
        Returns: Json;
      };
      delete_category: { Args: { p_id: string }; Returns: Json };
      delete_expired_shared_carts: { Args: never; Returns: number };
      delete_integration_credential: {
        Args: { p_brand_id: string; p_id: string };
        Returns: boolean;
      };
      delete_old_storefront_sessions: { Args: never; Returns: number };
      delivery_time_problem: {
        Args: {
          p_date: string;
          p_fulfillment: string;
          p_now?: string;
          p_schedule: Json;
          p_slot: string;
        };
        Returns: string;
      };
      dispatch_order_email_event: {
        Args: { p_event_id: string };
        Returns: undefined;
      };
      enqueue_due_gift_sends: { Args: never; Returns: number };
      enqueue_order_email_event: {
        Args: { p_brand_id: string; p_event_type: string; p_order_id: string };
        Returns: undefined;
      };
      enqueue_order_whatsapp_event: {
        Args: { p_event_type: string; p_order_id: string };
        Returns: undefined;
      };
      ensure_brand_business_settings: {
        Args: { p_brand_id: string };
        Returns: {
          address: string | null;
          admin_typography: Json;
          advance_allow_full_payment: boolean;
          advance_payment_enabled: boolean;
          advance_payment_percent: number;
          advance_payment_scope: string;
          announcement_audience: string;
          announcement_bg: string;
          announcement_bold: boolean;
          announcement_dismissible: boolean;
          announcement_enabled: boolean;
          announcement_fg: string;
          announcement_italic: boolean;
          announcement_scope: string;
          announcement_text_ar: string | null;
          announcement_text_en: string | null;
          back_in_stock_enabled: boolean;
          background_color: string;
          badge_accent: string | null;
          benefit_account_number: string | null;
          benefit_enabled: boolean;
          benefit_processing_fee: number;
          benefit_qr_url: string | null;
          best_sellers_title_ar: string | null;
          best_sellers_title_en: string | null;
          bom_enabled: boolean | null;
          brand_id: string;
          brand_palette: Json;
          brand_story_enabled: boolean;
          brand_story_image_url: string | null;
          btn_checkout_bg: string | null;
          btn_checkout_fg: string | null;
          btn_primary_bg: string | null;
          btn_primary_fg: string | null;
          btn_secondary_bg: string | null;
          btn_secondary_fg: string | null;
          bundle_discount_percent: number | null;
          business_hours_ar: string | null;
          business_hours_en: string | null;
          business_name: string;
          card_enabled: boolean;
          card_processing_fee: number;
          card_public_key: string | null;
          card_secret_key: string | null;
          cart_drawer_checkout_bg: string | null;
          cart_drawer_checkout_fg: string | null;
          catalog_inquiry_message_ar: string | null;
          catalog_inquiry_message_en: string | null;
          catalog_show_prices: boolean;
          category_banner_background_url: string | null;
          category_filters_enabled: boolean;
          cod_enabled: boolean;
          courier_out_for_delivery_message_ar: string | null;
          courier_out_for_delivery_message_en: string | null;
          created_at: string;
          currency: string;
          default_tax_rate: number;
          delivery_enabled: boolean;
          delivery_estimate_ar: string | null;
          delivery_estimate_en: string | null;
          delivery_estimate_enabled: boolean | null;
          delivery_estimate_tailored_ar: string | null;
          delivery_estimate_tailored_en: string | null;
          delivery_fee: number;
          delivery_schedule: Json;
          digital_delivery_enabled: boolean;
          display_currencies: string[];
          email: string | null;
          email_footer_ar: string | null;
          email_footer_en: string | null;
          email_intro_ar: string | null;
          email_intro_en: string | null;
          email_sender_name: string | null;
          fabric_care_ar: string | null;
          fabric_care_en: string | null;
          favicon_url: string | null;
          fit_profiles: Json | null;
          font_family: string;
          font_size: number;
          font_url: string | null;
          footer_bg: string | null;
          footer_fg: string | null;
          footer_layout: string;
          footer_logo_size: number | null;
          footer_note: string | null;
          footer_show_payment_methods: boolean;
          global_sale_badges_enabled: boolean;
          header_bg: string | null;
          header_fg: string | null;
          header_glass: boolean | null;
          heading_color: string | null;
          hero_aspect_mobile: string;
          hero_height_desktop: string;
          hero_layout: string;
          hero_overlay_strength: number;
          hero_show_arrows: boolean;
          hero_title_align: string;
          hero_title_ar: string | null;
          hero_title_color: string | null;
          hero_title_color_v2: string | null;
          hero_title_en: string | null;
          hero_title_size: number;
          hero_video_fit: string | null;
          home_promo_cards: Json;
          homepage_editorial_sections: Json;
          invoice_arabic_font_family: string | null;
          invoice_divider_color: string | null;
          invoice_inherit_brand_color: boolean;
          invoice_inherit_brand_font: boolean;
          invoice_secondary_color: string | null;
          invoice_show_business_details: boolean;
          invoice_show_business_name: boolean | null;
          invoice_show_customer_contact: boolean;
          invoice_show_fulfillment: boolean;
          invoice_show_notes: boolean;
          invoice_show_terms: boolean | null;
          invoice_status_paid_color: string | null;
          invoice_status_progress_color: string | null;
          invoice_status_unpaid_color: string | null;
          invoice_table_header_bg: string | null;
          invoice_table_header_fg: string | null;
          invoice_template: string;
          invoice_terms_ar: string | null;
          invoice_terms_en: string | null;
          invoice_title_ar: string | null;
          invoice_title_en: string | null;
          link_color: string | null;
          logo_align: string;
          logo_height: number;
          logo_size: number;
          logo_url: string | null;
          logo_width: number;
          logo_x: number;
          logo_y: number;
          low_stock_threshold: number;
          menu_bg: string | null;
          menu_fg: string | null;
          menu_show_account: boolean;
          menu_show_home: boolean;
          menu_show_orders: boolean;
          menu_show_pages: boolean;
          menu_title_ar: string | null;
          menu_title_en: string | null;
          motion_enabled: boolean;
          new_arrivals_title_ar: string | null;
          new_arrivals_title_en: string | null;
          new_badge_days: number;
          newsletter_enabled: boolean;
          newsletter_title_ar: string | null;
          newsletter_title_en: string | null;
          next_invoice_number: number;
          offers_alterations: boolean;
          offers_combine: string;
          opening_hours: Json;
          order_number_digits: number | null;
          order_number_prefix: string | null;
          orders_paused_until: string | null;
          pages: Json;
          pdp_gallery_aspect_ratio: string;
          pdp_image_zoom: boolean;
          pdp_layout: string;
          phone: string | null;
          pickup_enabled: boolean;
          price_color: string | null;
          primary_color: string;
          product_card_aspect_ratio: string | null;
          product_card_color_dots: boolean;
          product_card_hover_image: boolean;
          product_card_quick_add: boolean;
          product_title_color: string | null;
          quick_view_enabled: boolean;
          recently_viewed_enabled: boolean;
          review_reward_points: boolean;
          review_reward_promo_id: string | null;
          secondary_banner_parallax_breakpoint: number;
          secondary_banner_parallax_enabled: boolean;
          secondary_banner_parallax_mobile_enabled: boolean;
          shipping_returns_ar: string | null;
          shipping_returns_en: string | null;
          shipping_zones: Json;
          show_best_sellers: boolean;
          show_footer_name: boolean;
          show_header_name: boolean;
          show_hero_about: boolean;
          show_hero_title: boolean;
          show_new_arrivals: boolean;
          social_proof_enabled: boolean;
          socials: Json;
          store_modules: Json;
          store_vertical: string;
          storefront_accent_color: string | null;
          storefront_background_color: string | null;
          storefront_banner_size: string;
          storefront_design_version: number;
          storefront_font_ar: string;
          storefront_font_ar_url: string | null;
          storefront_font_en: string;
          storefront_font_en_url: string | null;
          storefront_home_layout: string | null;
          storefront_loader_text_ar: string | null;
          storefront_loader_text_en: string | null;
          storefront_mode: string;
          storefront_radius: string | null;
          storefront_text_color: string | null;
          storefront_typography: Json;
          text_color: string;
          trending_banner_background_url: string | null;
          trust_badges: Json | null;
          trust_bar_enabled: boolean;
          trust_bar_position: string;
          updated_at: string;
          user_id: string | null;
          vat_inclusive: boolean;
          vat_number: string | null;
          whatsapp_enabled: boolean;
          whatsapp_number: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "business_settings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      ensure_cash_flow_accounts: {
        Args: { p_brand_id: string };
        Returns: undefined;
      };
      expand_booking_packages: {
        Args: { p_booking_id: string };
        Returns: undefined;
      };
      expenses_materialize_recurring: {
        Args: { p_expense?: string };
        Returns: number;
      };
      expenses_recurring_date: {
        Args: { p_period: string; p_start: string; p_step: number };
        Returns: string;
      };
      expenses_recurring_today: { Args: never; Returns: string };
      expire_gift_card_purchases: { Args: never; Returns: number };
      expire_loyalty_points: { Args: never; Returns: number };
      finish_gift_card_purchase_event: {
        Args: {
          p_customer_done?: boolean;
          p_error?: string;
          p_event_id: string;
          p_gift_sent?: boolean;
          p_store_done?: boolean;
        };
        Returns: undefined;
      };
      finish_order_tap_refund: {
        Args: {
          p_failure?: string;
          p_ok: boolean;
          p_provider_refund_id?: string;
          p_provider_status?: string;
          p_refund_id: string;
        };
        Returns: Json;
      };
      format_currency_amount: {
        Args: { p_amount: number; p_currency: string };
        Returns: string;
      };
      format_localized_order_status: {
        Args: {
          p_fulfillment_status: string;
          p_payment_status: string;
          p_status: string;
        };
        Returns: string;
      };
      get_booking_availability: {
        Args: { p_brand_id: string; p_from: string; p_to: string };
        Returns: {
          day: string;
          remaining: number;
          state: string;
        }[];
      };
      get_booking_discounts: {
        Args: { p_brand_id: string };
        Returns: {
          event_from: string;
          event_to: string;
          id: string;
          kind: string;
          max_days: number;
          min_days: number;
          name_ar: string;
          name_en: string;
          product_ids: string[];
          requires_product_ids: string[];
          stackable: boolean;
          valid_from: string;
          valid_to: string;
          value: number;
          weekdays: number[];
        }[];
      };
      get_brand_categories_with_counts: {
        Args: { p_brand_id: string };
        Returns: {
          id: string;
          image_url: string;
          is_active: boolean;
          is_smart: boolean;
          menu_icon_url: string;
          name_ar: string;
          name_en: string;
          parent_id: string;
          product_count: number;
          slug: string;
          sort_order: number;
          total_product_count: number;
        }[];
      };
      get_courier_delivery_message: {
        Args: { p_order_id: string };
        Returns: Json;
      };
      get_decrypted_instagram_token: {
        Args: { p_brand_id: string };
        Returns: {
          access_token: string;
          expires_at: string;
          instagram_user_id: string;
          instagram_username: string;
          last_refreshed_at: string;
        }[];
      };
      get_instagram_connection_status: {
        Args: { p_brand_id: string };
        Returns: {
          days_until_expiry: number;
          expires_at: string;
          instagram_user_id: string;
          instagram_username: string;
          is_active: boolean;
          is_connected: boolean;
          last_refreshed_at: string;
          refresh_error: string;
        }[];
      };
      get_integration_credential_secret: {
        Args: { p_brand_id: string; p_provider: string };
        Returns: {
          api_key: string;
          base_url: string;
          is_active: boolean;
          webhook_secret: string;
        }[];
      };
      get_onboarding_active_price: { Args: never; Returns: string };
      get_product_recent_purchase_count: {
        Args: { p_brand_slug: string; p_product_id: string };
        Returns: number;
      };
      get_public_benefit_settings: {
        Args: { p_brand_id: string };
        Returns: {
          benefit_account_number: string;
        }[];
      };
      get_public_booking_rules: { Args: { p_brand_id: string }; Returns: Json };
      get_public_branches: {
        Args: { p_brand_id: string };
        Returns: {
          id: string;
          location_ar: string;
          location_en: string;
          name_ar: string;
          name_en: string;
          notes_ar: string;
          notes_en: string;
        }[];
      };
      get_public_order_review: {
        Args: { p_token: string };
        Returns: {
          brand_logo_url: string;
          brand_name: string;
          brand_whatsapp_number: string;
          currency: string;
          customer_name: string;
          invoice_number: number;
          order_number_digits: number;
          order_number_prefix: string;
          reward_code: string;
          reward_discount_type: string;
          reward_discount_value: number;
          reward_points: number;
          state: string;
        }[];
      };
      get_service_availability: {
        Args: {
          p_brand_id: string;
          p_duration_minutes?: number;
          p_from: string;
          p_product_ids: string[];
          p_to: string;
        };
        Returns: {
          day: string;
          product_id: string;
          remaining: number;
          state: string;
        }[];
      };
      get_service_free_starts: {
        Args: {
          p_brand_id: string;
          p_day: string;
          p_duration_minutes: number;
          p_product_ids: string[];
        };
        Returns: {
          free: boolean;
          reason: string;
          start_time: string;
        }[];
      };
      get_shared_cart_by_code: {
        Args: { _code: string };
        Returns: {
          brand_id: string | null;
          brand_slug: string;
          code: string;
          created_at: string;
          expires_at: string;
          id: string;
          items: Json;
        }[];
        SetofOptions: {
          from: "*";
          to: "shared_carts";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      get_storefront_best_sellers: {
        Args: { p_brand_slug: string; p_limit?: number };
        Returns: {
          product_id: string;
          units_sold: number;
        }[];
      };
      get_storefront_page_data: {
        Args: { p_brand_slug: string };
        Returns: Json;
      };
      get_storefront_trending: {
        Args: { p_brand_slug: string; p_limit?: number };
        Returns: {
          engagement_score: number;
          manually_featured: boolean;
          product_id: string;
        }[];
      };
      gift_card_balance_for_checkout: {
        Args: { p_code: string; p_slug: string };
        Returns: Json;
      };
      gift_card_code_typed: { Args: { p_code: string }; Returns: string };
      gift_card_design_clean: {
        Args: { p_brand_id: string; p_design: Json };
        Returns: Json;
      };
      gift_card_font_choice: {
        Args: {
          p_brand_id: string;
          p_lang: string;
          p_own: boolean;
          p_value: Json;
        };
        Returns: Json;
      };
      gift_card_issue_internal: {
        Args: {
          p_amount: number;
          p_brand_id: string;
          p_by: string;
          p_expires_on: string;
          p_note: string;
          p_paid_with: string;
          p_purchaser_name: string;
          p_recipient_name: string;
          p_source_order_id: string;
        };
        Returns: {
          balance: number;
          brand_id: string;
          code: string;
          currency: string;
          expires_on: string | null;
          id: string;
          initial_amount: number;
          issued_at: string;
          issued_by: string | null;
          note: string | null;
          opened_at: string | null;
          paid_with: string | null;
          purchaser_name: string | null;
          recipient_name: string | null;
          share_token: string;
          source_order_id: string | null;
          status: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "gift_cards";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      gift_card_product_photo: {
        Args: { p_image_url: string; p_media: Json };
        Returns: string;
      };
      gift_card_staff: { Args: { p_brand_id: string }; Returns: boolean };
      gift_card_store_photos: {
        Args: { p_brand_id: string };
        Returns: string[];
      };
      gift_card_take_on_order: {
        Args: {
          p_amount: number;
          p_by: string;
          p_code: string;
          p_order_id: string;
        };
        Returns: Json;
      };
      gift_item_cost: {
        Args: { p_addon_id: string; p_brand_id: string };
        Returns: number;
      };
      gift_order_options: { Args: { p_brand_id: string }; Returns: Json };
      has_permission: { Args: { p_permission: string }; Returns: boolean };
      has_storefront_membership: {
        Args: { p_brand_slug: string };
        Returns: boolean;
      };
      hold_booking: {
        Args: {
          p_brand_id: string;
          p_customer: Json;
          p_day: string;
          p_duration_minutes: number;
          p_items: Json;
          p_location?: Json;
          p_notes?: string;
          p_start: string;
        };
        Returns: Json;
      };
      incubator_code_color_key: { Args: { p_color: string }; Returns: string };
      incubator_code_model_serial: {
        Args: { p_color: string; p_incubator_id: string; p_product_id: string };
        Returns: number;
      };
      incubator_code_size: { Args: { p_size: string }; Returns: string };
      incubator_code_sort_name: { Args: { p_name: string }; Returns: string };
      incubator_piece_code: {
        Args: { p_incubator_id: string; p_variant_id: string };
        Returns: string;
      };
      incubator_summaries: {
        Args: { p_brand_id: string; p_today?: string; p_tz?: string };
        Returns: {
          commission: number;
          due: number;
          gross: number;
          incubator_id: string;
          last_settlement: string;
          net: number;
          next_settlement: string;
          overdue: number;
          paid: number;
          sold_units: number;
          stock_value: number;
          units: number;
        }[];
      };
      incubator_transfer_add_item: {
        Args: {
          p_previous_code: string;
          p_quantity: number;
          p_transfer: Database["public"]["Tables"]["incubator_transfers"]["Row"];
          p_variant_id: string;
        };
        Returns: undefined;
      };
      incubator_transfer_caller_may: {
        Args: { p_brand_id: string };
        Returns: boolean;
      };
      incubator_transfer_check_items: {
        Args: { p_items: Json };
        Returns: undefined;
      };
      incubator_transfer_open: {
        Args: {
          p_brand_id: string;
          p_from: string;
          p_kind: string;
          p_notes: string;
          p_to: string;
        };
        Returns: {
          brand_id: string;
          created_at: string;
          created_by: string | null;
          from_incubator_id: string | null;
          id: string;
          kind: string;
          notes: string | null;
          number: number;
          pieces: number;
          to_incubator_id: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "incubator_transfers";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      is_active: { Args: never; Returns: boolean };
      is_admin: { Args: never; Returns: boolean };
      is_brand_admin: { Args: never; Returns: boolean };
      is_super_admin: { Args: never; Returns: boolean };
      is_tenant_subdomain_available: {
        Args: { p_subdomain: string };
        Returns: boolean;
      };
      issue_gift_card: {
        Args: {
          p_amount: number;
          p_brand_id: string;
          p_expires_on?: string;
          p_note?: string;
          p_paid_with?: string;
          p_purchaser_name?: string;
          p_recipient_name?: string;
          p_source_order_id?: string;
        };
        Returns: {
          balance: number;
          brand_id: string;
          code: string;
          currency: string;
          expires_on: string | null;
          id: string;
          initial_amount: number;
          issued_at: string;
          issued_by: string | null;
          note: string | null;
          opened_at: string | null;
          paid_with: string | null;
          purchaser_name: string | null;
          recipient_name: string | null;
          share_token: string;
          source_order_id: string | null;
          status: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "gift_cards";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      link_storefront_customer: {
        Args: { p_brand_slug: string; p_name?: string; p_phone?: string };
        Returns: Json;
      };
      list_brand_email_notifications: {
        Args: { p_brand_id: string; p_limit?: number; p_offset?: number };
        Returns: {
          channel: string;
          created_at: string;
          error_message: string;
          event_type: string;
          id: string;
          invoice_number: number;
          order_id: string;
          provider: string;
          recipient: string;
          status: string;
        }[];
      };
      list_brand_order_reviews: {
        Args: { p_brand_id: string };
        Returns: {
          comment: string;
          customer_name: string;
          customer_phone: string;
          hidden_at: string;
          highlights: string[];
          invoice_number: number;
          order_id: string;
          rating: number;
          request_id: string;
          request_sent_at: string;
          review_id: string;
          reviewed_at: string;
          reward_code: string;
          show_on_store: boolean;
        }[];
      };
      list_integration_credentials: {
        Args: { p_brand_id: string };
        Returns: {
          api_key_masked: string;
          base_url: string;
          brand_id: string;
          has_api_key: boolean;
          has_webhook_secret: boolean;
          id: string;
          is_active: boolean;
          last_rotated_at: string;
          notes: string;
          provider: string;
          updated_at: string;
          webhook_secret_masked: string;
        }[];
      };
      list_ready_order_review_requests: {
        Args: { p_brand_id: string };
        Returns: {
          customer_name: string;
          customer_phone: string;
          eligible_at: string;
          invoice_number: number;
          order_id: string;
          request_id: string;
          request_status: string;
          review_url_token: string;
        }[];
      };
      list_tap_reconciliation_candidates: {
        Args: { p_cutoff: string; p_limit: number };
        Returns: Json;
      };
      lock_booking_settings_for_staff: {
        Args: { p_brand_id: string };
        Returns: {
          brand_id: string;
          calendar_token: string | null;
          closed_weekdays: number[];
          daily_capacity: number;
          deposit_percent: number;
          duration_step_minutes: number;
          hold_minutes: number;
          horizon_days: number;
          last_start_time: string;
          lead_days: number;
          max_duration_minutes: number;
          min_duration_minutes: number;
          open_time: string;
          slot_minutes: number;
          timezone: string;
          travel_fee_default: number | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "booking_settings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      loyalty_award_referral: { Args: { p_order_id: string }; Returns: number };
      loyalty_grant_bonus: {
        Args: {
          p_brand_id: string;
          p_customer_id: string;
          p_event: string;
          p_hold?: boolean;
          p_idempotency_key: string;
          p_note_ar: string;
          p_note_en: string;
          p_order_id?: string;
          p_points: number;
          p_review_id?: string;
        };
        Returns: number;
      };
      loyalty_order_earns: {
        Args: {
          p_customer_id: string;
          p_payment_status: string;
          p_status: string;
        };
        Returns: boolean;
      };
      loyalty_order_undone: {
        Args: { p_payment_status: string; p_status: string };
        Returns: boolean;
      };
      loyalty_revoke_order_points: {
        Args: { p_idempotency_key: string; p_order_id: string };
        Returns: number;
      };
      loyalty_revoke_referral: { Args: { p_order_id: string }; Returns: number };
      mark_gift_card_opened: {
        Args: { p_slug: string; p_token: string };
        Returns: string;
      };
      mark_gift_card_purchase_sent: {
        Args: { p_purchase_id: string };
        Returns: Json;
      };
      mark_gift_card_recipient_sent: {
        Args: { p_purchase_id: string };
        Returns: Json;
      };
      mark_order_line_supplier_told: {
        Args: { p_item_id: string };
        Returns: Json;
      };
      member_tier_discount: { Args: { p_order_id: string }; Returns: Json };
      merge_customers: {
        Args: { p_keep: string; p_remove: string };
        Returns: Json;
      };
      move_stock_between_incubators: {
        Args: {
          p_from_incubator_id: string;
          p_items: Json;
          p_notes?: string;
          p_to_incubator_id: string;
        };
        Returns: Json;
      };
      my_referral_code: { Args: { p_brand_id: string }; Returns: Json };
      new_gift_card_code: { Args: never; Returns: string };
      next_booking_reference: { Args: { p_brand_id: string }; Returns: string };
      next_variant_code_number: { Args: { p_brand_id: string }; Returns: Json };
      normalize_customer_email: { Args: { p_value: string }; Returns: string };
      normalize_customer_phone: { Args: { p_value: string }; Returns: string };
      normalize_whatsapp_recipient: {
        Args: { p_value: string };
        Returns: string;
      };
      order_advance_amount: {
        Args: { p_percent: number; p_total: number };
        Returns: number;
      };
      order_advance_due: { Args: { p_order_id: string }; Returns: number };
      order_alteration_back: { Args: { p_id: string }; Returns: undefined };
      order_alteration_reprice: {
        Args: { p_delta: number; p_order_id: string };
        Returns: undefined;
      };
      order_alteration_target: {
        Args: { p_fulfillment: string; p_status: string };
        Returns: string;
      };
      order_alteration_work_note: {
        Args: { p_changes: Json; p_note: string };
        Returns: string;
      };
      order_counts_as_sold: { Args: { p_status: string }; Returns: boolean };
      order_email_language: { Args: { p_order_id: string }; Returns: string };
      order_incubator_sync: {
        Args: {
          p_brand_id: string;
          p_delta: number;
          p_order_id: string;
          p_variant_id: string;
        };
        Returns: undefined;
      };
      order_inventory_desired_state: {
        Args: {
          p_payment_method: string;
          p_payment_status: string;
          p_status: string;
        };
        Returns: string;
      };
      order_inventory_transition: {
        Args: { p_order_id: string };
        Returns: undefined;
      };
      order_line_changes_text: {
        Args: { p_changes: Json; p_lang: string };
        Returns: string;
      };
      order_line_field_changes: {
        Args: { p_new: Json; p_old: Json };
        Returns: Json;
      };
      order_line_has_answers: { Args: { p_fields: Json }; Returns: boolean };
      order_line_made_to_measure: {
        Args: { p_fields: Json; p_location: string };
        Returns: boolean;
      };
      order_line_measurement_key: { Args: { p_key: string }; Returns: boolean };
      order_made_to_order_transition: {
        Args: { p_desired_state: string; p_order_id: string };
        Returns: undefined;
      };
      order_payment_link_due: { Args: { p_order_id: string }; Returns: Json };
      order_workshop_pieces: { Args: { p_order_id: string }; Returns: Json };
      place_booking_order: {
        Args: {
          p_benefit_receipt_id?: string;
          p_booking_id: string;
          p_branch_id?: string;
          p_brand_slug: string;
          p_customer: Json;
          p_digital_channel?: string;
          p_digital_contact?: string;
          p_fulfillment?: string;
          p_hold_token: string;
          p_idempotency_key?: string;
          p_items: Json;
          p_notes?: string;
          p_payment_method: string;
          p_promo_code?: string;
          p_shipping_fee?: number;
          p_shipping_zone?: string;
        };
        Returns: Json;
      };
      place_storefront_order:
        | {
            Args: {
              p_branch_id?: string;
              p_brand_slug: string;
              p_customer: Json;
              p_fulfillment?: string;
              p_items: Json;
              p_notes?: string;
              p_payment_method: string;
            };
            Returns: Json;
          }
        | {
            Args: {
              p_branch_id?: string;
              p_brand_slug: string;
              p_customer: Json;
              p_digital_channel?: string;
              p_digital_contact?: string;
              p_fulfillment?: string;
              p_items: Json;
              p_notes?: string;
              p_payment_method: string;
              p_promo_code?: string;
            };
            Returns: Json;
          }
        | {
            Args: {
              p_benefit_receipt_id?: string;
              p_branch_id?: string;
              p_brand_slug: string;
              p_customer: Json;
              p_digital_channel?: string;
              p_digital_contact?: string;
              p_fulfillment?: string;
              p_items: Json;
              p_notes?: string;
              p_payment_method: string;
              p_promo_code?: string;
            };
            Returns: Json;
          }
        | {
            Args: {
              p_benefit_receipt_id?: string;
              p_branch_id?: string;
              p_brand_slug: string;
              p_customer: Json;
              p_digital_channel?: string;
              p_digital_contact?: string;
              p_fulfillment?: string;
              p_idempotency_key?: string;
              p_items: Json;
              p_notes?: string;
              p_payment_method: string;
              p_promo_code?: string;
              p_shipping_fee?: number;
              p_shipping_zone?: string;
            };
            Returns: Json;
          };
      place_storefront_order_core: {
        Args: {
          p_branch_id?: string;
          p_brand_slug: string;
          p_customer: Json;
          p_digital_channel?: string;
          p_digital_contact?: string;
          p_fulfillment?: string;
          p_items: Json;
          p_notes?: string;
          p_payment_method: string;
          p_promo_code?: string;
        };
        Returns: Json;
      };
      place_storefront_order_internal_20260710: {
        Args: {
          p_branch_id?: string;
          p_brand_slug: string;
          p_customer: Json;
          p_fulfillment?: string;
          p_items: Json;
          p_notes?: string;
          p_payment_method: string;
        };
        Returns: Json;
      };
      platform_page_clean_answers: {
        Args: { p_answers: Json; p_form: Json };
        Returns: Json;
      };
      platform_page_public: { Args: { p_slug: string }; Returns: Json };
      platform_store_stats: {
        Args: never;
        Returns: {
          brand_id: string;
          currency: string;
          last_order_at: string;
          orders_30d: number;
          orders_total: number;
          products: number;
          sales_30d: number;
          store_vertical: string;
          sub_currency: string;
          sub_interval: string;
          sub_period_end: string;
          sub_plan_code: string;
          sub_price_annual: number;
          sub_price_monthly: number;
          sub_status: string;
        }[];
      };
      post_kit_may_write: { Args: { p_brand: string }; Returns: boolean };
      product_has_history: { Args: { p_product_id: string }; Returns: boolean };
      prune_system_health_events: {
        Args: { p_retention_days?: number };
        Returns: number;
      };
      purchase_order_landed_unit_cost: {
        Args: { p_item_id: string };
        Returns: number;
      };
      purchase_order_refresh: { Args: { p_po_id: string }; Returns: undefined };
      purchase_order_sync_paid: {
        Args: { p_po_id: string };
        Returns: undefined;
      };
      receive_purchase_order: {
        Args: {
          p_lines: Json;
          p_note?: string;
          p_po_id: string;
          p_request_id: string;
        };
        Returns: Json;
      };
      reconcile_inventory: {
        Args: { p_brand_id?: string };
        Returns: {
          brand_id: string | null;
          details: Json | null;
          drift_count: number;
          finished_at: string | null;
          id: string;
          started_at: string;
          variants_checked: number;
        };
        SetofOptions: {
          from: "*";
          to: "inventory_reconciliation_runs";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      reconcile_verified_tap_order:
        | {
            Args: {
              p_brand_id: string;
              p_charge_id: string;
              p_order_id: string;
              p_verified_status: string;
            };
            Returns: boolean;
          }
        | {
            Args: {
              p_brand_id: string;
              p_charge_id: string;
              p_order_id: string;
              p_verified_amount?: number;
              p_verified_currency?: string;
              p_verified_status: string;
            };
            Returns: boolean;
          };
      record_cash_account_entry: {
        Args: {
          p_account_type: string;
          p_amount: number;
          p_brand_id: string;
          p_direction: string;
          p_notes?: string;
        };
        Returns: string;
      };
      record_checkout_step: {
        Args: {
          p_problem: string;
          p_session: string;
          p_slug: string;
          p_step: number;
        };
        Returns: undefined;
      };
      record_failed_delivery: {
        Args: { p_note?: string; p_order_id: string; p_reason: string };
        Returns: Json;
      };
      record_incubator_payment: {
        Args: {
          p_amount: number;
          p_incubator_id: string;
          p_notes?: string;
          p_payment_date?: string;
          p_payment_method?: string;
          p_reference?: string;
        };
        Returns: string;
      };
      record_incubator_sale: {
        Args: {
          p_incubator_id: string;
          p_quantity: number;
          p_sold_at?: string;
          p_unit_price?: number;
          p_variant_id: string;
        };
        Returns: string;
      };
      record_instagram_token_refresh_result: {
        Args: {
          p_brand_id: string;
          p_error_message?: string;
          p_new_expires_in?: number;
          p_new_token?: string;
          p_success: boolean;
        };
        Returns: undefined;
      };
      record_order_referral: {
        Args: { p_code: string; p_order_id: string };
        Returns: string;
      };
      record_order_parcel: {
        Args: {
          p_carrier?: string;
          p_lines: Json;
          p_order_id: string;
          p_request_id?: string;
          p_tracking_number?: string;
          p_tracking_url?: string;
        };
        Returns: Json;
      };
      record_order_refund: {
        Args: {
          p_amount: number;
          p_method: string;
          p_note?: string;
          p_order_id: string;
          p_reference?: string;
          p_request_id?: string;
        };
        Returns: Json;
      };
      record_order_whatsapp_opt_in: {
        Args: { p_confirmation_token: string; p_order_id: string };
        Returns: boolean;
      };
      record_stock_count: {
        Args: {
          p_count_id: string;
          p_mode: string;
          p_value?: number;
          p_variant_id: string;
        };
        Returns: Json;
      };
      record_storefront_product_engagement: {
        Args: { p_brand_slug: string; p_event?: string; p_product_id: string };
        Returns: undefined;
      };
      record_storefront_step:
        | {
            Args: { p_session: string; p_slug: string; p_step: number };
            Returns: undefined;
          }
        | {
            Args: {
              p_session: string;
              p_slug: string;
              p_source: string;
              p_step: number;
            };
            Returns: undefined;
          }
        | {
            Args: {
              p_campaign: string;
              p_session: string;
              p_slug: string;
              p_source: string;
              p_step: number;
            };
            Returns: undefined;
          };
      record_supplier_account_payment: {
        Args: {
          p_allocations: Json;
          p_amount: number;
          p_method: string;
          p_note: string;
          p_paid_on: string;
          p_reference: string;
          p_request_id: string;
          p_vendor_id: string;
        };
        Returns: string;
      };
      record_supplier_adjustment: {
        Args: {
          p_allocations: Json;
          p_amount: number;
          p_kind: string;
          p_on: string;
          p_reason: string;
          p_request_id: string;
          p_vendor_id: string;
        };
        Returns: string;
      };
      record_supplier_payment: {
        Args: {
          p_amount: number;
          p_note?: string;
          p_paid_on: string;
          p_po_id: string;
          p_request_id: string;
        };
        Returns: string;
      };
      redeem_gift_card_at_checkout: {
        Args: { p_code: string; p_order_id: string };
        Returns: Json;
      };
      redeem_gift_card_on_order: {
        Args: { p_amount?: number; p_code: string; p_order_id: string };
        Returns: Json;
      };
      redeem_loyalty_points_for_order: {
        Args: { p_order_id: string; p_points: number };
        Returns: Json;
      };
      register_customer_push_device: {
        Args: {
          p_brand_slug: string;
          p_device_name?: string;
          p_enabled?: boolean;
          p_marketing?: boolean;
          p_order_updates?: boolean;
          p_platform?: string;
          p_token: string;
          p_token_provider?: string;
        };
        Returns: string;
      };
      register_mobile_push_device: {
        Args: {
          p_device_name?: string;
          p_enabled?: boolean;
          p_platform?: string;
          p_preferences?: Json;
          p_token: string;
        };
        Returns: string;
      };
      register_web_push_subscription: {
        Args: {
          p_auth: string;
          p_brand_id: string;
          p_device_name?: string;
          p_endpoint: string;
          p_p256dh: string;
        };
        Returns: string;
      };
      reject_benefit_payment:
        | { Args: { p_order_id: string }; Returns: Json }
        | { Args: { p_order_id: string; p_reason: string }; Returns: Json };
      release_customer_piece: {
        Args: { p_choice: string; p_item_id: string };
        Returns: string;
      };
      release_due_loyalty_points: { Args: never; Returns: number };
      remove_order_parcel: { Args: { p_parcel_id: string }; Returns: undefined };
      remove_product_variants: {
        Args: { p_variant_ids: string[] };
        Returns: Json;
      };
      remove_products: { Args: { p_product_ids: string[] }; Returns: Json };
      remove_web_push_subscription: {
        Args: { p_endpoint: string };
        Returns: undefined;
      };
      reorder_categories: {
        Args: { p_brand_id: string; p_category_ids: string[] };
        Returns: undefined;
      };
      replace_order_items: {
        Args: { p_items: Json; p_order_id: string };
        Returns: undefined;
      };
      reporting_brand_id: { Args: { p_brand_slug?: string }; Returns: string };
      reporting_counts_order: {
        Args: { p_include_historical: boolean; p_status: string };
        Returns: boolean;
      };
      reprice_order_totals: { Args: { p_order_id: string }; Returns: undefined };
      request_booking: {
        Args: {
          p_brand_id: string;
          p_customer: Json;
          p_day: string;
          p_duration_minutes: number;
          p_items: Json;
          p_location?: Json;
          p_notes?: string;
          p_start: string;
        };
        Returns: Json;
      };
      request_white_label_rebuild: {
        Args: { p_brand_id: string };
        Returns: string;
      };
      reschedule_booking: {
        Args: {
          p_allow_overbook?: boolean;
          p_booking_id: string;
          p_day: string;
          p_duration_minutes: number;
          p_start: string;
        };
        Returns: {
          brand_id: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          confirmed_at: string | null;
          confirmed_by: string | null;
          created_at: string;
          created_by: string | null;
          customer_email: string | null;
          customer_id: string | null;
          customer_name: string | null;
          customer_phone: string | null;
          deposit_amount: number | null;
          discount_amount: number;
          discount_label_ar: string | null;
          discount_label_en: string | null;
          discount_offer_id: string | null;
          discount_rule_id: string | null;
          ends_at: string;
          event_date: string;
          hold_expires_at: string | null;
          hold_token: string | null;
          id: string;
          late_payment_slot_taken_at: string | null;
          location: Json;
          notes: string | null;
          order_id: string | null;
          reference: string;
          source: string;
          starts_at: string;
          status: string;
          total: number;
          travel_fee: number | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "bookings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      reset_gift_card_share_link: {
        Args: { p_card_id: string };
        Returns: {
          balance: number;
          brand_id: string;
          code: string;
          currency: string;
          expires_on: string | null;
          id: string;
          initial_amount: number;
          issued_at: string;
          issued_by: string | null;
          note: string | null;
          opened_at: string | null;
          paid_with: string | null;
          purchaser_name: string | null;
          recipient_name: string | null;
          share_token: string;
          source_order_id: string | null;
          status: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "gift_cards";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      resolve_pending_order_refund: {
        Args: { p_reference?: string; p_refund_id: string; p_refunded: boolean };
        Returns: Json;
      };
      restore_product: { Args: { p_product_id: string }; Returns: undefined };
      restore_product_variant: {
        Args: { p_variant_id: string };
        Returns: undefined;
      };
      return_stock_from_incubator: {
        Args: {
          p_incubator_id: string;
          p_notes?: string;
          p_quantity: number;
          p_variant_id: string;
        };
        Returns: undefined;
      };
      return_stock_to_store: {
        Args: { p_incubator_id: string; p_items: Json; p_notes?: string };
        Returns: Json;
      };
      reverse_incubator_sale: {
        Args: { p_reason: string; p_sale_id: string };
        Returns: undefined;
      };
      rls_expression_once_per_request: {
        Args: { expr: string };
        Returns: string;
      };
      rpc_adjust_variant_stock: {
        Args: {
          p_location: string;
          p_mode: string;
          p_note?: string;
          p_reason?: string;
          p_value: number;
          p_variant_id: string;
        };
        Returns: {
          actor_id: string | null;
          balance_after: number;
          brand_id: string;
          created_at: string;
          delta: number;
          id: string;
          idempotency_key: string;
          location: string;
          note: string | null;
          reason: string;
          reference_id: string | null;
          reference_type: string | null;
          variant_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "inventory_movements";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      rpc_award_order_loyalty_points: {
        Args: {
          p_brand_id: string;
          p_idempotency_key: string;
          p_order_id: string;
        };
        Returns: Json;
      };
      rpc_calculate_order_loyalty_points: {
        Args: {
          p_brand_id: string;
          p_customer_id: string;
          p_discount: number;
          p_has_discounted_items?: boolean;
          p_shipping: number;
          p_subtotal: number;
          p_tax: number;
        };
        Returns: Json;
      };
      rpc_check_entitlement: {
        Args: {
          _brand_id: string;
          _feature_key: string;
          _requested_amount?: number;
        };
        Returns: Json;
      };
      rpc_close_storefront_cart_session: {
        Args: { p_brand_id: string; p_session_id: string };
        Returns: Json;
      };
      rpc_consume_usage: {
        Args: {
          _brand_id: string;
          _idempotency_key?: string;
          _metadata?: Json;
          _metric_key: string;
          _quantity?: number;
        };
        Returns: Json;
      };
      rpc_create_exchange_replacement_order: {
        Args: {
          p_brand_id: string;
          p_replacement_items: Json;
          p_return_id: string;
        };
        Returns: Json;
      };
      rpc_create_return_request: {
        Args: {
          p_brand_id: string;
          p_images?: string[];
          p_items: Json;
          p_order_id: string;
          p_pickup_address?: Json;
          p_preferred_compensation: string;
          p_reason: string;
          p_reason_details: string;
          p_requested_by: string;
        };
        Returns: Json;
      };
      rpc_evaluate_brand_entitlements: {
        Args: { _brand_id: string };
        Returns: Json;
      };
      rpc_evaluate_brand_entitlements_unchecked: {
        Args: { _brand_id: string };
        Returns: Json;
      };
      rpc_evaluate_customer_loyalty_tier: {
        Args: { p_brand_id: string; p_customer_id: string };
        Returns: string;
      };
      rpc_generate_abandoned_cart_recovery_coupon: {
        Args: {
          p_brand_id: string;
          p_cart_id: string;
          p_discount_type?: string;
          p_discount_value?: number;
          p_expiry_hours?: number;
        };
        Returns: string;
      };
      rpc_inspect_and_restock_return_item: {
        Args: {
          p_brand_id: string;
          p_condition: string;
          p_inspection_notes?: string;
          p_restock_branch_id?: string;
          p_return_item_id: string;
        };
        Returns: Json;
      };
      rpc_manual_adjust_loyalty_points: {
        Args: {
          p_brand_id: string;
          p_customer_id: string;
          p_points_delta: number;
          p_reason_ar: string;
          p_reason_en?: string;
        };
        Returns: Json;
      };
      rpc_mark_cart_recovered_on_order: {
        Args: {
          p_brand_id: string;
          p_customer_id?: string;
          p_guest_email?: string;
          p_guest_phone?: string;
          p_order_id: string;
          p_session_id?: string;
        };
        Returns: Json;
      };
      rpc_process_abandoned_carts: { Args: never; Returns: Json };
      rpc_process_return_loyalty_adjustment: {
        Args: {
          p_brand_id: string;
          p_idempotency_key: string;
          p_order_id: string;
          p_pro_rated_points_to_refund: number;
          p_pro_rated_points_to_revoke: number;
          p_return_id: string;
        };
        Returns: Json;
      };
      rpc_process_return_refund: {
        Args: {
          p_brand_id: string;
          p_notes?: string;
          p_refund_amount: number;
          p_refund_method: string;
          p_refund_reference?: string;
          p_return_id: string;
        };
        Returns: Json;
      };
      rpc_record_or_update_cart_activity: {
        Args: {
          p_brand_id: string;
          p_cart_items?: Json;
          p_currency?: string;
          p_customer_id?: string;
          p_guest_email?: string;
          p_guest_name?: string;
          p_guest_phone?: string;
          p_marketing_consent?: boolean;
          p_session_id: string;
          p_subtotal?: number;
        };
        Returns: Json;
      };
      rpc_reporting_customers:
        | {
            Args: {
              p_brand_slug?: string;
              p_end_date: string;
              p_include_historical?: boolean;
              p_limit?: number;
              p_offset?: number;
              p_start_date: string;
              p_tz?: string;
            };
            Returns: Json;
          }
        | {
            Args: {
              p_end_date: string;
              p_include_historical: boolean;
              p_limit?: number;
              p_offset?: number;
              p_start_date: string;
              p_tz: string;
            };
            Returns: Json;
          };
      rpc_reporting_expenses: {
        Args: {
          p_brand_slug?: string;
          p_end_date: string;
          p_start_date: string;
          p_tz?: string;
        };
        Returns: Json;
      };
      rpc_reporting_export: {
        Args: {
          p_brand_slug?: string;
          p_end_date: string;
          p_report_type: string;
          p_start_date: string;
          p_tz?: string;
        };
        Returns: Json;
      };
      rpc_reporting_gift_card_services: {
        Args: {
          p_brand_slug?: string;
          p_end_date: string;
          p_start_date: string;
        };
        Returns: Json;
      };
      rpc_reporting_gift_cards: {
        Args: { p_brand_slug?: string; p_periods: Json };
        Returns: Json;
      };
      rpc_reporting_incubator_sales: {
        Args: {
          p_brand_slug?: string;
          p_end_date: string;
          p_interval?: string;
          p_start_date: string;
          p_tz?: string;
        };
        Returns: Json;
      };
      rpc_reporting_margins: {
        Args: {
          p_brand_slug?: string;
          p_end_date: string;
          p_include_historical?: boolean;
          p_start_date: string;
        };
        Returns: Json;
      };
      rpc_reporting_month_pack: {
        Args: {
          p_brand_slug?: string;
          p_end_date: string;
          p_start_date: string;
          p_tz?: string;
        };
        Returns: Json;
      };
      rpc_reporting_order_cogs: {
        Args: {
          p_brand_slug?: string;
          p_end_date: string;
          p_include_historical?: boolean;
          p_start_date: string;
        };
        Returns: Json;
      };
      rpc_reporting_overview: {
        Args: {
          p_brand_slug?: string;
          p_end_date: string;
          p_include_historical?: boolean;
          p_start_date: string;
          p_tz?: string;
        };
        Returns: Json;
      };
      rpc_reporting_periods: {
        Args: {
          p_brand_slug?: string;
          p_include_historical?: boolean;
          p_periods: Json;
          p_tz?: string;
        };
        Returns: Json;
      };
      rpc_reporting_processed_returns: {
        Args: {
          p_brand_slug?: string;
          p_end_date: string;
          p_start_date: string;
          p_tz?: string;
        };
        Returns: Json;
      };
      rpc_reporting_processing_fees: {
        Args: {
          p_brand_slug?: string;
          p_end_date: string;
          p_include_historical?: boolean;
          p_start_date: string;
        };
        Returns: Json;
      };
      rpc_reporting_products_inventory:
        | {
            Args: {
              p_brand_slug?: string;
              p_end_date: string;
              p_include_historical?: boolean;
              p_limit?: number;
              p_offset?: number;
              p_sort_by?: string;
              p_start_date: string;
              p_tz?: string;
            };
            Returns: Json;
          }
        | {
            Args: {
              p_end_date: string;
              p_include_historical: boolean;
              p_limit?: number;
              p_offset?: number;
              p_sort_by?: string;
              p_start_date: string;
              p_tz: string;
            };
            Returns: Json;
          };
      rpc_reporting_receivables: {
        Args: { p_brand_slug?: string; p_today: string; p_tz?: string };
        Returns: Json;
      };
      rpc_reporting_sales:
        | {
            Args: {
              p_brand_slug?: string;
              p_end_date: string;
              p_include_historical?: boolean;
              p_interval?: string;
              p_start_date: string;
              p_tz?: string;
            };
            Returns: Json;
          }
        | {
            Args: {
              p_end_date: string;
              p_include_historical: boolean;
              p_interval: string;
              p_start_date: string;
              p_tz: string;
            };
            Returns: Json;
          };
      rpc_sync_legacy_brands_to_subscriptions: { Args: never; Returns: number };
      rpc_validate_and_redeem_loyalty_points: {
        Args: {
          p_brand_id: string;
          p_customer_id: string;
          p_idempotency_key: string;
          p_order_id?: string;
          p_order_subtotal: number;
          p_points_to_redeem: number;
        };
        Returns: Json;
      };
      rpc_validate_and_restore_abandoned_cart: {
        Args: { p_brand_slug: string; p_recovery_token: string };
        Returns: Json;
      };
      save_gift_addon: {
        Args: {
          p_brand_id: string;
          p_description_ar: string;
          p_description_en: string;
          p_id?: string;
          p_image_url: string;
          p_is_available: boolean;
          p_name_ar: string;
          p_name_en: string;
          p_price: number;
          p_sort_order: number;
        };
        Returns: {
          archived_at: string | null;
          brand_id: string;
          created_at: string;
          description_ar: string | null;
          description_en: string | null;
          id: string;
          image_url: string | null;
          is_available: boolean;
          name_ar: string;
          name_en: string;
          price: number;
          sort_order: number;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "gift_addons";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      save_instagram_token: {
        Args: {
          p_access_token: string;
          p_brand_id: string;
          p_expires_in?: number;
          p_instagram_user_id: string;
          p_instagram_username: string;
          p_scope?: string;
          p_user_id: string;
        };
        Returns: string;
      };
      save_integration_credential: {
        Args: {
          p_api_key: string;
          p_base_url: string;
          p_brand_id: string;
          p_id: string;
          p_is_active: boolean;
          p_notes: string;
          p_provider: string;
          p_webhook_secret: string;
        };
        Returns: string;
      };
      send_order_to_supplier: {
        Args: {
          p_expected_at?: string;
          p_lines: Json;
          p_order_id: string;
          p_po_id: string;
          p_vendor_id: string;
        };
        Returns: string;
      };
      send_stock_to_incubator: {
        Args: { p_incubator_id: string; p_items: Json; p_notes?: string };
        Returns: Json;
      };
      service_option_extra_hours: {
        Args: { p_base_minutes: number; p_minutes: number };
        Returns: number;
      };
      service_option_price: {
        Args: {
          p_mode: string;
          p_price: number;
          p_quantity: number;
          p_tiers: Json;
        };
        Returns: number;
      };
      set_booking_discount: {
        Args: { p_amount: number; p_booking_id: string; p_label?: string };
        Returns: {
          brand_id: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          confirmed_at: string | null;
          confirmed_by: string | null;
          created_at: string;
          created_by: string | null;
          customer_email: string | null;
          customer_id: string | null;
          customer_name: string | null;
          customer_phone: string | null;
          deposit_amount: number | null;
          discount_amount: number;
          discount_label_ar: string | null;
          discount_label_en: string | null;
          discount_offer_id: string | null;
          discount_rule_id: string | null;
          ends_at: string;
          event_date: string;
          hold_expires_at: string | null;
          hold_token: string | null;
          id: string;
          late_payment_slot_taken_at: string | null;
          location: Json;
          notes: string | null;
          order_id: string | null;
          reference: string;
          source: string;
          starts_at: string;
          status: string;
          total: number;
          travel_fee: number | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "bookings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_booking_status: {
        Args: { p_booking_id: string; p_reason?: string; p_status: string };
        Returns: {
          brand_id: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          confirmed_at: string | null;
          confirmed_by: string | null;
          created_at: string;
          created_by: string | null;
          customer_email: string | null;
          customer_id: string | null;
          customer_name: string | null;
          customer_phone: string | null;
          deposit_amount: number | null;
          discount_amount: number;
          discount_label_ar: string | null;
          discount_label_en: string | null;
          discount_offer_id: string | null;
          discount_rule_id: string | null;
          ends_at: string;
          event_date: string;
          hold_expires_at: string | null;
          hold_token: string | null;
          id: string;
          late_payment_slot_taken_at: string | null;
          location: Json;
          notes: string | null;
          order_id: string | null;
          reference: string;
          source: string;
          starts_at: string;
          status: string;
          total: number;
          travel_fee: number | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "bookings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_default_customer_address: {
        Args: {
          p_address_id: string;
          p_brand_id: string;
          p_customer_id: string;
        };
        Returns: undefined;
      };
      set_default_message_template: {
        Args: { p_brand_id: string; p_template_id: string };
        Returns: undefined;
      };
      set_gift_card_designs: {
        Args: { p_brand_id: string; p_designs: Json };
        Returns: Json;
      };
      set_gift_card_print: {
        Args: { p_brand_id: string; p_enabled: boolean; p_fee: number };
        Returns: {
          amounts: number[];
          brand_id: string;
          card_designs: Json;
          max_amount: number | null;
          min_amount: number | null;
          print_enabled: boolean;
          print_fee: number;
          sell_online: boolean;
          updated_at: string;
          updated_by: string | null;
          valid_months: number | null;
        };
        SetofOptions: {
          from: "*";
          to: "gift_card_settings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_gift_card_print_step: {
        Args: { p_purchase_id: string; p_step: string };
        Returns: Json;
      };
      set_gift_card_purchase_schedule: {
        Args: {
          p_channel: string;
          p_email?: string;
          p_phone?: string;
          p_purchase_id: string;
          p_send_at: string;
          p_token: string;
        };
        Returns: undefined;
      };
      set_gift_card_settings: {
        Args: {
          p_amounts: number[];
          p_brand_id: string;
          p_max_amount?: number;
          p_min_amount?: number;
          p_sell_online: boolean;
          p_valid_months?: number;
        };
        Returns: {
          amounts: number[];
          brand_id: string;
          card_designs: Json;
          max_amount: number | null;
          min_amount: number | null;
          print_enabled: boolean;
          print_fee: number;
          sell_online: boolean;
          updated_at: string;
          updated_by: string | null;
          valid_months: number | null;
        };
        SetofOptions: {
          from: "*";
          to: "gift_card_settings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_gift_item_cost: {
        Args: { p_addon_id: string; p_brand_id: string; p_cost: number };
        Returns: undefined;
      };
      set_gift_order_settings: {
        Args: {
          p_brand_id: string;
          p_card_enabled: boolean;
          p_card_price: number;
          p_enabled: boolean;
          p_prepaid_only: boolean;
        };
        Returns: {
          brand_id: string;
          card_enabled: boolean;
          card_price: number;
          enabled: boolean;
          prepaid_only: boolean;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "gift_order_settings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_made_to_order_limit: {
        Args: { p_available: number; p_product_id: string };
        Returns: number;
      };
      set_made_to_order_paused: {
        Args: { p_paused: boolean; p_product_id: string };
        Returns: boolean;
      };
      set_order_alteration_status: {
        Args: { p_id: string; p_status: string };
        Returns: string;
      };
      set_order_language: {
        Args: { p_lang: string; p_order_id: string };
        Returns: undefined;
      };
      set_order_requested_time: {
        Args: { p_date: string; p_order_id: string; p_slot: string };
        Returns: undefined;
      };
      set_order_stage: {
        Args: { p_options?: Json; p_order_id: string; p_stage: string };
        Returns: Json;
      };
      set_order_review_hidden: {
        Args: { p_hidden: boolean; p_review_id: string };
        Returns: undefined;
      };
      set_service_lengths: {
        Args: { p_cost?: number; p_lengths: Json; p_product_id: string };
        Returns: Json;
      };
      set_web_push_alert_choices: {
        Args: { p_choices: Json; p_endpoint: string };
        Returns: Json;
      };
      settle_gift_card_purchase: {
        Args: { p_by?: string; p_purchase_id: string; p_reference?: string };
        Returns: Json;
      };
      show_limit: { Args: never; Returns: number };
      show_trgm: { Args: { "": string }; Returns: string[] };
      snapshot_order_packaging_cogs: {
        Args: { p_order_id: string };
        Returns: undefined;
      };
      staff_brand_id: { Args: never; Returns: string };
      staff_session_verified: { Args: never; Returns: boolean };
      start_stock_count: {
        Args: { p_brand_id: string; p_category?: string; p_note?: string };
        Returns: Json;
      };
      stock_count_moved: {
        Args: { p_from: string; p_to: string; p_variant_id: string };
        Returns: number;
      };
      stock_count_review: {
        Args: { p_count_id: string };
        Returns: {
          counted: number;
          difference: number;
          expected: number;
          moved_during: number;
          stock_now: number;
          variant_id: string;
        }[];
      };
      stock_count_staff: { Args: { p_brand_id: string }; Returns: boolean };
      store_offer_reaches: {
        Args: { p_get?: boolean; p_line: Json; p_offer: Json };
        Returns: boolean;
      };
      store_offer_saving: {
        Args: { p_lines: Json; p_offer: Json };
        Returns: number;
      };
      store_offers_for_area: {
        Args: { p_country: string; p_offers: Json; p_region: string };
        Returns: Json;
      };
      store_offers_live: {
        Args: { p_at?: string; p_brand_id: string };
        Returns: Json;
      };
      store_offers_outcome: {
        Args: {
          p_code_discount: number;
          p_country: string;
          p_fulfillment: string;
          p_lines: Json;
          p_mode: string;
          p_offers: Json;
        };
        Returns: Json;
      };
      store_open_state: {
        Args: { p_at?: string; p_hours: Json };
        Returns: Json;
      };
      store_review_points: { Args: { p_brand_id: string }; Returns: number };
      store_review_reward: {
        Args: { p_brand_id: string };
        Returns: {
          code: string;
          discount_type: string;
          discount_value: number;
        }[];
      };
      storefront_active_offers: {
        Args: { p_brand_slug: string };
        Returns: Json;
      };
      storefront_campaign_word: {
        Args: { p_campaign: string };
        Returns: string;
      };
      storefront_checkout_problems: {
        Args: { p_brand_id: string; p_from: string; p_to: string };
        Returns: {
          problem: string;
          visits: number;
        }[];
      };
      storefront_checkout_progress: {
        Args: { p_brand_id: string; p_from: string; p_to: string };
        Returns: {
          contact: number;
          delivery: number;
          opened: number;
          ordered: number;
          pressed: number;
          ready: number;
        }[];
      };
      storefront_currency_display: {
        Args: { p_brand_slug: string };
        Returns: Json;
      };
      storefront_delivery_fee: {
        Args: {
          p_brand_id: string;
          p_country_code: string;
          p_quantity: number;
          p_zone_id: string;
        };
        Returns: number;
      };
      storefront_funnel: {
        Args: { p_brand_id: string; p_from: string; p_to: string };
        Returns: {
          carts: number;
          checkouts: number;
          orders: number;
          product_views: number;
          visits: number;
        }[];
      };
      link_storefront_order_visit: {
        Args: {
          p_order_id: string;
          p_brand_id: string;
          p_session: string;
          p_confirmation_token: string;
        };
        Returns: undefined;
      };
      storefront_campaign_attribution: {
        Args: { p_brand_id: string; p_from: string; p_to: string };
        Returns: {
          source: string | null;
          campaign: string | null;
          visits: number;
          product_views: number;
          carts: number;
          checkouts: number;
          purchase_sessions: number;
          linked_orders: number;
        }[];
      };
      storefront_funnel_campaigns: {
        Args: { p_brand_id: string; p_from: string; p_to: string };
        Returns: {
          campaign: string;
          orders: number;
          visits: number;
        }[];
      };
      storefront_funnel_sources: {
        Args: { p_brand_id: string; p_from: string; p_to: string };
        Returns: {
          orders: number;
          source: string;
          visits: number;
        }[];
      };
      storefront_gift_addons: { Args: { p_slug: string }; Returns: Json };
      storefront_gift_card_designs: {
        Args: { p_brand_id: string };
        Returns: Json;
      };
      storefront_gift_card_offer: { Args: { p_slug: string }; Returns: Json };
      storefront_gift_order_options: { Args: { p_slug: string }; Returns: Json };
      storefront_line_customizations: {
        Args: {
          p_brand_id: string;
          p_custom_fields: Json;
          p_product_id: string;
        };
        Returns: Json;
      };
      storefront_my_bookings: { Args: { p_brand_id: string }; Returns: Json };
      storefront_my_gift_cards: {
        Args: { p_brand_id: string };
        Returns: {
          amount: number;
          balance: number;
          card_status: string;
          code: string;
          created_at: string;
          currency: string;
          delivery_channel: string;
          design: Json;
          expires_on: string;
          id: string;
          payment_method: string;
          recipient_name: string;
          status: string;
        }[];
      };
      storefront_offers_preview: {
        Args: {
          p_brand_slug: string;
          p_country?: string;
          p_fulfillment?: string;
          p_items: Json;
          p_promo_code?: string;
          p_region?: string;
        };
        Returns: Json;
      };
      storefront_pickup_partners: {
        Args: { p_brand_id: string; p_items: Json };
        Returns: Json;
      };
      storefront_product_reviews: {
        Args: { p_brand_slug: string; p_limit?: number; p_product_id: string };
        Returns: Json;
      };
      storefront_store_reviews: {
        Args: { p_brand_slug: string; p_limit?: number };
        Returns: Json;
      };
      storefront_user_owns_customer: {
        Args: { p_customer_id: string };
        Returns: boolean;
      };
      storefront_user_owns_order: {
        Args: { p_order_id: string };
        Returns: boolean;
      };
      storefront_whatsapp_updates_ready: {
        Args: { p_brand_id: string };
        Returns: boolean;
      };
      submit_grant_application: {
        Args: {
          p_biggest_challenge?: string;
          p_business_name: string;
          p_current_sales_channel: string;
          p_instagram_handle: string;
          p_product_category: string;
          p_readiness_status: string;
          p_whatsapp_number: string;
        };
        Returns: string;
      };
      submit_platform_page_response: {
        Args: { p_answers: Json; p_slug: string };
        Returns: string;
      };
      submit_public_order_review: {
        Args: {
          p_comment?: string;
          p_highlights?: string[];
          p_rating: number;
          p_show_on_store?: boolean;
          p_token: string;
        };
        Returns: string;
      };
      supplier_account_rebalance: {
        Args: { p_vendor_id: string };
        Returns: undefined;
      };
      supplier_payment_record_internal: {
        Args: {
          p_allocations: Json;
          p_amount: number;
          p_method: string;
          p_note: string;
          p_paid_on: string;
          p_reference: string;
          p_request_id: string;
          p_vendor_id: string;
        };
        Returns: string;
      };
      sync_incubator_inventory_prices: {
        Args: { p_incubator_id?: string };
        Returns: number;
      };
      take_variant_code: { Args: { p_brand_id: string }; Returns: string };
      transfer_cash_to_bank: {
        Args: { p_amount: number; p_brand_id: string; p_notes?: string };
        Returns: string;
      };
      transfer_stock_to_incubator: {
        Args: {
          p_commission_type?: string;
          p_commission_value?: number;
          p_external_code?: string;
          p_incubator_id: string;
          p_notes?: string;
          p_price?: number;
          p_quantity: number;
          p_variant_id: string;
        };
        Returns: string;
      };
      transfer_stock_to_incubator_batch: {
        Args: { p_incubator_id: string; p_items: Json; p_notes?: string };
        Returns: number;
      };
      undo_gift_card_payment: {
        Args: { p_card_id: string; p_order_id: string };
        Returns: Json;
      };
      undo_purchase_order_receipts: {
        Args: {
          p_mode: string;
          p_po_id: string;
          p_receipt_ids: string[];
          p_request_id: string;
        };
        Returns: Json;
      };
      update_incubator_inventory_item: {
        Args: {
          p_commission_type: string;
          p_commission_value: number;
          p_consignment_price: number;
          p_external_code: string;
          p_inventory_id: string;
        };
        Returns: {
          brand_id: string;
          commission_type: string;
          commission_value: number;
          consignment_price: number;
          created_at: string;
          external_code: string | null;
          id: string;
          incubator_id: string;
          quantity: number;
          updated_at: string;
          variant_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "incubator_inventory";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      update_order_review_request_status: {
        Args: { p_request_id: string; p_status: string };
        Returns: boolean;
      };
      validate_promo_code: {
        Args: {
          p_brand_slug: string;
          p_code: string;
          p_customer_id?: string;
          p_items?: Json;
          p_subtotal: number;
        };
        Returns: Json;
      };
      validate_promo_code_before_returning_customer_guard_20260825: {
        Args: {
          p_brand_slug: string;
          p_code: string;
          p_customer_id?: string;
          p_items?: Json;
          p_subtotal: number;
        };
        Returns: Json;
      };
      variant_code_key: { Args: { p_code: string }; Returns: string };
      variant_has_history: { Args: { p_variant_id: string }; Returns: boolean };
      void_gift_card: {
        Args: { p_card_id: string; p_reason: string };
        Returns: {
          balance: number;
          brand_id: string;
          code: string;
          currency: string;
          expires_on: string | null;
          id: string;
          initial_amount: number;
          issued_at: string;
          issued_by: string | null;
          note: string | null;
          opened_at: string | null;
          paid_with: string | null;
          purchaser_name: string | null;
          recipient_name: string | null;
          share_token: string;
          source_order_id: string | null;
          status: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "gift_cards";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      void_incubator_payment: {
        Args: { p_payment_id: string; p_reason: string };
        Returns: undefined;
      };
      void_supplier_account_payment: {
        Args: { p_payment_id: string; p_reason: string };
        Returns: undefined;
      };
      void_supplier_payment: {
        Args: { p_payment_id: string; p_reason: string };
        Returns: undefined;
      };
      web_push_alert_choices: { Args: { p_endpoint: string }; Returns: Json };
      web_push_device_state: { Args: { p_endpoint: string }; Returns: Json };
      web_push_targets: {
        Args: { p_brand_id: string; p_event_type: string };
        Returns: {
          auth: string;
          endpoint: string;
          id: string;
          p256dh: string;
        }[];
      };
      workshop_suppliers: { Args: { p_brand: string }; Returns: Json };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
