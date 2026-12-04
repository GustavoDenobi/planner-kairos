export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      annotation_set_groups: {
        Row: {
          annotation_set_id: string
          created_at: string
          group_id: string
          id: string
          organization_id: string
        }
        Insert: {
          annotation_set_id: string
          created_at?: string
          group_id: string
          id?: string
          organization_id: string
        }
        Update: {
          annotation_set_id?: string
          created_at?: string
          group_id?: string
          id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "annotation_set_groups_annotation_set_id_fkey"
            columns: ["annotation_set_id"]
            isOneToOne: false
            referencedRelation: "annotation_sets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "annotation_set_groups_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "annotation_set_groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      annotation_set_musicians: {
        Row: {
          annotation_set_id: string
          created_at: string
          id: string
          musician_id: string
          organization_id: string
        }
        Insert: {
          annotation_set_id: string
          created_at?: string
          id?: string
          musician_id: string
          organization_id: string
        }
        Update: {
          annotation_set_id?: string
          created_at?: string
          id?: string
          musician_id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "annotation_set_musicians_annotation_set_id_fkey"
            columns: ["annotation_set_id"]
            isOneToOne: false
            referencedRelation: "annotation_sets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "annotation_set_musicians_musician_id_fkey"
            columns: ["musician_id"]
            isOneToOne: false
            referencedRelation: "musicians"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "annotation_set_musicians_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      annotation_sets: {
        Row: {
          author_user_id: string
          created_at: string
          id: string
          organization_id: string
          piece_file_id: string
          title: string | null
          updated_at: string
        }
        Insert: {
          author_user_id: string
          created_at?: string
          id?: string
          organization_id: string
          piece_file_id: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          author_user_id?: string
          created_at?: string
          id?: string
          organization_id?: string
          piece_file_id?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "annotation_sets_author_user_id_fkey"
            columns: ["author_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "annotation_sets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "annotation_sets_piece_file_id_fkey"
            columns: ["piece_file_id"]
            isOneToOne: false
            referencedRelation: "piece_files"
            referencedColumns: ["id"]
          },
        ]
      }
      assignments: {
        Row: {
          created_at: string
          ensemble_role: Database["public"]["Enums"]["ensemble_role"]
          group_id: string
          id: string
          musician_id: string
          organization_id: string
          part_id: string | null
          section_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          ensemble_role: Database["public"]["Enums"]["ensemble_role"]
          group_id: string
          id?: string
          musician_id: string
          organization_id: string
          part_id?: string | null
          section_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          ensemble_role?: Database["public"]["Enums"]["ensemble_role"]
          group_id?: string
          id?: string
          musician_id?: string
          organization_id?: string
          part_id?: string | null
          section_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_musician_id_fkey"
            columns: ["musician_id"]
            isOneToOne: false
            referencedRelation: "musicians"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
        ]
      }
      event_absences: {
        Row: {
          event_id: string
          id: string
          marked_at: string
          marked_by: string | null
          musician_id: string
          organization_id: string
        }
        Insert: {
          event_id: string
          id?: string
          marked_at?: string
          marked_by?: string | null
          musician_id: string
          organization_id: string
        }
        Update: {
          event_id?: string
          id?: string
          marked_at?: string
          marked_by?: string | null
          musician_id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_absences_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_absences_marked_by_fkey"
            columns: ["marked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_absences_musician_id_fkey"
            columns: ["musician_id"]
            isOneToOne: false
            referencedRelation: "musicians"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_absences_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      event_groups: {
        Row: {
          created_at: string
          event_id: string
          group_id: string
          id: string
          organization_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          group_id: string
          id?: string
          organization_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          group_id?: string
          id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_groups_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_groups_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      event_musicians: {
        Row: {
          created_at: string
          event_id: string
          id: string
          musician_id: string
          organization_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          musician_id: string
          organization_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          musician_id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_musicians_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_musicians_musician_id_fkey"
            columns: ["musician_id"]
            isOneToOne: false
            referencedRelation: "musicians"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_musicians_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      event_recurrence_groups: {
        Row: {
          created_at: string
          group_id: string
          id: string
          organization_id: string
          recurrence_id: string
        }
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          organization_id: string
          recurrence_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          organization_id?: string
          recurrence_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_recurrence_groups_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_recurrence_groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_recurrence_groups_recurrence_id_fkey"
            columns: ["recurrence_id"]
            isOneToOne: false
            referencedRelation: "event_recurrences"
            referencedColumns: ["id"]
          },
        ]
      }
      event_recurrence_musicians: {
        Row: {
          created_at: string
          id: string
          musician_id: string
          organization_id: string
          recurrence_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          musician_id: string
          organization_id: string
          recurrence_id: string
        }
        Update: {
          created_at?: string
          id?: string
          musician_id?: string
          organization_id?: string
          recurrence_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_recurrence_musicians_musician_id_fkey"
            columns: ["musician_id"]
            isOneToOne: false
            referencedRelation: "musicians"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_recurrence_musicians_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_recurrence_musicians_recurrence_id_fkey"
            columns: ["recurrence_id"]
            isOneToOne: false
            referencedRelation: "event_recurrences"
            referencedColumns: ["id"]
          },
        ]
      }
      event_recurrences: {
        Row: {
          cancelled_at: string | null
          created_at: string
          created_by: string | null
          duration_minutes: number | null
          id: string
          limit_anchor_at: string
          location: string | null
          notes: string | null
          organization_id: string
          rule: Json
          series_ends_at: string
          series_starts_at: string
          title: string | null
          type_id: string
          updated_at: string
        }
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          duration_minutes?: number | null
          id?: string
          limit_anchor_at?: string
          location?: string | null
          notes?: string | null
          organization_id: string
          rule: Json
          series_ends_at: string
          series_starts_at: string
          title?: string | null
          type_id: string
          updated_at?: string
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          duration_minutes?: number | null
          id?: string
          limit_anchor_at?: string
          location?: string | null
          notes?: string | null
          organization_id?: string
          rule?: Json
          series_ends_at?: string
          series_starts_at?: string
          title?: string | null
          type_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_recurrences_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_recurrences_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_recurrences_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "event_types"
            referencedColumns: ["id"]
          },
        ]
      }
      event_types: {
        Row: {
          color: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["event_kind"]
          name: string
          organization_id: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["event_kind"]
          name: string
          organization_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["event_kind"]
          name?: string
          organization_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_types_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          cancelled_at: string | null
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          is_exception: boolean
          location: string | null
          notes: string | null
          occurrence_index: number | null
          organization_id: string
          original_starts_at: string | null
          recurrence_id: string | null
          starts_at: string
          title: string | null
          type_id: string
          updated_at: string
        }
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_exception?: boolean
          location?: string | null
          notes?: string | null
          occurrence_index?: number | null
          organization_id: string
          original_starts_at?: string | null
          recurrence_id?: string | null
          starts_at: string
          title?: string | null
          type_id: string
          updated_at?: string
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_exception?: boolean
          location?: string | null
          notes?: string | null
          occurrence_index?: number | null
          organization_id?: string
          original_starts_at?: string | null
          recurrence_id?: string | null
          starts_at?: string
          title?: string | null
          type_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_recurrence_id_fkey"
            columns: ["recurrence_id"]
            isOneToOne: false
            referencedRelation: "event_recurrences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "event_types"
            referencedColumns: ["id"]
          },
        ]
      }
      group_invites: {
        Row: {
          created_at: string
          created_by_user_id: string | null
          expires_at: string
          group_id: string
          id: string
          max_uses: number
          organization_id: string
          redeemed_at: string | null
          redeemed_by_user_id: string | null
          revoked_at: string | null
          token: string | null
          token_hash: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by_user_id?: string | null
          expires_at: string
          group_id: string
          id?: string
          max_uses?: number
          organization_id: string
          redeemed_at?: string | null
          redeemed_by_user_id?: string | null
          revoked_at?: string | null
          token?: string | null
          token_hash: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by_user_id?: string | null
          expires_at?: string
          group_id?: string
          id?: string
          max_uses?: number
          organization_id?: string
          redeemed_at?: string | null
          redeemed_by_user_id?: string | null
          revoked_at?: string | null
          token?: string | null
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_invites_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_invites_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_invites_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_invites_redeemed_by_user_id_fkey"
            columns: ["redeemed_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          allow_file_download: boolean
          allow_piece_access_override: boolean
          archived_at: string | null
          audio_access_scope: Database["public"]["Enums"]["piece_file_access_scope"]
          audio_allow_download: boolean
          created_at: string
          file_access_scope: Database["public"]["Enums"]["piece_file_access_scope"]
          id: string
          kind: Database["public"]["Enums"]["group_kind"]
          name: string
          notes: string | null
          organization_id: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          allow_file_download?: boolean
          allow_piece_access_override?: boolean
          archived_at?: string | null
          audio_access_scope?: Database["public"]["Enums"]["piece_file_access_scope"]
          audio_allow_download?: boolean
          created_at?: string
          file_access_scope?: Database["public"]["Enums"]["piece_file_access_scope"]
          id?: string
          kind: Database["public"]["Enums"]["group_kind"]
          name: string
          notes?: string | null
          organization_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          allow_file_download?: boolean
          allow_piece_access_override?: boolean
          archived_at?: string | null
          audio_access_scope?: Database["public"]["Enums"]["piece_file_access_scope"]
          audio_allow_download?: boolean
          created_at?: string
          file_access_scope?: Database["public"]["Enums"]["piece_file_access_scope"]
          id?: string
          kind?: Database["public"]["Enums"]["group_kind"]
          name?: string
          notes?: string | null
          organization_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_acceptances: {
        Row: {
          accepted_at: string
          context: string
          document_type: string
          document_version: string
          id: string
          organization_id: string | null
          scope: string
          user_id: string
        }
        Insert: {
          accepted_at?: string
          context: string
          document_type: string
          document_version: string
          id?: string
          organization_id?: string | null
          scope: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          context?: string
          document_type?: string
          document_version?: string
          id?: string
          organization_id?: string | null
          scope?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "legal_acceptances_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legal_acceptances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          access_role: Database["public"]["Enums"]["access_role"]
          created_at: string
          id: string
          organization_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          access_role: Database["public"]["Enums"]["access_role"]
          created_at?: string
          id?: string
          organization_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_role?: Database["public"]["Enums"]["access_role"]
          created_at?: string
          id?: string
          organization_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      musicians: {
        Row: {
          birth_date: string | null
          created_at: string
          email: string | null
          claim_token_hash: string | null
          full_name: string
          group_invite_id: string | null
          id: string
          notes: string | null
          organization_id: string
          phone: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          birth_date?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          group_invite_id?: string | null
          id?: string
          notes?: string | null
          organization_id: string
          phone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          birth_date?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          group_invite_id?: string | null
          id?: string
          notes?: string | null
          organization_id?: string
          phone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "musicians_group_invite_id_fkey"
            columns: ["group_invite_id"]
            isOneToOne: false
            referencedRelation: "group_invites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "musicians_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "musicians_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          image_storage_key: string | null
          name: string
          plan_id: string
          requires_rules_acceptance: boolean
          rules_markdown: string | null
          rules_title: string | null
          rules_version: number
          slug: string
          time_zone: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          image_storage_key?: string | null
          name: string
          plan_id: string
          requires_rules_acceptance?: boolean
          rules_markdown?: string | null
          rules_title?: string | null
          rules_version?: number
          slug: string
          time_zone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          image_storage_key?: string | null
          name?: string
          plan_id?: string
          requires_rules_acceptance?: boolean
          rules_markdown?: string | null
          rules_title?: string | null
          rules_version?: number
          slug?: string
          time_zone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      part_divisions: {
        Row: {
          created_at: string
          id: string
          name: string
          organization_id: string
          part_id: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          organization_id: string
          part_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          part_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "part_divisions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_divisions_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
        ]
      }
      parts: {
        Row: {
          created_at: string
          default_transpose_semitones: number
          id: string
          kind: Database["public"]["Enums"]["part_kind"]
          name: string
          organization_id: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          default_transpose_semitones?: number
          id?: string
          kind: Database["public"]["Enums"]["part_kind"]
          name: string
          organization_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_transpose_semitones?: number
          id?: string
          kind?: Database["public"]["Enums"]["part_kind"]
          name?: string
          organization_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "parts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      password_recovery_codes: {
        Row: {
          code_hash: string
          created_at: string
          email: string
          expires_at: string
          id: string
          updated_at: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          code_hash: string
          created_at?: string
          email: string
          expires_at: string
          id?: string
          updated_at?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          updated_at?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "password_recovery_codes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_categories: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          organization_id: string
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          name: string
          organization_id: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_categories_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_file_annotations: {
        Row: {
          annotation_set_id: string | null
          author_user_id: string
          color: string
          created_at: string
          geometry: Json
          id: string
          layer: Database["public"]["Enums"]["annotation_layer"]
          organization_id: string
          page_number: number
          piece_file_id: string
          section_id: string | null
          type: Database["public"]["Enums"]["annotation_type"]
          updated_at: string
        }
        Insert: {
          annotation_set_id?: string | null
          author_user_id: string
          color: string
          created_at?: string
          geometry: Json
          id?: string
          layer: Database["public"]["Enums"]["annotation_layer"]
          organization_id: string
          page_number: number
          piece_file_id: string
          section_id?: string | null
          type: Database["public"]["Enums"]["annotation_type"]
          updated_at?: string
        }
        Update: {
          annotation_set_id?: string | null
          author_user_id?: string
          color?: string
          created_at?: string
          geometry?: Json
          id?: string
          layer?: Database["public"]["Enums"]["annotation_layer"]
          organization_id?: string
          page_number?: number
          piece_file_id?: string
          section_id?: string | null
          type?: Database["public"]["Enums"]["annotation_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_file_annotations_annotation_set_id_fkey"
            columns: ["annotation_set_id"]
            isOneToOne: false
            referencedRelation: "annotation_sets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_file_annotations_author_user_id_fkey"
            columns: ["author_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_file_annotations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_file_annotations_piece_file_id_fkey"
            columns: ["piece_file_id"]
            isOneToOne: false
            referencedRelation: "piece_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_file_annotations_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_file_navigation_shortcuts: {
        Row: {
          anchor_page_number: number | null
          anchor_x: number | null
          anchor_y: number | null
          author_user_id: string
          color: string
          created_at: string
          id: string
          label: string
          organization_id: string
          piece_file_id: string
          sort_order: number
          target_page_number: number
          target_x: number | null
          target_y: number | null
          updated_at: string
        }
        Insert: {
          anchor_page_number?: number | null
          anchor_x?: number | null
          anchor_y?: number | null
          author_user_id: string
          color?: string
          created_at?: string
          id?: string
          label: string
          organization_id: string
          piece_file_id: string
          sort_order: number
          target_page_number: number
          target_x?: number | null
          target_y?: number | null
          updated_at?: string
        }
        Update: {
          anchor_page_number?: number | null
          anchor_x?: number | null
          anchor_y?: number | null
          author_user_id?: string
          color?: string
          created_at?: string
          id?: string
          label?: string
          organization_id?: string
          piece_file_id?: string
          sort_order?: number
          target_page_number?: number
          target_x?: number | null
          target_y?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_file_navigation_shortcuts_author_user_id_fkey"
            columns: ["author_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_file_navigation_shortcuts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_file_navigation_shortcuts_piece_file_id_fkey"
            columns: ["piece_file_id"]
            isOneToOne: false
            referencedRelation: "piece_files"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_file_part_links: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          part_division_id: string | null
          part_id: string
          piece_file_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          part_division_id?: string | null
          part_id: string
          piece_file_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          part_division_id?: string | null
          part_id?: string
          piece_file_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_file_part_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_file_part_links_part_division_id_fkey"
            columns: ["part_division_id"]
            isOneToOne: false
            referencedRelation: "part_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_file_part_links_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_file_part_links_piece_file_id_fkey"
            columns: ["piece_file_id"]
            isOneToOne: false
            referencedRelation: "piece_files"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_file_toc_entries: {
        Row: {
          created_at: string
          end_page_number: number | null
          id: string
          label: string
          organization_id: string
          piece_file_id: string
          sort_order: number
          target_page_number: number
          target_x: number | null
          target_y: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          end_page_number?: number | null
          id?: string
          label: string
          organization_id: string
          piece_file_id: string
          sort_order: number
          target_page_number: number
          target_x?: number | null
          target_y?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_page_number?: number | null
          id?: string
          label?: string
          organization_id?: string
          piece_file_id?: string
          sort_order?: number
          target_page_number?: number
          target_x?: number | null
          target_y?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_file_toc_entries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_file_toc_entries_piece_file_id_fkey"
            columns: ["piece_file_id"]
            isOneToOne: false
            referencedRelation: "piece_files"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_files: {
        Row: {
          byte_size: number | null
          content_hash: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["piece_file_kind"]
          mime_type: string
          organization_id: string
          original_name: string
          piece_id: string
          sort_order: number
          storage_key: string
          title: string
          updated_at: string
        }
        Insert: {
          byte_size?: number | null
          content_hash?: string | null
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["piece_file_kind"]
          mime_type: string
          organization_id: string
          original_name: string
          piece_id: string
          sort_order?: number
          storage_key: string
          title: string
          updated_at?: string
        }
        Update: {
          byte_size?: number | null
          content_hash?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["piece_file_kind"]
          mime_type?: string
          organization_id?: string
          original_name?: string
          piece_id?: string
          sort_order?: number
          storage_key?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_files_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_files_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_groups: {
        Row: {
          created_at: string
          group_id: string
          id: string
          organization_id: string
          piece_id: string
        }
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          organization_id: string
          piece_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          organization_id?: string
          piece_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_groups_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_groups_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_lesson_releases: {
        Row: {
          group_id: string | null
          id: string
          musician_id: string | null
          organization_id: string
          piece_file_id: string
          piece_id: string
          released_at: string
          released_by: string | null
          toc_entry_id: string | null
        }
        Insert: {
          group_id?: string | null
          id?: string
          musician_id?: string | null
          organization_id: string
          piece_file_id: string
          piece_id: string
          released_at?: string
          released_by?: string | null
          toc_entry_id?: string | null
        }
        Update: {
          group_id?: string | null
          id?: string
          musician_id?: string | null
          organization_id?: string
          piece_file_id?: string
          piece_id?: string
          released_at?: string
          released_by?: string | null
          toc_entry_id?: string | null
        }
        Relationships: []
      }
      piece_musicians: {
        Row: {
          created_at: string
          id: string
          musician_id: string
          organization_id: string
          piece_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          musician_id: string
          organization_id: string
          piece_id: string
        }
        Update: {
          created_at?: string
          id?: string
          musician_id?: string
          organization_id?: string
          piece_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_musicians_musician_id_fkey"
            columns: ["musician_id"]
            isOneToOne: false
            referencedRelation: "musicians"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_musicians_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_musicians_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_part_links: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          part_division_id: string | null
          part_id: string
          piece_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          part_division_id?: string | null
          part_id: string
          piece_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          part_division_id?: string | null
          part_id?: string
          piece_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_part_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_part_links_part_division_id_fkey"
            columns: ["part_division_id"]
            isOneToOne: false
            referencedRelation: "part_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_part_links_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_part_links_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_theme_links: {
        Row: {
          created_at: string
          organization_id: string
          piece_id: string
          theme_id: string
        }
        Insert: {
          created_at?: string
          organization_id: string
          piece_id: string
          theme_id: string
        }
        Update: {
          created_at?: string
          organization_id?: string
          piece_id?: string
          theme_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_theme_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_theme_links_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "pieces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_theme_links_theme_id_fkey"
            columns: ["theme_id"]
            isOneToOne: false
            referencedRelation: "piece_themes"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_themes: {
        Row: {
          created_at: string
          id: string
          name: string
          organization_id: string
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          organization_id: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_themes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      pieces: {
        Row: {
          aliases: string[]
          allow_file_download: boolean | null
          audio_access_scope:
            | Database["public"]["Enums"]["piece_file_access_scope"]
            | null
          audio_allow_download: boolean | null
          category_id: string
          composer: string | null
          created_at: string
          deleted_at: string | null
          description: string | null
          file_access_scope:
            | Database["public"]["Enums"]["piece_file_access_scope"]
            | null
          file_organization: Database["public"]["Enums"]["piece_file_organization"]
          gradual_release_enabled: boolean
          id: string
          notes: string | null
          organization_id: string
          title: string
          updated_at: string
        }
        Insert: {
          aliases?: string[]
          allow_file_download?: boolean | null
          audio_access_scope?:
            | Database["public"]["Enums"]["piece_file_access_scope"]
            | null
          audio_allow_download?: boolean | null
          category_id: string
          composer?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          file_access_scope?:
            | Database["public"]["Enums"]["piece_file_access_scope"]
            | null
          file_organization?: Database["public"]["Enums"]["piece_file_organization"]
          gradual_release_enabled?: boolean
          id?: string
          notes?: string | null
          organization_id: string
          title: string
          updated_at?: string
        }
        Update: {
          aliases?: string[]
          allow_file_download?: boolean | null
          audio_access_scope?:
            | Database["public"]["Enums"]["piece_file_access_scope"]
            | null
          audio_allow_download?: boolean | null
          category_id?: string
          composer?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          file_access_scope?:
            | Database["public"]["Enums"]["piece_file_access_scope"]
            | null
          file_organization?: Database["public"]["Enums"]["piece_file_organization"]
          gradual_release_enabled?: boolean
          id?: string
          notes?: string | null
          organization_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pieces_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "piece_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pieces_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          max_groups: number | null
          max_musicians: number | null
          max_pieces: number | null
          max_storage_bytes: number | null
          name: string
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          max_groups?: number | null
          max_musicians?: number | null
          max_pieces?: number | null
          max_storage_bytes?: number | null
          name: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          max_groups?: number | null
          max_musicians?: number | null
          max_pieces?: number | null
          max_storage_bytes?: number | null
          name?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      platform_admins: {
        Row: {
          created_at: string
          created_by: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_admins_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_admins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_audit_log: {
        Row: {
          action: string
          actor_user_id: string
          created_at: string
          id: string
          metadata: Json
          target_id: string | null
          target_type: string
        }
        Insert: {
          action: string
          actor_user_id: string
          created_at?: string
          id?: string
          metadata?: Json
          target_id?: string | null
          target_type: string
        }
        Update: {
          action?: string
          actor_user_id?: string
          created_at?: string
          id?: string
          metadata?: Json
          target_id?: string | null
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_audit_log_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_submissions: {
        Row: {
          attempt: number
          byte_size: number
          duration_ms: number
          feedback: string | null
          id: string
          mime_type: string
          musician_id: string
          organization_id: string
          page_marks: Json
          period_date: string | null
          recorded_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["practice_submission_status"]
          storage_path: string
          student_note: string | null
          submitted_at: string
          submitted_by: string | null
          task_id: string
        }
        Insert: {
          attempt: number
          byte_size: number
          duration_ms: number
          feedback?: string | null
          id?: string
          mime_type: string
          musician_id: string
          organization_id: string
          page_marks?: Json
          period_date?: string | null
          recorded_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["practice_submission_status"]
          storage_path: string
          student_note?: string | null
          submitted_at?: string
          submitted_by?: string | null
          task_id: string
        }
        Update: {
          attempt?: number
          byte_size?: number
          duration_ms?: number
          feedback?: string | null
          id?: string
          mime_type?: string
          musician_id?: string
          organization_id?: string
          page_marks?: Json
          period_date?: string | null
          recorded_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["practice_submission_status"]
          storage_path?: string
          student_note?: string | null
          submitted_at?: string
          submitted_by?: string | null
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_submissions_musician_id_fkey"
            columns: ["musician_id"]
            isOneToOne: false
            referencedRelation: "musicians"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_submissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_submissions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_submissions_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_submissions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "practice_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_task_groups: {
        Row: {
          created_at: string
          group_id: string
          id: string
          organization_id: string
          task_id: string
        }
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          organization_id: string
          task_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          organization_id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_task_groups_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_task_groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_task_groups_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "practice_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_task_musicians: {
        Row: {
          created_at: string
          id: string
          musician_id: string
          organization_id: string
          task_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          musician_id: string
          organization_id: string
          task_id: string
        }
        Update: {
          created_at?: string
          id?: string
          musician_id?: string
          organization_id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_task_musicians_musician_id_fkey"
            columns: ["musician_id"]
            isOneToOne: false
            referencedRelation: "musicians"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_task_musicians_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_task_musicians_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "practice_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_tasks: {
        Row: {
          accept_late_submissions: boolean
          cadence: Database["public"]["Enums"]["practice_task_cadence"]
          ends_on: string | null
          starts_on: string | null
          weekdays: number[] | null
          closed_at: string | null
          created_at: string
          created_by: string | null
          due_at: string
          id: string
          instructions: string
          linked_event_id: string | null
          organization_id: string
          piece_file_id: string | null
          piece_id: string | null
          target_page: number | null
          target_x: number | null
          target_y: number | null
          title: string
          toc_entry_id: string | null
          toc_label_snapshot: string | null
          updated_at: string
        }
        Insert: {
          accept_late_submissions?: boolean
          cadence?: Database["public"]["Enums"]["practice_task_cadence"]
          ends_on?: string | null
          starts_on?: string | null
          weekdays?: number[] | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_at: string
          id?: string
          instructions?: string
          linked_event_id?: string | null
          organization_id: string
          piece_file_id?: string | null
          piece_id?: string | null
          target_page?: number | null
          target_x?: number | null
          target_y?: number | null
          title: string
          toc_entry_id?: string | null
          toc_label_snapshot?: string | null
          updated_at?: string
        }
        Update: {
          accept_late_submissions?: boolean
          cadence?: Database["public"]["Enums"]["practice_task_cadence"]
          ends_on?: string | null
          starts_on?: string | null
          weekdays?: number[] | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_at?: string
          id?: string
          instructions?: string
          linked_event_id?: string | null
          organization_id?: string
          piece_file_id?: string | null
          piece_id?: string | null
          target_page?: number | null
          target_x?: number | null
          target_y?: number | null
          title?: string
          toc_entry_id?: string | null
          toc_label_snapshot?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_tasks_linked_event_id_fkey"
            columns: ["linked_event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_tasks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_tasks_piece_file_id_fkey"
            columns: ["piece_file_id"]
            isOneToOne: false
            referencedRelation: "piece_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_tasks_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "pieces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_tasks_toc_entry_id_fkey"
            columns: ["toc_entry_id"]
            isOneToOne: false
            referencedRelation: "piece_file_toc_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          email: string
          id: string
          theme: Database["public"]["Enums"]["theme_preference"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name: string
          email: string
          id: string
          theme?: Database["public"]["Enums"]["theme_preference"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          email?: string
          id?: string
          theme?: Database["public"]["Enums"]["theme_preference"]
          updated_at?: string
        }
        Relationships: []
      }
      program_item_units: {
        Row: {
          created_at: string
          end_page: number | null
          id: string
          label: string | null
          navigation_shortcut_id: string | null
          organization_id: string
          piece_file_id: string
          piece_file_toc_entry_id: string | null
          program_item_id: string
          sort_order: number
          start_page: number | null
        }
        Insert: {
          created_at?: string
          end_page?: number | null
          id?: string
          label?: string | null
          navigation_shortcut_id?: string | null
          organization_id: string
          piece_file_id: string
          piece_file_toc_entry_id?: string | null
          program_item_id: string
          sort_order?: number
          start_page?: number | null
        }
        Update: {
          created_at?: string
          end_page?: number | null
          id?: string
          label?: string | null
          navigation_shortcut_id?: string | null
          organization_id?: string
          piece_file_id?: string
          piece_file_toc_entry_id?: string | null
          program_item_id?: string
          sort_order?: number
          start_page?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "program_item_units_navigation_shortcut_id_fkey"
            columns: ["navigation_shortcut_id"]
            isOneToOne: false
            referencedRelation: "piece_file_navigation_shortcuts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_item_units_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_item_units_piece_file_id_fkey"
            columns: ["piece_file_id"]
            isOneToOne: false
            referencedRelation: "piece_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_item_units_piece_file_toc_entry_id_fkey"
            columns: ["piece_file_toc_entry_id"]
            isOneToOne: false
            referencedRelation: "piece_file_toc_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_item_units_program_item_id_fkey"
            columns: ["program_item_id"]
            isOneToOne: false
            referencedRelation: "program_items"
            referencedColumns: ["id"]
          },
        ]
      }
      program_items: {
        Row: {
          created_at: string
          event_id: string
          id: string
          notes: string | null
          organization_id: string
          piece_id: string
          sort_order: number
          status: Database["public"]["Enums"]["program_item_status"]
        }
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          notes?: string | null
          organization_id: string
          piece_id: string
          sort_order?: number
          status?: Database["public"]["Enums"]["program_item_status"]
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          notes?: string | null
          organization_id?: string
          piece_id?: string
          sort_order?: number
          status?: Database["public"]["Enums"]["program_item_status"]
        }
        Relationships: [
          {
            foreignKeyName: "program_items_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_items_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      reading_playlist_items: {
        Row: {
          created_at: string
          end_page: number | null
          id: string
          label: string | null
          navigation_shortcut_id: string | null
          notes: string | null
          organization_id: string
          piece_file_id: string
          piece_file_toc_entry_id: string | null
          playlist_id: string
          reference_kind: Database["public"]["Enums"]["reading_playlist_item_reference_kind"] | null
          sort_order: number
          start_page: number | null
        }
        Insert: {
          created_at?: string
          end_page?: number | null
          id?: string
          label?: string | null
          navigation_shortcut_id?: string | null
          notes?: string | null
          organization_id: string
          piece_file_id: string
          piece_file_toc_entry_id?: string | null
          playlist_id: string
          reference_kind?: Database["public"]["Enums"]["reading_playlist_item_reference_kind"] | null
          sort_order?: number
          start_page?: number | null
        }
        Update: {
          created_at?: string
          end_page?: number | null
          id?: string
          label?: string | null
          navigation_shortcut_id?: string | null
          notes?: string | null
          organization_id?: string
          piece_file_id?: string
          piece_file_toc_entry_id?: string | null
          playlist_id?: string
          reference_kind?: Database["public"]["Enums"]["reading_playlist_item_reference_kind"] | null
          sort_order?: number
          start_page?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "reading_playlist_items_navigation_shortcut_id_fkey"
            columns: ["navigation_shortcut_id"]
            isOneToOne: false
            referencedRelation: "piece_file_navigation_shortcuts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_playlist_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_playlist_items_piece_file_id_fkey"
            columns: ["piece_file_id"]
            isOneToOne: false
            referencedRelation: "piece_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_playlist_items_piece_file_toc_entry_id_fkey"
            columns: ["piece_file_toc_entry_id"]
            isOneToOne: false
            referencedRelation: "piece_file_toc_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_playlist_items_playlist_id_fkey"
            columns: ["playlist_id"]
            isOneToOne: false
            referencedRelation: "reading_playlists"
            referencedColumns: ["id"]
          },
        ]
      }
      reading_playlists: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          name: string
          organization_id: string
          owner_user_id: string
          source_event_group_ids: string[]
          source_event_id: string | null
          source_event_musician_ids: string[]
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          name: string
          organization_id: string
          owner_user_id: string
          source_event_group_ids?: string[]
          source_event_id?: string | null
          source_event_musician_ids?: string[]
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          owner_user_id?: string
          source_event_group_ids?: string[]
          source_event_id?: string | null
          source_event_musician_ids?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reading_playlists_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_playlists_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_playlists_source_event_id_fkey"
            columns: ["source_event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      section_parts: {
        Row: {
          created_at: string
          organization_id: string
          part_id: string
          section_id: string
        }
        Insert: {
          created_at?: string
          organization_id: string
          part_id: string
          section_id: string
        }
        Update: {
          created_at?: string
          organization_id?: string
          part_id?: string
          section_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "section_parts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "section_parts_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "section_parts_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
        ]
      }
      sections: {
        Row: {
          created_at: string
          group_id: string
          id: string
          name: string
          notes: string | null
          organization_id: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          name: string
          notes?: string | null
          organization_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          name?: string
          notes?: string | null
          organization_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sections_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sections_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      append_piece_to_event_programs: {
        Args: {
          p_event_ids: string[]
          p_org_id: string
          p_piece_id: string
          p_units?: Json
        }
        Returns: Json
      }
      assert_org_plan_limit: {
        Args: { p_delta?: number; p_org_id: string; p_resource: string }
        Returns: undefined
      }
      can_access_piece_file: {
        Args: { p_piece_file_id: string }
        Returns: boolean
      }
      can_create_annotation_set: {
        Args: { p_org_id: string }
        Returns: boolean
      }
      can_download_piece_file: {
        Args: { p_piece_file_id: string }
        Returns: boolean
      }
      can_manage_piece_file_navigation_shortcuts: {
        Args: { p_piece_file_id: string }
        Returns: boolean
      }
      can_manage_piece_file_toc_entries: {
        Args: { p_piece_file_id: string }
        Returns: boolean
      }
      can_manage_piece_lesson_releases: {
        Args: { p_piece_id: string }
        Returns: boolean
      }
      can_see_annotation_set: { Args: { p_set_id: string }; Returns: boolean }
      can_see_event: { Args: { p_event_id: string }; Returns: boolean }
      can_see_piece: { Args: { p_piece_id: string }; Returns: boolean }
      can_see_recurrence: {
        Args: { p_recurrence_id: string }
        Returns: boolean
      }
      can_write_annotation_set: { Args: { p_set_id: string }; Returns: boolean }
      can_write_event: { Args: { p_event_id: string }; Returns: boolean }
      can_write_recurrence: {
        Args: { p_recurrence_id: string }
        Returns: boolean
      }
      assert_rate_limit: {
        Args: {
          p_action: string
          p_bucket_key: string
          p_max_count: number
          p_window_seconds: number
        }
        Returns: undefined
      }
      claim_musician: {
        Args: {
          p_birth_date?: string
          p_display_name: string
          p_phone?: string
          p_token: string
        }
        Returns: {
          organization_slug: string
        }[]
      }
      create_group_invite: {
        Args: { p_expires_at: string; p_group_id: string; p_max_uses?: number }
        Returns: {
          invite_id: string
          token: string
        }[]
      }
      ensure_musician_claim_token: {
        Args: { p_musician_id: string }
        Returns: string
      }
      create_musician: {
        Args: {
          p_birth_date?: string
          p_email?: string
          p_full_name: string
          p_notes?: string
          p_organization_id: string
          p_phone?: string
        }
        Returns: {
          musician_id: string
        }[]
      }
      current_musician_id: { Args: { p_org_id: string }; Returns: string }
      explain_piece_file_access: {
        Args: {
          p_organization_id: string
          p_piece_file_id: string
          p_piece_id: string
        }
        Returns: {
          file_part_names: string[]
          my_part_names: string[]
          reason: string
        }[]
      }
      get_invite_preview: {
        Args: { p_token: string }
        Returns: {
          expires_at: string
          group_id: string
          group_name: string
          invite_id: string
          organization_id: string
          organization_image_storage_key: string
          organization_name: string
          organization_slug: string
          requires_rules_acceptance: boolean
          rules_markdown: string
          rules_title: string
          rules_version: number
        }[]
      }
      get_musician_claim_preview: {
        Args: { p_token: string }
        Returns: {
          already_claimed: boolean
          assignments: Json
          musician_full_name: string
          organization_id: string
          organization_image_storage_key: string
          organization_name: string
          organization_slug: string
          requires_rules_acceptance: boolean
          rules_markdown: string
          rules_title: string
          rules_version: number
        }[]
      }
      get_org_plan_usage: {
        Args: { p_org_id: string }
        Returns: {
          events_count: number
          groups_count: number
          musicians_count: number
          pieces_count: number
          storage_bytes: number
        }[]
      }
      get_org_billing_overview: {
        Args: { p_org_id: string }
        Returns: {
          amount_cents: number
          cycle_months: number
          grace_days: number
          instructions: string | null
          next_due_date: string
          pix_key: string | null
          pix_recipient_name: string | null
          recent_payments: Json
        }[]
      }
      get_org_storage_breakdown: {
        Args: { p_org_id: string }
        Returns: {
          bytes: number
          category: string
          file_count: number
        }[]
      }
      get_org_storage_bytes: { Args: { p_org_id: string }; Returns: number }
      get_repertoire_report: {
        Args: {
          p_category_ids?: string[]
          p_event_type_ids?: string[]
          p_from: string
          p_group_ids?: string[]
          p_org_id: string
          p_time_zone?: string
          p_to: string
        }
        Returns: Json
      }
      grant_org_admin: {
        Args: { p_organization_id: string; p_user_id: string }
        Returns: undefined
      }
      has_org_role: {
        Args: {
          p_org_id: string
          p_roles: Database["public"]["Enums"]["access_role"][]
        }
        Returns: boolean
      }
      hash_token: { Args: { p_token: string }; Returns: string }
      is_conductor_for_piece: { Args: { p_piece_id: string }; Returns: boolean }
      is_group_writer_for_piece: { Args: { p_piece_id: string }; Returns: boolean }
      is_in_section: {
        Args: { p_org_id: string; p_section_id: string }
        Returns: boolean
      }
      is_lesson_released_to_me: {
        Args: { p_piece_file_id: string; p_toc_entry_id: string | null }
        Returns: boolean
      }
      is_org_member: { Args: { p_org_id: string }; Returns: boolean }
      is_platform_admin: { Args: never; Returns: boolean }
      is_section_lead_for: {
        Args: { p_org_id: string; p_section_id: string }
        Returns: boolean
      }
      is_teacher_in_org: { Args: { p_org_id: string }; Returns: boolean }
      is_teacher_of_group: {
        Args: { p_group_id: string; p_org_id: string }
        Returns: boolean
      }
      list_group_invites: {
        Args: { p_organization_id: string }
        Returns: {
          created_at: string
          expires_at: string
          group_id: string
          group_name: string
          id: string
          max_uses: number
          redeemed_at: string
          redeemed_musicians: Json
          revoked_at: string
          token: string
          use_count: number
        }[]
      }
      log_platform_audit: {
        Args: {
          p_action: string
          p_metadata?: Json
          p_target_id?: string
          p_target_type: string
        }
        Returns: undefined
      }
      merge_musicians: {
        Args: { p_source_id: string; p_target_id: string }
        Returns: undefined
      }
      merge_musicians_internal: {
        Args: { p_source_id: string; p_target_id: string }
        Returns: undefined
      }
      musician_in_teacher_groups: {
        Args: { p_musician_id: string; p_org_id: string }
        Returns: boolean
      }
      piece_allows_override: { Args: { p_piece_id: string }; Returns: boolean }
      piece_file_lesson_locked: {
        Args: { p_piece_file_id: string }
        Returns: boolean
      }
      piece_has_audience: { Args: { p_piece_id: string }; Returns: boolean }
      piece_has_part_restrictions: { Args: { p_piece_id: string }; Returns: boolean }
      platform_add_org_billing_note: {
        Args: { p_note: string; p_org_id: string }
        Returns: string
      }
      platform_assign_organization_plan: {
        Args: {
          p_note?: string | null
          p_org_id: string
          p_plan_id: string
          p_stop_billing?: boolean
        }
        Returns: undefined
      }
      platform_create_organization: {
        Args: {
          p_name: string
          p_owner_user_id: string
          p_plan_id: string
          p_slug: string
        }
        Returns: string
      }
      platform_delete_org_billing_entry: {
        Args: { p_entry_id: string }
        Returns: undefined
      }
      platform_find_user_by_email: {
        Args: { p_email: string }
        Returns: {
          display_name: string
          email: string
          id: string
        }[]
      }
      platform_get_billing_settings: {
        Args: never
        Returns: {
          instructions: string | null
          pix_key: string | null
          pix_recipient_name: string | null
        }[]
      }
      platform_get_org_billing: {
        Args: { p_org_id: string }
        Returns: {
          amount_cents: number
          cycle_months: number
          grace_days: number
          is_active: boolean
          next_due_date: string
          notes: string | null
          organization_id: string
        }[]
      }
      platform_get_organization: {
        Args: { p_org_id: string }
        Returns: {
          created_at: string
          events_count: number
          groups_count: number
          id: string
          max_groups: number
          max_musicians: number
          max_pieces: number
          max_storage_bytes: number
          memberships_count: number
          musicians_count: number
          name: string
          pieces_count: number
          plan_id: string
          plan_name: string
          plan_slug: string
          slug: string
          storage_bytes: number
        }[]
      }
      platform_get_plan: {
        Args: { p_plan_id: string }
        Returns: {
          created_at: string
          description: string
          id: string
          is_active: boolean
          max_groups: number
          max_musicians: number
          max_pieces: number
          max_storage_bytes: number
          name: string
          organizations_count: number
          slug: string
          sort_order: number
          updated_at: string
        }[]
      }
      platform_get_user: {
        Args: { p_user_id: string }
        Returns: {
          created_at: string
          display_name: string
          email: string
          id: string
          memberships: Json
          theme: Database["public"]["Enums"]["theme_preference"]
        }[]
      }
      platform_list_organizations: {
        Args: never
        Returns: {
          created_at: string
          groups_count: number
          id: string
          memberships_count: number
          musicians_count: number
          name: string
          pieces_count: number
          plan_id: string
          plan_name: string
          slug: string
          billing_amount_cents: number | null
          billing_cycle_months: number | null
          billing_grace_days: number | null
          billing_is_active: boolean | null
          billing_last_payment_on: string | null
          billing_next_due_date: string | null
        }[]
      }
      platform_list_org_billing_entries: {
        Args: { p_org_id: string }
        Returns: {
          amount_cents: number | null
          created_at: string
          created_by_name: string | null
          from_plan_name: string | null
          id: string
          kind: string
          note: string | null
          occurred_on: string
          to_plan_name: string | null
        }[]
      }
      platform_list_plans: {
        Args: never
        Returns: {
          created_at: string
          description: string
          id: string
          is_active: boolean
          max_groups: number
          max_musicians: number
          max_pieces: number
          max_storage_bytes: number
          name: string
          organizations_count: number
          slug: string
          sort_order: number
          updated_at: string
        }[]
      }
      platform_list_users: {
        Args: { p_limit?: number; p_offset?: number; p_search?: string }
        Returns: {
          created_at: string
          display_name: string
          email: string
          id: string
          memberships_count: number
          total_count: number
        }[]
      }
      platform_record_org_payment: {
        Args: {
          p_amount_cents: number
          p_next_due_date: string
          p_note: string | null
          p_org_id: string
          p_paid_on: string
        }
        Returns: string
      }
      platform_remove_membership: {
        Args: { p_org_id: string; p_user_id: string }
        Returns: undefined
      }
      platform_require_admin: { Args: never; Returns: undefined }
      platform_update_billing_settings: {
        Args: {
          p_instructions: string | null
          p_pix_key: string | null
          p_pix_recipient_name: string | null
        }
        Returns: undefined
      }
      platform_upsert_membership: {
        Args: {
          p_org_id: string
          p_role: Database["public"]["Enums"]["access_role"]
          p_user_id: string
        }
        Returns: string
      }
      platform_upsert_org_billing: {
        Args: {
          p_amount_cents: number
          p_cycle_months: number
          p_grace_days: number
          p_is_active: boolean
          p_next_due_date: string
          p_notes: string | null
          p_org_id: string
        }
        Returns: undefined
      }
      platform_upsert_plan: {
        Args: {
          p_description: string
          p_is_active: boolean
          p_max_groups: number
          p_max_musicians: number
          p_max_pieces: number
          p_max_storage_bytes: number
          p_name: string
          p_plan_id: string
          p_slug: string
          p_sort_order: number
        }
        Returns: string
      }
      redeem_group_invite: {
        Args: { p_birth_date?: string; p_phone?: string; p_token: string }
        Returns: {
          organization_slug: string
        }[]
      }
      resolve_piece_audio_access: {
        Args: { p_piece_id: string }
        Returns: {
          allow_download: boolean
          scope: Database["public"]["Enums"]["piece_file_access_scope"]
        }[]
      }
      resolve_piece_file_access: {
        Args: { p_piece_id: string }
        Returns: {
          allow_download: boolean
          scope: Database["public"]["Enums"]["piece_file_access_scope"]
        }[]
      }
      revoke_group_invite: { Args: { p_invite_id: string }; Returns: undefined }
      revoke_org_admin: {
        Args: { p_organization_id: string; p_user_id: string }
        Returns: undefined
      }
      seed_event_types: { Args: { p_org_id: string }; Returns: undefined }
      seed_piece_taxonomy: { Args: { p_org_id: string }; Returns: undefined }
      storage_org_id_from_path: { Args: { p_name: string }; Returns: string }
      storage_piece_file_id_from_path: {
        Args: { p_name: string }
        Returns: string
      }
      update_group_invite_expires: {
        Args: { p_expires_at: string; p_invite_id: string }
        Returns: undefined
      }
      update_group_invite_max_uses: {
        Args: { p_invite_id: string; p_max_uses: number }
        Returns: undefined
      }
      user_matches_piece_parts: { Args: { p_piece_id: string }; Returns: boolean }
    }
    Enums: {
      access_role: "owner" | "admin" | "member"
      annotation_layer: "personal" | "section" | "directed"
      annotation_type: "stroke" | "highlight" | "text" | "cover" | "note"
      ensemble_role: "member" | "teacher" | "section_lead" | "conductor"
      event_kind: "rehearsal" | "service" | "class" | "special"
      group_kind: "ensemble" | "choir" | "class" | "other"
      part_kind: "instrument" | "voice"
      piece_file_access_scope: "own_parts" | "all_files"
      practice_submission_status: "submitted" | "reviewed" | "redo_requested"
      practice_task_cadence: "once" | "daily"
      piece_file_kind: "score" | "audio"
      piece_file_organization: "distributed" | "sequential" | "single"
      program_item_status: "planned" | "performed" | "skipped"
      reading_playlist_item_reference_kind: "page" | "toc" | "shortcut"
      theme_preference: "light" | "dark"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      access_role: ["owner", "admin", "member"],
      annotation_layer: ["personal", "section", "directed"],
      annotation_type: ["stroke", "highlight", "text", "cover", "note"],
      ensemble_role: ["member", "teacher", "section_lead", "conductor"],
      event_kind: ["rehearsal", "service", "class", "special"],
      group_kind: ["ensemble", "choir", "class", "other"],
      part_kind: ["instrument", "voice"],
      piece_file_access_scope: ["own_parts", "all_files"],
      practice_submission_status: ["submitted", "reviewed", "redo_requested"],
      practice_task_cadence: ["once", "daily"],
      piece_file_kind: ["score", "audio"],
      piece_file_organization: ["distributed", "sequential", "single"],
      program_item_status: ["planned", "performed", "skipped"],
      reading_playlist_item_reference_kind: ["page", "toc", "shortcut"],
      theme_preference: ["light", "dark"],
    },
  },
} as const

