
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
            "admins": {
                  Row: {
                    "created_at": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"role"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"agent_calls": {
                  Row: {
                    "created_at": string,"error": string | null,"grant_id": string,"id": number,"ms": number | null,"ok": boolean,"tool": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"error"?: string | null,"grant_id": string,"id"?: never,"ms"?: number | null,"ok": boolean,"tool": string
                  }
                  Update: {
                    "created_at"?: string,"error"?: string | null,"grant_id"?: string,"id"?: never,"ms"?: number | null,"ok"?: boolean,"tool"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agent_calls_grant_id_fkey"
      columns: ["grant_id"]
isOneToOne: false
      referencedRelation: "agent_grants"
      referencedColumns: ["id"]
    }
                  ]
                },"agent_grants": {
                  Row: {
                    "capabilities": (string)[],"client_id": string,"client_name": string,"created_at": string,"id": string,"last_used_at": string | null,"revoked_at": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capabilities"?: (string)[],"client_id": string,"client_name": string,"created_at"?: string,"id"?: string,"last_used_at"?: string | null,"revoked_at"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "capabilities"?: (string)[],"client_id"?: string,"client_name"?: string,"created_at"?: string,"id"?: string,"last_used_at"?: string | null,"revoked_at"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"agent_rate": {
                  Row: {
                    "count": number,"grant_id": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count": number,"grant_id": string,"window_start": string
                  }
                  Update: {
                    "count"?: number,"grant_id"?: string,"window_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agent_rate_grant_id_fkey"
      columns: ["grant_id"]
isOneToOne: true
      referencedRelation: "agent_grants"
      referencedColumns: ["id"]
    }
                  ]
                },"authors": {
                  Row: {
                    "avatar_media_id": string | null,"bio": string | null,"id": string,"name": string,"published": boolean,"same_as": (string)[],"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_media_id"?: string | null,"bio"?: string | null,"id": string,"name": string,"published"?: boolean,"same_as"?: (string)[],"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_media_id"?: string | null,"bio"?: string | null,"id"?: string,"name"?: string,"published"?: boolean,"same_as"?: (string)[],"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "authors_avatar_media_id_fkey"
      columns: ["avatar_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                },"case_studies": {
                  Row: {
                    "client_name": string | null,"cover_media_id": string | null,"created_at": string,"facts": NonNullable<Json>,"id": string,"industry_ids": (string)[],"published": boolean,"published_at": string,"sections": NonNullable<Json>,"seo": NonNullable<Json>,"service_ids": (string)[],"slug": string,"summary": string,"title": string,"updated_at": string,"video_media_id": string | null,"video_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_name"?: string | null,"cover_media_id"?: string | null,"created_at"?: string,"facts"?: NonNullable<Json>,"id": string,"industry_ids"?: (string)[],"published"?: boolean,"published_at"?: string,"sections"?: NonNullable<Json>,"seo"?: NonNullable<Json>,"service_ids"?: (string)[],"slug": string,"summary": string,"title": string,"updated_at"?: string,"video_media_id"?: string | null,"video_url"?: string | null
                  }
                  Update: {
                    "client_name"?: string | null,"cover_media_id"?: string | null,"created_at"?: string,"facts"?: NonNullable<Json>,"id"?: string,"industry_ids"?: (string)[],"published"?: boolean,"published_at"?: string,"sections"?: NonNullable<Json>,"seo"?: NonNullable<Json>,"service_ids"?: (string)[],"slug"?: string,"summary"?: string,"title"?: string,"updated_at"?: string,"video_media_id"?: string | null,"video_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "case_studies_cover_media_id_fkey"
      columns: ["cover_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "case_studies_video_media_id_fkey"
      columns: ["video_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                },"changesets": {
                  Row: {
                    "client_id": string | null,"closed_at": string | null,"created_at": string,"created_by": string | null,"id": string,"reverted_by": string | null,"reverts": string | null,"status": string,"title": string,"via": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id"?: string | null,"closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"reverted_by"?: string | null,"reverts"?: string | null,"status"?: string,"title": string,"via": string
                  }
                  Update: {
                    "client_id"?: string | null,"closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"reverted_by"?: string | null,"reverts"?: string | null,"status"?: string,"title"?: string,"via"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "changesets_reverted_by_fkey"
      columns: ["reverted_by"]
isOneToOne: false
      referencedRelation: "changesets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "changesets_reverts_fkey"
      columns: ["reverts"]
isOneToOne: false
      referencedRelation: "changesets"
      referencedColumns: ["id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "id": string,"logo_media_id": string,"name": string,"published": boolean,"sort": number,"updated_at": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"logo_media_id": string,"name": string,"published"?: boolean,"sort"?: number,"updated_at"?: string,"url"?: string | null
                  }
                  Update: {
                    "id"?: string,"logo_media_id"?: string,"name"?: string,"published"?: boolean,"sort"?: number,"updated_at"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "clients_logo_media_id_fkey"
      columns: ["logo_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                },"faqs": {
                  Row: {
                    "answer": string,"id": string,"published": boolean,"question": string,"sort": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer": string,"id": string,"published"?: boolean,"question": string,"sort"?: number,"updated_at"?: string
                  }
                  Update: {
                    "answer"?: string,"id"?: string,"published"?: boolean,"question"?: string,"sort"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"globals": {
                  Row: {
                    "data": NonNullable<Json>,"key": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "data": NonNullable<Json>,"key": string,"updated_at"?: string
                  }
                  Update: {
                    "data"?: NonNullable<Json>,"key"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"industries": {
                  Row: {
                    "created_at": string,"icon_media_id": string | null,"id": string,"name": string,"published": boolean,"sections": NonNullable<Json>,"seo": NonNullable<Json>,"slug": string,"sort": number,"summary": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"icon_media_id"?: string | null,"id": string,"name": string,"published"?: boolean,"sections"?: NonNullable<Json>,"seo"?: NonNullable<Json>,"slug": string,"sort"?: number,"summary": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"icon_media_id"?: string | null,"id"?: string,"name"?: string,"published"?: boolean,"sections"?: NonNullable<Json>,"seo"?: NonNullable<Json>,"slug"?: string,"sort"?: number,"summary"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "industries_icon_media_id_fkey"
      columns: ["icon_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "agree_marketing": boolean,"company": string | null,"created_at": string,"details": string,"email": string,"full_name": string,"id": string,"ip_hash": string,"notes": string | null,"phone": string | null,"source_path": string | null,"status": string,"updated_at": string,"utm": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "agree_marketing"?: boolean,"company"?: string | null,"created_at"?: string,"details": string,"email": string,"full_name": string,"id"?: string,"ip_hash": string,"notes"?: string | null,"phone"?: string | null,"source_path"?: string | null,"status"?: string,"updated_at"?: string,"utm"?: NonNullable<Json>
                  }
                  Update: {
                    "agree_marketing"?: boolean,"company"?: string | null,"created_at"?: string,"details"?: string,"email"?: string,"full_name"?: string,"id"?: string,"ip_hash"?: string,"notes"?: string | null,"phone"?: string | null,"source_path"?: string | null,"status"?: string,"updated_at"?: string,"utm"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"media": {
                  Row: {
                    "alt": string,"bytes": number,"created_at": string,"created_by": string | null,"deleted_at": string | null,"height": number,"id": string,"mime": string,"path": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "alt": string,"bytes": number,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"height": number,"id"?: string,"mime": string,"path": string,"width": number
                  }
                  Update: {
                    "alt"?: string,"bytes"?: number,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"height"?: number,"id"?: string,"mime"?: string,"path"?: string,"width"?: number
                  }
                  Relationships: [
                    
                  ]
                },"pages": {
                  Row: {
                    "created_at": string,"id": string,"path": string,"sections": NonNullable<Json>,"seo": NonNullable<Json>,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string,"path": string,"sections"?: NonNullable<Json>,"seo"?: NonNullable<Json>,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"path"?: string,"sections"?: NonNullable<Json>,"seo"?: NonNullable<Json>,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"posts": {
                  Row: {
                    "author_id": string | null,"body": NonNullable<Json>,"cover_media_id": string | null,"created_at": string,"excerpt": string,"id": string,"industry_ids": (string)[],"published": boolean,"published_at": string,"reading_minutes": number,"seo": NonNullable<Json>,"service_ids": (string)[],"slug": string,"tag_ids": (string)[],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": NonNullable<Json>,"cover_media_id"?: string | null,"created_at"?: string,"excerpt": string,"id": string,"industry_ids"?: (string)[],"published"?: boolean,"published_at"?: string,"reading_minutes"?: number,"seo"?: NonNullable<Json>,"service_ids"?: (string)[],"slug": string,"tag_ids"?: (string)[],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: NonNullable<Json>,"cover_media_id"?: string | null,"created_at"?: string,"excerpt"?: string,"id"?: string,"industry_ids"?: (string)[],"published"?: boolean,"published_at"?: string,"reading_minutes"?: number,"seo"?: NonNullable<Json>,"service_ids"?: (string)[],"slug"?: string,"tag_ids"?: (string)[],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "posts_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "authors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "posts_cover_media_id_fkey"
      columns: ["cover_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                },"preview_tokens": {
                  Row: {
                    "created_at": string,"expires_at": string,"queue_id": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at"?: string,"queue_id": string,"token_hash": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string,"queue_id"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "preview_tokens_queue_id_fkey"
      columns: ["queue_id"]
isOneToOne: false
      referencedRelation: "publish_queue"
      referencedColumns: ["id"]
    }
                  ]
                },"publish_queue": {
                  Row: {
                    "action": string,"changeset_id": string | null,"created_at": string,"created_by": string | null,"cron_job": string | null,"entity_key": string,"entity_type": string,"error": string | null,"id": string,"label": string | null,"payload": NonNullable<Json>,"publish_at": string | null,"published_at": string | null,"status": string,"updated_at": string,"updated_by": string | null,"updated_client": string | null,"_apply_catalog": (string)[] | null,"_apply_catalog_v1": (string)[] | null,"_apply_catalog_v2": (string)[] | null,"_apply_entity": (string)[] | null,"_apply_entity_base": (string)[] | null,"_apply_entity_v4": (string)[] | null,"_apply_entity_v5": (string)[] | null,"_check_draft_owner": undefined | null
                  }
                  ComputedFields: "_apply_catalog" | "_apply_catalog_v1" | "_apply_catalog_v2" | "_apply_entity" | "_apply_entity_base" | "_apply_entity_v4" | "_apply_entity_v5" | "_check_draft_owner"
                  Insert: {
                    "action"?: string,"changeset_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"cron_job"?: string | null,"entity_key": string,"entity_type": string,"error"?: string | null,"id"?: string,"label"?: string | null,"payload"?: NonNullable<Json>,"publish_at"?: string | null,"published_at"?: string | null,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"updated_client"?: string | null
                  }
                  Update: {
                    "action"?: string,"changeset_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"cron_job"?: string | null,"entity_key"?: string,"entity_type"?: string,"error"?: string | null,"id"?: string,"label"?: string | null,"payload"?: NonNullable<Json>,"publish_at"?: string | null,"published_at"?: string | null,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"updated_client"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "publish_queue_changeset_id_fkey"
      columns: ["changeset_id"]
isOneToOne: false
      referencedRelation: "changesets"
      referencedColumns: ["id"]
    }
                  ]
                },"redirects": {
                  Row: {
                    "created_at": string,"source_path": string,"status": number,"target_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"source_path": string,"status"?: number,"target_path": string
                  }
                  Update: {
                    "created_at"?: string,"source_path"?: string,"status"?: number,"target_path"?: string
                  }
                  Relationships: [
                    
                  ]
                },"revisions": {
                  Row: {
                    "action": string,"changeset_id": string | null,"client_id": string | null,"created_at": string,"created_by": string | null,"entity_key": string,"entity_type": string,"event": string,"id": string,"label": string | null,"payload": NonNullable<Json>,"queue_id": string | null,"restored_from": string | null,"seq": number,"via": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"changeset_id"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"entity_key": string,"entity_type": string,"event": string,"id"?: string,"label"?: string | null,"payload": NonNullable<Json>,"queue_id"?: string | null,"restored_from"?: string | null,"seq": number,"via": string
                  }
                  Update: {
                    "action"?: string,"changeset_id"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"entity_key"?: string,"entity_type"?: string,"event"?: string,"id"?: string,"label"?: string | null,"payload"?: NonNullable<Json>,"queue_id"?: string | null,"restored_from"?: string | null,"seq"?: number,"via"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "revisions_changeset_id_fkey"
      columns: ["changeset_id"]
isOneToOne: false
      referencedRelation: "changesets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "revisions_queue_id_fkey"
      columns: ["queue_id"]
isOneToOne: false
      referencedRelation: "publish_queue"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "revisions_restored_from_fkey"
      columns: ["restored_from"]
isOneToOne: false
      referencedRelation: "revisions"
      referencedColumns: ["id"]
    }
                  ]
                },"section_templates": {
                  Row: {
                    "id": string,"name": string,"sections": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"name": string,"sections"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "id"?: string,"name"?: string,"sections"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"service_categories": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"name": string,"published": boolean,"slug": string,"sort": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id": string,"name": string,"published"?: boolean,"slug": string,"sort"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"name"?: string,"published"?: boolean,"slug"?: string,"sort"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"services": {
                  Row: {
                    "category_id": string,"created_at": string,"id": string,"industry_ids": (string)[],"published": boolean,"sections": NonNullable<Json>,"seo": NonNullable<Json>,"slug": string,"sort": number,"summary": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"created_at"?: string,"id": string,"industry_ids"?: (string)[],"published"?: boolean,"sections"?: NonNullable<Json>,"seo"?: NonNullable<Json>,"slug": string,"sort"?: number,"summary": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "category_id"?: string,"created_at"?: string,"id"?: string,"industry_ids"?: (string)[],"published"?: boolean,"sections"?: NonNullable<Json>,"seo"?: NonNullable<Json>,"slug"?: string,"sort"?: number,"summary"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "service_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"site_settings": {
                  Row: {
                    "analytics": NonNullable<Json>,"contact": NonNullable<Json>,"description": string | null,"id": number,"lead_recipient": string | null,"logo_media_id": string | null,"name": string,"og_image_media_id": string | null,"seo": NonNullable<Json>,"socials": NonNullable<Json>,"tagline": string | null,"theme": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "analytics"?: NonNullable<Json>,"contact"?: NonNullable<Json>,"description"?: string | null,"id"?: number,"lead_recipient"?: string | null,"logo_media_id"?: string | null,"name": string,"og_image_media_id"?: string | null,"seo"?: NonNullable<Json>,"socials"?: NonNullable<Json>,"tagline"?: string | null,"theme"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "analytics"?: NonNullable<Json>,"contact"?: NonNullable<Json>,"description"?: string | null,"id"?: number,"lead_recipient"?: string | null,"logo_media_id"?: string | null,"name"?: string,"og_image_media_id"?: string | null,"seo"?: NonNullable<Json>,"socials"?: NonNullable<Json>,"tagline"?: string | null,"theme"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_settings_logo_media_id_fkey"
      columns: ["logo_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "site_settings_og_image_media_id_fkey"
      columns: ["og_image_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                },"stats": {
                  Row: {
                    "id": string,"label": string,"published": boolean,"sort": number,"updated_at": string,"value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"label": string,"published"?: boolean,"sort"?: number,"updated_at"?: string,"value": string
                  }
                  Update: {
                    "id"?: string,"label"?: string,"published"?: boolean,"sort"?: number,"updated_at"?: string,"value"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tags": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"published": boolean,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string,"name": string,"published"?: boolean,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"published"?: boolean,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"team_members": {
                  Row: {
                    "bio": string | null,"id": string,"linkedin": string | null,"name": string,"photo_media_id": string | null,"published": boolean,"role": string,"sort": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bio"?: string | null,"id": string,"linkedin"?: string | null,"name": string,"photo_media_id"?: string | null,"published"?: boolean,"role": string,"sort"?: number,"updated_at"?: string
                  }
                  Update: {
                    "bio"?: string | null,"id"?: string,"linkedin"?: string | null,"name"?: string,"photo_media_id"?: string | null,"published"?: boolean,"role"?: string,"sort"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_members_photo_media_id_fkey"
      columns: ["photo_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                },"testimonials": {
                  Row: {
                    "author": string,"avatar_media_id": string | null,"company": string | null,"id": string,"published": boolean,"quote": string,"rating": number | null,"role": string | null,"sort": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author": string,"avatar_media_id"?: string | null,"company"?: string | null,"id": string,"published"?: boolean,"quote": string,"rating"?: number | null,"role"?: string | null,"sort"?: number,"updated_at"?: string
                  }
                  Update: {
                    "author"?: string,"avatar_media_id"?: string | null,"company"?: string | null,"id"?: string,"published"?: boolean,"quote"?: string,"rating"?: number | null,"role"?: string | null,"sort"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "testimonials_avatar_media_id_fkey"
      columns: ["avatar_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "seo_broken_links": {
                  Row: {
                    "href": string | null,"source_id": string | null,"source_kind": string | null,"source_label": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"seo_internal_links": {
                  Row: {
                    "href": string | null,"source_id": string | null,"source_kind": string | null,"source_label": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"seo_link_targets": {
                  Row: {
                    "id": string | null,"kind": string | null,"path": string | null,"title": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"seo_orphan_pages": {
                  Row: {
                    "id": string | null,"kind": string | null,"path": string | null,"title": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "_actor":
{ Args: Record<PropertyKey, never>; Returns: {
              "client_id": string,"user_id": string,"via": string
            }[]
                           },
"_actor_name":
{ Args: { "p_client_id": string,"p_user_id": string }; Returns: string
                           },
"_agent_caps":
{ Args: { "p_caps": (string)[] }; Returns: (string)[]
                           },
"_agent_grant_for_change":
{ Args: { "p_grant_id": string }; Returns: {
              "capabilities": (string)[],
"client_id": string,
"client_name": string,
"created_at": string,
"id": string,
"last_used_at": string | null,
"revoked_at": string | null,
"updated_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "agent_grants"
        isOneToOne: true
        isSetofReturn: false
      } },
"_agent_has":
{ Args: { "p_cap": string }; Returns: boolean
                           },
"_apply_catalog":
{ Args: { "q": Omit<Database["public"]['Tables']["publish_queue"]['Row'], Database["public"]['Tables']["publish_queue"]['ComputedFields']> }; Returns: (string)[]
                           },
"_apply_catalog_v1":
{ Args: { "q": Omit<Database["public"]['Tables']["publish_queue"]['Row'], Database["public"]['Tables']["publish_queue"]['ComputedFields']> }; Returns: (string)[]
                           },
"_apply_catalog_v2":
{ Args: { "q": Omit<Database["public"]['Tables']["publish_queue"]['Row'], Database["public"]['Tables']["publish_queue"]['ComputedFields']> }; Returns: (string)[]
                           },
"_apply_entity":
{ Args: { "q": Omit<Database["public"]['Tables']["publish_queue"]['Row'], Database["public"]['Tables']["publish_queue"]['ComputedFields']> }; Returns: (string)[]
                           },
"_apply_entity_base":
{ Args: { "q": Omit<Database["public"]['Tables']["publish_queue"]['Row'], Database["public"]['Tables']["publish_queue"]['ComputedFields']> }; Returns: (string)[]
                           },
"_apply_entity_v4":
{ Args: { "q": Omit<Database["public"]['Tables']["publish_queue"]['Row'], Database["public"]['Tables']["publish_queue"]['ComputedFields']> }; Returns: (string)[]
                           },
"_apply_entity_v5":
{ Args: { "q": Omit<Database["public"]['Tables']["publish_queue"]['Row'], Database["public"]['Tables']["publish_queue"]['ComputedFields']> }; Returns: (string)[]
                           },
"_apply_publish":
{ Args: { "p_queue_id": string,"p_via": string }; Returns: undefined
                           },
"_apply_publish_admin_v1":
{ Args: { "p_queue_id": string }; Returns: undefined
                           },
"_check_button":
{ Args: { "doc": Json,"key": string,"label": string }; Returns: undefined
                           },
"_check_count":
{ Args: { "doc": Json,"key": string,"label": string,"n_max": number,"n_min": number }; Returns: undefined
                           },
"_check_draft_owner":
{ Args: { "q": Omit<Database["public"]['Tables']["publish_queue"]['Row'], Database["public"]['Tables']["publish_queue"]['ComputedFields']> }; Returns: undefined
                           },
"_check_enum":
{ Args: { "allowed": (string)[],"doc": Json,"key": string,"label": string,"required": boolean }; Returns: undefined
                           },
"_check_heading_style":
{ Args: { "p_data": Json,"p_n": number }; Returns: undefined
                           },
"_check_href":
{ Args: { "doc": Json,"key": string,"label": string,"required": boolean }; Returns: undefined
                           },
"_check_ids":
{ Args: { "doc": Json,"key": string,"label": string,"n_max": number,"n_min": number }; Returns: undefined
                           },
"_check_media":
{ Args: { "doc": Json,"key": string,"label": string,"required": boolean }; Returns: undefined
                           },
"_check_panels":
{ Args: { "p_items": Json,"p_kind": string,"p_n": number }; Returns: undefined
                           },
"_check_section_design":
{ Args: { "p_data": Json,"p_n": number,"p_type": string }; Returns: undefined
                           },
"_check_seo":
{ Args: { "doc": Json }; Returns: undefined
                           },
"_check_site_extras":
{ Args: { "p": Json }; Returns: undefined
                           },
"_check_slug":
{ Args: { "doc": Json,"label": string,"max": number }; Returns: undefined
                           },
"_check_slug_free":
{ Args: { "p_id": string,"p_label": string,"p_slug": string,"p_table": string }; Returns: undefined
                           },
"_check_text":
{ Args: { "doc": Json,"key": string,"label": string,"max": number,"required": boolean }; Returns: undefined
                           },
"_check_video":
{ Args: { "doc": Json,"key": string,"label": string,"required": boolean }; Returns: undefined
                           },
"_create_preview_token_v1":
{ Args: { "p_queue_id": string }; Returns: string
                           },
"_delete_media_v2":
{ Args: { "p_media_id": string }; Returns: string
                           },
"_discard_draft_v1":
{ Args: { "p_queue_id": string }; Returns: undefined
                           },
"_internal_links":
{ Args: { "doc": Json }; Returns: string[]
                           },
"_is_embed":
{ Args: { "kind": string,"url": string }; Returns: boolean
                           },
"_is_href":
{ Args: { "v": string }; Returns: boolean
                           },
"_is_rich_text":
{ Args: { "doc": Json }; Returns: boolean
                           },
"_is_uuid":
{ Args: { "v": string }; Returns: boolean
                           },
"_latest_seq":
{ Args: { "p_key": string,"p_type": string }; Returns: number
                           },
"_live_payload":
{ Args: { "p_key": string,"p_type": string }; Returns: Json
                           },
"_lock_entity":
{ Args: { "p_key": string,"p_type": string }; Returns: undefined
                           },
"_media_payload":
{ Args: { "p_media_id": string }; Returns: Json
                           },
"_media_usage_base":
{ Args: { "p_media_id": string }; Returns: {
              "entity_key": string,"entity_type": string,"label": string
            }[]
                           },
"_media_usage_v2":
{ Args: { "p_media_id": string }; Returns: {
              "entity_key": string,"entity_type": string,"label": string
            }[]
                           },
"_media_usage_v3":
{ Args: { "p_media_id": string }; Returns: {
              "entity_key": string,"entity_type": string,"label": string
            }[]
                           },
"_media_usage_v4":
{ Args: { "p_media_id": string }; Returns: {
              "entity_key": string,"entity_type": string,"label": string
            }[]
                           },
"_notify_lead":
{ Args: { "p_id": string }; Returns: undefined
                           },
"_page_tag":
{ Args: { "p_path": string }; Returns: string
                           },
"_pick":
{ Args: { "p_keys": (string)[],"p_row": Json }; Returns: Json
                           },
"_public_path_of":
{ Args: { "p": Json,"p_type": string }; Returns: string
                           },
"_reading_minutes":
{ Args: { "p_body": Json }; Returns: number
                           },
"_record_redirect_v1":
{ Args: { "p_new": string,"p_old": string }; Returns: undefined
                           },
"_register_media_v1":
{ Args: { "p_alt": string,"p_bytes": number,"p_height": number,"p_mime": string,"p_path": string,"p_width": number }; Returns: string
                           },
"_register_media_v2":
{ Args: { "p_alt": string,"p_bytes": number,"p_height": number,"p_mime": string,"p_path": string,"p_width": number }; Returns: string
                           },
"_require_admin":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"_require_capability":
{ Args: { "p_cap": string }; Returns: undefined
                           },
"_require_entity_capability":
{ Args: { "p_type": string }; Returns: undefined
                           },
"_require_human_admin":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"_require_owner":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"_require_read":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"_restore_media_v2":
{ Args: { "p_media_id": string }; Returns: string
                           },
"_revalidate":
{ Args: { "p_tags": (string)[] }; Returns: number
                           },
"_run_scheduled":
{ Args: { "p_queue_id": string }; Returns: undefined
                           },
"_save_draft_v1":
{ Args: { "p_action"?: string,"p_entity_key": string,"p_entity_type": string,"p_label"?: string,"p_payload": Json }; Returns: string
                           },
"_schedule_publish_v1":
{ Args: { "p_at": string,"p_queue_id": string }; Returns: string
                           },
"_seo_of":
{ Args: { "p": Json }; Returns: Json
                           },
"_tags_for":
{ Args: { "p_key": string,"p_type": string }; Returns: (string)[]
                           },
"_tags_for_base":
{ Args: { "p_key": string,"p_type": string }; Returns: (string)[]
                           },
"_tags_for_v2":
{ Args: { "p_key": string,"p_type": string }; Returns: (string)[]
                           },
"_template_usage":
{ Args: { "p_template_id": string }; Returns: {
              "entity_type": string,"label": string
            }[]
                           },
"_unschedule_publish_v1":
{ Args: { "p_queue_id": string }; Returns: undefined
                           },
"_update_media_alt_v1":
{ Args: { "p_alt": string,"p_media_id": string }; Returns: undefined
                           },
"_update_media_alt_v2":
{ Args: { "p_alt": string,"p_media_id": string }; Returns: undefined
                           },
"_use_changeset":
{ Args: { "p_id": string }; Returns: undefined
                           },
"_uuid_array":
{ Args: { "key": string,"p": Json }; Returns: (string)[]
                           },
"_validate_catalog":
{ Args: { "p_action": string,"p_key": string,"p_payload": Json,"p_type": string }; Returns: undefined
                           },
"_validate_catalog_v1":
{ Args: { "p_action": string,"p_key": string,"p_payload": Json,"p_type": string }; Returns: undefined
                           },
"_validate_catalog_v2":
{ Args: { "p_action": string,"p_key": string,"p_payload": Json,"p_type": string }; Returns: undefined
                           },
"_validate_custom_section":
{ Args: { "d": Json,"n": number }; Returns: undefined
                           },
"_validate_payload":
{ Args: { "p_action": string,"p_key": string,"p_payload": Json,"p_type": string }; Returns: undefined
                           },
"_validate_payload_base":
{ Args: { "p_action": string,"p_key": string,"p_payload": Json,"p_type": string }; Returns: undefined
                           },
"_validate_payload_core":
{ Args: { "p_action": string,"p_key": string,"p_payload": Json,"p_type": string }; Returns: undefined
                           },
"_validate_payload_v4":
{ Args: { "p_action": string,"p_key": string,"p_payload": Json,"p_type": string }; Returns: undefined
                           },
"_validate_payload_v5":
{ Args: { "p_action": string,"p_key": string,"p_payload": Json,"p_type": string }; Returns: undefined
                           },
"_validate_payload_v6":
{ Args: { "p_action": string,"p_key": string,"p_payload": Json,"p_type": string }; Returns: undefined
                           },
"_validate_payload_v7":
{ Args: { "p_action": string,"p_key": string,"p_payload": Json,"p_type": string }; Returns: undefined
                           },
"_validate_section_template":
{ Args: { "p": Json,"p_action": string,"p_key": string }; Returns: undefined
                           },
"_validate_sections":
{ Args: { "p_sections": Json }; Returns: undefined
                           },
"_validate_sections_base":
{ Args: { "p_sections": Json }; Returns: undefined
                           },
"_validate_sections_v1":
{ Args: { "p_sections": Json }; Returns: undefined
                           },
"_validate_sections_v2":
{ Args: { "p_sections": Json }; Returns: undefined
                           },
"_validate_sections_v3":
{ Args: { "p_sections": Json }; Returns: undefined
                           },
"_validate_sections_v4":
{ Args: { "p_sections": Json }; Returns: undefined
                           },
"_validate_sections_v5":
{ Args: { "p_sections": Json }; Returns: undefined
                           },
"_validate_sections_v6":
{ Args: { "p_sections": Json }; Returns: undefined
                           },
"_validate_sections_v7":
{ Args: { "p_sections": Json }; Returns: undefined
                           },
"_validate_sections_v8":
{ Args: { "p_sections": Json }; Returns: undefined
                           },
"_validate_sections_v9":
{ Args: { "p_sections": Json }; Returns: undefined
                           },
"agent_context":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"apply_publish":
{ Args: { "p_changeset_id"?: string,"p_queue_id": string }; Returns: undefined
                           },
"begin_changeset":
{ Args: { "p_title": string }; Returns: string
                           },
"close_changeset":
{ Args: { "p_id": string }; Returns: undefined
                           },
"create_preview_token":
{ Args: { "p_queue_id": string }; Returns: string
                           },
"delete_media":
{ Args: { "p_changeset_id"?: string,"p_media_id": string }; Returns: string
                           },
"discard_draft":
{ Args: { "p_changeset_id"?: string,"p_queue_id": string }; Returns: undefined
                           },
"first_unsafe_href":
{ Args: { "doc": Json }; Returns: string
                           },
"get_changeset":
{ Args: { "p_id": string }; Returns: Json
                           },
"get_version":
{ Args: { "p_id": string }; Returns: Json
                           },
"grant_agent":
{ Args: { "p_capabilities": (string)[],"p_client_id": string,"p_client_name": string }; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_hex_color":
{ Args: { "v": string }; Returns: boolean
                           },
"is_internal_path":
{ Args: { "v": string }; Returns: boolean
                           },
"is_owner":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_safe_href":
{ Args: { "v": string }; Returns: boolean
                           },
"list_admins":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"email": string,"last_sign_in_at": string,"role": string,"user_id": string
            }[]
                           },
"list_admins_v2":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"email": string,"last_sign_in_at": string,"role": string,"user_id": string
            }[]
                           },
"list_agents":
{ Args: Record<PropertyKey, never>; Returns: {
              "calls_24h": number,"capabilities": (string)[],"client_id": string,"client_name": string,"created_at": string,"id": string,"last_used_at": string,"revoked_at": string,"user_email": string,"user_id": string
            }[]
                           },
"list_changesets":
{ Args: { "p_before"?: string,"p_before_id"?: string,"p_limit"?: number }; Returns: {
              "changes": number,"client_id": string,"closed_at": string,"created_at": string,"created_by": string,"created_by_name": string,"id": string,"items": number,"reverted_by": string,"reverts": string,"status": string,"title": string,"via": string
            }[]
                           },
"list_deleted":
{ Args: { "p_entity_type"?: string,"p_limit"?: number,"p_offset"?: number }; Returns: {
              "changeset_id": string,"client_id": string,"deleted_at": string,"deleted_by": string,"deleted_by_name": string,"entity_key": string,"entity_type": string,"label": string,"revision_id": string,"seq": number
            }[]
                           },
"list_recent_versions":
{ Args: { "p_before"?: string,"p_before_id"?: string,"p_entity_type"?: string,"p_limit"?: number }; Returns: {
              "action": string,"changeset_id": string,"client_id": string,"created_at": string,"created_by": string,"created_by_name": string,"entity_key": string,"entity_type": string,"event": string,"id": string,"label": string,"restored_from": string,"seq": number,"via": string
            }[]
                           },
"list_versions":
{ Args: { "p_before_seq"?: number,"p_entity_key": string,"p_entity_type": string,"p_limit"?: number }; Returns: {
              "action": string,"changeset_id": string,"client_id": string,"created_at": string,"created_by": string,"created_by_name": string,"event": string,"id": string,"label": string,"restored_from": string,"seq": number,"via": string
            }[]
                           },
"log_agent_call":
{ Args: { "p_error": string,"p_ms": number,"p_ok": boolean,"p_tool": string }; Returns: undefined
                           },
"media_usage":
{ Args: { "p_media_id": string }; Returns: {
              "entity_key": string,"entity_type": string,"label": string
            }[]
                           },
"preview_drafts":
{ Args: { "p_token": string }; Returns: {
              "entity_key": string,"entity_type": string,"payload": Json
            }[]
                           },
"record_redirect":
{ Args: { "p_new": string,"p_old": string }; Returns: undefined
                           },
"register_media":
{ Args: { "p_alt": string,"p_bytes": number,"p_changeset_id"?: string,"p_height": number,"p_mime": string,"p_path": string,"p_width": number }; Returns: string
                           },
"remove_admin":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"remove_admin_v2":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"rename_agent":
{ Args: { "p_grant_id": string,"p_name": string }; Returns: undefined
                           },
"restore_media":
{ Args: { "p_changeset_id"?: string,"p_media_id": string }; Returns: string
                           },
"restore_revision":
{ Args: { "p_revision_id": string }; Returns: string
                           },
"restore_version":
{ Args: { "p_changeset_id"?: string,"p_mode"?: string,"p_revision_id": string }; Returns: string
                           },
"revert_changeset":
{ Args: { "p_id": string,"p_mode"?: string }; Returns: string
                           },
"revoke_agent":
{ Args: { "p_grant_id": string }; Returns: undefined
                           },
"save_draft":
{ Args: { "p_action"?: string,"p_changeset_id"?: string,"p_entity_key": string,"p_entity_type": string,"p_expected_seq"?: number,"p_label"?: string,"p_payload": Json }; Returns: string
                           },
"schedule_publish":
{ Args: { "p_at": string,"p_changeset_id"?: string,"p_queue_id": string }; Returns: string
                           },
"seo_report":
{ Args: { "p_kind": string }; Returns: {
              "href": string,"id": string,"kind": string,"path": string,"title": string
            }[]
                           },
"set_admin_role":
{ Args: { "p_role": string,"p_user_id": string }; Returns: undefined
                           },
"set_admin_role_by_email":
{ Args: { "p_email": string,"p_role": string }; Returns: string
                           },
"set_admin_role_by_email_v2":
{ Args: { "p_email": string,"p_role": string }; Returns: string
                           },
"set_admin_role_v2":
{ Args: { "p_role": string,"p_user_id": string }; Returns: undefined
                           },
"submit_lead":
{ Args: { "p_ip_hash": string,"p_payload": Json,"p_secret": string }; Returns: string
                           },
"unschedule_publish":
{ Args: { "p_changeset_id"?: string,"p_queue_id": string }; Returns: undefined
                           },
"update_agent_capabilities":
{ Args: { "p_capabilities": (string)[],"p_grant_id": string }; Returns: undefined
                           },
"update_lead":
{ Args: { "p_id": string,"p_notes": string,"p_status": string }; Returns: undefined
                           },
"update_lead_v2":
{ Args: { "p_id": string,"p_notes": string,"p_status": string }; Returns: undefined
                           },
"update_media_alt":
{ Args: { "p_alt": string,"p_changeset_id"?: string,"p_media_id": string }; Returns: undefined
                           },
"upsert_vault_secret":
{ Args: { "p_name": string,"p_value": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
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
            
          }
        }
} as const
