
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
            "calendar_tokens": {
                  Row: {
                    "created_at": string,"profile_id": string,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"profile_id": string,"token": string
                  }
                  Update: {
                    "created_at"?: string,"profile_id"?: string,"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_tokens_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_links": {
                  Row: {
                    "event_id": string,"whatsapp_url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"whatsapp_url": string
                  }
                  Update: {
                    "event_id"?: string,"whatsapp_url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_links_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_tracks": {
                  Row: {
                    "created_at": string,"event_id": string,"id": string,"name": string,"path": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"id"?: string,"name": string,"path": string,"position"?: number
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"id"?: string,"name"?: string,"path"?: string,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_tracks_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "announced_at": string | null,"cover_focus": Json | null,"cover_path": string | null,"created_at": string,"created_by": string | null,"description": string,"destination": string,"destination_lat": number | null,"destination_lng": number | null,"difficulty": string,"discipline": string | null,"distance_km": number | null,"duration_text": string | null,"elevation_gain_m": number | null,"ends_at": string | null,"gear": string,"guide": string | null,"id": string,"is_public": boolean,"itinerary": NonNullable<Json>,"level_notes": string | null,"location": string,"location_lat": number | null,"location_lng": number | null,"meeting_lat": number | null,"meeting_lng": number | null,"meeting_point": string,"minutes_path": string | null,"minutes_text": string | null,"minutes_updated_at": string | null,"photo_path": string | null,"price_guest": string | null,"price_member": string | null,"starts_at": string,"title": string,"track_path": string | null,"track_url": string | null,"track_urls": string[],"transport": string | null,"type": Database["public"]['Enums']["event_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "announced_at"?: string | null,"cover_focus"?: Json | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"destination"?: string,"destination_lat"?: number | null,"destination_lng"?: number | null,"difficulty"?: string,"discipline"?: string | null,"distance_km"?: number | null,"duration_text"?: string | null,"elevation_gain_m"?: number | null,"ends_at"?: string | null,"gear"?: string,"guide"?: string | null,"id"?: string,"is_public"?: boolean,"itinerary"?: NonNullable<Json>,"level_notes"?: string | null,"location"?: string,"location_lat"?: number | null,"location_lng"?: number | null,"meeting_lat"?: number | null,"meeting_lng"?: number | null,"meeting_point"?: string,"minutes_path"?: string | null,"minutes_text"?: string | null,"minutes_updated_at"?: string | null,"photo_path"?: string | null,"price_guest"?: string | null,"price_member"?: string | null,"starts_at": string,"title": string,"track_path"?: string | null,"track_url"?: string | null,"track_urls"?: string[],"transport"?: string | null,"type": Database["public"]['Enums']["event_type"],"updated_at"?: string
                  }
                  Update: {
                    "announced_at"?: string | null,"cover_focus"?: Json | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"destination"?: string,"destination_lat"?: number | null,"destination_lng"?: number | null,"difficulty"?: string,"discipline"?: string | null,"distance_km"?: number | null,"duration_text"?: string | null,"elevation_gain_m"?: number | null,"ends_at"?: string | null,"gear"?: string,"guide"?: string | null,"id"?: string,"is_public"?: boolean,"itinerary"?: NonNullable<Json>,"level_notes"?: string | null,"location"?: string,"location_lat"?: number | null,"location_lng"?: number | null,"meeting_lat"?: number | null,"meeting_lng"?: number | null,"meeting_point"?: string,"minutes_path"?: string | null,"minutes_text"?: string | null,"minutes_updated_at"?: string | null,"photo_path"?: string | null,"price_guest"?: string | null,"price_member"?: string | null,"starts_at"?: string,"title"?: string,"track_path"?: string | null,"track_url"?: string | null,"track_urls"?: string[],"transport"?: string | null,"type"?: Database["public"]['Enums']["event_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "member_directory"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"gear_items": {
                  Row: {
                    "archived": boolean,"catalog_key": string | null,"category": Database["public"]['Enums']["gear_category"],"created_at": string,"id": string,"name": string,"notes": string,"photo_path": string | null,"total_qty": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"catalog_key"?: string | null,"category"?: Database["public"]['Enums']["gear_category"],"created_at"?: string,"id"?: string,"name": string,"notes"?: string,"photo_path"?: string | null,"total_qty": number,"updated_at"?: string
                  }
                  Update: {
                    "archived"?: boolean,"catalog_key"?: string | null,"category"?: Database["public"]['Enums']["gear_category"],"created_at"?: string,"id"?: string,"name"?: string,"notes"?: string,"photo_path"?: string | null,"total_qty"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"gear_reservations": {
                  Row: {
                    "created_at": string,"id": string,"incident": string | null,"item_id": string,"last_reminded_at": string | null,"notified_incident_at": string | null,"notified_reserved_at": string | null,"picked_up_at": string | null,"pickup_date": string,"qty": number,"return_date": string,"returned_at": string | null,"status": Database["public"]['Enums']["gear_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"incident"?: string | null,"item_id": string,"last_reminded_at"?: string | null,"notified_incident_at"?: string | null,"notified_reserved_at"?: string | null,"picked_up_at"?: string | null,"pickup_date": string,"qty": number,"return_date": string,"returned_at"?: string | null,"status"?: Database["public"]['Enums']["gear_status"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"incident"?: string | null,"item_id"?: string,"last_reminded_at"?: string | null,"notified_incident_at"?: string | null,"notified_reserved_at"?: string | null,"picked_up_at"?: string | null,"pickup_date"?: string,"qty"?: number,"return_date"?: string,"returned_at"?: string | null,"status"?: Database["public"]['Enums']["gear_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gear_reservations_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "gear_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gear_reservations_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "member_directory"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gear_reservations_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"membership_fee_years": {
                  Row: {
                    "amount_cents": number,"created_at": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"year": number
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"year"?: number
                  }
                  Relationships: [
                    
                  ]
                },"licence_prices": {
                  Row: {
                    "cents": number,"code": string,"federation": string,"updated_at": string,"updated_by": string | null,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cents": number,"code": string,"federation": string,"updated_at"?: string,"updated_by"?: string | null,"year": number
                  }
                  Update: {
                    "cents"?: number,"code"?: string,"federation"?: string,"updated_at"?: string,"updated_by"?: string | null,"year"?: number
                  }
                  Relationships: [
                    
                  ]
                },"member_details": {
                  Row: {
                    "address": string,"birth_date": string,"consent_at": string,"created_at": string,"first_name": string,"id_document": string,"last_name": string,"updated_at": string,"user_id": string,"whatsapp": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"birth_date": string,"consent_at"?: string,"created_at"?: string,"first_name": string,"id_document": string,"last_name": string,"updated_at"?: string,"user_id": string,"whatsapp": boolean
                  }
                  Update: {
                    "address"?: string,"birth_date"?: string,"consent_at"?: string,"created_at"?: string,"first_name"?: string,"id_document"?: string,"last_name"?: string,"updated_at"?: string,"user_id"?: string,"whatsapp"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_details_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "member_directory"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_details_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"member_licences": {
                  Row: {
                    "code": string | null,"federation": string | null,"updated_at": string,"user_id": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string | null,"federation"?: string | null,"updated_at"?: string,"user_id": string,"year": number
                  }
                  Update: {
                    "code"?: string | null,"federation"?: string | null,"updated_at"?: string,"user_id"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_licences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "member_directory"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_licences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"membership_fees": {
                  Row: {
                    "created_at": string,"note": string,"paid_on": string,"recorded_by": string | null,"stripe_amount_cents": number | null,"stripe_club_cents": number | null,"stripe_handling_cents": number | null,"stripe_licence_cents": number | null,"stripe_licence_code": string | null,"stripe_licence_federation": string | null,"stripe_payment_intent": string | null,"stripe_session_id": string | null,"user_id": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"note"?: string,"paid_on": string,"recorded_by"?: string | null,"stripe_amount_cents"?: number | null,"stripe_club_cents"?: number | null,"stripe_handling_cents"?: number | null,"stripe_licence_cents"?: number | null,"stripe_licence_code"?: string | null,"stripe_licence_federation"?: string | null,"stripe_payment_intent"?: string | null,"stripe_session_id"?: string | null,"user_id": string,"year": number
                  }
                  Update: {
                    "created_at"?: string,"note"?: string,"paid_on"?: string,"recorded_by"?: string | null,"stripe_amount_cents"?: number | null,"stripe_club_cents"?: number | null,"stripe_handling_cents"?: number | null,"stripe_licence_cents"?: number | null,"stripe_licence_code"?: string | null,"stripe_licence_federation"?: string | null,"stripe_payment_intent"?: string | null,"stripe_session_id"?: string | null,"user_id"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "membership_fees_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "member_directory"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "membership_fees_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "membership_fees_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "member_directory"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "membership_fees_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"membership_requests": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"full_name": string,"id": string,"is_federated": boolean,"motivation": string,"notified_at": string | null,"phone": string,"status": Database["public"]['Enums']["request_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"full_name": string,"id"?: string,"is_federated"?: boolean,"motivation"?: string,"notified_at"?: string | null,"phone": string,"status"?: Database["public"]['Enums']["request_status"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"full_name"?: string,"id"?: string,"is_federated"?: boolean,"motivation"?: string,"notified_at"?: string | null,"phone"?: string,"status"?: Database["public"]['Enums']["request_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "membership_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "member_directory"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "membership_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "membership_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "member_directory"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "membership_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_settings": {
                  Row: {
                    "handling_fee_cents": number,"id": boolean,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "handling_fee_cents"?: number,"id"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "handling_fee_cents"?: number,"id"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                  ]
                },"shop_categories": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"name_es": string | null,"slug": string,"sort": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"name_es"?: string | null,"slug": string,"sort"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"name_es"?: string | null,"slug"?: string,"sort"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                  ]
                },"shop_cart_items": {
                  Row: {
                    "added_at": string,"color": string,"model": string,"product_id": string,"quantity": number,"size": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"color"?: string,"model"?: string,"product_id": string,"quantity": number,"size"?: string,"user_id": string
                  }
                  Update: {
                    "added_at"?: string,"color"?: string,"model"?: string,"product_id"?: string,"quantity"?: number,"size"?: string,"user_id"?: string
                  }
                  Relationships: [
                  ]
                },"shop_order_lines": {
                  Row: {
                    "color": string,"color_name": string,"id": string,"model": string,"order_id": string,"photo": string | null,"product_id": string | null,"product_name": string,"quantity": number,"size": string,"unit_price_cents": number
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"color_name"?: string,"id"?: string,"model"?: string,"order_id": string,"photo"?: string | null,"product_id"?: string | null,"product_name": string,"quantity": number,"size"?: string,"unit_price_cents": number
                  }
                  Update: {
                    "color"?: string,"color_name"?: string,"id"?: string,"model"?: string,"order_id"?: string,"photo"?: string | null,"product_id"?: string | null,"product_name"?: string,"quantity"?: number,"size"?: string,"unit_price_cents"?: number
                  }
                  Relationships: [
                  ]
                },"shop_orders": {
                  Row: {
                    "buyer_name": string,"cancelled_at": string | null,"created_at": string,"handling_cents": number,"id": string,"number": number,"ordered_at": string | null,"paid_amount_cents": number | null,"paid_at": string | null,"paid_notified_at": string | null,"picked_up_at": string | null,"picked_up_notified_at": string | null,"ready_at": string | null,"ready_notified_at": string | null,"status": string,"stripe_payment_intent": string | null,"stripe_session_id": string | null,"total_cents": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "buyer_name"?: string,"cancelled_at"?: string | null,"created_at"?: string,"handling_cents"?: number,"id"?: string,"number"?: number,"ordered_at"?: string | null,"paid_amount_cents"?: number | null,"paid_at"?: string | null,"paid_notified_at"?: string | null,"picked_up_at"?: string | null,"picked_up_notified_at"?: string | null,"ready_at"?: string | null,"ready_notified_at"?: string | null,"status"?: string,"stripe_payment_intent"?: string | null,"stripe_session_id"?: string | null,"total_cents": number,"user_id"?: string | null
                  }
                  Update: {
                    "buyer_name"?: string,"cancelled_at"?: string | null,"created_at"?: string,"handling_cents"?: number,"id"?: string,"number"?: number,"ordered_at"?: string | null,"paid_amount_cents"?: number | null,"paid_at"?: string | null,"paid_notified_at"?: string | null,"picked_up_at"?: string | null,"picked_up_notified_at"?: string | null,"ready_at"?: string | null,"ready_notified_at"?: string | null,"status"?: string,"stripe_payment_intent"?: string | null,"stripe_session_id"?: string | null,"total_cents"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                  ]
                },"shop_products": {
                  Row: {
                    "active": boolean,"category_id": string | null,"created_at": string,"description": string,"id": string,"name": string,"options": Json,"photos": Json,"price_cents": number,"slug": string,"sort": number,"specs": Json,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"category_id"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"name": string,"options"?: Json,"photos"?: Json,"price_cents": number,"slug": string,"sort"?: number,"specs"?: Json,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"category_id"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"name"?: string,"options"?: Json,"photos"?: Json,"price_cents"?: number,"slug"?: string,"sort"?: number,"specs"?: Json,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                  ]
                },"shop_settings": {
                  Row: {
                    "id": boolean,"lead_time_ca": string,"lead_time_es": string,"pickup_hours_ca": string,"pickup_hours_es": string,"pickup_place": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"lead_time_ca"?: string,"lead_time_es"?: string,"pickup_hours_ca"?: string,"pickup_hours_es"?: string,"pickup_place"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "id"?: boolean,"lead_time_ca"?: string,"lead_time_es"?: string,"pickup_hours_ca"?: string,"pickup_hours_es"?: string,"pickup_place"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                  ]
                },"stripe_fee_sessions": {
                  Row: {
                    "session_id": string,"status": string,"updated_at": string,"user_id": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "session_id": string,"status"?: string,"updated_at"?: string,"user_id": string,"year": number
                  }
                  Update: {
                    "session_id"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string,"year"?: number
                  }
                  Relationships: [
                  ]
                },"page_sections": {
                  Row: {
                    "address": string,"bg": string | null,"cols": number | null,"photos": Json | null,"texts": Json,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"bg"?: string | null,"cols"?: number | null,"photos"?: Json | null,"texts"?: Json,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "address"?: string,"bg"?: string | null,"cols"?: number | null,"photos"?: Json | null,"texts"?: Json,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "page_sections_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "member_directory"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "page_sections_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"outing_reports": {
                  Row: {
                    "album_url": string | null,"attendee_ids": (string)[],"body": string,"event_id": string,"guests": string,"photos": (string)[],"place": string | null,"place_lat": number | null,"place_lng": number | null,"updated_at": string,"updated_by": string | null,"wikiloc_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "album_url"?: string | null,"attendee_ids"?: (string)[],"body"?: string,"event_id": string,"guests"?: string,"photos"?: (string)[],"place"?: string | null,"place_lat"?: number | null,"place_lng"?: number | null,"updated_at"?: string,"updated_by"?: string | null,"wikiloc_url"?: string | null
                  }
                  Update: {
                    "album_url"?: string | null,"attendee_ids"?: (string)[],"body"?: string,"event_id"?: string,"guests"?: string,"photos"?: (string)[],"place"?: string | null,"place_lat"?: number | null,"place_lng"?: number | null,"updated_at"?: string,"updated_by"?: string | null,"wikiloc_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "outing_reports_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "outing_reports_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "member_directory"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "outing_reports_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "admin_email_enabled": boolean,"admin_push_enabled": boolean,"avatar_path": string | null,"created_at": string,"full_name": string,"id": string,"is_federated": boolean,"language": string,"licence_expires_on": string | null,"licence_number": string | null,"phone": string | null,"push_enabled": boolean,"role": Database["public"]['Enums']["app_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_email_enabled"?: boolean,"admin_push_enabled"?: boolean,"avatar_path"?: string | null,"created_at"?: string,"full_name"?: string,"id": string,"is_federated"?: boolean,"language"?: string,"licence_expires_on"?: string | null,"licence_number"?: string | null,"phone"?: string | null,"push_enabled"?: boolean,"role"?: Database["public"]['Enums']["app_role"]
                  }
                  Update: {
                    "admin_email_enabled"?: boolean,"admin_push_enabled"?: boolean,"avatar_path"?: string | null,"created_at"?: string,"full_name"?: string,"id"?: string,"is_federated"?: boolean,"language"?: string,"licence_expires_on"?: string | null,"licence_number"?: string | null,"phone"?: string | null,"push_enabled"?: boolean,"role"?: Database["public"]['Enums']["app_role"]
                  }
                  Relationships: [
                    
                  ]
                },"push_tokens": {
                  Row: {
                    "created_at": string,"id": number,"last_seen_at": string,"platform": string,"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"last_seen_at"?: string,"platform"?: string,"token": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"last_seen_at"?: string,"platform"?: string,"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"treasury_movements": {
                  Row: {
                    "amount_cents": number,"category": string,"concept": string,"created_at": string,"created_by": string | null,"event_id": string | null,"id": string,"kind": string,"notes": string,"occurred_on": string,"receipt_path": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"category": string,"concept": string,"created_at"?: string,"created_by"?: string | null,"event_id"?: string | null,"id"?: string,"kind": string,"notes"?: string,"occurred_on": string,"receipt_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "amount_cents"?: number,"category"?: string,"concept"?: string,"created_at"?: string,"created_by"?: string | null,"event_id"?: string | null,"id"?: string,"kind"?: string,"notes"?: string,"occurred_on"?: string,"receipt_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "treasury_movements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "member_directory"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treasury_movements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treasury_movements_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treasury_movements_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "member_directory"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treasury_movements_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"treasury_settings": {
                  Row: {
                    "id": boolean,"opening_balance_cents": number,"start_year": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"opening_balance_cents": number,"start_year": number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "id"?: boolean,"opening_balance_cents"?: number,"start_year"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "treasury_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "member_directory"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treasury_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "member_directory": {
                  Row: {
                    "avatar_path": string | null,"full_name": string,"id": string,"is_federated": boolean
                  }
                  ComputedFields: never
                  Insert: {
                           "avatar_path"?: string | null,"full_name"?: string | null,"id"?: string | null,"is_federated"?: boolean | null
                         }
                        Update: {
                           "avatar_path"?: string | null,"full_name"?: string | null,"id"?: string | null,"is_federated"?: boolean | null
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "admin_delete_gear_item":
{ Args: { "p_item": string }; Returns: string | null
                           },
"admin_get_member":
{ Args: { "p_user": string,"p_year": number }; Returns: {
              "avatar_path": string,"email": string,"fee_note": string,"fee_paid_on": string,"full_name": string,"id": string,"is_federated": boolean,"language": string,"licence_expires_on": string,"licence_number": string,"phone": string,"role": Database["public"]['Enums']["app_role"]
            }[]
                           },
"admin_meetings":
{ Args: never; Returns: {
              "id": string,"is_public": boolean,"minutes_path": string,"minutes_text": string,"minutes_updated_at": string,"starts_at": string,"title": string
            }[]
                           },
"admin_member_export":
{ Args: { "p_year": number }; Returns: {
              "address": string | null,"birth_date": string | null,"consent_at": string | null,"created_at": string,"email": string,"first_name": string | null,"full_name": string,"id": string,"id_document": string | null,"is_federated": boolean,"language": string,"last_name": string | null,"licence_code": string | null,"licence_expires_on": string | null,"licence_federation": string | null,"licence_number": string | null,"licence_year": number | null,"phone": string | null,"role": Database["public"]['Enums']["app_role"],"whatsapp": boolean | null
            }[]
                           },
"admin_member_list":
{ Args: { "p_year": number }; Returns: {
              "avatar_path": string,"email": string,"fee_note": string,"fee_paid_on": string,"fee_via_stripe": boolean,"full_name": string,"id": string,"is_federated": boolean,"licence_expires_on": string,"phone": string,"role": Database["public"]['Enums']["app_role"]
            }[]
                           },
"admin_set_avatar":
{ Args: { "p_path"?: string,"p_user": string }; Returns: undefined
                           },
"admin_set_role":
{ Args: { "p_role": Database["public"]['Enums']["app_role"],"p_user": string }; Returns: undefined
                           },
"admin_update_profile":
{ Args: { "p_full_name": string,"p_is_federated": boolean,"p_language": string,"p_licence_expires_on"?: string,"p_licence_number"?: string,"p_phone"?: string,"p_role": Database["public"]['Enums']["app_role"],"p_user": string }; Returns: undefined
                           },
"approve_membership":
{ Args: { "request_id": string }; Returns: undefined
                           },
"assert_admin":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"assert_not_last_admin":
{ Args: { "target": string }; Returns: undefined
                           },
"calendar_feed":
{ Args: { "p_limit": number,"p_since": string,"p_token": string }; Returns: Json
                           },
"can_manage_minutes":
{ Args: { "p_name": string }; Returns: boolean
                           },
"can_read_event_link":
{ Args: { "p_event": string }; Returns: boolean
                           },
"can_see_event":
{ Args: { "p_event": string }; Returns: boolean
                           },
"cancel_gear":
{ Args: { "p_res": string }; Returns: undefined
                           },
"copy_legacy_event_tracks":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"current_role_of":
{ Args: { "uid": string }; Returns: Database["public"]['Enums']["app_role"]
                           },
"event_organizer":
{ Args: { "p_event": string }; Returns: {
              "avatar_path": string,"full_name": string
            }[]
                           },
"event_minutes":
{ Args: { "p_event": string }; Returns: {
              "minutes_path": string,"minutes_text": string,"minutes_updated_at": string
            }[]
                           },
"gear_availability":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "available": number,"item_id": string
            }[]
                           },
"gear_reservation_for_update":
{ Args: { "p_res": string }; Returns: {
              "created_at": string,
"id": string,
"incident": string | null,
"item_id": string,
"last_reminded_at": string | null,
"notified_incident_at": string | null,
"notified_reserved_at": string | null,
"picked_up_at": string | null,
"pickup_date": string,
"qty": number,
"return_date": string,
"returned_at": string | null,
"status": Database["public"]['Enums']["gear_status"],
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "gear_reservations"
        isOneToOne: true
        isSetofReturn: false
      } },
"gear_used":
{ Args: { "p_from": string,"p_item": string,"p_to": string }; Returns: number
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_event_organizer":
{ Args: { "p_event": string }; Returns: boolean
                           },
"is_member":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_calendar_token":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"pick_up_gear":
{ Args: { "p_res": string }; Returns: undefined
                           },
"ping":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"register_push_token":
{ Args: { "p_platform"?: string,"p_token": string }; Returns: undefined
                           },
"unregister_push_token":
{ Args: { "p_token": string }; Returns: undefined
                           },
"record_stripe_fee":
{ Args: { "p_amount_cents": number,"p_club_cents"?: number,"p_handling_cents"?: number,"p_licence_code"?: string,"p_licence_cents"?: number,"p_licence_federation"?: string,"p_paid_on": string,"p_payment_intent": string,"p_session_id": string,"p_user": string,"p_year": number }; Returns: string
                           },
"reject_membership":
{ Args: { "request_id": string }; Returns: undefined
                           },
"remove_member":
{ Args: { "user_id": string }; Returns: undefined
                           },
"report_attendees":
{ Args: { "p_event": string }; Returns: {
              "avatar_path": string,"full_name": string,"user_id": string
            }[]
                           },
"report_private":
{ Args: { "p_event": string }; Returns: {
              "attendee_ids": (string)[],"guests": string
            }[]
                           },
"reserve_gear":
{ Args: { "p_from": string,"p_item": string,"p_qty": number,"p_to": string }; Returns: string
                           },
"reserve_gear_many":
{ Args: { "p_from": string,"p_items": Json,"p_to": string }; Returns: (string)[]
                           },
"return_gear":
{ Args: { "p_incident": string,"p_res": string }; Returns: undefined
                           },
"save_member_form":
{ Args: { "p_address": string,"p_birth_date": string,"p_code": string | null,"p_consent": boolean,"p_federation": string | null,"p_first_name": string,"p_id_document": string,"p_last_name": string,"p_phone": string,"p_user": string,"p_whatsapp": boolean,"p_year": number | null }; Returns: undefined
                           },
"save_member_licence":
{ Args: { "p_code": string | null,"p_federation": string | null,"p_user": string,"p_year": number }; Returns: undefined
                           },
"save_report":
{ Args: { "p_album_url": string,"p_attendee_ids": (string)[],"p_body": string,"p_event": string,"p_guests": string,"p_photos": (string)[],"p_place"?: string | null,"p_place_lat"?: number | null,"p_place_lng"?: number | null,"p_wikiloc_url": string }; Returns: undefined
                           },
"set_admin":
{ Args: { "user_id": string,"value": boolean }; Returns: undefined
                           },
"set_fee":
{ Args: { "p_note"?: string,"p_paid": boolean,"p_paid_on"?: string,"p_user": string,"p_year": number }; Returns: undefined
                           },
"set_fee_year":
{ Args: { "p_amount_cents": number,"p_year": number }; Returns: undefined
                           },
"set_handling_fee":
{ Args: { "p_cents": number }; Returns: undefined
                           },
"set_licence_prices":
{ Args: { "p_prices": Json,"p_year": number }; Returns: undefined
                           },
"stripe_fee_session_event":
{ Args: { "p_event": string,"p_session_id": string,"p_user": string,"p_year": number }; Returns: string
                           },
"set_minutes_path":
{ Args: { "p_event": string,"p_path": string }; Returns: string
                           },
"track_event_id":
{ Args: { "p_name": string }; Returns: string
                           },
"track_name_of":
{ Args: { "p_path": string }; Returns: string
                           },
"shop_cart_add":
{ Args: { "p_color": string,"p_model": string,"p_product": string,"p_quantity": number,"p_size": string }; Returns: undefined
                           }
"shop_handling_fee":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"shop_set_status":
{ Args: { "p_ids": string[],"p_status": string }; Returns: string[]
                           }
"treasury_shop_income":
{ Args: Record<PropertyKey, never>; Returns: {
              "amount_cents": number,"buyer_avatar_path": string | null,"buyer_name": string,"order_id": string,"order_number": number,"paid_on": string
            }[]
                           }
"treasury_fee_income":
{ Args: Record<PropertyKey, never>; Returns: {
              "amount_cents": number | null,"avatar_path": string | null,"fee_year": number,"handling_cents": number | null,"licence_code": string | null,"licence_cents": number | null,"licence_federation": string | null,"member_name": string,"paid_on": string,"user_id": string,"via_stripe": boolean
            }[]
                           }
          }
          Enums: {
            "app_role": "user"|"member"|"admin","event_type": "meeting"|"official_outing"|"private_outing"|"event","gear_category": "rope"|"hardware"|"protection"|"climbing"|"hiking"|"snow"|"camping"|"tshirts"|"bolting"|"other","gear_status": "reserved"|"picked_up"|"returned"|"cancelled","request_status": "pending"|"approved"|"rejected"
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
            "app_role": ["user", "member", "admin"],"event_type": ["meeting", "official_outing", "private_outing", "event"],"gear_category": ["rope", "hardware", "protection", "climbing", "hiking", "snow", "camping", "tshirts", "bolting", "other"],"gear_status": ["reserved", "picked_up", "returned", "cancelled"],"request_status": ["pending", "approved", "rejected"]
          }
        }
} as const
