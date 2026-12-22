
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "bingo": {
          Tables: {
            "activity_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"game_id": string,"id": string,"payload": NonNullable<Json>,"type": Database["bingo"]['Enums']["activity_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"game_id": string,"id"?: string,"payload"?: NonNullable<Json>,"type": Database["bingo"]['Enums']["activity_type"]
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"game_id"?: string,"id"?: string,"payload"?: NonNullable<Json>,"type"?: Database["bingo"]['Enums']["activity_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activity_events_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    }
                  ]
                },"bingos": {
                  Row: {
                    "achieved_at": string,"cells": (number)[],"created_at": string,"game_id": string,"player_id": string,"rank": number
                  }
                  ComputedFields: never
                  Insert: {
                    "achieved_at": string,"cells": (number)[],"created_at"?: string,"game_id": string,"player_id": string,"rank": number
                  }
                  Update: {
                    "achieved_at"?: string,"cells"?: (number)[],"created_at"?: string,"game_id"?: string,"player_id"?: string,"rank"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "bingos_game_id_player_id_fkey"
      columns: ["game_id","player_id"]
isOneToOne: true
      referencedRelation: "game_players"
      referencedColumns: ["game_id","user_id"]
    }
                  ]
                },"board_cells": {
                  Row: {
                    "col": number,"created_at": string,"game_id": string,"goal_id": string | null,"is_free": boolean,"player_id": string,"row": number
                  }
                  ComputedFields: never
                  Insert: {
                    "col": number,"created_at"?: string,"game_id": string,"goal_id"?: string | null,"is_free"?: boolean,"player_id": string,"row": number
                  }
                  Update: {
                    "col"?: number,"created_at"?: string,"game_id"?: string,"goal_id"?: string | null,"is_free"?: boolean,"player_id"?: string,"row"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "board_cells_game_id_player_id_fkey"
      columns: ["game_id","player_id"]
isOneToOne: false
      referencedRelation: "game_players"
      referencedColumns: ["game_id","user_id"]
    },{
      foreignKeyName: "board_cells_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: true
      referencedRelation: "goals"
      referencedColumns: ["id"]
    }
                  ]
                },"comments": {
                  Row: {
                    "body": string,"completion_id": string,"created_at": string,"id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"completion_id": string,"created_at"?: string,"id"?: string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"completion_id"?: string,"created_at"?: string,"id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_completion_id_fkey"
      columns: ["completion_id"]
isOneToOne: false
      referencedRelation: "completions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"completion_confirmations": {
                  Row: {
                    "approve": boolean,"completion_id": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approve": boolean,"completion_id": string,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "approve"?: boolean,"completion_id"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "completion_confirmations_completion_id_fkey"
      columns: ["completion_id"]
isOneToOne: false
      referencedRelation: "completions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "completion_confirmations_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"completions": {
                  Row: {
                    "completed_at": string,"confirmed_at": string | null,"created_at": string,"game_id": string,"goal_id": string,"id": string,"note": string | null,"photo_path": string | null,"player_id": string,"status": Database["bingo"]['Enums']["completion_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string,"confirmed_at"?: string | null,"created_at"?: string,"game_id": string,"goal_id": string,"id"?: string,"note"?: string | null,"photo_path"?: string | null,"player_id": string,"status": Database["bingo"]['Enums']["completion_status"],"updated_at"?: string
                  }
                  Update: {
                    "completed_at"?: string,"confirmed_at"?: string | null,"created_at"?: string,"game_id"?: string,"goal_id"?: string,"id"?: string,"note"?: string | null,"photo_path"?: string | null,"player_id"?: string,"status"?: Database["bingo"]['Enums']["completion_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "completions_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "completions_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "completions_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"entitlements": {
                  Row: {
                    "created_at": string,"external_ref": string | null,"plan": Database["bingo"]['Enums']["entitlement_plan"],"season_year": number,"source": Database["bingo"]['Enums']["entitlement_source"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"external_ref"?: string | null,"plan": Database["bingo"]['Enums']["entitlement_plan"],"season_year": number,"source": Database["bingo"]['Enums']["entitlement_source"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"external_ref"?: string | null,"plan"?: Database["bingo"]['Enums']["entitlement_plan"],"season_year"?: number,"source"?: Database["bingo"]['Enums']["entitlement_source"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "entitlements_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"friend_goal_proposals": {
                  Row: {
                    "created_at": string,"details": string | null,"game_id": string,"id": string,"proposer_id": string,"target_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"details"?: string | null,"game_id": string,"id"?: string,"proposer_id": string,"target_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"details"?: string | null,"game_id"?: string,"id"?: string,"proposer_id"?: string,"target_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "friend_goal_proposals_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friend_goal_proposals_game_id_proposer_id_fkey"
      columns: ["game_id","proposer_id"]
isOneToOne: false
      referencedRelation: "game_players"
      referencedColumns: ["game_id","user_id"]
    },{
      foreignKeyName: "friend_goal_proposals_game_id_target_id_fkey"
      columns: ["game_id","target_id"]
isOneToOne: false
      referencedRelation: "game_players"
      referencedColumns: ["game_id","user_id"]
    }
                  ]
                },"friend_goal_votes": {
                  Row: {
                    "created_at": string,"game_id": string,"proposal_id": string,"target_id": string,"updated_at": string,"voter_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"game_id": string,"proposal_id": string,"target_id": string,"updated_at"?: string,"voter_id": string
                  }
                  Update: {
                    "created_at"?: string,"game_id"?: string,"proposal_id"?: string,"target_id"?: string,"updated_at"?: string,"voter_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "friend_goal_votes_game_id_voter_id_fkey"
      columns: ["game_id","voter_id"]
isOneToOne: false
      referencedRelation: "game_players"
      referencedColumns: ["game_id","user_id"]
    },{
      foreignKeyName: "friend_goal_votes_proposal_id_game_id_target_id_fkey"
      columns: ["proposal_id","game_id","target_id"]
isOneToOne: false
      referencedRelation: "friend_goal_proposals"
      referencedColumns: ["id","game_id","target_id"]
    }
                  ]
                },"game_players": {
                  Row: {
                    "created_at": string,"game_id": string,"goals_submitted_at": string | null,"joined_at": string,"reveal_seen_at": string | null,"role": Database["bingo"]['Enums']["player_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"game_id": string,"goals_submitted_at"?: string | null,"joined_at"?: string,"reveal_seen_at"?: string | null,"role"?: Database["bingo"]['Enums']["player_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"game_id"?: string,"goals_submitted_at"?: string | null,"joined_at"?: string,"reveal_seen_at"?: string | null,"role"?: Database["bingo"]['Enums']["player_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "game_players_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "game_players_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"games": {
                  Row: {
                    "challenge_threshold": number | null,"created_at": string,"free_square": boolean,"free_square_random": boolean,"friend_goal": boolean,"friend_goal_hidden": boolean,"friend_voting_closed_at": string | null,"friend_voting_opened_at": string | null,"grid_size": number,"host_id": string,"id": string,"invite_code": string,"name": string,"phase": Database["bingo"]['Enums']["game_phase"],"require_confirmation": boolean,"revealed_at": string | null,"review_deadline": string | null,"season_ends_at": string,"season_year": number,"updated_at": string,"win_condition": Database["bingo"]['Enums']["win_condition"],"win_target": number,"writing_deadline": string | null,"fill_placeholder_goals": undefined | null,"flags_to_replace": number | null,"own_goal_count": number | null,"validate_rules": undefined | null
                  }
                  ComputedFields: "fill_placeholder_goals" | "flags_to_replace" | "own_goal_count" | "validate_rules"
                  Insert: {
                    "challenge_threshold"?: number | null,"created_at"?: string,"free_square"?: boolean,"free_square_random"?: boolean,"friend_goal"?: boolean,"friend_goal_hidden"?: boolean,"friend_voting_closed_at"?: string | null,"friend_voting_opened_at"?: string | null,"grid_size"?: number,"host_id": string,"id"?: string,"invite_code": string,"name": string,"phase"?: Database["bingo"]['Enums']["game_phase"],"require_confirmation"?: boolean,"revealed_at"?: string | null,"review_deadline"?: string | null,"season_ends_at": string,"season_year": number,"updated_at"?: string,"win_condition"?: Database["bingo"]['Enums']["win_condition"],"win_target"?: number,"writing_deadline"?: string | null
                  }
                  Update: {
                    "challenge_threshold"?: number | null,"created_at"?: string,"free_square"?: boolean,"free_square_random"?: boolean,"friend_goal"?: boolean,"friend_goal_hidden"?: boolean,"friend_voting_closed_at"?: string | null,"friend_voting_opened_at"?: string | null,"grid_size"?: number,"host_id"?: string,"id"?: string,"invite_code"?: string,"name"?: string,"phase"?: Database["bingo"]['Enums']["game_phase"],"require_confirmation"?: boolean,"revealed_at"?: string | null,"review_deadline"?: string | null,"season_ends_at"?: string,"season_year"?: number,"updated_at"?: string,"win_condition"?: Database["bingo"]['Enums']["win_condition"],"win_target"?: number,"writing_deadline"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "games_host_id_fkey"
      columns: ["host_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"goal_flags": {
                  Row: {
                    "created_at": string,"flagger_id": string,"goal_id": string,"note": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"flagger_id": string,"goal_id": string,"note"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"flagger_id"?: string,"goal_id"?: string,"note"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "goal_flags_flagger_id_fkey"
      columns: ["flagger_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goal_flags_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "author_id": string,"created_at": string,"details": string | null,"game_id": string,"id": string,"is_placeholder": boolean,"kind": Database["bingo"]['Enums']["goal_kind"],"owner_id": string,"position": number,"replaced_goal_id": string | null,"status": Database["bingo"]['Enums']["goal_status"],"title": string,"updated_at": string,"apply_flags": boolean | null
                  }
                  ComputedFields: "apply_flags"
                  Insert: {
                    "author_id": string,"created_at"?: string,"details"?: string | null,"game_id": string,"id"?: string,"is_placeholder"?: boolean,"kind": Database["bingo"]['Enums']["goal_kind"],"owner_id": string,"position"?: number,"replaced_goal_id"?: string | null,"status"?: Database["bingo"]['Enums']["goal_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string,"created_at"?: string,"details"?: string | null,"game_id"?: string,"id"?: string,"is_placeholder"?: boolean,"kind"?: Database["bingo"]['Enums']["goal_kind"],"owner_id"?: string,"position"?: number,"replaced_goal_id"?: string | null,"status"?: Database["bingo"]['Enums']["goal_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goals_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goals_game_id_owner_id_fkey"
      columns: ["game_id","owner_id"]
isOneToOne: false
      referencedRelation: "game_players"
      referencedColumns: ["game_id","user_id"]
    },{
      foreignKeyName: "goals_replaced_goal_id_fkey"
      columns: ["replaced_goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_prefs": {
                  Row: {
                    "bingo": boolean,"comment_on_mine": boolean,"confirmation_needed": boolean,"created_at": string,"deadline_reminder": boolean,"friend_completed": boolean,"game_id": string | null,"goal_flagged": boolean,"id": string,"near_bingo": boolean,"phase_changed": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bingo"?: boolean,"comment_on_mine"?: boolean,"confirmation_needed"?: boolean,"created_at"?: string,"deadline_reminder"?: boolean,"friend_completed"?: boolean,"game_id"?: string | null,"goal_flagged"?: boolean,"id"?: string,"near_bingo"?: boolean,"phase_changed"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "bingo"?: boolean,"comment_on_mine"?: boolean,"confirmation_needed"?: boolean,"created_at"?: string,"deadline_reminder"?: boolean,"friend_completed"?: boolean,"game_id"?: string | null,"goal_flagged"?: boolean,"id"?: string,"near_bingo"?: boolean,"phase_changed"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_prefs_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_prefs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"plan_limits": {
                  Row: {
                    "created_at": string,"max_games_hosted_per_season": number | null,"max_players_per_game": number | null,"plan": Database["bingo"]['Enums']["entitlement_plan"],"social_features": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"max_games_hosted_per_season"?: number | null,"max_players_per_game"?: number | null,"plan": Database["bingo"]['Enums']["entitlement_plan"],"social_features": boolean,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"max_games_hosted_per_season"?: number | null,"max_players_per_game"?: number | null,"plan"?: Database["bingo"]['Enums']["entitlement_plan"],"social_features"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"display_name": string,"id": string,"name_set_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name": string,"id": string,"name_set_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"name_set_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"p256dh": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"p256dh": string,"user_id": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reactions": {
                  Row: {
                    "completion_id": string,"created_at": string,"emoji": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completion_id": string,"created_at"?: string,"emoji": string,"user_id": string
                  }
                  Update: {
                    "completion_id"?: string,"created_at"?: string,"emoji"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reactions_completion_id_fkey"
      columns: ["completion_id"]
isOneToOne: false
      referencedRelation: "completions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_friend_goal":
{ Args: { "p_game": Omit<Database["bingo"]['Tables']["games"]['Row'], Database["bingo"]['Tables']["games"]['ComputedFields']>,"p_proposal_id": string }; Returns: undefined
                           },
"advance_phase":
{ Args: { "p_force"?: boolean,"p_game_id": string }; Returns: Database["bingo"]['Enums']["game_phase"]
                           },
"apply_flags":
{ Args: { "p_goal": Omit<Database["bingo"]['Tables']["goals"]['Row'], Database["bingo"]['Tables']["goals"]['ComputedFields']> }; Returns: boolean
                           },
"can_see_play":
{ Args: { "p_game_id": string }; Returns: boolean
                           },
"completion_game":
{ Args: { "p_completion_id": string }; Returns: string
                           },
"create_game":
{ Args: { "p_challenge_threshold"?: number,"p_free_square"?: boolean,"p_free_square_random"?: boolean,"p_friend_goal"?: boolean,"p_friend_goal_hidden"?: boolean,"p_name": string,"p_require_confirmation"?: boolean,"p_review_deadline"?: string,"p_season_ends_at"?: string,"p_season_year": number,"p_win_condition"?: Database["bingo"]['Enums']["win_condition"],"p_win_target"?: number,"p_writing_deadline"?: string }; Returns: string
                           },
"ensure_profile":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"fail":
{ Args: { "p_code": string,"p_detail"?: string }; Returns: undefined
                           },
"fill_placeholder_goals":
{ Args: { "p_game": Omit<Database["bingo"]['Tables']["games"]['Row'], Database["bingo"]['Tables']["games"]['ComputedFields']> }; Returns: undefined
                           },
"flag_goal":
{ Args: { "p_goal_id": string,"p_note"?: string }; Returns: undefined
                           },
"flags_to_replace":
{ Args: { "p_game": Omit<Database["bingo"]['Tables']["games"]['Row'], Database["bingo"]['Tables']["games"]['ComputedFields']> }; Returns: number
                           },
"friend_goal_counts":
{ Args: { "p_game_id": string }; Returns: {
              "has_suggestion": boolean,"needs_pick": boolean,"suggested": number,"user_id": string,"votes_cast": number,"votes_needed": number
            }[]
                           },
"friend_goal_progress":
{ Args: { "p_game_id": string }; Returns: {
              "has_suggestion": boolean,"needs_pick": boolean,"suggested": number,"user_id": string,"votes_cast": number,"votes_needed": number
            }[]
                           },
"friend_goal_visible_to_owner":
{ Args: { "p_game_id": string }; Returns: boolean
                           },
"game_phase":
{ Args: { "p_game_id": string }; Returns: Database["bingo"]['Enums']["game_phase"]
                           },
"grant_api":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"grant_launch_pass":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"host_limits":
{ Args: { "p_season_year": number,"p_user_id": string }; Returns: {
              "max_games_hosted_per_season": number,"max_players_per_game": number,"plan": Database["bingo"]['Enums']["entitlement_plan"],"social_features": boolean
            }[]
                           },
"is_member":
{ Args: { "p_game_id": string }; Returns: boolean
                           },
"join_game":
{ Args: { "p_code": string }; Returns: string
                           },
"leave_game":
{ Args: { "p_game_id": string }; Returns: undefined
                           },
"load_friend_goals_step":
{ Args: { "p_game_id": string,"p_user_id": string,"p_voting": boolean }; Returns: {
              "challenge_threshold": number | null,
"created_at": string,
"free_square": boolean,
"free_square_random": boolean,
"friend_goal": boolean,
"friend_goal_hidden": boolean,
"friend_voting_closed_at": string | null,
"friend_voting_opened_at": string | null,
"grid_size": number,
"host_id": string,
"id": string,
"invite_code": string,
"name": string,
"phase": Database["bingo"]['Enums']["game_phase"],
"require_confirmation": boolean,
"revealed_at": string | null,
"review_deadline": string | null,
"season_ends_at": string,
"season_year": number,
"updated_at": string,
"win_condition": Database["bingo"]['Enums']["win_condition"],
"win_target": number,
"writing_deadline": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "games"
        isOneToOne: true
        isSetofReturn: false
      } },
"load_game":
{ Args: { "p_game_id": string,"p_lock"?: boolean }; Returns: {
              "challenge_threshold": number | null,
"created_at": string,
"free_square": boolean,
"free_square_random": boolean,
"friend_goal": boolean,
"friend_goal_hidden": boolean,
"friend_voting_closed_at": string | null,
"friend_voting_opened_at": string | null,
"grid_size": number,
"host_id": string,
"id": string,
"invite_code": string,
"name": string,
"phase": Database["bingo"]['Enums']["game_phase"],
"require_confirmation": boolean,
"revealed_at": string | null,
"review_deadline": string | null,
"season_ends_at": string,
"season_year": number,
"updated_at": string,
"win_condition": Database["bingo"]['Enums']["win_condition"],
"win_target": number,
"writing_deadline": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "games"
        isOneToOne: true
        isSetofReturn: false
      } },
"load_review_goal":
{ Args: { "p_goal_id": string,"p_user_id": string }; Returns: {
              "author_id": string,
"created_at": string,
"details": string | null,
"game_id": string,
"id": string,
"is_placeholder": boolean,
"kind": Database["bingo"]['Enums']["goal_kind"],
"owner_id": string,
"position": number,
"replaced_goal_id": string | null,
"status": Database["bingo"]['Enums']["goal_status"],
"title": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "goals"
        isOneToOne: true
        isSetofReturn: false
      } },
"log_event":
{ Args: { "p_actor_id"?: string,"p_game_id": string,"p_payload"?: Json,"p_type": Database["bingo"]['Enums']["activity_type"] }; Returns: undefined
                           },
"mark_reveal_seen":
{ Args: { "p_game_id": string }; Returns: undefined
                           },
"me":
{ Args: Record<PropertyKey, never>; Returns: {
              "avatar_path": string | null,
"created_at": string,
"display_name": string,
"id": string,
"name_set_at": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"my_limits":
{ Args: { "p_season_year": number }; Returns: {
              "max_games_hosted_per_season": number,"max_players_per_game": number,"plan": Database["bingo"]['Enums']["entitlement_plan"],"social_features": boolean
            }[]
                           },
"my_tied_suggestions":
{ Args: { "p_game_id": string }; Returns: {
              "details": string,"id": string,"title": string
            }[]
                           },
"new_invite_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"open_friend_voting":
{ Args: { "p_force"?: boolean,"p_game_id": string }; Returns: undefined
                           },
"own_goal_count":
{ Args: { "p_game": Omit<Database["bingo"]['Tables']["games"]['Row'], Database["bingo"]['Tables']["games"]['ComputedFields']> }; Returns: number
                           },
"pick_friend_goal":
{ Args: { "p_game_id": string,"p_proposal_id": string }; Returns: undefined
                           },
"preview_game":
{ Args: { "p_code": string }; Returns: {
              "game_id": string,"host_name": string,"is_member": boolean,"joinable": boolean,"name": string,"phase": Database["bingo"]['Enums']["game_phase"],"player_count": number,"players": Json,"season_year": number
            }[]
                           },
"propose_friend_goal":
{ Args: { "p_details"?: string,"p_game_id": string,"p_target_id": string,"p_title": string }; Returns: string
                           },
"random_int":
{ Args: { "p_n": number }; Returns: number
                           },
"regenerate_invite_code":
{ Args: { "p_game_id": string }; Returns: string
                           },
"replace_goal":
{ Args: { "p_details"?: string,"p_goal_id": string,"p_title": string }; Returns: string
                           },
"require_host":
{ Args: { "p_game": Omit<Database["bingo"]['Tables']["games"]['Row'], Database["bingo"]['Tables']["games"]['ComputedFields']>,"p_user_id": string }; Returns: undefined
                           },
"require_member":
{ Args: { "p_game_id": string,"p_user_id": string }; Returns: undefined
                           },
"require_user":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"resolve_friend_goals":
{ Args: { "p_break_ties": boolean,"p_game": Omit<Database["bingo"]['Tables']["games"]['Row'], Database["bingo"]['Tables']["games"]['ComputedFields']> }; Returns: number
                           },
"reveal_boards":
{ Args: { "p_game_id": string }; Returns: undefined
                           },
"review_counts":
{ Args: { "p_game_id": string }; Returns: {
              "friend_goal_missing": boolean,"to_replace": number,"user_id": string
            }[]
                           },
"review_progress":
{ Args: { "p_game_id": string }; Returns: {
              "friend_goal_missing": boolean,"to_replace": number,"user_id": string
            }[]
                           },
"save_goals":
{ Args: { "p_game_id": string,"p_goals": Json }; Returns: {
              "author_id": string,
"created_at": string,
"details": string | null,
"game_id": string,
"id": string,
"is_placeholder": boolean,
"kind": Database["bingo"]['Enums']["goal_kind"],
"owner_id": string,
"position": number,
"replaced_goal_id": string | null,
"status": Database["bingo"]['Enums']["goal_status"],
"title": string,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "goals"
        isOneToOne: false
        isSetofReturn: true
      } },
"shares_game_with":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"submit_goals":
{ Args: { "p_game_id": string }; Returns: undefined
                           },
"top_friend_goals":
{ Args: { "p_game_id": string,"p_target_id": string }; Returns: (string)[]
                           },
"unflag_goal":
{ Args: { "p_goal_id": string }; Returns: undefined
                           },
"update_game":
{ Args: { "p_game_id": string,"p_patch": Json }; Returns: {
              "challenge_threshold": number | null,
"created_at": string,
"free_square": boolean,
"free_square_random": boolean,
"friend_goal": boolean,
"friend_goal_hidden": boolean,
"friend_voting_closed_at": string | null,
"friend_voting_opened_at": string | null,
"grid_size": number,
"host_id": string,
"id": string,
"invite_code": string,
"name": string,
"phase": Database["bingo"]['Enums']["game_phase"],
"require_confirmation": boolean,
"revealed_at": string | null,
"review_deadline": string | null,
"season_ends_at": string,
"season_year": number,
"updated_at": string,
"win_condition": Database["bingo"]['Enums']["win_condition"],
"win_target": number,
"writing_deadline": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "games"
        isOneToOne: true
        isSetofReturn: false
      } },
"update_profile":
{ Args: { "p_display_name": string }; Returns: {
              "avatar_path": string | null,
"created_at": string,
"display_name": string,
"id": string,
"name_set_at": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"validate_rules":
{ Args: { "p_game": Omit<Database["bingo"]['Tables']["games"]['Row'], Database["bingo"]['Tables']["games"]['ComputedFields']> }; Returns: undefined
                           },
"vote_friend_goal":
{ Args: { "p_game_id": string,"p_proposal_id": string }; Returns: undefined
                           },
"withdraw_friend_goal":
{ Args: { "p_game_id": string,"p_target_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "activity_type": "player_joined"|"goals_submitted"|"phase_changed"|"goal_flagged"|"goal_replaced"|"board_revealed"|"goal_completed"|"completion_confirmed"|"completion_rejected"|"bingo"|"near_bingo"|"comment_added"|"friend_goal_picked"|"goal_unflagged","completion_status": "pending"|"confirmed"|"rejected","entitlement_plan": "free"|"host_pass","entitlement_source": "grant"|"stripe","game_phase": "lobby"|"writing"|"friend_goals"|"review"|"active"|"finished","goal_kind": "own"|"friend","goal_status": "draft"|"submitted"|"needs_replacement"|"replaced"|"final","player_role": "host"|"player","win_condition": "line"|"any_n"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "bingo">]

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
  "bingo": {
          Enums: {
            "activity_type": ["player_joined", "goals_submitted", "phase_changed", "goal_flagged", "goal_replaced", "board_revealed", "goal_completed", "completion_confirmed", "completion_rejected", "bingo", "near_bingo", "comment_added", "friend_goal_picked", "goal_unflagged"],"completion_status": ["pending", "confirmed", "rejected"],"entitlement_plan": ["free", "host_pass"],"entitlement_source": ["grant", "stripe"],"game_phase": ["lobby", "writing", "friend_goals", "review", "active", "finished"],"goal_kind": ["own", "friend"],"goal_status": ["draft", "submitted", "needs_replacement", "replaced", "final"],"player_role": ["host", "player"],"win_condition": ["line", "any_n"]
          }
        }
} as const
