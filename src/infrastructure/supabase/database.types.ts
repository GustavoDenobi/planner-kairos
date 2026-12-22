
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_requests": {
                  Row: {
                    "charged": boolean,"content_hash": string | null,"created_at": string,"feature": string,"finished_at": string | null,"id": string,"input_key": string,"input_tokens": number | null,"model": string | null,"organization_id": string,"output_tokens": number | null,"piece_file_id": string | null,"result": Json | null,"status": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "charged"?: boolean,"content_hash"?: string | null,"created_at"?: string,"feature": string,"finished_at"?: string | null,"id"?: string,"input_key"?: string,"input_tokens"?: number | null,"model"?: string | null,"organization_id": string,"output_tokens"?: number | null,"piece_file_id"?: string | null,"result"?: Json | null,"status"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "charged"?: boolean,"content_hash"?: string | null,"created_at"?: string,"feature"?: string,"finished_at"?: string | null,"id"?: string,"input_key"?: string,"input_tokens"?: number | null,"model"?: string | null,"organization_id"?: string,"output_tokens"?: number | null,"piece_file_id"?: string | null,"result"?: Json | null,"status"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_requests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_requests_piece_file_id_fkey"
      columns: ["piece_file_id"]
isOneToOne: false
      referencedRelation: "piece_files"
      referencedColumns: ["id"]
    }
                  ]
                },"annotation_set_groups": {
                  Row: {
                    "annotation_set_id": string,"created_at": string,"group_id": string,"id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "annotation_set_id": string,"created_at"?: string,"group_id": string,"id"?: string,"organization_id": string
                  }
                  Update: {
                    "annotation_set_id"?: string,"created_at"?: string,"group_id"?: string,"id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "annotation_set_groups_annotation_set_id_fkey"
      columns: ["annotation_set_id"]
isOneToOne: false
      referencedRelation: "annotation_sets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "annotation_set_groups_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "annotation_set_groups_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"annotation_set_musicians": {
                  Row: {
                    "annotation_set_id": string,"created_at": string,"id": string,"musician_id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "annotation_set_id": string,"created_at"?: string,"id"?: string,"musician_id": string,"organization_id": string
                  }
                  Update: {
                    "annotation_set_id"?: string,"created_at"?: string,"id"?: string,"musician_id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "annotation_set_musicians_annotation_set_id_fkey"
      columns: ["annotation_set_id"]
isOneToOne: false
      referencedRelation: "annotation_sets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "annotation_set_musicians_musician_id_fkey"
      columns: ["musician_id"]
isOneToOne: false
      referencedRelation: "musicians"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "annotation_set_musicians_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"annotation_sets": {
                  Row: {
                    "author_user_id": string,"created_at": string,"id": string,"organization_id": string,"piece_file_id": string,"title": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_user_id": string,"created_at"?: string,"id"?: string,"organization_id": string,"piece_file_id": string,"title"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "author_user_id"?: string,"created_at"?: string,"id"?: string,"organization_id"?: string,"piece_file_id"?: string,"title"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "annotation_sets_author_user_id_fkey"
      columns: ["author_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "annotation_sets_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "annotation_sets_piece_file_id_fkey"
      columns: ["piece_file_id"]
isOneToOne: false
      referencedRelation: "piece_files"
      referencedColumns: ["id"]
    }
                  ]
                },"assignments": {
                  Row: {
                    "created_at": string,"ensemble_role": Database["public"]['Enums']["ensemble_role"],"group_id": string,"id": string,"musician_id": string,"organization_id": string,"part_id": string | null,"section_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ensemble_role": Database["public"]['Enums']["ensemble_role"],"group_id": string,"id"?: string,"musician_id": string,"organization_id": string,"part_id"?: string | null,"section_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"ensemble_role"?: Database["public"]['Enums']["ensemble_role"],"group_id"?: string,"id"?: string,"musician_id"?: string,"organization_id"?: string,"part_id"?: string | null,"section_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignments_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_musician_id_fkey"
      columns: ["musician_id"]
isOneToOne: false
      referencedRelation: "musicians"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_part_id_fkey"
      columns: ["part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "sections"
      referencedColumns: ["id"]
    }
                  ]
                },"auth_action_rate_limits": {
                  Row: {
                    "action": string,"bucket_key": string,"hit_count": number,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"bucket_key": string,"hit_count"?: number,"window_start": string
                  }
                  Update: {
                    "action"?: string,"bucket_key"?: string,"hit_count"?: number,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"event_absences": {
                  Row: {
                    "event_id": string,"id": string,"marked_at": string,"marked_by": string | null,"musician_id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"id"?: string,"marked_at"?: string,"marked_by"?: string | null,"musician_id": string,"organization_id": string
                  }
                  Update: {
                    "event_id"?: string,"id"?: string,"marked_at"?: string,"marked_by"?: string | null,"musician_id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_absences_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_absences_marked_by_fkey"
      columns: ["marked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_absences_musician_id_fkey"
      columns: ["musician_id"]
isOneToOne: false
      referencedRelation: "musicians"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_absences_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"event_groups": {
                  Row: {
                    "created_at": string,"event_id": string,"group_id": string,"id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"group_id": string,"id"?: string,"organization_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"group_id"?: string,"id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_groups_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_groups_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_groups_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"event_musicians": {
                  Row: {
                    "created_at": string,"event_id": string,"id": string,"musician_id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"id"?: string,"musician_id": string,"organization_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"id"?: string,"musician_id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_musicians_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_musicians_musician_id_fkey"
      columns: ["musician_id"]
isOneToOne: false
      referencedRelation: "musicians"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_musicians_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"event_recurrence_groups": {
                  Row: {
                    "created_at": string,"group_id": string,"id": string,"organization_id": string,"recurrence_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"group_id": string,"id"?: string,"organization_id": string,"recurrence_id": string
                  }
                  Update: {
                    "created_at"?: string,"group_id"?: string,"id"?: string,"organization_id"?: string,"recurrence_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_recurrence_groups_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_recurrence_groups_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_recurrence_groups_recurrence_id_fkey"
      columns: ["recurrence_id"]
isOneToOne: false
      referencedRelation: "event_recurrences"
      referencedColumns: ["id"]
    }
                  ]
                },"event_recurrence_musicians": {
                  Row: {
                    "created_at": string,"id": string,"musician_id": string,"organization_id": string,"recurrence_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"musician_id": string,"organization_id": string,"recurrence_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"musician_id"?: string,"organization_id"?: string,"recurrence_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_recurrence_musicians_musician_id_fkey"
      columns: ["musician_id"]
isOneToOne: false
      referencedRelation: "musicians"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_recurrence_musicians_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_recurrence_musicians_recurrence_id_fkey"
      columns: ["recurrence_id"]
isOneToOne: false
      referencedRelation: "event_recurrences"
      referencedColumns: ["id"]
    }
                  ]
                },"event_recurrences": {
                  Row: {
                    "cancelled_at": string | null,"created_at": string,"created_by": string | null,"duration_minutes": number | null,"id": string,"limit_anchor_at": string,"location": string | null,"notes": string | null,"organization_id": string,"rule": NonNullable<Json>,"series_ends_at": string,"series_starts_at": string,"title": string | null,"type_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"duration_minutes"?: number | null,"id"?: string,"limit_anchor_at"?: string,"location"?: string | null,"notes"?: string | null,"organization_id": string,"rule": NonNullable<Json>,"series_ends_at": string,"series_starts_at": string,"title"?: string | null,"type_id": string,"updated_at"?: string
                  }
                  Update: {
                    "cancelled_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"duration_minutes"?: number | null,"id"?: string,"limit_anchor_at"?: string,"location"?: string | null,"notes"?: string | null,"organization_id"?: string,"rule"?: NonNullable<Json>,"series_ends_at"?: string,"series_starts_at"?: string,"title"?: string | null,"type_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_recurrences_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_recurrences_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_recurrences_type_id_fkey"
      columns: ["type_id"]
isOneToOne: false
      referencedRelation: "event_types"
      referencedColumns: ["id"]
    }
                  ]
                },"event_types": {
                  Row: {
                    "color": string | null,"created_at": string,"id": string,"kind": Database["public"]['Enums']["event_kind"],"name": string,"organization_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string | null,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["event_kind"],"name": string,"organization_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "color"?: string | null,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["event_kind"],"name"?: string,"organization_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_types_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "cancelled_at": string | null,"created_at": string,"created_by": string | null,"ends_at": string | null,"id": string,"is_exception": boolean,"location": string | null,"notes": string | null,"occurrence_index": number | null,"organization_id": string,"original_starts_at": string | null,"recurrence_id": string | null,"starts_at": string,"title": string | null,"type_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"is_exception"?: boolean,"location"?: string | null,"notes"?: string | null,"occurrence_index"?: number | null,"organization_id": string,"original_starts_at"?: string | null,"recurrence_id"?: string | null,"starts_at": string,"title"?: string | null,"type_id": string,"updated_at"?: string
                  }
                  Update: {
                    "cancelled_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"is_exception"?: boolean,"location"?: string | null,"notes"?: string | null,"occurrence_index"?: number | null,"organization_id"?: string,"original_starts_at"?: string | null,"recurrence_id"?: string | null,"starts_at"?: string,"title"?: string | null,"type_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_recurrence_id_fkey"
      columns: ["recurrence_id"]
isOneToOne: false
      referencedRelation: "event_recurrences"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_type_id_fkey"
      columns: ["type_id"]
isOneToOne: false
      referencedRelation: "event_types"
      referencedColumns: ["id"]
    }
                  ]
                },"group_invites": {
                  Row: {
                    "created_at": string,"created_by_user_id": string | null,"expires_at": string,"group_id": string,"id": string,"max_uses": number,"organization_id": string,"redeemed_at": string | null,"redeemed_by_user_id": string | null,"revoked_at": string | null,"token": string | null,"token_hash": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by_user_id"?: string | null,"expires_at": string,"group_id": string,"id"?: string,"max_uses"?: number,"organization_id": string,"redeemed_at"?: string | null,"redeemed_by_user_id"?: string | null,"revoked_at"?: string | null,"token"?: string | null,"token_hash": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by_user_id"?: string | null,"expires_at"?: string,"group_id"?: string,"id"?: string,"max_uses"?: number,"organization_id"?: string,"redeemed_at"?: string | null,"redeemed_by_user_id"?: string | null,"revoked_at"?: string | null,"token"?: string | null,"token_hash"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_invites_created_by_user_id_fkey"
      columns: ["created_by_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_invites_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_invites_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_invites_redeemed_by_user_id_fkey"
      columns: ["redeemed_by_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"groups": {
                  Row: {
                    "allow_file_download": boolean,"allow_piece_access_override": boolean,"archived_at": string | null,"audio_access_scope": Database["public"]['Enums']["piece_file_access_scope"],"audio_allow_download": boolean,"created_at": string,"file_access_scope": Database["public"]['Enums']["piece_file_access_scope"],"id": string,"kind": Database["public"]['Enums']["group_kind"],"name": string,"notes": string | null,"organization_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_file_download"?: boolean,"allow_piece_access_override"?: boolean,"archived_at"?: string | null,"audio_access_scope"?: Database["public"]['Enums']["piece_file_access_scope"],"audio_allow_download"?: boolean,"created_at"?: string,"file_access_scope"?: Database["public"]['Enums']["piece_file_access_scope"],"id"?: string,"kind": Database["public"]['Enums']["group_kind"],"name": string,"notes"?: string | null,"organization_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "allow_file_download"?: boolean,"allow_piece_access_override"?: boolean,"archived_at"?: string | null,"audio_access_scope"?: Database["public"]['Enums']["piece_file_access_scope"],"audio_allow_download"?: boolean,"created_at"?: string,"file_access_scope"?: Database["public"]['Enums']["piece_file_access_scope"],"id"?: string,"kind"?: Database["public"]['Enums']["group_kind"],"name"?: string,"notes"?: string | null,"organization_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "groups_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"instrument_loan_acceptances": {
                  Row: {
                    "accepted_at": string,"accepted_by_user_id": string | null,"id": string,"loan_id": string,"method": Database["public"]['Enums']["instrument_loan_acceptance_method"],"organization_id": string,"registered_by": string | null,"signer_name": string,"term_hash": string,"term_version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"accepted_by_user_id"?: string | null,"id"?: string,"loan_id": string,"method": Database["public"]['Enums']["instrument_loan_acceptance_method"],"organization_id": string,"registered_by"?: string | null,"signer_name": string,"term_hash": string,"term_version": number
                  }
                  Update: {
                    "accepted_at"?: string,"accepted_by_user_id"?: string | null,"id"?: string,"loan_id"?: string,"method"?: Database["public"]['Enums']["instrument_loan_acceptance_method"],"organization_id"?: string,"registered_by"?: string | null,"signer_name"?: string,"term_hash"?: string,"term_version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "instrument_loan_acceptances_accepted_by_user_id_fkey"
      columns: ["accepted_by_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "instrument_loan_acceptances_loan_id_fkey"
      columns: ["loan_id"]
isOneToOne: true
      referencedRelation: "instrument_loans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "instrument_loan_acceptances_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "instrument_loan_acceptances_registered_by_fkey"
      columns: ["registered_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"instrument_loan_terms": {
                  Row: {
                    "created_at": string,"markdown": string,"organization_id": string,"title": string,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"markdown": string,"organization_id": string,"title": string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"markdown"?: string,"organization_id"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "instrument_loan_terms_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "instrument_loan_terms_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"instrument_loans": {
                  Row: {
                    "activated_at": string | null,"cancelled_at": string | null,"checkout_condition": Database["public"]['Enums']["instrument_condition"],"checkout_notes": string | null,"created_at": string,"created_by": string | null,"due_on": string | null,"id": string,"instrument_id": string,"musician_id": string | null,"musician_name_snapshot": string,"organization_id": string,"return_condition": Database["public"]['Enums']["instrument_condition"] | null,"return_notes": string | null,"returned_at": string | null,"returned_by": string | null,"status": Database["public"]['Enums']["instrument_loan_status"],"term_markdown": string,"term_title": string,"term_version": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activated_at"?: string | null,"cancelled_at"?: string | null,"checkout_condition": Database["public"]['Enums']["instrument_condition"],"checkout_notes"?: string | null,"created_at"?: string,"created_by"?: string | null,"due_on"?: string | null,"id"?: string,"instrument_id": string,"musician_id"?: string | null,"musician_name_snapshot": string,"organization_id": string,"return_condition"?: Database["public"]['Enums']["instrument_condition"] | null,"return_notes"?: string | null,"returned_at"?: string | null,"returned_by"?: string | null,"status"?: Database["public"]['Enums']["instrument_loan_status"],"term_markdown": string,"term_title": string,"term_version": number,"updated_at"?: string
                  }
                  Update: {
                    "activated_at"?: string | null,"cancelled_at"?: string | null,"checkout_condition"?: Database["public"]['Enums']["instrument_condition"],"checkout_notes"?: string | null,"created_at"?: string,"created_by"?: string | null,"due_on"?: string | null,"id"?: string,"instrument_id"?: string,"musician_id"?: string | null,"musician_name_snapshot"?: string,"organization_id"?: string,"return_condition"?: Database["public"]['Enums']["instrument_condition"] | null,"return_notes"?: string | null,"returned_at"?: string | null,"returned_by"?: string | null,"status"?: Database["public"]['Enums']["instrument_loan_status"],"term_markdown"?: string,"term_title"?: string,"term_version"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "instrument_loans_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "instrument_loans_instrument_id_fkey"
      columns: ["instrument_id"]
isOneToOne: false
      referencedRelation: "instruments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "instrument_loans_musician_id_fkey"
      columns: ["musician_id"]
isOneToOne: false
      referencedRelation: "musicians"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "instrument_loans_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "instrument_loans_returned_by_fkey"
      columns: ["returned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"instrument_photos": {
                  Row: {
                    "byte_size": number,"created_at": string,"created_by": string | null,"height": number | null,"id": string,"instrument_id": string,"is_primary": boolean,"loan_id": string | null,"mime_type": string,"organization_id": string,"stage": Database["public"]['Enums']["instrument_photo_stage"],"storage_path": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "byte_size": number,"created_at"?: string,"created_by"?: string | null,"height"?: number | null,"id"?: string,"instrument_id": string,"is_primary"?: boolean,"loan_id"?: string | null,"mime_type": string,"organization_id": string,"stage": Database["public"]['Enums']["instrument_photo_stage"],"storage_path": string,"width"?: number | null
                  }
                  Update: {
                    "byte_size"?: number,"created_at"?: string,"created_by"?: string | null,"height"?: number | null,"id"?: string,"instrument_id"?: string,"is_primary"?: boolean,"loan_id"?: string | null,"mime_type"?: string,"organization_id"?: string,"stage"?: Database["public"]['Enums']["instrument_photo_stage"],"storage_path"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "instrument_photos_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "instrument_photos_instrument_id_fkey"
      columns: ["instrument_id"]
isOneToOne: false
      referencedRelation: "instruments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "instrument_photos_loan_id_fkey"
      columns: ["loan_id"]
isOneToOne: false
      referencedRelation: "instrument_loans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "instrument_photos_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"instruments": {
                  Row: {
                    "asset_tag": string | null,"brand": string | null,"condition": Database["public"]['Enums']["instrument_condition"],"created_at": string,"estimated_value": number | null,"id": string,"model": string | null,"name": string,"notes": string | null,"organization_id": string,"part_id": string | null,"serial_number": string | null,"size": string | null,"status": Database["public"]['Enums']["instrument_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_tag"?: string | null,"brand"?: string | null,"condition"?: Database["public"]['Enums']["instrument_condition"],"created_at"?: string,"estimated_value"?: number | null,"id"?: string,"model"?: string | null,"name": string,"notes"?: string | null,"organization_id": string,"part_id"?: string | null,"serial_number"?: string | null,"size"?: string | null,"status"?: Database["public"]['Enums']["instrument_status"],"updated_at"?: string
                  }
                  Update: {
                    "asset_tag"?: string | null,"brand"?: string | null,"condition"?: Database["public"]['Enums']["instrument_condition"],"created_at"?: string,"estimated_value"?: number | null,"id"?: string,"model"?: string | null,"name"?: string,"notes"?: string | null,"organization_id"?: string,"part_id"?: string | null,"serial_number"?: string | null,"size"?: string | null,"status"?: Database["public"]['Enums']["instrument_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "instruments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "instruments_part_id_fkey"
      columns: ["part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["id"]
    }
                  ]
                },"legal_acceptances": {
                  Row: {
                    "accepted_at": string,"context": string,"document_type": string,"document_version": string,"id": string,"organization_id": string | null,"scope": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"context": string,"document_type": string,"document_version": string,"id"?: string,"organization_id"?: string | null,"scope": string,"user_id": string
                  }
                  Update: {
                    "accepted_at"?: string,"context"?: string,"document_type"?: string,"document_version"?: string,"id"?: string,"organization_id"?: string | null,"scope"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "legal_acceptances_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "legal_acceptances_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"mcp_requests": {
                  Row: {
                    "created_at": string,"duration_ms": number | null,"error_code": string | null,"id": string,"oauth_client_id": string | null,"ok": boolean,"organization_id": string,"result_count": number | null,"tool": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"duration_ms"?: number | null,"error_code"?: string | null,"id"?: string,"oauth_client_id"?: string | null,"ok": boolean,"organization_id": string,"result_count"?: number | null,"tool": string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"duration_ms"?: number | null,"error_code"?: string | null,"id"?: string,"oauth_client_id"?: string | null,"ok"?: boolean,"organization_id"?: string,"result_count"?: number | null,"tool"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "mcp_requests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mcp_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "access_role": Database["public"]['Enums']["access_role"],"created_at": string,"id": string,"organization_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_role": Database["public"]['Enums']["access_role"],"created_at"?: string,"id"?: string,"organization_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "access_role"?: Database["public"]['Enums']["access_role"],"created_at"?: string,"id"?: string,"organization_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"musician_claim_tokens": {
                  Row: {
                    "created_at": string,"musician_id": string,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"musician_id": string,"token": string
                  }
                  Update: {
                    "created_at"?: string,"musician_id"?: string,"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "musician_claim_tokens_musician_id_fkey"
      columns: ["musician_id"]
isOneToOne: true
      referencedRelation: "musicians"
      referencedColumns: ["id"]
    }
                  ]
                },"musicians": {
                  Row: {
                    "birth_date": string | null,"claim_token_hash": string | null,"created_at": string,"email": string | null,"full_name": string,"group_invite_id": string | null,"id": string,"notes": string | null,"organization_id": string,"phone": string | null,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "birth_date"?: string | null,"claim_token_hash"?: string | null,"created_at"?: string,"email"?: string | null,"full_name": string,"group_invite_id"?: string | null,"id"?: string,"notes"?: string | null,"organization_id": string,"phone"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "birth_date"?: string | null,"claim_token_hash"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string,"group_invite_id"?: string | null,"id"?: string,"notes"?: string | null,"organization_id"?: string,"phone"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "musicians_group_invite_id_fkey"
      columns: ["group_invite_id"]
isOneToOne: false
      referencedRelation: "group_invites"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "musicians_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "musicians_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_receipts": {
                  Row: {
                    "created_at": string,"dedupe_key": string,"recipient_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dedupe_key": string,"recipient_id": string
                  }
                  Update: {
                    "created_at"?: string,"dedupe_key"?: string,"recipient_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_receipts_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "actor_musician_ids": (string)[],"created_at": string,"event_count": number,"group_key": string,"id": string,"kind": Database["public"]['Enums']["notification_kind"],"organization_id": string,"payload": NonNullable<Json>,"pushed_at": string | null,"read_at": string | null,"recipient_id": string,"subject_id": string,"subject_type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_musician_ids"?: (string)[],"created_at"?: string,"event_count"?: number,"group_key": string,"id"?: string,"kind": Database["public"]['Enums']["notification_kind"],"organization_id": string,"payload"?: NonNullable<Json>,"pushed_at"?: string | null,"read_at"?: string | null,"recipient_id": string,"subject_id": string,"subject_type": string,"updated_at"?: string
                  }
                  Update: {
                    "actor_musician_ids"?: (string)[],"created_at"?: string,"event_count"?: number,"group_key"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["notification_kind"],"organization_id"?: string,"payload"?: NonNullable<Json>,"pushed_at"?: string | null,"read_at"?: string | null,"recipient_id"?: string,"subject_id"?: string,"subject_type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"org_billing": {
                  Row: {
                    "amount_cents": number,"created_at": string,"cycle_months": number,"grace_days": number,"is_active": boolean,"next_due_date": string,"notes": string | null,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"cycle_months"?: number,"grace_days"?: number,"is_active"?: boolean,"next_due_date": string,"notes"?: string | null,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"cycle_months"?: number,"grace_days"?: number,"is_active"?: boolean,"next_due_date"?: string,"notes"?: string | null,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "org_billing_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"org_billing_entries": {
                  Row: {
                    "amount_cents": number | null,"created_at": string,"created_by": string | null,"from_plan_id": string | null,"id": string,"kind": string,"note": string | null,"occurred_on": string,"organization_id": string,"to_plan_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents"?: number | null,"created_at"?: string,"created_by"?: string | null,"from_plan_id"?: string | null,"id"?: string,"kind": string,"note"?: string | null,"occurred_on"?: string,"organization_id": string,"to_plan_id"?: string | null
                  }
                  Update: {
                    "amount_cents"?: number | null,"created_at"?: string,"created_by"?: string | null,"from_plan_id"?: string | null,"id"?: string,"kind"?: string,"note"?: string | null,"occurred_on"?: string,"organization_id"?: string,"to_plan_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "org_billing_entries_from_plan_id_fkey"
      columns: ["from_plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "org_billing_entries_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "org_billing_entries_to_plan_id_fkey"
      columns: ["to_plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "created_at": string,"id": string,"image_storage_key": string | null,"mcp_available": boolean,"mcp_available_at": string | null,"mcp_available_by": string | null,"mcp_disconnected_at": string | null,"mcp_enabled": boolean,"mcp_enabled_at": string | null,"mcp_enabled_by": string | null,"mcp_notice_version": string | null,"mcp_tool_settings": NonNullable<Json>,"mcp_write_enabled": boolean,"mcp_write_enabled_at": string | null,"mcp_write_enabled_by": string | null,"name": string,"plan_id": string,"requires_rules_acceptance": boolean,"rules_markdown": string | null,"rules_title": string | null,"rules_version": number,"slug": string,"time_zone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"image_storage_key"?: string | null,"mcp_available"?: boolean,"mcp_available_at"?: string | null,"mcp_available_by"?: string | null,"mcp_disconnected_at"?: string | null,"mcp_enabled"?: boolean,"mcp_enabled_at"?: string | null,"mcp_enabled_by"?: string | null,"mcp_notice_version"?: string | null,"mcp_tool_settings"?: NonNullable<Json>,"mcp_write_enabled"?: boolean,"mcp_write_enabled_at"?: string | null,"mcp_write_enabled_by"?: string | null,"name": string,"plan_id": string,"requires_rules_acceptance"?: boolean,"rules_markdown"?: string | null,"rules_title"?: string | null,"rules_version"?: number,"slug": string,"time_zone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"image_storage_key"?: string | null,"mcp_available"?: boolean,"mcp_available_at"?: string | null,"mcp_available_by"?: string | null,"mcp_disconnected_at"?: string | null,"mcp_enabled"?: boolean,"mcp_enabled_at"?: string | null,"mcp_enabled_by"?: string | null,"mcp_notice_version"?: string | null,"mcp_tool_settings"?: NonNullable<Json>,"mcp_write_enabled"?: boolean,"mcp_write_enabled_at"?: string | null,"mcp_write_enabled_by"?: string | null,"name"?: string,"plan_id"?: string,"requires_rules_acceptance"?: boolean,"rules_markdown"?: string | null,"rules_title"?: string | null,"rules_version"?: number,"slug"?: string,"time_zone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organizations_mcp_available_by_fkey"
      columns: ["mcp_available_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organizations_mcp_enabled_by_fkey"
      columns: ["mcp_enabled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organizations_mcp_write_enabled_by_fkey"
      columns: ["mcp_write_enabled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organizations_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"part_divisions": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"organization_id": string,"part_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"organization_id": string,"part_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"organization_id"?: string,"part_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "part_divisions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "part_divisions_part_id_fkey"
      columns: ["part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["id"]
    }
                  ]
                },"parts": {
                  Row: {
                    "created_at": string,"default_transpose_semitones": number,"id": string,"kind": Database["public"]['Enums']["part_kind"],"name": string,"organization_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"default_transpose_semitones"?: number,"id"?: string,"kind": Database["public"]['Enums']["part_kind"],"name": string,"organization_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"default_transpose_semitones"?: number,"id"?: string,"kind"?: Database["public"]['Enums']["part_kind"],"name"?: string,"organization_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "parts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"password_recovery_codes": {
                  Row: {
                    "code_hash": string,"created_at": string,"email": string,"expires_at": string,"id": string,"updated_at": string,"used_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code_hash": string,"created_at"?: string,"email": string,"expires_at": string,"id"?: string,"updated_at"?: string,"used_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "code_hash"?: string,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"updated_at"?: string,"used_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "password_recovery_codes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"piece_categories": {
                  Row: {
                    "color": string | null,"created_at": string,"id": string,"name": string,"organization_id": string,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string | null,"created_at"?: string,"id"?: string,"name": string,"organization_id": string,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "color"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"organization_id"?: string,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "piece_categories_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"piece_file_annotations": {
                  Row: {
                    "annotation_set_id": string | null,"author_user_id": string,"color": string,"created_at": string,"geometry": NonNullable<Json>,"id": string,"layer": Database["public"]['Enums']["annotation_layer"],"organization_id": string,"page_number": number,"piece_file_id": string,"section_id": string | null,"type": Database["public"]['Enums']["annotation_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "annotation_set_id"?: string | null,"author_user_id": string,"color": string,"created_at"?: string,"geometry": NonNullable<Json>,"id"?: string,"layer": Database["public"]['Enums']["annotation_layer"],"organization_id": string,"page_number": number,"piece_file_id": string,"section_id"?: string | null,"type": Database["public"]['Enums']["annotation_type"],"updated_at"?: string
                  }
                  Update: {
                    "annotation_set_id"?: string | null,"author_user_id"?: string,"color"?: string,"created_at"?: string,"geometry"?: NonNullable<Json>,"id"?: string,"layer"?: Database["public"]['Enums']["annotation_layer"],"organization_id"?: string,"page_number"?: number,"piece_file_id"?: string,"section_id"?: string | null,"type"?: Database["public"]['Enums']["annotation_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "piece_file_annotations_annotation_set_id_fkey"
      columns: ["annotation_set_id"]
isOneToOne: false
      referencedRelation: "annotation_sets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_file_annotations_author_user_id_fkey"
      columns: ["author_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_file_annotations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_file_annotations_piece_file_id_fkey"
      columns: ["piece_file_id"]
isOneToOne: false
      referencedRelation: "piece_files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_file_annotations_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "sections"
      referencedColumns: ["id"]
    }
                  ]
                },"piece_file_measure_layouts": {
                  Row: {
                    "created_at": string,"layout": NonNullable<Json>,"organization_id": string,"piece_file_id": string,"revision": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"layout": NonNullable<Json>,"organization_id": string,"piece_file_id": string,"revision"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"layout"?: NonNullable<Json>,"organization_id"?: string,"piece_file_id"?: string,"revision"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "piece_file_measure_layouts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_file_measure_layouts_piece_file_id_fkey"
      columns: ["piece_file_id"]
isOneToOne: true
      referencedRelation: "piece_files"
      referencedColumns: ["id"]
    }
                  ]
                },"piece_file_navigation_shortcuts": {
                  Row: {
                    "anchor_page_number": number | null,"anchor_x": number | null,"anchor_y": number | null,"author_user_id": string,"color": string,"created_at": string,"id": string,"label": string,"organization_id": string,"piece_file_id": string,"sort_order": number,"target_page_number": number,"target_x": number | null,"target_y": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "anchor_page_number"?: number | null,"anchor_x"?: number | null,"anchor_y"?: number | null,"author_user_id": string,"color"?: string,"created_at"?: string,"id"?: string,"label": string,"organization_id": string,"piece_file_id": string,"sort_order": number,"target_page_number": number,"target_x"?: number | null,"target_y"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "anchor_page_number"?: number | null,"anchor_x"?: number | null,"anchor_y"?: number | null,"author_user_id"?: string,"color"?: string,"created_at"?: string,"id"?: string,"label"?: string,"organization_id"?: string,"piece_file_id"?: string,"sort_order"?: number,"target_page_number"?: number,"target_x"?: number | null,"target_y"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "piece_file_navigation_shortcuts_author_user_id_fkey"
      columns: ["author_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_file_navigation_shortcuts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_file_navigation_shortcuts_piece_file_id_fkey"
      columns: ["piece_file_id"]
isOneToOne: false
      referencedRelation: "piece_files"
      referencedColumns: ["id"]
    }
                  ]
                },"piece_file_part_links": {
                  Row: {
                    "created_at": string,"id": string,"organization_id": string,"part_division_id": string | null,"part_id": string,"piece_file_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"organization_id": string,"part_division_id"?: string | null,"part_id": string,"piece_file_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"organization_id"?: string,"part_division_id"?: string | null,"part_id"?: string,"piece_file_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "piece_file_part_links_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_file_part_links_part_division_id_fkey"
      columns: ["part_division_id"]
isOneToOne: false
      referencedRelation: "part_divisions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_file_part_links_part_id_fkey"
      columns: ["part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_file_part_links_piece_file_id_fkey"
      columns: ["piece_file_id"]
isOneToOne: false
      referencedRelation: "piece_files"
      referencedColumns: ["id"]
    }
                  ]
                },"piece_file_toc_entries": {
                  Row: {
                    "created_at": string,"end_page_number": number | null,"id": string,"label": string,"organization_id": string,"piece_file_id": string,"sort_order": number,"target_page_number": number,"target_x": number | null,"target_y": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"end_page_number"?: number | null,"id"?: string,"label": string,"organization_id": string,"piece_file_id": string,"sort_order": number,"target_page_number": number,"target_x"?: number | null,"target_y"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"end_page_number"?: number | null,"id"?: string,"label"?: string,"organization_id"?: string,"piece_file_id"?: string,"sort_order"?: number,"target_page_number"?: number,"target_x"?: number | null,"target_y"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "piece_file_toc_entries_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_file_toc_entries_piece_file_id_fkey"
      columns: ["piece_file_id"]
isOneToOne: false
      referencedRelation: "piece_files"
      referencedColumns: ["id"]
    }
                  ]
                },"piece_files": {
                  Row: {
                    "byte_size": number | null,"content_hash": string | null,"created_at": string,"id": string,"kind": Database["public"]['Enums']["piece_file_kind"],"mime_type": string,"organization_id": string,"original_name": string,"piece_id": string,"sort_order": number,"storage_key": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "byte_size"?: number | null,"content_hash"?: string | null,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["piece_file_kind"],"mime_type": string,"organization_id": string,"original_name": string,"piece_id": string,"sort_order"?: number,"storage_key": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "byte_size"?: number | null,"content_hash"?: string | null,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["piece_file_kind"],"mime_type"?: string,"organization_id"?: string,"original_name"?: string,"piece_id"?: string,"sort_order"?: number,"storage_key"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "piece_files_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_files_piece_id_fkey"
      columns: ["piece_id"]
isOneToOne: false
      referencedRelation: "pieces"
      referencedColumns: ["id"]
    }
                  ]
                },"piece_groups": {
                  Row: {
                    "created_at": string,"group_id": string,"id": string,"organization_id": string,"piece_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"group_id": string,"id"?: string,"organization_id": string,"piece_id": string
                  }
                  Update: {
                    "created_at"?: string,"group_id"?: string,"id"?: string,"organization_id"?: string,"piece_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "piece_groups_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_groups_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_groups_piece_id_fkey"
      columns: ["piece_id"]
isOneToOne: false
      referencedRelation: "pieces"
      referencedColumns: ["id"]
    }
                  ]
                },"piece_lesson_releases": {
                  Row: {
                    "group_id": string | null,"id": string,"musician_id": string | null,"organization_id": string,"piece_file_id": string,"piece_id": string,"released_at": string,"released_by": string | null,"toc_entry_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "group_id"?: string | null,"id"?: string,"musician_id"?: string | null,"organization_id": string,"piece_file_id": string,"piece_id": string,"released_at"?: string,"released_by"?: string | null,"toc_entry_id"?: string | null
                  }
                  Update: {
                    "group_id"?: string | null,"id"?: string,"musician_id"?: string | null,"organization_id"?: string,"piece_file_id"?: string,"piece_id"?: string,"released_at"?: string,"released_by"?: string | null,"toc_entry_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "piece_lesson_releases_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_lesson_releases_musician_id_fkey"
      columns: ["musician_id"]
isOneToOne: false
      referencedRelation: "musicians"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_lesson_releases_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_lesson_releases_piece_file_id_fkey"
      columns: ["piece_file_id"]
isOneToOne: false
      referencedRelation: "piece_files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_lesson_releases_piece_id_fkey"
      columns: ["piece_id"]
isOneToOne: false
      referencedRelation: "pieces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_lesson_releases_toc_entry_id_fkey"
      columns: ["toc_entry_id"]
isOneToOne: false
      referencedRelation: "piece_file_toc_entries"
      referencedColumns: ["id"]
    }
                  ]
                },"piece_musicians": {
                  Row: {
                    "created_at": string,"id": string,"musician_id": string,"organization_id": string,"piece_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"musician_id": string,"organization_id": string,"piece_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"musician_id"?: string,"organization_id"?: string,"piece_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "piece_musicians_musician_id_fkey"
      columns: ["musician_id"]
isOneToOne: false
      referencedRelation: "musicians"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_musicians_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_musicians_piece_id_fkey"
      columns: ["piece_id"]
isOneToOne: false
      referencedRelation: "pieces"
      referencedColumns: ["id"]
    }
                  ]
                },"piece_part_links": {
                  Row: {
                    "created_at": string,"id": string,"organization_id": string,"part_division_id": string | null,"part_id": string,"piece_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"organization_id": string,"part_division_id"?: string | null,"part_id": string,"piece_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"organization_id"?: string,"part_division_id"?: string | null,"part_id"?: string,"piece_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "piece_part_links_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_part_links_part_division_id_fkey"
      columns: ["part_division_id"]
isOneToOne: false
      referencedRelation: "part_divisions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_part_links_part_id_fkey"
      columns: ["part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_part_links_piece_id_fkey"
      columns: ["piece_id"]
isOneToOne: false
      referencedRelation: "pieces"
      referencedColumns: ["id"]
    }
                  ]
                },"piece_theme_links": {
                  Row: {
                    "created_at": string,"organization_id": string,"piece_id": string,"theme_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"organization_id": string,"piece_id": string,"theme_id": string
                  }
                  Update: {
                    "created_at"?: string,"organization_id"?: string,"piece_id"?: string,"theme_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "piece_theme_links_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_theme_links_piece_id_fkey"
      columns: ["piece_id"]
isOneToOne: false
      referencedRelation: "pieces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "piece_theme_links_theme_id_fkey"
      columns: ["theme_id"]
isOneToOne: false
      referencedRelation: "piece_themes"
      referencedColumns: ["id"]
    }
                  ]
                },"piece_themes": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"organization_id": string,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"organization_id": string,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"organization_id"?: string,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "piece_themes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"pieces": {
                  Row: {
                    "aliases": (string)[],"allow_file_download": boolean | null,"audio_access_scope": Database["public"]['Enums']["piece_file_access_scope"] | null,"audio_allow_download": boolean | null,"category_id": string,"composer": string | null,"created_at": string,"deleted_at": string | null,"description": string | null,"file_access_scope": Database["public"]['Enums']["piece_file_access_scope"] | null,"file_organization": Database["public"]['Enums']["piece_file_organization"],"gradual_release_enabled": boolean,"gradual_release_hide_locked": boolean,"id": string,"notes": string | null,"organization_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aliases"?: (string)[],"allow_file_download"?: boolean | null,"audio_access_scope"?: Database["public"]['Enums']["piece_file_access_scope"] | null,"audio_allow_download"?: boolean | null,"category_id": string,"composer"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"file_access_scope"?: Database["public"]['Enums']["piece_file_access_scope"] | null,"file_organization"?: Database["public"]['Enums']["piece_file_organization"],"gradual_release_enabled"?: boolean,"gradual_release_hide_locked"?: boolean,"id"?: string,"notes"?: string | null,"organization_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "aliases"?: (string)[],"allow_file_download"?: boolean | null,"audio_access_scope"?: Database["public"]['Enums']["piece_file_access_scope"] | null,"audio_allow_download"?: boolean | null,"category_id"?: string,"composer"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"file_access_scope"?: Database["public"]['Enums']["piece_file_access_scope"] | null,"file_organization"?: Database["public"]['Enums']["piece_file_organization"],"gradual_release_enabled"?: boolean,"gradual_release_hide_locked"?: boolean,"id"?: string,"notes"?: string | null,"organization_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pieces_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "piece_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pieces_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"plans": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"is_active": boolean,"max_ai_requests_per_month": number | null,"max_groups": number | null,"max_musicians": number | null,"max_pieces": number | null,"max_storage_bytes": number | null,"name": string,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"max_ai_requests_per_month"?: number | null,"max_groups"?: number | null,"max_musicians"?: number | null,"max_pieces"?: number | null,"max_storage_bytes"?: number | null,"name": string,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"max_ai_requests_per_month"?: number | null,"max_groups"?: number | null,"max_musicians"?: number | null,"max_pieces"?: number | null,"max_storage_bytes"?: number | null,"name"?: string,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"created_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_admins_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "platform_admins_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_audit_log": {
                  Row: {
                    "action": string,"actor_user_id": string,"created_at": string,"id": string,"metadata": NonNullable<Json>,"target_id": string | null,"target_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_user_id": string,"created_at"?: string,"id"?: string,"metadata"?: NonNullable<Json>,"target_id"?: string | null,"target_type": string
                  }
                  Update: {
                    "action"?: string,"actor_user_id"?: string,"created_at"?: string,"id"?: string,"metadata"?: NonNullable<Json>,"target_id"?: string | null,"target_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_audit_log_actor_user_id_fkey"
      columns: ["actor_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_billing_settings": {
                  Row: {
                    "id": boolean,"instructions": string | null,"pix_key": string | null,"pix_recipient_name": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"instructions"?: string | null,"pix_key"?: string | null,"pix_recipient_name"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "id"?: boolean,"instructions"?: string | null,"pix_key"?: string | null,"pix_recipient_name"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"practice_submissions": {
                  Row: {
                    "attempt": number,"byte_size": number,"duration_ms": number,"feedback": string | null,"id": string,"mime_type": string,"musician_id": string,"organization_id": string,"page_marks": NonNullable<Json>,"period_date": string | null,"recorded_at": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["practice_submission_status"],"storage_path": string,"student_note": string | null,"submitted_at": string,"submitted_by": string | null,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt": number,"byte_size": number,"duration_ms": number,"feedback"?: string | null,"id"?: string,"mime_type": string,"musician_id": string,"organization_id": string,"page_marks"?: NonNullable<Json>,"period_date"?: string | null,"recorded_at"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["practice_submission_status"],"storage_path": string,"student_note"?: string | null,"submitted_at"?: string,"submitted_by"?: string | null,"task_id": string
                  }
                  Update: {
                    "attempt"?: number,"byte_size"?: number,"duration_ms"?: number,"feedback"?: string | null,"id"?: string,"mime_type"?: string,"musician_id"?: string,"organization_id"?: string,"page_marks"?: NonNullable<Json>,"period_date"?: string | null,"recorded_at"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["practice_submission_status"],"storage_path"?: string,"student_note"?: string | null,"submitted_at"?: string,"submitted_by"?: string | null,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "practice_submissions_musician_id_fkey"
      columns: ["musician_id"]
isOneToOne: false
      referencedRelation: "musicians"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practice_submissions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practice_submissions_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practice_submissions_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practice_submissions_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "practice_tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"practice_task_groups": {
                  Row: {
                    "created_at": string,"group_id": string,"id": string,"organization_id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"group_id": string,"id"?: string,"organization_id": string,"task_id": string
                  }
                  Update: {
                    "created_at"?: string,"group_id"?: string,"id"?: string,"organization_id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "practice_task_groups_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practice_task_groups_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practice_task_groups_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "practice_tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"practice_task_musicians": {
                  Row: {
                    "created_at": string,"id": string,"musician_id": string,"organization_id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"musician_id": string,"organization_id": string,"task_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"musician_id"?: string,"organization_id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "practice_task_musicians_musician_id_fkey"
      columns: ["musician_id"]
isOneToOne: false
      referencedRelation: "musicians"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practice_task_musicians_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practice_task_musicians_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "practice_tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"practice_tasks": {
                  Row: {
                    "accept_late_submissions": boolean,"cadence": Database["public"]['Enums']["practice_task_cadence"],"closed_at": string | null,"created_at": string,"created_by": string | null,"due_at": string,"ends_on": string | null,"id": string,"instructions": string,"linked_event_id": string | null,"organization_id": string,"piece_file_id": string | null,"piece_id": string | null,"starts_on": string | null,"target_end_measure": number | null,"target_end_page": number | null,"target_measure": number | null,"target_page": number | null,"target_x": number | null,"target_y": number | null,"title": string,"toc_entry_id": string | null,"toc_label_snapshot": string | null,"updated_at": string,"weekdays": (number)[] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accept_late_submissions"?: boolean,"cadence"?: Database["public"]['Enums']["practice_task_cadence"],"closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"due_at": string,"ends_on"?: string | null,"id"?: string,"instructions"?: string,"linked_event_id"?: string | null,"organization_id": string,"piece_file_id"?: string | null,"piece_id"?: string | null,"starts_on"?: string | null,"target_end_measure"?: number | null,"target_end_page"?: number | null,"target_measure"?: number | null,"target_page"?: number | null,"target_x"?: number | null,"target_y"?: number | null,"title": string,"toc_entry_id"?: string | null,"toc_label_snapshot"?: string | null,"updated_at"?: string,"weekdays"?: (number)[] | null
                  }
                  Update: {
                    "accept_late_submissions"?: boolean,"cadence"?: Database["public"]['Enums']["practice_task_cadence"],"closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"due_at"?: string,"ends_on"?: string | null,"id"?: string,"instructions"?: string,"linked_event_id"?: string | null,"organization_id"?: string,"piece_file_id"?: string | null,"piece_id"?: string | null,"starts_on"?: string | null,"target_end_measure"?: number | null,"target_end_page"?: number | null,"target_measure"?: number | null,"target_page"?: number | null,"target_x"?: number | null,"target_y"?: number | null,"title"?: string,"toc_entry_id"?: string | null,"toc_label_snapshot"?: string | null,"updated_at"?: string,"weekdays"?: (number)[] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "practice_tasks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practice_tasks_linked_event_id_fkey"
      columns: ["linked_event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practice_tasks_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practice_tasks_piece_file_id_fkey"
      columns: ["piece_file_id"]
isOneToOne: false
      referencedRelation: "piece_files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practice_tasks_piece_id_fkey"
      columns: ["piece_id"]
isOneToOne: false
      referencedRelation: "pieces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "practice_tasks_toc_entry_id_fkey"
      columns: ["toc_entry_id"]
isOneToOne: false
      referencedRelation: "piece_file_toc_entries"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string,"email": string,"id": string,"mcp_disconnected_at": string | null,"theme": Database["public"]['Enums']["theme_preference"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"email": string,"id": string,"mcp_disconnected_at"?: string | null,"theme"?: Database["public"]['Enums']["theme_preference"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"email"?: string,"id"?: string,"mcp_disconnected_at"?: string | null,"theme"?: Database["public"]['Enums']["theme_preference"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"program_item_units": {
                  Row: {
                    "created_at": string,"end_measure": number | null,"end_page": number | null,"id": string,"label": string | null,"navigation_shortcut_id": string | null,"organization_id": string,"piece_file_id": string,"piece_file_toc_entry_id": string | null,"program_item_id": string,"sort_order": number,"start_measure": number | null,"start_page": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"end_measure"?: number | null,"end_page"?: number | null,"id"?: string,"label"?: string | null,"navigation_shortcut_id"?: string | null,"organization_id": string,"piece_file_id": string,"piece_file_toc_entry_id"?: string | null,"program_item_id": string,"sort_order"?: number,"start_measure"?: number | null,"start_page"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"end_measure"?: number | null,"end_page"?: number | null,"id"?: string,"label"?: string | null,"navigation_shortcut_id"?: string | null,"organization_id"?: string,"piece_file_id"?: string,"piece_file_toc_entry_id"?: string | null,"program_item_id"?: string,"sort_order"?: number,"start_measure"?: number | null,"start_page"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "program_item_units_navigation_shortcut_id_fkey"
      columns: ["navigation_shortcut_id"]
isOneToOne: false
      referencedRelation: "piece_file_navigation_shortcuts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "program_item_units_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "program_item_units_piece_file_id_fkey"
      columns: ["piece_file_id"]
isOneToOne: false
      referencedRelation: "piece_files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "program_item_units_piece_file_toc_entry_id_fkey"
      columns: ["piece_file_toc_entry_id"]
isOneToOne: false
      referencedRelation: "piece_file_toc_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "program_item_units_program_item_id_fkey"
      columns: ["program_item_id"]
isOneToOne: false
      referencedRelation: "program_items"
      referencedColumns: ["id"]
    }
                  ]
                },"program_items": {
                  Row: {
                    "created_at": string,"event_id": string,"id": string,"notes": string | null,"organization_id": string,"piece_id": string,"sort_order": number,"status": Database["public"]['Enums']["program_item_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"id"?: string,"notes"?: string | null,"organization_id": string,"piece_id": string,"sort_order"?: number,"status"?: Database["public"]['Enums']["program_item_status"]
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"id"?: string,"notes"?: string | null,"organization_id"?: string,"piece_id"?: string,"sort_order"?: number,"status"?: Database["public"]['Enums']["program_item_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "program_items_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "program_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "program_items_piece_id_fkey"
      columns: ["piece_id"]
isOneToOne: false
      referencedRelation: "pieces"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string | null,"created_at": string,"endpoint": string,"id": string,"last_seen_at": string,"p256dh": string | null,"platform": string,"profile_id": string,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auth"?: string | null,"created_at"?: string,"endpoint": string,"id"?: string,"last_seen_at"?: string,"p256dh"?: string | null,"platform": string,"profile_id": string,"user_agent"?: string | null
                  }
                  Update: {
                    "auth"?: string | null,"created_at"?: string,"endpoint"?: string,"id"?: string,"last_seen_at"?: string,"p256dh"?: string | null,"platform"?: string,"profile_id"?: string,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reading_playlist_items": {
                  Row: {
                    "created_at": string,"end_measure": number | null,"end_page": number | null,"id": string,"label": string | null,"navigation_shortcut_id": string | null,"notes": string | null,"organization_id": string,"piece_file_id": string,"piece_file_toc_entry_id": string | null,"playlist_id": string,"reference_kind": Database["public"]['Enums']["reading_playlist_item_reference_kind"] | null,"sort_order": number,"start_measure": number | null,"start_page": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"end_measure"?: number | null,"end_page"?: number | null,"id"?: string,"label"?: string | null,"navigation_shortcut_id"?: string | null,"notes"?: string | null,"organization_id": string,"piece_file_id": string,"piece_file_toc_entry_id"?: string | null,"playlist_id": string,"reference_kind"?: Database["public"]['Enums']["reading_playlist_item_reference_kind"] | null,"sort_order"?: number,"start_measure"?: number | null,"start_page"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"end_measure"?: number | null,"end_page"?: number | null,"id"?: string,"label"?: string | null,"navigation_shortcut_id"?: string | null,"notes"?: string | null,"organization_id"?: string,"piece_file_id"?: string,"piece_file_toc_entry_id"?: string | null,"playlist_id"?: string,"reference_kind"?: Database["public"]['Enums']["reading_playlist_item_reference_kind"] | null,"sort_order"?: number,"start_measure"?: number | null,"start_page"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reading_playlist_items_navigation_shortcut_id_fkey"
      columns: ["navigation_shortcut_id"]
isOneToOne: false
      referencedRelation: "piece_file_navigation_shortcuts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reading_playlist_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reading_playlist_items_piece_file_id_fkey"
      columns: ["piece_file_id"]
isOneToOne: false
      referencedRelation: "piece_files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reading_playlist_items_piece_file_toc_entry_id_fkey"
      columns: ["piece_file_toc_entry_id"]
isOneToOne: false
      referencedRelation: "piece_file_toc_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reading_playlist_items_playlist_id_fkey"
      columns: ["playlist_id"]
isOneToOne: false
      referencedRelation: "reading_playlists"
      referencedColumns: ["id"]
    }
                  ]
                },"reading_playlists": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"id": string,"name": string,"organization_id": string,"owner_user_id": string,"source_event_group_ids": (string)[],"source_event_id": string | null,"source_event_musician_ids": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"id"?: string,"name": string,"organization_id": string,"owner_user_id": string,"source_event_group_ids"?: (string)[],"source_event_id"?: string | null,"source_event_musician_ids"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"organization_id"?: string,"owner_user_id"?: string,"source_event_group_ids"?: (string)[],"source_event_id"?: string | null,"source_event_musician_ids"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reading_playlists_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reading_playlists_owner_user_id_fkey"
      columns: ["owner_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reading_playlists_source_event_id_fkey"
      columns: ["source_event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"section_parts": {
                  Row: {
                    "created_at": string,"organization_id": string,"part_id": string,"section_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"organization_id": string,"part_id": string,"section_id": string
                  }
                  Update: {
                    "created_at"?: string,"organization_id"?: string,"part_id"?: string,"section_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "section_parts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "section_parts_part_id_fkey"
      columns: ["part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "section_parts_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "sections"
      referencedColumns: ["id"]
    }
                  ]
                },"sections": {
                  Row: {
                    "created_at": string,"group_id": string,"id": string,"name": string,"notes": string | null,"organization_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"group_id": string,"id"?: string,"name": string,"notes"?: string | null,"organization_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"group_id"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"organization_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sections_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sections_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_instrument_loan":
{ Args: { "p_loan_id": string }; Returns: undefined
                           },
"ai_quota_month_start":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"ai_requests_used_this_month":
{ Args: { "p_org_id": string }; Returns: number
                           },
"append_piece_to_event_programs":
{ Args: { "p_event_ids": (string)[],"p_org_id": string,"p_piece_id": string,"p_units"?: Json }; Returns: Json
                           },
"assert_org_plan_limit":
{ Args: { "p_delta"?: number,"p_org_id": string,"p_resource": string }; Returns: undefined
                           },
"assert_rate_limit":
{ Args: { "p_action": string,"p_bucket_key": string,"p_max_count": number,"p_window_seconds": number }; Returns: undefined
                           },
"auth_admin_org_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"auth_instrument_loan_instrument_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"auth_member_org_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"auth_musician_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"can_access_piece_file":
{ Args: { "p_piece_file_id": string }; Returns: boolean
                           },
"can_create_annotation_set":
{ Args: { "p_org_id": string }; Returns: boolean
                           },
"can_download_piece_file":
{ Args: { "p_piece_file_id": string }; Returns: boolean
                           },
"can_manage_piece_file_navigation_shortcuts":
{ Args: { "p_piece_file_id": string }; Returns: boolean
                           },
"can_manage_piece_file_toc_entries":
{ Args: { "p_piece_file_id": string }; Returns: boolean
                           },
"can_manage_piece_lesson_releases":
{ Args: { "p_piece_id": string }; Returns: boolean
                           },
"can_manage_practice_task":
{ Args: { "p_task_id": string }; Returns: boolean
                           },
"can_read_instrument_storage_object":
{ Args: { "p_name": string }; Returns: boolean
                           },
"can_read_practice_storage_object":
{ Args: { "p_name": string }; Returns: boolean
                           },
"can_receive_notifications":
{ Args: { "p_org_id": string }; Returns: boolean
                           },
"can_see_annotation_set":
{ Args: { "p_set_id": string }; Returns: boolean
                           },
"can_see_event":
{ Args: { "p_event_id": string }; Returns: boolean
                           },
"can_see_instrument_photo":
{ Args: { "p_instrument_id": string,"p_loan_id": string,"p_org_id": string }; Returns: boolean
                           },
"can_see_piece":
{ Args: { "p_piece_id": string }; Returns: boolean
                           },
"can_see_practice_task":
{ Args: { "p_task_id": string }; Returns: boolean
                           },
"can_see_recurrence":
{ Args: { "p_recurrence_id": string }; Returns: boolean
                           },
"can_submit_practice_task":
{ Args: { "p_musician_id": string,"p_task_id": string }; Returns: boolean
                           },
"can_upload_instrument_storage_object":
{ Args: { "p_name": string }; Returns: boolean
                           },
"can_write_annotation_set":
{ Args: { "p_set_id": string }; Returns: boolean
                           },
"can_write_event":
{ Args: { "p_event_id": string }; Returns: boolean
                           },
"can_write_recurrence":
{ Args: { "p_recurrence_id": string }; Returns: boolean
                           },
"cancel_instrument_loan":
{ Args: { "p_loan_id": string }; Returns: undefined
                           },
"claim_musician":
{ Args: { "p_birth_date"?: string,"p_display_name": string,"p_phone"?: string,"p_token": string }; Returns: {
              "organization_slug": string
            }[]
                           },
"count_unread_notifications":
{ Args: Record<PropertyKey, never>; Returns: {
              "organization_id": string,"unread": number
            }[]
                           },
"create_group_invite":
{ Args: { "p_expires_at": string,"p_group_id": string,"p_max_uses"?: number }; Returns: {
              "invite_id": string,"token": string
            }[]
                           },
"create_instrument_loan":
{ Args: { "p_checkout_notes": string,"p_due_on": string,"p_instrument_id": string,"p_musician_id": string }; Returns: string
                           },
"create_musician":
{ Args: { "p_birth_date"?: string,"p_email"?: string,"p_full_name": string,"p_notes"?: string,"p_organization_id": string,"p_phone"?: string }; Returns: {
              "musician_id": string
            }[]
                           },
"current_musician_id":
{ Args: { "p_org_id": string }; Returns: string
                           },
"default_instrument_loan_terms_markdown":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"default_instrument_loan_terms_title":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"delete_push_subscription":
{ Args: { "p_endpoint": string }; Returns: undefined
                           },
"disconnect_my_mcp_clients":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"disconnect_organization_mcp_clients":
{ Args: { "p_org_id": string }; Returns: undefined
                           },
"ensure_musician_claim_token":
{ Args: { "p_musician_id": string }; Returns: string
                           },
"event_audience_profile_ids":
{ Args: { "p_event_id": string }; Returns: (string)[]
                           },
"explain_piece_file_access":
{ Args: { "p_organization_id": string,"p_piece_file_id": string,"p_piece_id": string }; Returns: {
              "file_part_names": (string)[],"my_part_names": (string)[],"reason": string
            }[]
                           },
"finish_ai_request":
{ Args: { "p_input_tokens": number,"p_model": string,"p_output_tokens": number,"p_request_id": string,"p_result": Json,"p_succeeded": boolean }; Returns: undefined
                           },
"format_brl":
{ Args: { "p_value": number }; Returns: string
                           },
"get_invite_preview":
{ Args: { "p_token": string }; Returns: {
              "expires_at": string,"group_id": string,"group_name": string,"invite_id": string,"organization_id": string,"organization_image_storage_key": string,"organization_name": string,"organization_slug": string,"requires_rules_acceptance": boolean,"rules_markdown": string,"rules_title": string,"rules_version": number
            }[]
                           },
"get_musician_claim_preview":
{ Args: { "p_token": string }; Returns: {
              "already_claimed": boolean,"assignments": Json,"musician_full_name": string,"organization_id": string,"organization_image_storage_key": string,"organization_name": string,"organization_slug": string,"requires_rules_acceptance": boolean,"rules_markdown": string,"rules_title": string,"rules_version": number
            }[]
                           },
"get_my_mcp_client_usage":
{ Args: Record<PropertyKey, never>; Returns: {
              "last_used_at": string,"oauth_client_id": string
            }[]
                           },
"get_org_ai_usage":
{ Args: { "p_org_id": string }; Returns: {
              "max_per_month": number,"resets_at": string,"used_this_month": number
            }[]
                           },
"get_org_billing_overview":
{ Args: { "p_org_id": string }; Returns: {
              "amount_cents": number,"cycle_months": number,"grace_days": number,"instructions": string,"next_due_date": string,"pix_key": string,"pix_recipient_name": string,"recent_payments": Json
            }[]
                           },
"get_org_mcp_settings":
{ Args: { "p_org_id": string }; Returns: {
              "available": boolean,"disconnected_at": string,"enabled": boolean,"enabled_at": string,"enabled_by_name": string,"notice_version": string,"requests_last_30_days": number,"tool_settings": Json,"write_enabled": boolean,"write_enabled_at": string,"write_enabled_by_name": string
            }[]
                           },
"get_org_mcp_usage":
{ Args: { "p_org_id": string }; Returns: {
              "calls": number,"failures": number,"last_called_at": string,"tool": string
            }[]
                           },
"get_org_plan_usage":
{ Args: { "p_org_id": string }; Returns: {
              "events_count": number,"groups_count": number,"musicians_count": number,"pieces_count": number,"storage_bytes": number
            }[]
                           },
"get_org_storage_breakdown":
{ Args: { "p_org_id": string }; Returns: {
              "bytes": number,"category": string,"file_count": number
            }[]
                           },
"get_org_storage_bytes":
{ Args: { "p_org_id": string }; Returns: number
                           },
"get_repertoire_report":
{ Args: { "p_category_ids"?: (string)[],"p_event_type_ids"?: (string)[],"p_from": string,"p_group_ids"?: (string)[],"p_org_id": string,"p_time_zone"?: string,"p_to": string }; Returns: Json
                           },
"grant_org_admin":
{ Args: { "p_organization_id": string,"p_user_id": string }; Returns: undefined
                           },
"group_musician_profile_ids":
{ Args: { "p_group_ids": (string)[],"p_roles": (Database["public"]['Enums']["ensemble_role"])[] }; Returns: (string)[]
                           },
"group_staff_profile_ids":
{ Args: { "p_group_ids": (string)[],"p_org_id": string }; Returns: (string)[]
                           },
"has_org_role":
{ Args: { "p_org_id": string,"p_roles": (Database["public"]['Enums']["access_role"])[] }; Returns: boolean
                           },
"hash_token":
{ Args: { "p_token": string }; Returns: string
                           },
"instrument_condition_label":
{ Args: { "p_condition": Database["public"]['Enums']["instrument_condition"] }; Returns: string
                           },
"instrument_loan_term_hash":
{ Args: { "p_markdown": string,"p_title": string }; Returns: string
                           },
"instrument_storage_object_locked":
{ Args: { "p_name": string }; Returns: boolean
                           },
"is_conductor_for_piece":
{ Args: { "p_piece_id": string }; Returns: boolean
                           },
"is_group_writer_for_piece":
{ Args: { "p_piece_id": string }; Returns: boolean
                           },
"is_in_section":
{ Args: { "p_org_id": string,"p_section_id": string }; Returns: boolean
                           },
"is_lesson_released_to_me":
{ Args: { "p_piece_file_id": string,"p_toc_entry_id": string }; Returns: boolean
                           },
"is_org_member":
{ Args: { "p_org_id": string }; Returns: boolean
                           },
"is_org_staff_profile":
{ Args: { "p_org_id": string,"p_profile_id": string }; Returns: boolean
                           },
"is_platform_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_practice_task_student":
{ Args: { "p_musician_id": string,"p_task_id": string }; Returns: boolean
                           },
"is_section_lead_for":
{ Args: { "p_org_id": string,"p_section_id": string }; Returns: boolean
                           },
"is_teacher_in_org":
{ Args: { "p_org_id": string }; Returns: boolean
                           },
"is_teacher_of_group":
{ Args: { "p_group_id": string,"p_org_id": string }; Returns: boolean
                           },
"is_teacher_of_practice_task_group":
{ Args: { "p_org_id": string,"p_task_id": string }; Returns: boolean
                           },
"issue_musician_claim_token":
{ Args: { "p_musician_id": string }; Returns: string
                           },
"list_group_invites":
{ Args: { "p_organization_id": string }; Returns: {
              "created_at": string,"expires_at": string,"group_id": string,"group_name": string,"id": string,"max_uses": number,"redeemed_at": string,"redeemed_musicians": Json,"revoked_at": string,"token": string,"use_count": number
            }[]
                           },
"log_mcp_request":
{ Args: { "p_duration_ms": number,"p_error_code": string,"p_ok": boolean,"p_org_id": string,"p_result_count": number,"p_tool": string }; Returns: undefined
                           },
"log_platform_audit":
{ Args: { "p_action": string,"p_metadata"?: Json,"p_target_id"?: string,"p_target_type": string }; Returns: undefined
                           },
"mark_all_notifications_read":
{ Args: { "p_org_id": string }; Returns: number
                           },
"mark_notifications_read":
{ Args: { "p_ids": (string)[] }; Returns: number
                           },
"mark_subject_notifications_read":
{ Args: { "p_subject_id": string }; Returns: number
                           },
"mcp_allowed_org_ids":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"mcp_authorize":
{ Args: { "p_org_slug": string }; Returns: {
              "id": string,"name": string,"slug": string,"time_zone": string,"tool_settings": Json,"user_id": string,"write_enabled": boolean
            }[]
                           },
"mcp_authorize_session":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"mcp_current_client_id":
{ Args: { "p_org_id": string }; Returns: string
                           },
"mcp_list_organizations":
{ Args: Record<PropertyKey, never>; Returns: {
              "access_role": Database["public"]['Enums']["access_role"],"id": string,"name": string,"slug": string,"time_zone": string
            }[]
                           },
"merge_musicians":
{ Args: { "p_source_id": string,"p_target_id": string }; Returns: undefined
                           },
"merge_musicians_internal":
{ Args: { "p_source_id": string,"p_target_id": string }; Returns: undefined
                           },
"musician_first_name":
{ Args: { "p_full_name": string }; Returns: string
                           },
"musician_in_teacher_groups":
{ Args: { "p_musician_id": string,"p_org_id": string }; Returns: boolean
                           },
"musician_profile_ids":
{ Args: { "p_musician_ids": (string)[] }; Returns: (string)[]
                           },
"my_musician_id":
{ Args: { "p_org_id": string }; Returns: string
                           },
"notify_practice_due_soon":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"notify_recipients":
{ Args: { "p_actor_musician_id": string,"p_group_key": string,"p_kind": Database["public"]['Enums']["notification_kind"],"p_org_id": string,"p_payload": Json,"p_recipients": (string)[],"p_subject_id": string,"p_subject_type": string }; Returns: undefined
                           },
"notify_recipients_once":
{ Args: { "p_actor_musician_id": string,"p_dedupe_key": string,"p_group_key": string,"p_kind": Database["public"]['Enums']["notification_kind"],"p_org_id": string,"p_payload": Json,"p_recipients": (string)[],"p_subject_id": string,"p_subject_type": string }; Returns: undefined
                           },
"org_admin_profile_ids":
{ Args: { "p_org_id": string }; Returns: (string)[]
                           },
"org_storage_breakdown_unchecked":
{ Args: { "p_org_id": string }; Returns: {
              "bytes": number,"category": string,"file_count": number
            }[]
                           },
"piece_allows_override":
{ Args: { "p_piece_id": string }; Returns: boolean
                           },
"piece_file_lesson_locked":
{ Args: { "p_piece_file_id": string }; Returns: boolean
                           },
"piece_has_audience":
{ Args: { "p_piece_id": string }; Returns: boolean
                           },
"piece_has_part_restrictions":
{ Args: { "p_piece_id": string }; Returns: boolean
                           },
"platform_add_org_billing_note":
{ Args: { "p_note": string,"p_org_id": string }; Returns: string
                           },
"platform_assign_organization_plan":
{ Args: { "p_note"?: string,"p_org_id": string,"p_plan_id": string,"p_stop_billing"?: boolean }; Returns: undefined
                           },
"platform_create_organization":
{ Args: { "p_name": string,"p_owner_user_id": string,"p_plan_id": string,"p_slug": string }; Returns: string
                           },
"platform_delete_org_billing_entry":
{ Args: { "p_entry_id": string }; Returns: undefined
                           },
"platform_find_user_by_email":
{ Args: { "p_email": string }; Returns: {
              "display_name": string,"email": string,"id": string
            }[]
                           },
"platform_get_billing_settings":
{ Args: Record<PropertyKey, never>; Returns: {
              "instructions": string,"pix_key": string,"pix_recipient_name": string
            }[]
                           },
"platform_get_org_billing":
{ Args: { "p_org_id": string }; Returns: {
              "amount_cents": number,"cycle_months": number,"grace_days": number,"is_active": boolean,"next_due_date": string,"notes": string,"organization_id": string
            }[]
                           },
"platform_get_organization":
{ Args: { "p_org_id": string }; Returns: {
              "created_at": string,"events_count": number,"groups_count": number,"id": string,"max_groups": number,"max_musicians": number,"max_pieces": number,"max_storage_bytes": number,"memberships_count": number,"musicians_count": number,"name": string,"pieces_count": number,"plan_id": string,"plan_name": string,"plan_slug": string,"slug": string,"storage_bytes": number
            }[]
                           },
"platform_get_organization_mcp":
{ Args: { "p_org_id": string }; Returns: {
              "available": boolean,"available_at": string,"available_by_name": string,"enabled": boolean,"enabled_at": string,"enabled_by_name": string,"notice_version": string,"requests_last_30_days": number
            }[]
                           },
"platform_get_plan":
{ Args: { "p_plan_id": string }; Returns: {
              "created_at": string,"description": string,"id": string,"is_active": boolean,"max_ai_requests_per_month": number,"max_groups": number,"max_musicians": number,"max_pieces": number,"max_storage_bytes": number,"name": string,"organizations_count": number,"slug": string,"sort_order": number,"updated_at": string
            }[]
                           },
"platform_get_user":
{ Args: { "p_user_id": string }; Returns: {
              "created_at": string,"display_name": string,"email": string,"id": string,"memberships": Json,"theme": Database["public"]['Enums']["theme_preference"]
            }[]
                           },
"platform_list_org_billing_entries":
{ Args: { "p_org_id": string }; Returns: {
              "amount_cents": number,"created_at": string,"created_by_name": string,"from_plan_name": string,"id": string,"kind": string,"note": string,"occurred_on": string,"to_plan_name": string
            }[]
                           },
"platform_list_organizations":
{ Args: Record<PropertyKey, never>; Returns: {
              "billing_amount_cents": number,"billing_cycle_months": number,"billing_grace_days": number,"billing_is_active": boolean,"billing_last_payment_on": string,"billing_next_due_date": string,"created_at": string,"groups_count": number,"id": string,"memberships_count": number,"musicians_count": number,"name": string,"pieces_count": number,"plan_id": string,"plan_name": string,"slug": string
            }[]
                           },
"platform_list_plans":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"description": string,"id": string,"is_active": boolean,"max_ai_requests_per_month": number,"max_groups": number,"max_musicians": number,"max_pieces": number,"max_storage_bytes": number,"name": string,"organizations_count": number,"slug": string,"sort_order": number,"updated_at": string
            }[]
                           },
"platform_list_users":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_search"?: string }; Returns: {
              "created_at": string,"display_name": string,"email": string,"id": string,"memberships_count": number,"total_count": number
            }[]
                           },
"platform_record_org_payment":
{ Args: { "p_amount_cents": number,"p_next_due_date": string,"p_note": string,"p_org_id": string,"p_paid_on": string }; Returns: string
                           },
"platform_remove_membership":
{ Args: { "p_org_id": string,"p_user_id": string }; Returns: undefined
                           },
"platform_require_admin":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"platform_set_organization_mcp_available":
{ Args: { "p_available": boolean,"p_org_id": string }; Returns: undefined
                           },
"platform_update_billing_settings":
{ Args: { "p_instructions": string,"p_pix_key": string,"p_pix_recipient_name": string }; Returns: undefined
                           },
"platform_upsert_membership":
{ Args: { "p_org_id": string,"p_role": Database["public"]['Enums']["access_role"],"p_user_id": string }; Returns: string
                           },
"platform_upsert_org_billing":
{ Args: { "p_amount_cents": number,"p_cycle_months": number,"p_grace_days": number,"p_is_active": boolean,"p_next_due_date": string,"p_notes": string,"p_org_id": string }; Returns: undefined
                           },
"platform_upsert_plan":
{ Args: { "p_description": string,"p_is_active": boolean,"p_max_ai_requests_per_month": number,"p_max_groups": number,"p_max_musicians": number,"p_max_pieces": number,"p_max_storage_bytes": number,"p_name": string,"p_plan_id": string,"p_slug": string,"p_sort_order": number }; Returns: string
                           },
"practice_daily_has_open_day":
{ Args: { "p_task_id": string }; Returns: boolean
                           },
"practice_daily_is_charged_day":
{ Args: { "p_day": string,"p_ends_on": string,"p_starts_on": string,"p_weekdays": (number)[] }; Returns: boolean
                           },
"practice_daily_period_for":
{ Args: { "p_at": string,"p_recorded_at": string,"p_task_id": string }; Returns: string
                           },
"practice_task_student_profile_ids":
{ Args: { "p_only_pending": boolean,"p_task_id": string }; Returns: (string)[]
                           },
"redeem_group_invite":
{ Args: { "p_birth_date"?: string,"p_phone"?: string,"p_token": string }; Returns: {
              "organization_slug": string
            }[]
                           },
"register_in_person_instrument_loan_acceptance":
{ Args: { "p_loan_id": string,"p_signer_name": string }; Returns: undefined
                           },
"reserve_ai_request":
{ Args: { "p_content_hash": string,"p_feature": string,"p_global_daily_limit": number,"p_input_key": string,"p_org_id": string,"p_piece_file_id": string,"p_user_id": string }; Returns: string
                           },
"resolve_piece_audio_access":
{ Args: { "p_piece_id": string }; Returns: {
              "allow_download": boolean,"scope": Database["public"]['Enums']["piece_file_access_scope"]
            }[]
                           },
"resolve_piece_file_access":
{ Args: { "p_piece_id": string }; Returns: {
              "allow_download": boolean,"scope": Database["public"]['Enums']["piece_file_access_scope"]
            }[]
                           },
"return_instrument_loan":
{ Args: { "p_loan_id": string,"p_return_condition": Database["public"]['Enums']["instrument_condition"],"p_return_notes": string,"p_send_to_maintenance": boolean }; Returns: undefined
                           },
"revoke_group_invite":
{ Args: { "p_invite_id": string }; Returns: undefined
                           },
"revoke_org_admin":
{ Args: { "p_organization_id": string,"p_user_id": string }; Returns: undefined
                           },
"save_instrument_loan_terms":
{ Args: { "p_markdown": string,"p_organization_id": string,"p_title": string }; Returns: number
                           },
"save_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string,"p_platform": string,"p_user_agent"?: string }; Returns: undefined
                           },
"seed_event_types":
{ Args: { "p_org_id": string }; Returns: undefined
                           },
"seed_piece_taxonomy":
{ Args: { "p_org_id": string }; Returns: undefined
                           },
"set_instrument_loan_due_on":
{ Args: { "p_due_on": string,"p_loan_id": string }; Returns: undefined
                           },
"set_instrument_primary_photo":
{ Args: { "p_photo_id": string }; Returns: undefined
                           },
"set_organization_mcp_enabled":
{ Args: { "p_enabled": boolean,"p_notice_version": string,"p_org_id": string }; Returns: undefined
                           },
"set_organization_mcp_tool":
{ Args: { "p_enabled": boolean,"p_org_id": string,"p_tool": string }; Returns: undefined
                           },
"set_organization_mcp_write_enabled":
{ Args: { "p_enabled": boolean,"p_org_id": string }; Returns: undefined
                           },
"storage_org_id_from_path":
{ Args: { "p_name": string }; Returns: string
                           },
"storage_piece_file_id_from_path":
{ Args: { "p_name": string }; Returns: string
                           },
"storage_practice_ids_from_path":
{ Args: { "p_name": string }; Returns: {
              "musician_id": string,"task_id": string
            }[]
                           },
"update_group_invite_expires":
{ Args: { "p_expires_at": string,"p_invite_id": string }; Returns: undefined
                           },
"update_group_invite_max_uses":
{ Args: { "p_invite_id": string,"p_max_uses": number }; Returns: undefined
                           },
"user_matches_piece_parts":
{ Args: { "p_piece_id": string }; Returns: boolean
                           }
          }
          Enums: {
            "access_role": "owner"|"admin"|"member","annotation_layer": "personal"|"section"|"directed","annotation_type": "stroke"|"highlight"|"text"|"cover"|"note","ensemble_role": "member"|"teacher"|"section_lead"|"conductor","event_kind": "rehearsal"|"service"|"class"|"special","group_kind": "ensemble"|"choir"|"class"|"other","instrument_condition": "excellent"|"good"|"fair"|"needs_repair","instrument_loan_acceptance_method": "digital"|"in_person","instrument_loan_status": "pending_acceptance"|"active"|"returned"|"cancelled","instrument_photo_stage": "catalog"|"checkout"|"return","instrument_status": "available"|"maintenance"|"retired","notification_kind": "practice_submitted"|"musician_joined"|"practice_assigned"|"practice_due_soon"|"practice_reviewed"|"lesson_released"|"event_scheduled"|"event_cancelled","part_kind": "instrument"|"voice","piece_file_access_scope": "own_parts"|"all_files","piece_file_kind": "score"|"audio","piece_file_organization": "distributed"|"sequential"|"single","practice_submission_status": "submitted"|"reviewed"|"redo_requested","practice_task_cadence": "once"|"daily","program_item_status": "planned"|"performed"|"skipped","reading_playlist_item_reference_kind": "page"|"toc"|"shortcut","theme_preference": "light"|"dark"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "access_role": ["owner", "admin", "member"],"annotation_layer": ["personal", "section", "directed"],"annotation_type": ["stroke", "highlight", "text", "cover", "note"],"ensemble_role": ["member", "teacher", "section_lead", "conductor"],"event_kind": ["rehearsal", "service", "class", "special"],"group_kind": ["ensemble", "choir", "class", "other"],"instrument_condition": ["excellent", "good", "fair", "needs_repair"],"instrument_loan_acceptance_method": ["digital", "in_person"],"instrument_loan_status": ["pending_acceptance", "active", "returned", "cancelled"],"instrument_photo_stage": ["catalog", "checkout", "return"],"instrument_status": ["available", "maintenance", "retired"],"notification_kind": ["practice_submitted", "musician_joined", "practice_assigned", "practice_due_soon", "practice_reviewed", "lesson_released", "event_scheduled", "event_cancelled"],"part_kind": ["instrument", "voice"],"piece_file_access_scope": ["own_parts", "all_files"],"piece_file_kind": ["score", "audio"],"piece_file_organization": ["distributed", "sequential", "single"],"practice_submission_status": ["submitted", "reviewed", "redo_requested"],"practice_task_cadence": ["once", "daily"],"program_item_status": ["planned", "performed", "skipped"],"reading_playlist_item_reference_kind": ["page", "toc", "shortcut"],"theme_preference": ["light", "dark"]
          }
        }
} as const
