export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      access_events: {
        Row: {
          action: string;
          company_id: string;
          created_at: string;
          id: number;
          resource_id: string | null;
          resource_type: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          company_id: string;
          created_at?: string;
          id?: never;
          resource_id?: string | null;
          resource_type: string;
          user_id?: string | null;
        };
        Update: {
          action?: string;
          company_id?: string;
          created_at?: string;
          id?: never;
          resource_id?: string | null;
          resource_type?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      applicant_events: {
        Row: {
          actor_user_id: string | null;
          applicant_id: string;
          company_id: string;
          created_at: string;
          details: NonNullable<Json>;
          event: string;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          actor_user_id?: string | null;
          applicant_id: string;
          company_id: string;
          created_at?: string;
          details?: NonNullable<Json>;
          event: string;
          id?: never;
        };
        Update: {
          actor_user_id?: string | null;
          applicant_id?: string;
          company_id?: string;
          created_at?: string;
          details?: NonNullable<Json>;
          event?: string;
          id?: never;
        };
        Relationships: [
          {
            foreignKeyName: "applicant_events_company_id_applicant_id_fkey";
            columns: ["company_id", "applicant_id"];
            isOneToOne: false;
            referencedRelation: "applicants";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      applicants: {
        Row: {
          company_id: string;
          consent_at: string | null;
          cover_letter: string | null;
          created_at: string;
          created_by: string | null;
          cv_name: string | null;
          cv_path: string | null;
          email: string | null;
          employee_id: string | null;
          first_name: string;
          id: string;
          last_name: string;
          opening_id: string;
          phone: string | null;
          rating: number | null;
          source: string;
          stage: Database["public"]["Enums"]["applicant_stage"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          consent_at?: string | null;
          cover_letter?: string | null;
          created_at?: string;
          created_by?: string | null;
          cv_name?: string | null;
          cv_path?: string | null;
          email?: string | null;
          employee_id?: string | null;
          first_name: string;
          id?: string;
          last_name: string;
          opening_id: string;
          phone?: string | null;
          rating?: number | null;
          source: string;
          stage?: Database["public"]["Enums"]["applicant_stage"];
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          consent_at?: string | null;
          cover_letter?: string | null;
          created_at?: string;
          created_by?: string | null;
          cv_name?: string | null;
          cv_path?: string | null;
          email?: string | null;
          employee_id?: string | null;
          first_name?: string;
          id?: string;
          last_name?: string;
          opening_id?: string;
          phone?: string | null;
          rating?: number | null;
          source?: string;
          stage?: Database["public"]["Enums"]["applicant_stage"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "applicants_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "applicants_company_id_opening_id_fkey";
            columns: ["company_id", "opening_id"];
            isOneToOne: false;
            referencedRelation: "job_openings";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      attendance_breaks: {
        Row: {
          company_id: string;
          employee_id: string;
          ended_at: string | null;
          id: string;
          record_id: string;
          started_at: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          employee_id: string;
          ended_at?: string | null;
          id?: string;
          record_id: string;
          started_at?: string;
        };
        Update: {
          company_id?: string;
          employee_id?: string;
          ended_at?: string | null;
          id?: string;
          record_id?: string;
          started_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_breaks_company_id_record_id_fkey";
            columns: ["company_id", "record_id"];
            isOneToOne: false;
            referencedRelation: "attendance_records";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      attendance_corrections: {
        Row: {
          clock_in_at: string;
          clock_out_at: string | null;
          company_id: string;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          employee_id: string;
          id: string;
          reason: string;
          status: string;
          work_date: string;
        };
        ComputedFields: never;
        Insert: {
          clock_in_at: string;
          clock_out_at?: string | null;
          company_id: string;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          employee_id: string;
          id?: string;
          reason: string;
          status?: string;
          work_date: string;
        };
        Update: {
          clock_in_at?: string;
          clock_out_at?: string | null;
          company_id?: string;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          employee_id?: string;
          id?: string;
          reason?: string;
          status?: string;
          work_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_corrections_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      attendance_events: {
        Row: {
          accuracy_m: number | null;
          actor_user_id: string | null;
          at: string;
          company_id: string;
          distance_m: number | null;
          employee_id: string;
          id: number;
          kind: string;
          latitude: number | null;
          location_id: string | null;
          longitude: number | null;
          photo_path: string | null;
          record_id: string;
          request_id: string | null;
          user_agent: string | null;
        };
        ComputedFields: never;
        Insert: {
          accuracy_m?: number | null;
          actor_user_id?: string | null;
          at?: string;
          company_id: string;
          distance_m?: number | null;
          employee_id: string;
          id?: never;
          kind: string;
          latitude?: number | null;
          location_id?: string | null;
          longitude?: number | null;
          photo_path?: string | null;
          record_id: string;
          request_id?: string | null;
          user_agent?: string | null;
        };
        Update: {
          accuracy_m?: number | null;
          actor_user_id?: string | null;
          at?: string;
          company_id?: string;
          distance_m?: number | null;
          employee_id?: string;
          id?: never;
          kind?: string;
          latitude?: number | null;
          location_id?: string | null;
          longitude?: number | null;
          photo_path?: string | null;
          record_id?: string;
          request_id?: string | null;
          user_agent?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_events_company_id_record_id_fkey";
            columns: ["company_id", "record_id"];
            isOneToOne: false;
            referencedRelation: "attendance_records";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      attendance_notice_acceptances: {
        Row: {
          accepted_at: string;
          company_id: string;
          employee_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          company_id: string;
          employee_id: string;
          version: number;
        };
        Update: {
          accepted_at?: string;
          company_id?: string;
          employee_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_notice_acceptances_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      attendance_records: {
        Row: {
          break_minutes: number;
          clock_in_at: string;
          clock_out_at: string | null;
          company_id: string;
          created_at: string;
          created_by: string | null;
          early_minutes: number | null;
          employee_id: string;
          expected_end: string | null;
          expected_start: string | null;
          flags: string[];
          id: string;
          in_location_id: string | null;
          in_photo_path: string | null;
          late_minutes: number | null;
          note: string | null;
          out_location_id: string | null;
          out_photo_path: string | null;
          overtime_minutes: number | null;
          source: string;
          status: string;
          updated_at: string;
          work_date: string;
        };
        ComputedFields: never;
        Insert: {
          break_minutes?: number;
          clock_in_at: string;
          clock_out_at?: string | null;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          early_minutes?: number | null;
          employee_id: string;
          expected_end?: string | null;
          expected_start?: string | null;
          flags?: string[];
          id?: string;
          in_location_id?: string | null;
          in_photo_path?: string | null;
          late_minutes?: number | null;
          note?: string | null;
          out_location_id?: string | null;
          out_photo_path?: string | null;
          overtime_minutes?: number | null;
          source?: string;
          status?: string;
          updated_at?: string;
          work_date: string;
        };
        Update: {
          break_minutes?: number;
          clock_in_at?: string;
          clock_out_at?: string | null;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          early_minutes?: number | null;
          employee_id?: string;
          expected_end?: string | null;
          expected_start?: string | null;
          flags?: string[];
          id?: string;
          in_location_id?: string | null;
          in_photo_path?: string | null;
          late_minutes?: number | null;
          note?: string | null;
          out_location_id?: string | null;
          out_photo_path?: string | null;
          overtime_minutes?: number | null;
          source?: string;
          status?: string;
          updated_at?: string;
          work_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_records_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "attendance_records_company_id_in_location_id_fkey";
            columns: ["company_id", "in_location_id"];
            isOneToOne: false;
            referencedRelation: "work_locations";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "attendance_records_company_id_out_location_id_fkey";
            columns: ["company_id", "out_location_id"];
            isOneToOne: false;
            referencedRelation: "work_locations";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      attendance_settings: {
        Row: {
          company_id: string;
          late_grace_minutes: number;
          max_accuracy_m: number;
          require_photo: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          late_grace_minutes?: number;
          max_accuracy_m?: number;
          require_photo?: boolean;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          late_grace_minutes?: number;
          max_accuracy_m?: number;
          require_photo?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_settings_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: true;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_type: string;
          actor_user_id: string | null;
          changes: Json | null;
          company_id: string | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string;
          id: number;
          ip: unknown;
          metadata: Json | null;
          user_agent: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_type: string;
          actor_user_id?: string | null;
          changes?: Json | null;
          company_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: never;
          ip?: unknown;
          metadata?: Json | null;
          user_agent?: string | null;
        };
        Update: {
          action?: string;
          actor_type?: string;
          actor_user_id?: string | null;
          changes?: Json | null;
          company_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: never;
          ip?: unknown;
          metadata?: Json | null;
          user_agent?: string | null;
        };
        Relationships: [];
      };
      billing_invoices: {
        Row: {
          billing_interval: Database["public"]["Enums"]["billing_interval"];
          company_id: string;
          created_at: string;
          created_by: string | null;
          currency: string;
          extra_staff: number;
          extra_work_locations: number;
          id: string;
          lines: NonNullable<Json>;
          paid_at: string | null;
          plan_id: string;
          provider: string | null;
          reference: string;
          status: string;
          total_minor: number;
        };
        ComputedFields: never;
        Insert: {
          billing_interval: Database["public"]["Enums"]["billing_interval"];
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          extra_staff?: number;
          extra_work_locations?: number;
          id?: string;
          lines: NonNullable<Json>;
          paid_at?: string | null;
          plan_id: string;
          provider?: string | null;
          reference: string;
          status?: string;
          total_minor: number;
        };
        Update: {
          billing_interval?: Database["public"]["Enums"]["billing_interval"];
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          extra_staff?: number;
          extra_work_locations?: number;
          id?: string;
          lines?: NonNullable<Json>;
          paid_at?: string | null;
          plan_id?: string;
          provider?: string | null;
          reference?: string;
          status?: string;
          total_minor?: number;
        };
        Relationships: [
          {
            foreignKeyName: "billing_invoices_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "billing_invoices_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      branches: {
        Row: {
          address: NonNullable<Json>;
          archived_at: string | null;
          code: string | null;
          company_id: string;
          created_at: string;
          id: string;
          is_headquarters: boolean;
          name: string;
          phone: string | null;
          timezone: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: NonNullable<Json>;
          archived_at?: string | null;
          code?: string | null;
          company_id: string;
          created_at?: string;
          id?: string;
          is_headquarters?: boolean;
          name: string;
          phone?: string | null;
          timezone?: string | null;
          updated_at?: string;
        };
        Update: {
          address?: NonNullable<Json>;
          archived_at?: string | null;
          code?: string | null;
          company_id?: string;
          created_at?: string;
          id?: string;
          is_headquarters?: boolean;
          name?: string;
          phone?: string | null;
          timezone?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "branches_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      companies: {
        Row: {
          address: NonNullable<Json>;
          business_email: string | null;
          country_code: string;
          created_at: string;
          created_by: string | null;
          currency: string;
          id: string;
          industry: string | null;
          legal_name: string | null;
          logo_path: string | null;
          name: string;
          phone: string | null;
          size_band: string | null;
          slug: string;
          status: Database["public"]["Enums"]["company_status"];
          timezone: string;
          updated_at: string;
          website: string | null;
          work_end: string;
          work_start: string;
          working_days: number[];
        };
        ComputedFields: never;
        Insert: {
          address?: NonNullable<Json>;
          business_email?: string | null;
          country_code?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          id?: string;
          industry?: string | null;
          legal_name?: string | null;
          logo_path?: string | null;
          name: string;
          phone?: string | null;
          size_band?: string | null;
          slug: string;
          status?: Database["public"]["Enums"]["company_status"];
          timezone?: string;
          updated_at?: string;
          website?: string | null;
          work_end?: string;
          work_start?: string;
          working_days?: number[];
        };
        Update: {
          address?: NonNullable<Json>;
          business_email?: string | null;
          country_code?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          id?: string;
          industry?: string | null;
          legal_name?: string | null;
          logo_path?: string | null;
          name?: string;
          phone?: string | null;
          size_band?: string | null;
          slug?: string;
          status?: Database["public"]["Enums"]["company_status"];
          timezone?: string;
          updated_at?: string;
          website?: string | null;
          work_end?: string;
          work_start?: string;
          working_days?: number[];
        };
        Relationships: [];
      };
      company_feature_overrides: {
        Row: {
          company_id: string;
          created_at: string;
          created_by: string | null;
          enabled: boolean;
          expires_at: string | null;
          feature_key: string;
          id: string;
          limit_value: number | null;
          reason: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          enabled?: boolean;
          expires_at?: string | null;
          feature_key: string;
          id?: string;
          limit_value?: number | null;
          reason: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          enabled?: boolean;
          expires_at?: string | null;
          feature_key?: string;
          id?: string;
          limit_value?: number | null;
          reason?: string;
        };
        Relationships: [
          {
            foreignKeyName: "company_feature_overrides_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "company_feature_overrides_feature_key_fkey";
            columns: ["feature_key"];
            isOneToOne: false;
            referencedRelation: "features";
            referencedColumns: ["key"];
          },
        ];
      };
      company_invitations: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          company_id: string;
          created_at: string;
          email: string;
          employee_id: string | null;
          expires_at: string;
          id: string;
          invited_by: string | null;
          revoked_at: string | null;
          role_ids: string[];
          status: Database["public"]["Enums"]["invitation_status"];
          token_hash: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          company_id: string;
          created_at?: string;
          email: string;
          employee_id?: string | null;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          revoked_at?: string | null;
          role_ids?: string[];
          status?: Database["public"]["Enums"]["invitation_status"];
          token_hash: string;
          updated_at?: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          company_id?: string;
          created_at?: string;
          email?: string;
          employee_id?: string | null;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          revoked_at?: string | null;
          role_ids?: string[];
          status?: Database["public"]["Enums"]["invitation_status"];
          token_hash?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "company_invitations_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "company_invitations_employee_fk";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      company_members: {
        Row: {
          company_id: string;
          created_at: string;
          id: string;
          invited_by: string | null;
          joined_at: string;
          removed_at: string | null;
          status: Database["public"]["Enums"]["member_status"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          id?: string;
          invited_by?: string | null;
          joined_at?: string;
          removed_at?: string | null;
          status?: Database["public"]["Enums"]["member_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          id?: string;
          invited_by?: string | null;
          joined_at?: string;
          removed_at?: string | null;
          status?: Database["public"]["Enums"]["member_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      company_subscriptions: {
        Row: {
          billing_interval: Database["public"]["Enums"]["billing_interval"] | null;
          cancel_at_period_end: boolean;
          company_id: string;
          created_at: string;
          current_period_end: string | null;
          current_period_start: string | null;
          extra_staff: number;
          extra_work_locations: number;
          id: string;
          pending_change_at: string | null;
          pending_plan_id: string | null;
          plan_id: string;
          staff_selection_required: boolean;
          status: Database["public"]["Enums"]["subscription_status"];
          trial_ends_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          billing_interval?: Database["public"]["Enums"]["billing_interval"] | null;
          cancel_at_period_end?: boolean;
          company_id: string;
          created_at?: string;
          current_period_end?: string | null;
          current_period_start?: string | null;
          extra_staff?: number;
          extra_work_locations?: number;
          id?: string;
          pending_change_at?: string | null;
          pending_plan_id?: string | null;
          plan_id: string;
          staff_selection_required?: boolean;
          status?: Database["public"]["Enums"]["subscription_status"];
          trial_ends_at?: string | null;
          updated_at?: string;
        };
        Update: {
          billing_interval?: Database["public"]["Enums"]["billing_interval"] | null;
          cancel_at_period_end?: boolean;
          company_id?: string;
          created_at?: string;
          current_period_end?: string | null;
          current_period_start?: string | null;
          extra_staff?: number;
          extra_work_locations?: number;
          id?: string;
          pending_change_at?: string | null;
          pending_plan_id?: string | null;
          plan_id?: string;
          staff_selection_required?: boolean;
          status?: Database["public"]["Enums"]["subscription_status"];
          trial_ends_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "company_subscriptions_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: true;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "company_subscriptions_pending_plan_id_fkey";
            columns: ["pending_plan_id"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "company_subscriptions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_events: {
        Row: {
          actor_user_id: string | null;
          company_id: string;
          contract_id: string;
          created_at: string;
          details: NonNullable<Json>;
          event: string;
          id: number;
          party: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor_user_id?: string | null;
          company_id: string;
          contract_id: string;
          created_at?: string;
          details?: NonNullable<Json>;
          event: string;
          id?: never;
          party?: string | null;
        };
        Update: {
          actor_user_id?: string | null;
          company_id?: string;
          contract_id?: string;
          created_at?: string;
          details?: NonNullable<Json>;
          event?: string;
          id?: never;
          party?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "contract_events_company_id_contract_id_fkey";
            columns: ["company_id", "contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      contract_signatures: {
        Row: {
          code_verified_at: string;
          company_id: string;
          consent_text: string;
          consent_version: string;
          content_hash: string;
          contract_id: string;
          id: string;
          ip_address: unknown;
          mark: string;
          mark_type: string;
          party: string;
          signed_at: string;
          signer_name: string;
          signer_user_id: string;
          user_agent: string | null;
        };
        ComputedFields: never;
        Insert: {
          code_verified_at: string;
          company_id: string;
          consent_text: string;
          consent_version: string;
          content_hash: string;
          contract_id: string;
          id?: string;
          ip_address?: unknown;
          mark: string;
          mark_type: string;
          party: string;
          signed_at?: string;
          signer_name: string;
          signer_user_id: string;
          user_agent?: string | null;
        };
        Update: {
          code_verified_at?: string;
          company_id?: string;
          consent_text?: string;
          consent_version?: string;
          content_hash?: string;
          contract_id?: string;
          id?: string;
          ip_address?: unknown;
          mark?: string;
          mark_type?: string;
          party?: string;
          signed_at?: string;
          signer_name?: string;
          signer_user_id?: string;
          user_agent?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "contract_signatures_company_id_contract_id_fkey";
            columns: ["company_id", "contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      contract_signing_codes: {
        Row: {
          attempts: number;
          code_hash: string;
          company_id: string;
          contract_id: string;
          created_at: string;
          expires_at: string;
          id: string;
          used_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          code_hash: string;
          company_id: string;
          contract_id: string;
          created_at?: string;
          expires_at: string;
          id?: string;
          used_at?: string | null;
          user_id: string;
        };
        Update: {
          attempts?: number;
          code_hash?: string;
          company_id?: string;
          contract_id?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          used_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contract_signing_codes_company_id_contract_id_fkey";
            columns: ["company_id", "contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      contract_templates: {
        Row: {
          archived_at: string | null;
          body: string;
          company_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          kind: Database["public"]["Enums"]["contract_kind"];
          name: string;
          starter_key: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          body: string;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["contract_kind"];
          name: string;
          starter_key?: string | null;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          body?: string;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["contract_kind"];
          name?: string;
          starter_key?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contract_templates_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      contracts: {
        Row: {
          amends_id: string | null;
          body: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          company_id: string;
          completed_at: string | null;
          content_hash: string | null;
          created_at: string;
          created_by: string | null;
          employee_id: string;
          final_pdf_hash: string | null;
          final_pdf_path: string | null;
          id: string;
          kind: Database["public"]["Enums"]["contract_kind"];
          sent_at: string | null;
          sent_by: string | null;
          status: Database["public"]["Enums"]["contract_status"];
          template_id: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amends_id?: string | null;
          body: string;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          company_id: string;
          completed_at?: string | null;
          content_hash?: string | null;
          created_at?: string;
          created_by?: string | null;
          employee_id: string;
          final_pdf_hash?: string | null;
          final_pdf_path?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["contract_kind"];
          sent_at?: string | null;
          sent_by?: string | null;
          status?: Database["public"]["Enums"]["contract_status"];
          template_id?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          amends_id?: string | null;
          body?: string;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          company_id?: string;
          completed_at?: string | null;
          content_hash?: string | null;
          created_at?: string;
          created_by?: string | null;
          employee_id?: string;
          final_pdf_hash?: string | null;
          final_pdf_path?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["contract_kind"];
          sent_at?: string | null;
          sent_by?: string | null;
          status?: Database["public"]["Enums"]["contract_status"];
          template_id?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contracts_company_id_amends_id_fkey";
            columns: ["company_id", "amends_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "contracts_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "contracts_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contracts_company_id_template_id_fkey";
            columns: ["company_id", "template_id"];
            isOneToOne: false;
            referencedRelation: "contract_templates";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      employee_documents: {
        Row: {
          archived_at: string | null;
          archived_by: string | null;
          category: string;
          company_id: string;
          content_type: string | null;
          created_at: string;
          employee_id: string;
          id: string;
          name: string;
          size_bytes: number;
          storage_path: string;
          uploaded_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          archived_by?: string | null;
          category: string;
          company_id: string;
          content_type?: string | null;
          created_at?: string;
          employee_id: string;
          id?: string;
          name: string;
          size_bytes: number;
          storage_path: string;
          uploaded_by?: string | null;
        };
        Update: {
          archived_at?: string | null;
          archived_by?: string | null;
          category?: string;
          company_id?: string;
          content_type?: string | null;
          created_at?: string;
          employee_id?: string;
          id?: string;
          name?: string;
          size_bytes?: number;
          storage_path?: string;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "employee_documents_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      employee_history: {
        Row: {
          actor_user_id: string | null;
          company_id: string;
          created_at: string;
          details: NonNullable<Json>;
          employee_id: string;
          event: string;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          actor_user_id?: string | null;
          company_id: string;
          created_at?: string;
          details?: NonNullable<Json>;
          employee_id: string;
          event: string;
          id?: never;
        };
        Update: {
          actor_user_id?: string | null;
          company_id?: string;
          created_at?: string;
          details?: NonNullable<Json>;
          employee_id?: string;
          event?: string;
          id?: never;
        };
        Relationships: [
          {
            foreignKeyName: "employee_history_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      employee_private: {
        Row: {
          bank_account_name: string | null;
          bank_account_number: string | null;
          bank_name: string | null;
          company_id: string;
          created_at: string;
          date_of_birth: string | null;
          emergency_name: string | null;
          emergency_phone: string | null;
          emergency_relationship: string | null;
          employee_id: string;
          gender: string | null;
          home_address: NonNullable<Json>;
          kin_name: string | null;
          kin_phone: string | null;
          kin_relationship: string | null;
          pension_pin: string | null;
          pfa_name: string | null;
          tin: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          bank_account_name?: string | null;
          bank_account_number?: string | null;
          bank_name?: string | null;
          company_id: string;
          created_at?: string;
          date_of_birth?: string | null;
          emergency_name?: string | null;
          emergency_phone?: string | null;
          emergency_relationship?: string | null;
          employee_id: string;
          gender?: string | null;
          home_address?: NonNullable<Json>;
          kin_name?: string | null;
          kin_phone?: string | null;
          kin_relationship?: string | null;
          pension_pin?: string | null;
          pfa_name?: string | null;
          tin?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          bank_account_name?: string | null;
          bank_account_number?: string | null;
          bank_name?: string | null;
          company_id?: string;
          created_at?: string;
          date_of_birth?: string | null;
          emergency_name?: string | null;
          emergency_phone?: string | null;
          emergency_relationship?: string | null;
          employee_id?: string;
          gender?: string | null;
          home_address?: NonNullable<Json>;
          kin_name?: string | null;
          kin_phone?: string | null;
          kin_relationship?: string | null;
          pension_pin?: string | null;
          pfa_name?: string | null;
          tin?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "employee_private_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      employees: {
        Row: {
          branch_id: string | null;
          company_id: string;
          created_at: string;
          created_by: string | null;
          email: string | null;
          employment_type: Database["public"]["Enums"]["employment_type"];
          end_date: string | null;
          first_name: string | null;
          full_name: string;
          id: string;
          job_description_id: string | null;
          job_title: string | null;
          last_name: string | null;
          member_id: string | null;
          phone: string | null;
          plan_suspended_at: string | null;
          reports_to: string | null;
          staff_number: number;
          start_date: string | null;
          status: Database["public"]["Enums"]["staff_status"];
          status_before_plan_suspension: Database["public"]["Enums"]["staff_status"] | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id?: string | null;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          employment_type?: Database["public"]["Enums"]["employment_type"];
          end_date?: string | null;
          first_name?: string | null;
          full_name: string;
          id?: string;
          job_description_id?: string | null;
          job_title?: string | null;
          last_name?: string | null;
          member_id?: string | null;
          phone?: string | null;
          plan_suspended_at?: string | null;
          reports_to?: string | null;
          staff_number?: number;
          start_date?: string | null;
          status?: Database["public"]["Enums"]["staff_status"];
          status_before_plan_suspension?: Database["public"]["Enums"]["staff_status"] | null;
          updated_at?: string;
        };
        Update: {
          branch_id?: string | null;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          employment_type?: Database["public"]["Enums"]["employment_type"];
          end_date?: string | null;
          first_name?: string | null;
          full_name?: string;
          id?: string;
          job_description_id?: string | null;
          job_title?: string | null;
          last_name?: string | null;
          member_id?: string | null;
          phone?: string | null;
          plan_suspended_at?: string | null;
          reports_to?: string | null;
          staff_number?: number;
          start_date?: string | null;
          status?: Database["public"]["Enums"]["staff_status"];
          status_before_plan_suspension?: Database["public"]["Enums"]["staff_status"] | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "employees_company_id_branch_id_fkey";
            columns: ["company_id", "branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "employees_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "employees_company_id_member_id_fkey";
            columns: ["company_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "company_members";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "employees_job_description_fk";
            columns: ["company_id", "job_description_id"];
            isOneToOne: false;
            referencedRelation: "job_descriptions";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "employees_reports_to_fk";
            columns: ["company_id", "reports_to"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      features: {
        Row: {
          description: string;
          key: string;
          kind: string;
        };
        ComputedFields: never;
        Insert: {
          description: string;
          key: string;
          kind: string;
        };
        Update: {
          description?: string;
          key?: string;
          kind?: string;
        };
        Relationships: [];
      };
      form_assignments: {
        Row: {
          company_id: string;
          created_at: string;
          created_by: string | null;
          due_date: string | null;
          employee_id: string;
          fields: NonNullable<Json>;
          form_id: string | null;
          form_name: string;
          id: string;
          is_private: boolean;
          note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          setup_item_id: string | null;
          status: Database["public"]["Enums"]["form_assignment_status"];
          submitted_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          due_date?: string | null;
          employee_id: string;
          fields: NonNullable<Json>;
          form_id?: string | null;
          form_name: string;
          id?: string;
          is_private: boolean;
          note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          setup_item_id?: string | null;
          status?: Database["public"]["Enums"]["form_assignment_status"];
          submitted_at?: string | null;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          due_date?: string | null;
          employee_id?: string;
          fields?: NonNullable<Json>;
          form_id?: string | null;
          form_name?: string;
          id?: string;
          is_private?: boolean;
          note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          setup_item_id?: string | null;
          status?: Database["public"]["Enums"]["form_assignment_status"];
          submitted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "form_assignments_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "form_assignments_company_id_form_id_fkey";
            columns: ["company_id", "form_id"];
            isOneToOne: false;
            referencedRelation: "forms";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "form_assignments_setup_item_fk";
            columns: ["company_id", "setup_item_id"];
            isOneToOne: false;
            referencedRelation: "staff_setup_items";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      form_fields: {
        Row: {
          company_id: string;
          created_at: string;
          form_id: string;
          help: string | null;
          id: string;
          label: string;
          maps_to: string | null;
          options: NonNullable<Json>;
          position: number;
          required: boolean;
          type: Database["public"]["Enums"]["form_field_type"];
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          form_id: string;
          help?: string | null;
          id?: string;
          label: string;
          maps_to?: string | null;
          options?: NonNullable<Json>;
          position?: number;
          required?: boolean;
          type: Database["public"]["Enums"]["form_field_type"];
        };
        Update: {
          company_id?: string;
          created_at?: string;
          form_id?: string;
          help?: string | null;
          id?: string;
          label?: string;
          maps_to?: string | null;
          options?: NonNullable<Json>;
          position?: number;
          required?: boolean;
          type?: Database["public"]["Enums"]["form_field_type"];
        };
        Relationships: [
          {
            foreignKeyName: "form_fields_company_id_form_id_fkey";
            columns: ["company_id", "form_id"];
            isOneToOne: false;
            referencedRelation: "forms";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      form_responses: {
        Row: {
          answers: NonNullable<Json>;
          assignment_id: string;
          company_id: string;
          employee_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: NonNullable<Json>;
          assignment_id: string;
          company_id: string;
          employee_id: string;
          updated_at?: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          assignment_id?: string;
          company_id?: string;
          employee_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "form_responses_company_id_assignment_id_fkey";
            columns: ["company_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "form_assignments";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      forms: {
        Row: {
          archived_at: string | null;
          company_id: string;
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          is_private: boolean;
          name: string;
          starter_key: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          is_private?: boolean;
          name: string;
          starter_key?: string | null;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          is_private?: boolean;
          name?: string;
          starter_key?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "forms_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      interview_feedback: {
        Row: {
          applicant_id: string;
          company_id: string;
          created_at: string;
          id: string;
          interview_id: string;
          member_id: string;
          notes: string | null;
          rating: number | null;
          recommendation: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          applicant_id: string;
          company_id: string;
          created_at?: string;
          id?: string;
          interview_id: string;
          member_id: string;
          notes?: string | null;
          rating?: number | null;
          recommendation: string;
          updated_at?: string;
        };
        Update: {
          applicant_id?: string;
          company_id?: string;
          created_at?: string;
          id?: string;
          interview_id?: string;
          member_id?: string;
          notes?: string | null;
          rating?: number | null;
          recommendation?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "interview_feedback_company_id_applicant_id_fkey";
            columns: ["company_id", "applicant_id"];
            isOneToOne: false;
            referencedRelation: "applicants";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "interview_feedback_company_id_interview_id_fkey";
            columns: ["company_id", "interview_id"];
            isOneToOne: false;
            referencedRelation: "interviews";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "interview_feedback_company_id_member_id_fkey";
            columns: ["company_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "company_members";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      interviews: {
        Row: {
          applicant_id: string;
          company_id: string;
          created_at: string;
          created_by: string | null;
          duration_minutes: number;
          id: string;
          interviewer_member_ids: string[];
          location: string | null;
          scheduled_at: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          applicant_id: string;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          duration_minutes?: number;
          id?: string;
          interviewer_member_ids?: string[];
          location?: string | null;
          scheduled_at: string;
          status?: string;
        };
        Update: {
          applicant_id?: string;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          duration_minutes?: number;
          id?: string;
          interviewer_member_ids?: string[];
          location?: string | null;
          scheduled_at?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "interviews_company_id_applicant_id_fkey";
            columns: ["company_id", "applicant_id"];
            isOneToOne: false;
            referencedRelation: "applicants";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      job_description_acknowledgements: {
        Row: {
          acknowledged_at: string;
          company_id: string;
          employee_id: string;
          id: string;
          user_agent: string | null;
          user_id: string;
          version_id: string;
        };
        ComputedFields: never;
        Insert: {
          acknowledged_at?: string;
          company_id: string;
          employee_id: string;
          id?: string;
          user_agent?: string | null;
          user_id: string;
          version_id: string;
        };
        Update: {
          acknowledged_at?: string;
          company_id?: string;
          employee_id?: string;
          id?: string;
          user_agent?: string | null;
          user_id?: string;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "job_description_acknowledgements_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "job_description_acknowledgements_company_id_version_id_fkey";
            columns: ["company_id", "version_id"];
            isOneToOne: false;
            referencedRelation: "job_description_versions";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      job_description_versions: {
        Row: {
          body: string;
          change_note: string | null;
          company_id: string;
          id: string;
          job_description_id: string;
          published_at: string;
          published_by: string | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          change_note?: string | null;
          company_id: string;
          id?: string;
          job_description_id: string;
          published_at?: string;
          published_by?: string | null;
          version?: number;
        };
        Update: {
          body?: string;
          change_note?: string | null;
          company_id?: string;
          id?: string;
          job_description_id?: string;
          published_at?: string;
          published_by?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "job_description_versions_company_id_job_description_id_fkey";
            columns: ["company_id", "job_description_id"];
            isOneToOne: false;
            referencedRelation: "job_descriptions";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      job_descriptions: {
        Row: {
          archived_at: string | null;
          company_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "job_descriptions_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      job_openings: {
        Row: {
          ask_cover_letter: boolean;
          branch_id: string | null;
          closing_date: string | null;
          company_id: string;
          created_at: string;
          created_by: string | null;
          description: string;
          employment_type: Database["public"]["Enums"]["employment_type"];
          id: string;
          location: string | null;
          opened_at: string | null;
          public_token: string;
          salary_text: string | null;
          status: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          ask_cover_letter?: boolean;
          branch_id?: string | null;
          closing_date?: string | null;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          employment_type?: Database["public"]["Enums"]["employment_type"];
          id?: string;
          location?: string | null;
          opened_at?: string | null;
          public_token?: string;
          salary_text?: string | null;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          ask_cover_letter?: boolean;
          branch_id?: string | null;
          closing_date?: string | null;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          employment_type?: Database["public"]["Enums"]["employment_type"];
          id?: string;
          location?: string | null;
          opened_at?: string | null;
          public_token?: string;
          salary_text?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "job_openings_company_id_branch_id_fkey";
            columns: ["company_id", "branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "job_openings_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      leave_ledger: {
        Row: {
          company_id: string;
          created_at: string;
          created_by: string | null;
          days: number;
          employee_id: string;
          id: number;
          kind: string;
          leave_type_id: string;
          note: string | null;
          request_id: string | null;
          year: number;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          days: number;
          employee_id: string;
          id?: never;
          kind: string;
          leave_type_id: string;
          note?: string | null;
          request_id?: string | null;
          year: number;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          days?: number;
          employee_id?: string;
          id?: never;
          kind?: string;
          leave_type_id?: string;
          note?: string | null;
          request_id?: string | null;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: "leave_ledger_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "leave_ledger_company_id_leave_type_id_fkey";
            columns: ["company_id", "leave_type_id"];
            isOneToOne: false;
            referencedRelation: "leave_types";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "leave_ledger_company_id_request_id_fkey";
            columns: ["company_id", "request_id"];
            isOneToOne: false;
            referencedRelation: "leave_requests";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      leave_requests: {
        Row: {
          cancelled_at: string | null;
          company_id: string;
          created_at: string;
          created_by: string | null;
          days: number;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          employee_id: string;
          end_date: string;
          half_day: boolean;
          id: string;
          leave_type_id: string;
          reason: string | null;
          start_date: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          cancelled_at?: string | null;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          days: number;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          employee_id: string;
          end_date: string;
          half_day?: boolean;
          id?: string;
          leave_type_id: string;
          reason?: string | null;
          start_date: string;
          status?: string;
        };
        Update: {
          cancelled_at?: string | null;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          days?: number;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          employee_id?: string;
          end_date?: string;
          half_day?: boolean;
          id?: string;
          leave_type_id?: string;
          reason?: string | null;
          start_date?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "leave_requests_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "leave_requests_company_id_leave_type_id_fkey";
            columns: ["company_id", "leave_type_id"];
            isOneToOne: false;
            referencedRelation: "leave_types";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      leave_types: {
        Row: {
          archived_at: string | null;
          carry_over_max: number;
          company_id: string;
          created_at: string;
          days_per_year: number | null;
          id: string;
          name: string;
          paid: boolean;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          carry_over_max?: number;
          company_id: string;
          created_at?: string;
          days_per_year?: number | null;
          id?: string;
          name: string;
          paid?: boolean;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          carry_over_max?: number;
          company_id?: string;
          created_at?: string;
          days_per_year?: number | null;
          id?: string;
          name?: string;
          paid?: boolean;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "leave_types_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      login_events: {
        Row: {
          created_at: string;
          email_hash: string | null;
          event: string;
          id: number;
          ip: unknown;
          user_agent: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email_hash?: string | null;
          event: string;
          id?: never;
          ip?: unknown;
          user_agent?: string | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          email_hash?: string | null;
          event?: string;
          id?: never;
          ip?: unknown;
          user_agent?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      member_roles: {
        Row: {
          branch_id: string | null;
          company_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          member_id: string;
          role_id: string;
          scope_type: Database["public"]["Enums"]["role_scope"];
        };
        ComputedFields: never;
        Insert: {
          branch_id?: string | null;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          member_id: string;
          role_id: string;
          scope_type?: Database["public"]["Enums"]["role_scope"];
        };
        Update: {
          branch_id?: string | null;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          member_id?: string;
          role_id?: string;
          scope_type?: Database["public"]["Enums"]["role_scope"];
        };
        Relationships: [
          {
            foreignKeyName: "member_roles_company_id_branch_id_fkey";
            columns: ["company_id", "branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "member_roles_company_id_member_id_fkey";
            columns: ["company_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "company_members";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "member_roles_company_id_role_id_fkey";
            columns: ["company_id", "role_id"];
            isOneToOne: false;
            referencedRelation: "roles";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string;
          company_id: string;
          created_at: string;
          dedupe_key: string;
          emailed_at: string | null;
          id: number;
          kind: string;
          link: string | null;
          read_at: string | null;
          title: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          company_id: string;
          created_at?: string;
          dedupe_key: string;
          emailed_at?: string | null;
          id?: never;
          kind: string;
          link?: string | null;
          read_at?: string | null;
          title: string;
          user_id: string;
        };
        Update: {
          body?: string;
          company_id?: string;
          created_at?: string;
          dedupe_key?: string;
          emailed_at?: string | null;
          id?: never;
          kind?: string;
          link?: string | null;
          read_at?: string | null;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_transactions: {
        Row: {
          amount_minor: number;
          company_id: string;
          created_at: string;
          currency: string;
          id: string;
          invoice_id: string;
          provider: string;
          provider_reference: string;
          raw: Json | null;
          status: string;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          company_id: string;
          created_at?: string;
          currency: string;
          id?: string;
          invoice_id: string;
          provider: string;
          provider_reference: string;
          raw?: Json | null;
          status: string;
          verified_at?: string | null;
        };
        Update: {
          amount_minor?: number;
          company_id?: string;
          created_at?: string;
          currency?: string;
          id?: string;
          invoice_id?: string;
          provider?: string;
          provider_reference?: string;
          raw?: Json | null;
          status?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payment_transactions_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_transactions_company_id_invoice_id_fkey";
            columns: ["company_id", "invoice_id"];
            isOneToOne: false;
            referencedRelation: "billing_invoices";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      permissions: {
        Row: {
          description: string;
          is_sensitive: boolean;
          key: string;
          module: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          description: string;
          is_sensitive?: boolean;
          key: string;
          module: string;
          sort_order?: number;
        };
        Update: {
          description?: string;
          is_sensitive?: boolean;
          key?: string;
          module?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      plan_features: {
        Row: {
          enabled: boolean;
          feature_key: string;
          limit_value: number | null;
          plan_id: string;
        };
        ComputedFields: never;
        Insert: {
          enabled?: boolean;
          feature_key: string;
          limit_value?: number | null;
          plan_id: string;
        };
        Update: {
          enabled?: boolean;
          feature_key?: string;
          limit_value?: number | null;
          plan_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plan_features_feature_key_fkey";
            columns: ["feature_key"];
            isOneToOne: false;
            referencedRelation: "features";
            referencedColumns: ["key"];
          },
          {
            foreignKeyName: "plan_features_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_admins: {
        Row: {
          created_at: string;
          created_by: string | null;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          role: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          role?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          first_name: string | null;
          full_name: string;
          id: string;
          last_name: string | null;
          locale: string;
          phone: string | null;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          first_name?: string | null;
          full_name?: string;
          id: string;
          last_name?: string | null;
          locale?: string;
          phone?: string | null;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          first_name?: string | null;
          full_name?: string;
          id?: string;
          last_name?: string | null;
          locale?: string;
          phone?: string | null;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      public_holidays: {
        Row: {
          branch_id: string | null;
          company_id: string;
          created_at: string;
          holiday_date: string;
          id: string;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id?: string | null;
          company_id: string;
          created_at?: string;
          holiday_date: string;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          branch_id?: string | null;
          company_id?: string;
          created_at?: string;
          holiday_date?: string;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "public_holidays_company_id_branch_id_fkey";
            columns: ["company_id", "branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "public_holidays_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      rate_limit_buckets: {
        Row: {
          count: number;
          key: string;
          window_start: string;
        };
        ComputedFields: never;
        Insert: {
          count?: number;
          key: string;
          window_start: string;
        };
        Update: {
          count?: number;
          key?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      role_permissions: {
        Row: {
          company_id: string;
          created_at: string;
          permission_key: string;
          role_id: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          permission_key: string;
          role_id: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          permission_key?: string;
          role_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "role_permissions_company_id_role_id_fkey";
            columns: ["company_id", "role_id"];
            isOneToOne: false;
            referencedRelation: "roles";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "role_permissions_permission_key_fkey";
            columns: ["permission_key"];
            isOneToOne: false;
            referencedRelation: "permissions";
            referencedColumns: ["key"];
          },
        ];
      };
      role_templates: {
        Row: {
          permission_key: string;
          system_key: string;
        };
        ComputedFields: never;
        Insert: {
          permission_key: string;
          system_key: string;
        };
        Update: {
          permission_key?: string;
          system_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: "role_templates_permission_key_fkey";
            columns: ["permission_key"];
            isOneToOne: false;
            referencedRelation: "permissions";
            referencedColumns: ["key"];
          },
        ];
      };
      roles: {
        Row: {
          company_id: string;
          created_at: string;
          description: string | null;
          id: string;
          is_locked: boolean;
          name: string;
          system_key: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_locked?: boolean;
          name: string;
          system_key?: string | null;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_locked?: boolean;
          name?: string;
          system_key?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "roles_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      salary_adjustments: {
        Row: {
          amount_kobo: number;
          company_id: string;
          created_at: string;
          created_by: string | null;
          employee_id: string;
          id: string;
          kind: string;
          label: string;
          note: string | null;
          period: string;
          run_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_kobo: number;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          employee_id: string;
          id?: string;
          kind: string;
          label: string;
          note?: string | null;
          period: string;
          run_id?: string | null;
        };
        Update: {
          amount_kobo?: number;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          employee_id?: string;
          id?: string;
          kind?: string;
          label?: string;
          note?: string | null;
          period?: string;
          run_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "salary_adjustments_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      salary_advances: {
        Row: {
          amount_kobo: number;
          company_id: string;
          created_at: string;
          created_by: string | null;
          employee_id: string;
          first_period: string;
          given_on: string;
          id: string;
          monthly_kobo: number;
          note: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          amount_kobo: number;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          employee_id: string;
          first_period: string;
          given_on: string;
          id?: string;
          monthly_kobo: number;
          note?: string | null;
          status?: string;
        };
        Update: {
          amount_kobo?: number;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          employee_id?: string;
          first_period?: string;
          given_on?: string;
          id?: string;
          monthly_kobo?: number;
          note?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "salary_advances_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      salary_items: {
        Row: {
          archived_at: string | null;
          company_id: string;
          created_at: string;
          id: string;
          kind: string;
          name: string;
          sort_order: number;
          statutory: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          company_id: string;
          created_at?: string;
          id?: string;
          kind: string;
          name: string;
          sort_order?: number;
          statutory?: string | null;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          company_id?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          name?: string;
          sort_order?: number;
          statutory?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "salary_items_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      salary_payments: {
        Row: {
          amount_kobo: number;
          company_id: string;
          employee_id: string;
          id: string;
          method: string;
          paid_on: string;
          recorded_at: string;
          recorded_by: string | null;
          reference: string | null;
          run_id: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_kobo: number;
          company_id: string;
          employee_id: string;
          id?: string;
          method: string;
          paid_on: string;
          recorded_at?: string;
          recorded_by?: string | null;
          reference?: string | null;
          run_id: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          amount_kobo?: number;
          company_id?: string;
          employee_id?: string;
          id?: string;
          method?: string;
          paid_on?: string;
          recorded_at?: string;
          recorded_by?: string | null;
          reference?: string | null;
          run_id?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "salary_payments_company_id_run_id_fkey";
            columns: ["company_id", "run_id"];
            isOneToOne: false;
            referencedRelation: "salary_runs";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "salary_payments_run_id_employee_id_fkey";
            columns: ["run_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "salary_run_staff";
            referencedColumns: ["run_id", "employee_id"];
          },
        ];
      };
      salary_run_lines: {
        Row: {
          amount_kobo: number;
          company_id: string;
          employee_id: string;
          explanation: string;
          id: number;
          kind: string;
          label: string;
          run_id: string;
          sort_order: number;
          source: string;
          source_id: string | null;
          statutory: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_kobo: number;
          company_id: string;
          employee_id: string;
          explanation: string;
          id?: never;
          kind: string;
          label: string;
          run_id: string;
          sort_order?: number;
          source: string;
          source_id?: string | null;
          statutory?: string | null;
        };
        Update: {
          amount_kobo?: number;
          company_id?: string;
          employee_id?: string;
          explanation?: string;
          id?: never;
          kind?: string;
          label?: string;
          run_id?: string;
          sort_order?: number;
          source?: string;
          source_id?: string | null;
          statutory?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "salary_run_lines_run_id_employee_id_fkey";
            columns: ["run_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "salary_run_staff";
            referencedColumns: ["run_id", "employee_id"];
          },
        ];
      };
      salary_run_staff: {
        Row: {
          branch_id: string | null;
          company_id: string;
          deductions_kobo: number;
          employee_id: string;
          full_name: string;
          gross_kobo: number;
          job_title: string | null;
          net_kobo: number;
          run_id: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id?: string | null;
          company_id: string;
          deductions_kobo: number;
          employee_id: string;
          full_name: string;
          gross_kobo: number;
          job_title?: string | null;
          net_kobo: number;
          run_id: string;
        };
        Update: {
          branch_id?: string | null;
          company_id?: string;
          deductions_kobo?: number;
          employee_id?: string;
          full_name?: string;
          gross_kobo?: number;
          job_title?: string | null;
          net_kobo?: number;
          run_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "salary_run_staff_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "salary_run_staff_company_id_run_id_fkey";
            columns: ["company_id", "run_id"];
            isOneToOne: false;
            referencedRelation: "salary_runs";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      salary_runs: {
        Row: {
          branch_id: string | null;
          calculated_at: string | null;
          company_id: string;
          created_at: string;
          deductions_kobo: number;
          first_approved_at: string | null;
          first_approved_by: string | null;
          gross_kobo: number;
          id: string;
          locked_at: string | null;
          locked_by: string | null;
          net_kobo: number;
          period: string;
          prepared_by: string | null;
          staff_count: number;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id?: string | null;
          calculated_at?: string | null;
          company_id: string;
          created_at?: string;
          deductions_kobo?: number;
          first_approved_at?: string | null;
          first_approved_by?: string | null;
          gross_kobo?: number;
          id?: string;
          locked_at?: string | null;
          locked_by?: string | null;
          net_kobo?: number;
          period: string;
          prepared_by?: string | null;
          staff_count?: number;
          status?: string;
        };
        Update: {
          branch_id?: string | null;
          calculated_at?: string | null;
          company_id?: string;
          created_at?: string;
          deductions_kobo?: number;
          first_approved_at?: string | null;
          first_approved_by?: string | null;
          gross_kobo?: number;
          id?: string;
          locked_at?: string | null;
          locked_by?: string | null;
          net_kobo?: number;
          period?: string;
          prepared_by?: string | null;
          staff_count?: number;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "salary_runs_company_id_branch_id_fkey";
            columns: ["company_id", "branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "salary_runs_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      salary_settings: {
        Row: {
          company_id: string;
          deduct_unpaid_leave: boolean;
          lateness_deduction_kobo: number;
          pay_day: number | null;
          require_second_approval: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          deduct_unpaid_leave?: boolean;
          lateness_deduction_kobo?: number;
          pay_day?: number | null;
          require_second_approval?: boolean;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          deduct_unpaid_leave?: boolean;
          lateness_deduction_kobo?: number;
          pay_day?: number | null;
          require_second_approval?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "salary_settings_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: true;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      setup_template_items: {
        Row: {
          company_id: string;
          created_at: string;
          details: string | null;
          document_category: string | null;
          due_offset_days: number | null;
          form_id: string | null;
          id: string;
          kind: Database["public"]["Enums"]["setup_item_kind"];
          owner: Database["public"]["Enums"]["setup_item_owner"];
          position: number;
          required: boolean;
          template_id: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          details?: string | null;
          document_category?: string | null;
          due_offset_days?: number | null;
          form_id?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["setup_item_kind"];
          owner?: Database["public"]["Enums"]["setup_item_owner"];
          position?: number;
          required?: boolean;
          template_id: string;
          title: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          details?: string | null;
          document_category?: string | null;
          due_offset_days?: number | null;
          form_id?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["setup_item_kind"];
          owner?: Database["public"]["Enums"]["setup_item_owner"];
          position?: number;
          required?: boolean;
          template_id?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "setup_template_items_company_id_template_id_fkey";
            columns: ["company_id", "template_id"];
            isOneToOne: false;
            referencedRelation: "setup_templates";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "setup_template_items_form_fk";
            columns: ["company_id", "form_id"];
            isOneToOne: false;
            referencedRelation: "forms";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      setup_templates: {
        Row: {
          archived_at: string | null;
          company_id: string;
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          name: string;
          starter_key: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          name: string;
          starter_key?: string | null;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          name?: string;
          starter_key?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "setup_templates_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      shift_swap_requests: {
        Row: {
          colleague_answered_at: string | null;
          colleague_id: string;
          colleague_shift_id: string | null;
          company_id: string;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          id: string;
          reason: string | null;
          requester_id: string;
          shift_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          colleague_answered_at?: string | null;
          colleague_id: string;
          colleague_shift_id?: string | null;
          company_id: string;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          id?: string;
          reason?: string | null;
          requester_id: string;
          shift_id: string;
          status?: string;
        };
        Update: {
          colleague_answered_at?: string | null;
          colleague_id?: string;
          colleague_shift_id?: string | null;
          company_id?: string;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          id?: string;
          reason?: string | null;
          requester_id?: string;
          shift_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shift_swap_requests_company_id_colleague_id_fkey";
            columns: ["company_id", "colleague_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "shift_swap_requests_company_id_colleague_shift_id_fkey";
            columns: ["company_id", "colleague_shift_id"];
            isOneToOne: false;
            referencedRelation: "shifts";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "shift_swap_requests_company_id_requester_id_fkey";
            columns: ["company_id", "requester_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "shift_swap_requests_company_id_shift_id_fkey";
            columns: ["company_id", "shift_id"];
            isOneToOne: false;
            referencedRelation: "shifts";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      shifts: {
        Row: {
          company_id: string;
          created_at: string;
          created_by: string | null;
          day_off: boolean;
          employee_id: string;
          end_time: string | null;
          id: string;
          location_id: string | null;
          note: string | null;
          start_time: string | null;
          updated_at: string;
          work_date: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          day_off?: boolean;
          employee_id: string;
          end_time?: string | null;
          id?: string;
          location_id?: string | null;
          note?: string | null;
          start_time?: string | null;
          updated_at?: string;
          work_date: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          day_off?: boolean;
          employee_id?: string;
          end_time?: string | null;
          id?: string;
          location_id?: string | null;
          note?: string | null;
          start_time?: string | null;
          updated_at?: string;
          work_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shifts_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "shifts_company_id_location_id_fkey";
            columns: ["company_id", "location_id"];
            isOneToOne: false;
            referencedRelation: "work_locations";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      staff_salaries: {
        Row: {
          company_id: string;
          created_at: string;
          created_by: string | null;
          effective_from: string;
          employee_id: string;
          id: string;
          note: string | null;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          created_by?: string | null;
          effective_from: string;
          employee_id: string;
          id?: string;
          note?: string | null;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          created_by?: string | null;
          effective_from?: string;
          employee_id?: string;
          id?: string;
          note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "staff_salaries_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      staff_salary_lines: {
        Row: {
          amount_kobo: number;
          company_id: string;
          item_id: string;
          salary_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_kobo: number;
          company_id: string;
          item_id: string;
          salary_id: string;
        };
        Update: {
          amount_kobo?: number;
          company_id?: string;
          item_id?: string;
          salary_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_salary_lines_company_id_item_id_fkey";
            columns: ["company_id", "item_id"];
            isOneToOne: false;
            referencedRelation: "salary_items";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "staff_salary_lines_company_id_salary_id_fkey";
            columns: ["company_id", "salary_id"];
            isOneToOne: false;
            referencedRelation: "staff_salaries";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      staff_setup_items: {
        Row: {
          company_id: string;
          created_at: string;
          details: string | null;
          document_category: string | null;
          document_id: string | null;
          done_at: string | null;
          done_by: string | null;
          due_date: string | null;
          employee_id: string;
          form_assignment_id: string | null;
          id: string;
          kind: Database["public"]["Enums"]["setup_item_kind"];
          note: string | null;
          owner: Database["public"]["Enums"]["setup_item_owner"];
          position: number;
          required: boolean;
          setup_id: string;
          status: Database["public"]["Enums"]["setup_item_status"];
          submitted_at: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          details?: string | null;
          document_category?: string | null;
          document_id?: string | null;
          done_at?: string | null;
          done_by?: string | null;
          due_date?: string | null;
          employee_id: string;
          form_assignment_id?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["setup_item_kind"];
          note?: string | null;
          owner?: Database["public"]["Enums"]["setup_item_owner"];
          position?: number;
          required?: boolean;
          setup_id: string;
          status?: Database["public"]["Enums"]["setup_item_status"];
          submitted_at?: string | null;
          title: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          details?: string | null;
          document_category?: string | null;
          document_id?: string | null;
          done_at?: string | null;
          done_by?: string | null;
          due_date?: string | null;
          employee_id?: string;
          form_assignment_id?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["setup_item_kind"];
          note?: string | null;
          owner?: Database["public"]["Enums"]["setup_item_owner"];
          position?: number;
          required?: boolean;
          setup_id?: string;
          status?: Database["public"]["Enums"]["setup_item_status"];
          submitted_at?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_setup_items_company_id_document_id_fkey";
            columns: ["company_id", "document_id"];
            isOneToOne: false;
            referencedRelation: "employee_documents";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "staff_setup_items_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "staff_setup_items_company_id_setup_id_fkey";
            columns: ["company_id", "setup_id"];
            isOneToOne: false;
            referencedRelation: "staff_setups";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "staff_setup_items_form_fk";
            columns: ["company_id", "form_assignment_id"];
            isOneToOne: false;
            referencedRelation: "form_assignments";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      staff_setups: {
        Row: {
          cancelled_at: string | null;
          company_id: string;
          completed_at: string | null;
          created_at: string;
          created_by: string | null;
          employee_id: string;
          id: string;
          start_date: string;
          status: string;
          template_id: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          cancelled_at?: string | null;
          company_id: string;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          employee_id: string;
          id?: string;
          start_date?: string;
          status?: string;
          template_id?: string | null;
          title: string;
        };
        Update: {
          cancelled_at?: string | null;
          company_id?: string;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          employee_id?: string;
          id?: string;
          start_date?: string;
          status?: string;
          template_id?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_setups_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "staff_setups_company_id_template_id_fkey";
            columns: ["company_id", "template_id"];
            isOneToOne: false;
            referencedRelation: "setup_templates";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      staff_work_hours: {
        Row: {
          company_id: string;
          employee_id: string;
          end_time: string;
          start_time: string;
          updated_at: string;
          working_days: number[];
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          employee_id: string;
          end_time: string;
          start_time: string;
          updated_at?: string;
          working_days: number[];
        };
        Update: {
          company_id?: string;
          employee_id?: string;
          end_time?: string;
          start_time?: string;
          updated_at?: string;
          working_days?: number[];
        };
        Relationships: [
          {
            foreignKeyName: "staff_work_hours_company_id_employee_id_fkey";
            columns: ["company_id", "employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["company_id", "id"];
          },
        ];
      };
      subscription_events: {
        Row: {
          actor_user_id: string | null;
          company_id: string;
          created_at: string;
          details: NonNullable<Json>;
          event: string;
          from_plan_id: string | null;
          id: number;
          to_plan_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor_user_id?: string | null;
          company_id: string;
          created_at?: string;
          details?: NonNullable<Json>;
          event: string;
          from_plan_id?: string | null;
          id?: never;
          to_plan_id?: string | null;
        };
        Update: {
          actor_user_id?: string | null;
          company_id?: string;
          created_at?: string;
          details?: NonNullable<Json>;
          event?: string;
          from_plan_id?: string | null;
          id?: never;
          to_plan_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "subscription_events_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscription_events_from_plan_id_fkey";
            columns: ["from_plan_id"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscription_events_to_plan_id_fkey";
            columns: ["to_plan_id"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      subscription_plans: {
        Row: {
          allows_extra_staff: boolean;
          allows_extra_work_locations: boolean;
          annual_price_minor: number | null;
          code: string;
          created_at: string;
          currency: string;
          description: string | null;
          extra_employee_price_minor: number;
          extra_staff_annual_price_minor: number;
          extra_work_location_annual_price_minor: number;
          extra_work_location_price_minor: number;
          id: string;
          included_employees: number;
          is_active: boolean;
          is_public: boolean;
          monthly_price_minor: number;
          name: string;
          report_history_months: number | null;
          sort_order: number;
          support_level: string | null;
          trial_days: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allows_extra_staff?: boolean;
          allows_extra_work_locations?: boolean;
          annual_price_minor?: number | null;
          code: string;
          created_at?: string;
          currency?: string;
          description?: string | null;
          extra_employee_price_minor: number;
          extra_staff_annual_price_minor?: number;
          extra_work_location_annual_price_minor?: number;
          extra_work_location_price_minor?: number;
          id?: string;
          included_employees: number;
          is_active?: boolean;
          is_public?: boolean;
          monthly_price_minor: number;
          name: string;
          report_history_months?: number | null;
          sort_order?: number;
          support_level?: string | null;
          trial_days?: number;
          updated_at?: string;
        };
        Update: {
          allows_extra_staff?: boolean;
          allows_extra_work_locations?: boolean;
          annual_price_minor?: number | null;
          code?: string;
          created_at?: string;
          currency?: string;
          description?: string | null;
          extra_employee_price_minor?: number;
          extra_staff_annual_price_minor?: number;
          extra_work_location_annual_price_minor?: number;
          extra_work_location_price_minor?: number;
          id?: string;
          included_employees?: number;
          is_active?: boolean;
          is_public?: boolean;
          monthly_price_minor?: number;
          name?: string;
          report_history_months?: number | null;
          sort_order?: number;
          support_level?: string | null;
          trial_days?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      support_access_grants: {
        Row: {
          approved_by: string | null;
          company_id: string;
          created_at: string;
          expires_at: string | null;
          granted_to: string;
          id: string;
          reason: string;
          requested_by: string | null;
          revoked_at: string | null;
          starts_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          approved_by?: string | null;
          company_id: string;
          created_at?: string;
          expires_at?: string | null;
          granted_to: string;
          id?: string;
          reason: string;
          requested_by?: string | null;
          revoked_at?: string | null;
          starts_at?: string | null;
          updated_at?: string;
        };
        Update: {
          approved_by?: string | null;
          company_id?: string;
          created_at?: string;
          expires_at?: string | null;
          granted_to?: string;
          id?: string;
          reason?: string;
          requested_by?: string | null;
          revoked_at?: string | null;
          starts_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_access_grants_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      trial_grants: {
        Row: {
          company_id: string;
          ended_at: string | null;
          ends_at: string;
          id: string;
          outcome: string;
          owner_user_id: string;
          plan_id: string;
          started_at: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          ended_at?: string | null;
          ends_at: string;
          id?: string;
          outcome?: string;
          owner_user_id: string;
          plan_id: string;
          started_at?: string;
        };
        Update: {
          company_id?: string;
          ended_at?: string | null;
          ends_at?: string;
          id?: string;
          outcome?: string;
          owner_user_id?: string;
          plan_id?: string;
          started_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trial_grants_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: true;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trial_grants_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      user_registrations: {
        Row: {
          acquisition_detail: string | null;
          acquisition_source: string | null;
          created_at: string;
          marketing_consent: boolean;
          marketing_consent_at: string | null;
          terms_accepted_at: string | null;
          terms_version: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          acquisition_detail?: string | null;
          acquisition_source?: string | null;
          created_at?: string;
          marketing_consent?: boolean;
          marketing_consent_at?: string | null;
          terms_accepted_at?: string | null;
          terms_version?: string | null;
          user_id: string;
        };
        Update: {
          acquisition_detail?: string | null;
          acquisition_source?: string | null;
          created_at?: string;
          marketing_consent?: boolean;
          marketing_consent_at?: string | null;
          terms_accepted_at?: string | null;
          terms_version?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      webhook_events: {
        Row: {
          event_id: string;
          event_type: string | null;
          id: number;
          payload: NonNullable<Json>;
          processed_at: string | null;
          processing_error: string | null;
          provider: string;
          received_at: string;
        };
        ComputedFields: never;
        Insert: {
          event_id: string;
          event_type?: string | null;
          id?: never;
          payload: NonNullable<Json>;
          processed_at?: string | null;
          processing_error?: string | null;
          provider: string;
          received_at?: string;
        };
        Update: {
          event_id?: string;
          event_type?: string | null;
          id?: never;
          payload?: NonNullable<Json>;
          processed_at?: string | null;
          processing_error?: string | null;
          provider?: string;
          received_at?: string;
        };
        Relationships: [];
      };
      work_locations: {
        Row: {
          address: NonNullable<Json>;
          archived_at: string | null;
          branch_id: string | null;
          company_id: string;
          created_at: string;
          id: string;
          latitude: number | null;
          longitude: number | null;
          name: string;
          radius_m: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: NonNullable<Json>;
          archived_at?: string | null;
          branch_id?: string | null;
          company_id: string;
          created_at?: string;
          id?: string;
          latitude?: number | null;
          longitude?: number | null;
          name: string;
          radius_m?: number | null;
          updated_at?: string;
        };
        Update: {
          address?: NonNullable<Json>;
          archived_at?: string | null;
          branch_id?: string | null;
          company_id?: string;
          created_at?: string;
          id?: string;
          latitude?: number | null;
          longitude?: number | null;
          name?: string;
          radius_m?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "work_locations_company_id_branch_id_fkey";
            columns: ["company_id", "branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["company_id", "id"];
          },
          {
            foreignKeyName: "work_locations_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_invitation: { Args: { p_token: string }; Returns: string };
      accept_location_notice: { Args: { p_company: string }; Returns: undefined };
      acknowledge_job_description: {
        Args: { p_user_agent?: string; p_version: string };
        Returns: undefined;
      };
      add_salary_adjustment: {
        Args: {
          p_amount_kobo: number;
          p_employee: string;
          p_kind: string;
          p_label: string;
          p_note: string;
          p_period: string;
        };
        Returns: string;
      };
      add_salary_advance: {
        Args: {
          p_amount_kobo: number;
          p_employee: string;
          p_first_period: string;
          p_given_on: string;
          p_monthly_kobo: number;
          p_note: string;
        };
        Returns: string;
      };
      adjust_leave_balance: {
        Args: {
          p_days: number;
          p_employee: string;
          p_note: string;
          p_type: string;
          p_year: number;
        };
        Returns: undefined;
      };
      answer_shift_swap: { Args: { p_accept: boolean; p_request: string }; Returns: undefined };
      apply_verified_payment: {
        Args: {
          p_amount_minor: number;
          p_currency: string;
          p_invoice_id: string;
          p_provider: string;
          p_provider_reference: string;
          p_raw: Json;
        };
        Returns: string;
      };
      approve_salary_run: { Args: { p_run: string }; Returns: string };
      assign_form: {
        Args: { p_due?: string; p_employees: string[]; p_form: string };
        Returns: number;
      };
      assign_job_description: {
        Args: { p_employee_ids: string[]; p_job_description: string };
        Returns: number;
      };
      attendance_break: {
        Args: {
          p_accuracy: number;
          p_action: string;
          p_company: string;
          p_lat: number;
          p_lng: number;
          p_request_id: string;
        };
        Returns: Json;
      };
      cancel_attendance_correction: { Args: { p_id: string }; Returns: undefined };
      cancel_contract: { Args: { p_contract: string; p_reason?: string }; Returns: undefined };
      cancel_form_assignment: { Args: { p_assignment: string }; Returns: undefined };
      cancel_interview: { Args: { p_interview: string }; Returns: undefined };
      cancel_leave: { Args: { p_request: string }; Returns: undefined };
      cancel_scheduled_change: { Args: { p_company: string }; Returns: undefined };
      cancel_shift_swap: { Args: { p_request: string }; Returns: undefined };
      cancel_staff_setup: { Args: { p_setup: string }; Returns: undefined };
      change_to_lower_plan: { Args: { p_company: string; p_plan_code: string }; Returns: string };
      clock_attendance: {
        Args: {
          p_accuracy: number;
          p_action: string;
          p_company: string;
          p_lat: number;
          p_lng: number;
          p_photo_path?: string;
          p_request_id: string;
          p_user_agent?: string;
        };
        Returns: Json;
      };
      complete_my_setup_item: { Args: { p_item: string }; Returns: undefined };
      create_checkout_invoice: {
        Args: {
          p_company: string;
          p_extra_locations: number;
          p_extra_staff: number;
          p_interval: Database["public"]["Enums"]["billing_interval"];
          p_plan_code: string;
        };
        Returns: string;
      };
      create_company: {
        Args: {
          p_country_code?: string;
          p_currency?: string;
          p_industry?: string;
          p_name: string;
          p_size_band?: string;
          p_slug: string;
          p_timezone?: string;
        };
        Returns: string;
      };
      create_salary_run: {
        Args: { p_branch: string; p_company: string; p_period: string };
        Returns: string;
      };
      decide_attendance_correction: {
        Args: { p_approve: boolean; p_id: string; p_note: string };
        Returns: undefined;
      };
      decide_leave: {
        Args: { p_approve: boolean; p_note: string; p_request: string };
        Returns: undefined;
      };
      decide_shift_swap: { Args: { p_approve: boolean; p_request: string }; Returns: undefined };
      delete_salary_run: { Args: { p_run: string }; Returns: undefined };
      expected_days: {
        Args: { p_company: string; p_from: string; p_to: string };
        Returns: {
          employee_id: string;
          ends_at: string;
          scheduled: boolean;
          source: string;
          starts_at: string;
          work_date: string;
        }[];
      };
      hire_applicant: {
        Args: { p_applicant: string; p_job_title: string; p_start_date: string };
        Returns: string;
      };
      invitation_preview: {
        Args: { p_token: string };
        Returns: {
          company_name: string;
          company_slug: string;
          email: string;
          expires_at: string;
        }[];
      };
      is_slug_available: { Args: { p_slug: string }; Returns: boolean };
      leave_balances: {
        Args: { p_company: string; p_year: number };
        Returns: {
          adjusted: number;
          balance: number;
          carried: number;
          employee_id: string;
          granted: number;
          leave_type_id: string;
          pending: number;
          taken: number;
        }[];
      };
      leave_calendar: {
        Args: { p_company: string; p_from: string; p_to: string };
        Returns: {
          employee_id: string;
          end_date: string;
          full_name: string;
          half_day: boolean;
          request_id: string;
          start_date: string;
          status: string;
        }[];
      };
      public_job_opening: {
        Args: { p_token: string };
        Returns: {
          ask_cover_letter: boolean;
          closing_date: string;
          company_id: string;
          company_name: string;
          description: string;
          employment_type: Database["public"]["Enums"]["employment_type"];
          id: string;
          location: string;
          salary_text: string;
          title: string;
        }[];
      };
      rate_limit_hit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number };
        Returns: {
          allowed: boolean;
          remaining: number;
          reset_at: string;
        }[];
      };
      reactivate_staff: { Args: { p_company: string; p_ids: string[] }; Returns: number };
      recalculate_salary_run: { Args: { p_run: string }; Returns: undefined };
      record_attendance_manually: {
        Args: { p_date: string; p_employee: string; p_in: string; p_note: string; p_out: string };
        Returns: string;
      };
      record_contract_signature: {
        Args: {
          p_code_verified_at: string;
          p_consent_text: string;
          p_consent_version: string;
          p_content_hash: string;
          p_contract: string;
          p_ip: unknown;
          p_mark: string;
          p_mark_type: string;
          p_party: string;
          p_signer_name: string;
          p_user: string;
          p_user_agent: string;
        };
        Returns: Json;
      };
      record_contract_view: { Args: { p_contract: string }; Returns: undefined };
      record_interview_feedback: {
        Args: { p_interview: string; p_notes: string; p_rating: number; p_recommendation: string };
        Returns: undefined;
      };
      record_leave: {
        Args: {
          p_employee: string;
          p_end: string;
          p_half: boolean;
          p_note: string;
          p_start: string;
          p_type: string;
        };
        Returns: string;
      };
      record_salary_payment: {
        Args: {
          p_employee: string;
          p_method: string;
          p_paid_on: string;
          p_reference: string;
          p_run: string;
        };
        Returns: string;
      };
      refresh_subscription: { Args: { p_company: string }; Returns: undefined };
      refresh_workspace_subscription: { Args: { p_slug: string }; Returns: undefined };
      remove_salary_adjustment: { Args: { p_adjustment: string }; Returns: undefined };
      request_attendance_correction: {
        Args: { p_company: string; p_date: string; p_in: string; p_out: string; p_reason: string };
        Returns: string;
      };
      request_leave: {
        Args: {
          p_company: string;
          p_end: string;
          p_half: boolean;
          p_reason: string;
          p_start: string;
          p_type: string;
        };
        Returns: string;
      };
      request_shift_swap: {
        Args: { p_colleague: string; p_colleague_shift: string; p_reason: string; p_shift: string };
        Returns: string;
      };
      return_salary_run: { Args: { p_run: string }; Returns: undefined };
      review_form_response: {
        Args: { p_approve: boolean; p_assignment: string; p_note?: string };
        Returns: undefined;
      };
      salary_advances_for: {
        Args: { p_company: string };
        Returns: {
          amount_kobo: number;
          employee_id: string;
          first_period: string;
          given_on: string;
          id: string;
          monthly_kobo: number;
          note: string;
          repaid_kobo: number;
          status: string;
        }[];
      };
      salary_payment_list: {
        Args: { p_run: string };
        Returns: {
          bank_account_name: string;
          bank_account_number: string;
          bank_name: string;
          employee_id: string;
          full_name: string;
          net_kobo: number;
          paid: boolean;
        }[];
      };
      schedule_interview: {
        Args: {
          p_applicant: string;
          p_at: string;
          p_duration: number;
          p_interviewers: string[];
          p_location: string;
        };
        Returns: string;
      };
      select_active_staff: {
        Args: { p_company: string; p_for_plan_code?: string; p_keep: string[] };
        Returns: number;
      };
      send_contract: { Args: { p_contract: string }; Returns: string };
      set_contract_final_document: {
        Args: { p_contract: string; p_hash: string; p_path: string };
        Returns: undefined;
      };
      set_setup_item_status: {
        Args: {
          p_item: string;
          p_note?: string;
          p_status: Database["public"]["Enums"]["setup_item_status"];
        };
        Returns: undefined;
      };
      set_staff_salary: {
        Args: { p_employee: string; p_from: string; p_lines: Json; p_note: string };
        Returns: string;
      };
      staff_salaries_for: {
        Args: { p_company: string; p_period: string };
        Returns: {
          amount_kobo: number;
          effective_from: string;
          employee_id: string;
          item_id: string;
          salary_id: string;
        }[];
      };
      start_staff_setup: {
        Args: { p_employee: string; p_start_date: string; p_template: string; p_title?: string };
        Returns: string;
      };
      start_trial: { Args: { p_company: string; p_plan_code: string }; Returns: string };
      stop_salary_advance: { Args: { p_advance: string }; Returns: undefined };
      submit_application: {
        Args: {
          p_cover_letter: string;
          p_cv_name: string;
          p_cv_path: string;
          p_email: string;
          p_first_name: string;
          p_last_name: string;
          p_phone: string;
          p_token: string;
        };
        Returns: string;
      };
      submit_form_response: { Args: { p_answers: Json; p_assignment: string }; Returns: undefined };
      submit_setup_document: { Args: { p_document: string; p_item: string }; Returns: undefined };
      subscription_overview: { Args: { p_company: string }; Returns: Json };
      subscription_quote: {
        Args: {
          p_extra_locations: number;
          p_extra_staff: number;
          p_interval: Database["public"]["Enums"]["billing_interval"];
          p_plan_code: string;
        };
        Returns: Json;
      };
      swap_colleagues: {
        Args: { p_company: string };
        Returns: {
          full_name: string;
          id: string;
        }[];
      };
      trial_eligibility: {
        Args: { p_company: string };
        Returns: {
          eligible: boolean;
          reason: string;
        }[];
      };
      void_salary_payment: { Args: { p_payment: string; p_reason: string }; Returns: undefined };
      workspace_allowances: { Args: { p_company: string }; Returns: Json };
      workspace_context: { Args: { p_slug: string }; Returns: Json };
      workspace_member_directory: {
        Args: { p_company: string };
        Returns: {
          email: string;
          full_name: string;
          joined_at: string;
          member_id: string;
          roles: Json;
          status: Database["public"]["Enums"]["member_status"];
          user_id: string;
        }[];
      };
    };
    Enums: {
      applicant_stage:
        "new" | "screening" | "interview" | "offer" | "hired" | "rejected" | "withdrawn";
      billing_interval: "monthly" | "annual";
      company_status: "active" | "suspended" | "closed";
      contract_kind: "contract" | "policy";
      contract_status: "draft" | "awaiting_signatures" | "completed" | "cancelled";
      employment_type: "full_time" | "part_time" | "contract" | "casual" | "intern";
      form_assignment_status: "pending" | "submitted" | "approved" | "returned" | "cancelled";
      form_field_type:
        | "short_text"
        | "long_text"
        | "number"
        | "date"
        | "single_choice"
        | "multi_choice"
        | "yes_no"
        | "phone"
        | "email";
      invitation_status: "pending" | "accepted" | "revoked";
      member_status: "active" | "suspended" | "removed";
      role_scope: "company" | "branch";
      setup_item_kind: "task" | "document" | "contract" | "job_description" | "form";
      setup_item_owner: "staff" | "manager";
      setup_item_status: "pending" | "submitted" | "done" | "skipped";
      staff_status:
        | "invited"
        | "onboarding"
        | "active"
        | "on_leave"
        | "suspended"
        | "plan_suspended"
        | "resigned"
        | "terminated"
        | "archived";
      subscription_status: "trialing" | "active" | "past_due" | "grace" | "canceled" | "expired";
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
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      applicant_stage: ["new", "screening", "interview", "offer", "hired", "rejected", "withdrawn"],
      billing_interval: ["monthly", "annual"],
      company_status: ["active", "suspended", "closed"],
      contract_kind: ["contract", "policy"],
      contract_status: ["draft", "awaiting_signatures", "completed", "cancelled"],
      employment_type: ["full_time", "part_time", "contract", "casual", "intern"],
      form_assignment_status: ["pending", "submitted", "approved", "returned", "cancelled"],
      form_field_type: [
        "short_text",
        "long_text",
        "number",
        "date",
        "single_choice",
        "multi_choice",
        "yes_no",
        "phone",
        "email",
      ],
      invitation_status: ["pending", "accepted", "revoked"],
      member_status: ["active", "suspended", "removed"],
      role_scope: ["company", "branch"],
      setup_item_kind: ["task", "document", "contract", "job_description", "form"],
      setup_item_owner: ["staff", "manager"],
      setup_item_status: ["pending", "submitted", "done", "skipped"],
      staff_status: [
        "invited",
        "onboarding",
        "active",
        "on_leave",
        "suspended",
        "plan_suspended",
        "resigned",
        "terminated",
        "archived",
      ],
      subscription_status: ["trialing", "active", "past_due", "grace", "canceled", "expired"],
    },
  },
} as const;
