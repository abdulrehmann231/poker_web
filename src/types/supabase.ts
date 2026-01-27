
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      rooms: {
        Row: {
          id: string
          slug: string
          status: string
          created_at: string
        }
        Insert: {
          id?: string
          slug: string
          status?: string
          created_at?: string
        }
        Update: {
          id?: string
          slug?: string
          status?: string
          created_at?: string
        }
      }
      players: {
        Row: {
          id: string
          room_id: string
          name: string
          avatar: string
          chips: number
          net_balance: number
          status: string
          is_host: boolean
          joined_at: string
          hand: string[] | null
        }
        Insert: {
          id?: string
          room_id: string
          name: string
          avatar?: string
          chips?: number
          net_balance?: number
          status?: string
          is_host?: boolean
          joined_at?: string
          hand?: string[] | null // JSONB comes back as object usually, but we store string array
        }
        Update: {
          id?: string
          room_id?: string
          name?: string
          avatar?: string
          chips?: number
          net_balance?: number
          status?: string
          is_host?: boolean
          joined_at?: string
          hand?: string[] | null
        }
      }
      game_states: {
        Row: {
          room_id: string
          deck: Json
          community_cards: Json
          pot: number
          current_player_id: string | null
          dealer_id: string | null
          small_blind: number
          big_blind: number
          round_stage: string
          last_action: string | null
          updated_at: string
        }
        Insert: {
          room_id: string
          deck?: Json
          community_cards?: Json
          pot?: number
          current_player_id?: string | null
          dealer_id?: string | null
          small_blind?: number
          big_blind?: number
          round_stage?: string
          last_action?: string | null
          updated_at?: string
        }
        Update: {
          room_id?: string
          deck?: Json
          community_cards?: Json
          pot?: number
          current_player_id?: string | null
          dealer_id?: string | null
          small_blind?: number
          big_blind?: number
          round_stage?: string
          last_action?: string | null
          updated_at?: string
        }
      }
    }
  }
}
