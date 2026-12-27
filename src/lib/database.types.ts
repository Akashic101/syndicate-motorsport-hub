export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
	public: {
		Tables: {
			accounts: {
				Row: {
					created_at: string;
					discord_avatar_url: string | null;
					discord_id: string;
					discord_name: string | null;
					steam_guid: string | null;
					steam_link_source: string | null;
					steam_linked_at: string | null;
					updated_at: string;
					user_id: string;
				};
				ComputedFields: never;
				Insert: {
					created_at?: string;
					discord_avatar_url?: string | null;
					discord_id: string;
					discord_name?: string | null;
					steam_guid?: string | null;
					steam_link_source?: string | null;
					steam_linked_at?: string | null;
					updated_at?: string;
					user_id: string;
				};
				Update: {
					created_at?: string;
					discord_avatar_url?: string | null;
					discord_id?: string;
					discord_name?: string | null;
					steam_guid?: string | null;
					steam_link_source?: string | null;
					steam_linked_at?: string | null;
					updated_at?: string;
					user_id?: string;
				};
				Relationships: [];
			};
			achievement_removals: {
				Row: {
					key: string;
					removed_at: string;
					removed_by: string | null;
				};
				ComputedFields: never;
				Insert: {
					key: string;
					removed_at?: string;
					removed_by?: string | null;
				};
				Update: {
					key?: string;
					removed_at?: string;
					removed_by?: string | null;
				};
				Relationships: [];
			};
			achievements: {
				Row: {
					category: string;
					created_at: string;
					description: string;
					edited_at: string | null;
					edited_by: string | null;
					hidden: boolean;
					icon_url: string | null;
					key: string;
					legacy_id: number | null;
					level: number;
					name: string;
					rule: string | null;
					sort_order: number;
					threshold: number | null;
				};
				ComputedFields: never;
				Insert: {
					category: string;
					created_at?: string;
					description: string;
					edited_at?: string | null;
					edited_by?: string | null;
					hidden?: boolean;
					icon_url?: string | null;
					key: string;
					legacy_id?: number | null;
					level?: number;
					name: string;
					rule?: string | null;
					sort_order?: number;
					threshold?: number | null;
				};
				Update: {
					category?: string;
					created_at?: string;
					description?: string;
					edited_at?: string | null;
					edited_by?: string | null;
					hidden?: boolean;
					icon_url?: string | null;
					key?: string;
					legacy_id?: number | null;
					level?: number;
					name?: string;
					rule?: string | null;
					sort_order?: number;
					threshold?: number | null;
				};
				Relationships: [];
			};
			calendar_events: {
				Row: {
					car_models: string[] | null;
					championship_id: number | null;
					description: string | null;
					ends_at: string | null;
					first_synced_at: string;
					id: number;
					image_url: string | null;
					interested_count: number | null;
					last_synced_at: string;
					location: string | null;
					name: string;
					raw: Json | null;
					series_id: number | null;
					source: string;
					source_id: string;
					starts_at: string;
					status: string;
					title: string;
					track_config: string | null;
					track_name: string | null;
					url: string | null;
				};
				ComputedFields: never;
				Insert: {
					car_models?: string[] | null;
					championship_id?: number | null;
					description?: string | null;
					ends_at?: string | null;
					first_synced_at?: string;
					id?: number;
					image_url?: string | null;
					interested_count?: number | null;
					last_synced_at?: string;
					location?: string | null;
					name: string;
					raw?: Json | null;
					series_id?: number | null;
					source?: string;
					source_id: string;
					starts_at: string;
					status?: string;
					title: string;
					track_config?: string | null;
					track_name?: string | null;
					url?: string | null;
				};
				Update: {
					car_models?: string[] | null;
					championship_id?: number | null;
					description?: string | null;
					ends_at?: string | null;
					first_synced_at?: string;
					id?: number;
					image_url?: string | null;
					interested_count?: number | null;
					last_synced_at?: string;
					location?: string | null;
					name?: string;
					raw?: Json | null;
					series_id?: number | null;
					source?: string;
					source_id?: string;
					starts_at?: string;
					status?: string;
					title?: string;
					track_config?: string | null;
					track_name?: string | null;
					url?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: 'calendar_events_championship_id_fkey';
						columns: ['championship_id'];
						isOneToOne: false;
						referencedRelation: 'championships';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'calendar_events_series_id_fkey';
						columns: ['series_id'];
						isOneToOne: false;
						referencedRelation: 'race_series';
						referencedColumns: ['id'];
					}
				];
			};
			championship_classes: {
				Row: {
					cars: string[];
					championship_id: number;
					class_id: string;
					color: string | null;
					name: string;
					points: number[];
					points_fastest_lap: number;
					points_pole: number;
					required_race_time_pct: number;
					second_race_multiplier: number;
					sort_order: number;
				};
				ComputedFields: never;
				Insert: {
					cars?: string[];
					championship_id: number;
					class_id: string;
					color?: string | null;
					name?: string;
					points?: number[];
					points_fastest_lap?: number;
					points_pole?: number;
					required_race_time_pct?: number;
					second_race_multiplier?: number;
					sort_order?: number;
				};
				Update: {
					cars?: string[];
					championship_id?: number;
					class_id?: string;
					color?: string | null;
					name?: string;
					points?: number[];
					points_fastest_lap?: number;
					points_pole?: number;
					required_race_time_pct?: number;
					second_race_multiplier?: number;
					sort_order?: number;
				};
				Relationships: [
					{
						foreignKeyName: 'championship_classes_championship_id_fkey';
						columns: ['championship_id'];
						isOneToOne: false;
						referencedRelation: 'championships';
						referencedColumns: ['id'];
					}
				];
			};
			championship_entries: {
				Row: {
					car_model: string | null;
					championship_id: number;
					class_id: string | null;
					created_at: string;
					driver_guid: string;
					driver_name: string;
					race_number: number | null;
					skin: string | null;
					team_name: string | null;
				};
				ComputedFields: never;
				Insert: {
					car_model?: string | null;
					championship_id: number;
					class_id?: string | null;
					created_at?: string;
					driver_guid: string;
					driver_name: string;
					race_number?: number | null;
					skin?: string | null;
					team_name?: string | null;
				};
				Update: {
					car_model?: string | null;
					championship_id?: number;
					class_id?: string | null;
					created_at?: string;
					driver_guid?: string;
					driver_name?: string;
					race_number?: number | null;
					skin?: string | null;
					team_name?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: 'championship_entries_championship_id_fkey';
						columns: ['championship_id'];
						isOneToOne: false;
						referencedRelation: 'championships';
						referencedColumns: ['id'];
					}
				];
			};
			championship_manager_ids: {
				Row: {
					championship_id: number;
					fingerprint: string | null;
					manager_id: string;
					manager_updated_at: string | null;
					name: string | null;
					progress: number | null;
					server_id: number | null;
					synced_at: string | null;
				};
				ComputedFields: never;
				Insert: {
					championship_id: number;
					fingerprint?: string | null;
					manager_id: string;
					manager_updated_at?: string | null;
					name?: string | null;
					progress?: number | null;
					server_id?: number | null;
					synced_at?: string | null;
				};
				Update: {
					championship_id?: number;
					fingerprint?: string | null;
					manager_id?: string;
					manager_updated_at?: string | null;
					name?: string | null;
					progress?: number | null;
					server_id?: number | null;
					synced_at?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: 'championship_manager_ids_championship_id_fkey';
						columns: ['championship_id'];
						isOneToOne: false;
						referencedRelation: 'championships';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'championship_manager_ids_server_id_fkey';
						columns: ['server_id'];
						isOneToOne: false;
						referencedRelation: 'servers';
						referencedColumns: ['id'];
					}
				];
			};
			championship_manager_ignored: {
				Row: {
					manager_id: string;
					reason: string | null;
				};
				ComputedFields: never;
				Insert: {
					manager_id: string;
					reason?: string | null;
				};
				Update: {
					manager_id?: string;
					reason?: string | null;
				};
				Relationships: [];
			};
			championship_results: {
				Row: {
					best_lap_ms: number | null;
					car_model: string | null;
					championship_id: number;
					class_id: string;
					classified: boolean;
					disqualified: boolean;
					driver_guid: string;
					driver_name: string;
					fastest_lap: boolean;
					grid_position: number | null;
					laps: number;
					points: number;
					pole: boolean;
					position: number;
					round_number: number;
					session_file: string | null;
					session_id: number | null;
					session_key: string;
					team_name: string | null;
					total_time_ms: number;
				};
				ComputedFields: never;
				Insert: {
					best_lap_ms?: number | null;
					car_model?: string | null;
					championship_id: number;
					class_id: string;
					classified?: boolean;
					disqualified?: boolean;
					driver_guid: string;
					driver_name: string;
					fastest_lap?: boolean;
					grid_position?: number | null;
					laps?: number;
					points?: number;
					pole?: boolean;
					position: number;
					round_number: number;
					session_file?: string | null;
					session_id?: number | null;
					session_key: string;
					team_name?: string | null;
					total_time_ms?: number;
				};
				Update: {
					best_lap_ms?: number | null;
					car_model?: string | null;
					championship_id?: number;
					class_id?: string;
					classified?: boolean;
					disqualified?: boolean;
					driver_guid?: string;
					driver_name?: string;
					fastest_lap?: boolean;
					grid_position?: number | null;
					laps?: number;
					points?: number;
					pole?: boolean;
					position?: number;
					round_number?: number;
					session_file?: string | null;
					session_id?: number | null;
					session_key?: string;
					team_name?: string | null;
					total_time_ms?: number;
				};
				Relationships: [
					{
						foreignKeyName: 'championship_results_championship_id_fkey';
						columns: ['championship_id'];
						isOneToOne: false;
						referencedRelation: 'championships';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'championship_results_session_id_fkey';
						columns: ['session_id'];
						isOneToOne: false;
						referencedRelation: 'sessions';
						referencedColumns: ['id'];
					}
				];
			};
			championship_rounds: {
				Row: {
					championship_id: number;
					completed_at: string | null;
					drop_allowed: boolean;
					manager_event_id: string;
					name: string;
					points_multiplier: number;
					round_number: number;
					scheduled_at: string | null;
					sessions: NonNullable<Json>;
					track_config: string;
					track_name: string;
				};
				ComputedFields: never;
				Insert: {
					championship_id: number;
					completed_at?: string | null;
					drop_allowed?: boolean;
					manager_event_id: string;
					name?: string;
					points_multiplier?: number;
					round_number: number;
					scheduled_at?: string | null;
					sessions?: NonNullable<Json>;
					track_config?: string;
					track_name?: string;
				};
				Update: {
					championship_id?: number;
					completed_at?: string | null;
					drop_allowed?: boolean;
					manager_event_id?: string;
					name?: string;
					points_multiplier?: number;
					round_number?: number;
					scheduled_at?: string | null;
					sessions?: NonNullable<Json>;
					track_config?: string;
					track_name?: string;
				};
				Relationships: [
					{
						foreignKeyName: 'championship_rounds_championship_id_fkey';
						columns: ['championship_id'];
						isOneToOne: false;
						referencedRelation: 'championships';
						referencedColumns: ['id'];
					}
				];
			};
			championship_standings: {
				Row: {
					best_finish: number | null;
					championship_id: number;
					class_id: string;
					driver_guid: string;
					driver_name: string;
					dropped_rounds: number[];
					penalty: number;
					podiums: number;
					points: number;
					round_points: NonNullable<Json>;
					standing: number;
					starts: number;
					team_name: string | null;
					wins: number;
				};
				ComputedFields: never;
				Insert: {
					best_finish?: number | null;
					championship_id: number;
					class_id: string;
					driver_guid: string;
					driver_name: string;
					dropped_rounds?: number[];
					penalty?: number;
					podiums?: number;
					points?: number;
					round_points?: NonNullable<Json>;
					standing: number;
					starts?: number;
					team_name?: string | null;
					wins?: number;
				};
				Update: {
					best_finish?: number | null;
					championship_id?: number;
					class_id?: string;
					driver_guid?: string;
					driver_name?: string;
					dropped_rounds?: number[];
					penalty?: number;
					podiums?: number;
					points?: number;
					round_points?: NonNullable<Json>;
					standing?: number;
					starts?: number;
					team_name?: string | null;
					wins?: number;
				};
				Relationships: [
					{
						foreignKeyName: 'championship_standings_championship_id_fkey';
						columns: ['championship_id'];
						isOneToOne: false;
						referencedRelation: 'championships';
						referencedColumns: ['id'];
					}
				];
			};
			championship_team_standings: {
				Row: {
					championship_id: number;
					class_id: string;
					drivers: number;
					penalty: number;
					podiums: number;
					points: number;
					standing: number;
					team_name: string;
					wins: number;
				};
				ComputedFields: never;
				Insert: {
					championship_id: number;
					class_id: string;
					drivers?: number;
					penalty?: number;
					podiums?: number;
					points?: number;
					standing: number;
					team_name: string;
					wins?: number;
				};
				Update: {
					championship_id?: number;
					class_id?: string;
					drivers?: number;
					penalty?: number;
					podiums?: number;
					points?: number;
					standing?: number;
					team_name?: string;
					wins?: number;
				};
				Relationships: [
					{
						foreignKeyName: 'championship_team_standings_championship_id_fkey';
						columns: ['championship_id'];
						isOneToOne: false;
						referencedRelation: 'championships';
						referencedColumns: ['id'];
					}
				];
			};
			championship_trophies: {
				Row: {
					championship_id: number;
					id: number;
					model_url: string;
					position: number;
					updated_at: string;
				};
				ComputedFields: never;
				Insert: {
					championship_id: number;
					id?: never;
					model_url: string;
					position: number;
					updated_at?: string;
				};
				Update: {
					championship_id?: number;
					id?: never;
					model_url?: string;
					position?: number;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: 'championship_trophies_championship_id_fkey';
						columns: ['championship_id'];
						isOneToOne: false;
						referencedRelation: 'championships';
						referencedColumns: ['id'];
					}
				];
			};
			championships: {
				Row: {
					created_at: string;
					description: string | null;
					end_date: string | null;
					id: number;
					ignore_worst_rounds: number;
					info_url: string | null;
					name: string;
					poster_url: string | null;
					round_count: number | null;
					season: number;
					server_id: number | null;
					sign_up_url: string | null;
					slug: string;
					start_date: string | null;
					status: string;
					updated_at: string;
				};
				ComputedFields: never;
				Insert: {
					created_at?: string;
					description?: string | null;
					end_date?: string | null;
					id?: number;
					ignore_worst_rounds?: number;
					info_url?: string | null;
					name: string;
					poster_url?: string | null;
					round_count?: number | null;
					season?: number;
					server_id?: number | null;
					sign_up_url?: string | null;
					slug: string;
					start_date?: string | null;
					status?: string;
					updated_at?: string;
				};
				Update: {
					created_at?: string;
					description?: string | null;
					end_date?: string | null;
					id?: number;
					ignore_worst_rounds?: number;
					info_url?: string | null;
					name?: string;
					poster_url?: string | null;
					round_count?: number | null;
					season?: number;
					server_id?: number | null;
					sign_up_url?: string | null;
					slug?: string;
					start_date?: string | null;
					status?: string;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: 'championships_server_id_fkey';
						columns: ['server_id'];
						isOneToOne: false;
						referencedRelation: 'servers';
						referencedColumns: ['id'];
					}
				];
			};
			circuits: {
				Row: {
					country: string | null;
					image_credit: string | null;
					image_license: string | null;
					image_page_url: string | null;
					image_url: string | null;
					label: string | null;
					latitude: number | null;
					location: string | null;
					longitude: number | null;
					match_source: string;
					opened: number | null;
					racingcircuits_url: string | null;
					summary: string | null;
					synced_at: string | null;
					track_name: string;
					updated_at: string;
					updated_by: string | null;
					website: string | null;
					wikidata_id: string | null;
					wikipedia_url: string | null;
				};
				ComputedFields: never;
				Insert: {
					country?: string | null;
					image_credit?: string | null;
					image_license?: string | null;
					image_page_url?: string | null;
					image_url?: string | null;
					label?: string | null;
					latitude?: number | null;
					location?: string | null;
					longitude?: number | null;
					match_source?: string;
					opened?: number | null;
					racingcircuits_url?: string | null;
					summary?: string | null;
					synced_at?: string | null;
					track_name: string;
					updated_at?: string;
					updated_by?: string | null;
					website?: string | null;
					wikidata_id?: string | null;
					wikipedia_url?: string | null;
				};
				Update: {
					country?: string | null;
					image_credit?: string | null;
					image_license?: string | null;
					image_page_url?: string | null;
					image_url?: string | null;
					label?: string | null;
					latitude?: number | null;
					location?: string | null;
					longitude?: number | null;
					match_source?: string;
					opened?: number | null;
					racingcircuits_url?: string | null;
					summary?: string | null;
					synced_at?: string | null;
					track_name?: string;
					updated_at?: string;
					updated_by?: string | null;
					website?: string | null;
					wikidata_id?: string | null;
					wikipedia_url?: string | null;
				};
				Relationships: [];
			};
			content_cars: {
				Row: {
					acceleration_s: number | null;
					author: string | null;
					bhp: number | null;
					brand: string | null;
					class: string | null;
					country: string | null;
					description: string | null;
					download_url: string | null;
					drivetrain: string | null;
					image_url: string | null;
					is_mod: boolean;
					model: string;
					name: string;
					pw_ratio: number | null;
					series: string[];
					server_ids: number[];
					skin_images: NonNullable<Json>;
					skins: string[];
					specs: Json | null;
					tags: string[];
					top_speed_kmh: number | null;
					torque_nm: number | null;
					transmission: string | null;
					updated_at: string;
					weight_kg: number | null;
					year: number | null;
				};
				ComputedFields: never;
				Insert: {
					acceleration_s?: number | null;
					author?: string | null;
					bhp?: number | null;
					brand?: string | null;
					class?: string | null;
					country?: string | null;
					description?: string | null;
					download_url?: string | null;
					drivetrain?: string | null;
					image_url?: string | null;
					is_mod?: boolean;
					model: string;
					name: string;
					pw_ratio?: number | null;
					series?: string[];
					server_ids?: number[];
					skin_images?: NonNullable<Json>;
					skins?: string[];
					specs?: Json | null;
					tags?: string[];
					top_speed_kmh?: number | null;
					torque_nm?: number | null;
					transmission?: string | null;
					updated_at?: string;
					weight_kg?: number | null;
					year?: number | null;
				};
				Update: {
					acceleration_s?: number | null;
					author?: string | null;
					bhp?: number | null;
					brand?: string | null;
					class?: string | null;
					country?: string | null;
					description?: string | null;
					download_url?: string | null;
					drivetrain?: string | null;
					image_url?: string | null;
					is_mod?: boolean;
					model?: string;
					name?: string;
					pw_ratio?: number | null;
					series?: string[];
					server_ids?: number[];
					skin_images?: NonNullable<Json>;
					skins?: string[];
					specs?: Json | null;
					tags?: string[];
					top_speed_kmh?: number | null;
					torque_nm?: number | null;
					transmission?: string | null;
					updated_at?: string;
					weight_kg?: number | null;
					year?: number | null;
				};
				Relationships: [];
			};
			content_images: {
				Row: {
					path: string;
					source_etag: string | null;
					source_url: string;
					updated_at: string;
				};
				ComputedFields: never;
				Insert: {
					path: string;
					source_etag?: string | null;
					source_url: string;
					updated_at?: string;
				};
				Update: {
					path?: string;
					source_etag?: string | null;
					source_url?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			content_tracks: {
				Row: {
					author: string | null;
					city: string | null;
					country: string | null;
					description: string | null;
					download_url: string | null;
					is_mod: boolean;
					length_m: number | null;
					map_url: string | null;
					name: string;
					pitboxes: number | null;
					preview_url: string | null;
					run: string | null;
					server_ids: number[];
					tags: string[];
					track_config: string;
					track_name: string;
					track_title: string;
					updated_at: string;
					width: string | null;
					year: number | null;
				};
				ComputedFields: never;
				Insert: {
					author?: string | null;
					city?: string | null;
					country?: string | null;
					description?: string | null;
					download_url?: string | null;
					is_mod?: boolean;
					length_m?: number | null;
					map_url?: string | null;
					name: string;
					pitboxes?: number | null;
					preview_url?: string | null;
					run?: string | null;
					server_ids?: number[];
					tags?: string[];
					track_config?: string;
					track_name: string;
					track_title: string;
					updated_at?: string;
					width?: string | null;
					year?: number | null;
				};
				Update: {
					author?: string | null;
					city?: string | null;
					country?: string | null;
					description?: string | null;
					download_url?: string | null;
					is_mod?: boolean;
					length_m?: number | null;
					map_url?: string | null;
					name?: string;
					pitboxes?: number | null;
					preview_url?: string | null;
					run?: string | null;
					server_ids?: number[];
					tags?: string[];
					track_config?: string;
					track_name?: string;
					track_title?: string;
					updated_at?: string;
					width?: string | null;
					year?: number | null;
				};
				Relationships: [];
			};
			driver_achievement_revocations: {
				Row: {
					achievement_key: string;
					driver_guid: string;
					revoked_at: string;
					revoked_by: string | null;
				};
				ComputedFields: never;
				Insert: {
					achievement_key: string;
					driver_guid: string;
					revoked_at?: string;
					revoked_by?: string | null;
				};
				Update: {
					achievement_key?: string;
					driver_guid?: string;
					revoked_at?: string;
					revoked_by?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: 'driver_achievement_revocations_achievement_key_fkey';
						columns: ['achievement_key'];
						isOneToOne: false;
						referencedRelation: 'achievement_stats';
						referencedColumns: ['key'];
					},
					{
						foreignKeyName: 'driver_achievement_revocations_achievement_key_fkey';
						columns: ['achievement_key'];
						isOneToOne: false;
						referencedRelation: 'achievements';
						referencedColumns: ['key'];
					}
				];
			};
			driver_achievements: {
				Row: {
					achievement_key: string;
					awarded_by: string | null;
					driver_guid: string;
					source: string;
					unlocked_at: string;
				};
				ComputedFields: never;
				Insert: {
					achievement_key: string;
					awarded_by?: string | null;
					driver_guid: string;
					source?: string;
					unlocked_at?: string;
				};
				Update: {
					achievement_key?: string;
					awarded_by?: string | null;
					driver_guid?: string;
					source?: string;
					unlocked_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: 'driver_achievements_achievement_key_fkey';
						columns: ['achievement_key'];
						isOneToOne: false;
						referencedRelation: 'achievement_stats';
						referencedColumns: ['key'];
					},
					{
						foreignKeyName: 'driver_achievements_achievement_key_fkey';
						columns: ['achievement_key'];
						isOneToOne: false;
						referencedRelation: 'achievements';
						referencedColumns: ['key'];
					}
				];
			};
			driver_levels: {
				Row: {
					achievement_xp: number;
					championship_xp: number;
					community_xp: number;
					driver_guid: string;
					game_xp: number;
					level: number;
					practice_xp: number;
					race_xp: number;
					updated_at: string;
					xp: number;
				};
				ComputedFields: never;
				Insert: {
					achievement_xp?: number;
					championship_xp?: number;
					community_xp?: number;
					driver_guid: string;
					game_xp?: number;
					level: number;
					practice_xp?: number;
					race_xp?: number;
					updated_at?: string;
					xp: number;
				};
				Update: {
					achievement_xp?: number;
					championship_xp?: number;
					community_xp?: number;
					driver_guid?: string;
					game_xp?: number;
					level?: number;
					practice_xp?: number;
					race_xp?: number;
					updated_at?: string;
					xp?: number;
				};
				Relationships: [];
			};
			driver_ratings: {
				Row: {
					avg_contacts_per_minute: number | null;
					driver_guid: string;
					elo: number;
					license: string;
					next_license: string | null;
					percentile_rank: number | null;
					range_max: number | null;
					range_min: number | null;
					rank: number | null;
					safety_rating: string | null;
					start_elo: number | null;
					synced_at: string;
					total_collisions_weighted: number | null;
					total_driving_time_minutes: number | null;
				};
				ComputedFields: never;
				Insert: {
					avg_contacts_per_minute?: number | null;
					driver_guid: string;
					elo: number;
					license: string;
					next_license?: string | null;
					percentile_rank?: number | null;
					range_max?: number | null;
					range_min?: number | null;
					rank?: number | null;
					safety_rating?: string | null;
					start_elo?: number | null;
					synced_at?: string;
					total_collisions_weighted?: number | null;
					total_driving_time_minutes?: number | null;
				};
				Update: {
					avg_contacts_per_minute?: number | null;
					driver_guid?: string;
					elo?: number;
					license?: string;
					next_license?: string | null;
					percentile_rank?: number | null;
					range_max?: number | null;
					range_min?: number | null;
					rank?: number | null;
					safety_rating?: string | null;
					start_elo?: number | null;
					synced_at?: string;
					total_collisions_weighted?: number | null;
					total_driving_time_minutes?: number | null;
				};
				Relationships: [];
			};
			driver_settings: {
				Row: {
					bio: string | null;
					bluesky: string | null;
					display_name: string | null;
					hardware: Json | null;
					list_as_supporter: boolean;
					nation: string | null;
					pinned_achievements: string[];
					pinned_trophies: number[];
					profile_public: boolean;
					show_steam: boolean;
					steam_guid: string;
					twitch: string | null;
					updated_at: string;
					wrapped_shared: boolean;
					youtube: string | null;
				};
				ComputedFields: never;
				Insert: {
					bio?: string | null;
					bluesky?: string | null;
					display_name?: string | null;
					hardware?: Json | null;
					list_as_supporter?: boolean;
					nation?: string | null;
					pinned_achievements?: string[];
					pinned_trophies?: number[];
					profile_public?: boolean;
					show_steam?: boolean;
					steam_guid: string;
					twitch?: string | null;
					updated_at?: string;
					wrapped_shared?: boolean;
					youtube?: string | null;
				};
				Update: {
					bio?: string | null;
					bluesky?: string | null;
					display_name?: string | null;
					hardware?: Json | null;
					list_as_supporter?: boolean;
					nation?: string | null;
					pinned_achievements?: string[];
					pinned_trophies?: number[];
					profile_public?: boolean;
					show_steam?: boolean;
					steam_guid?: string;
					twitch?: string | null;
					updated_at?: string;
					wrapped_shared?: boolean;
					youtube?: string | null;
				};
				Relationships: [];
			};
			driver_xp_events: {
				Row: {
					achievement_key: string | null;
					championship_id: number | null;
					detail: NonNullable<Json>;
					driver_guid: string;
					earned_at: string;
					ref: string;
					session_id: number | null;
					source: string;
					xp: number;
				};
				ComputedFields: never;
				Insert: {
					achievement_key?: string | null;
					championship_id?: number | null;
					detail?: NonNullable<Json>;
					driver_guid: string;
					earned_at: string;
					ref: string;
					session_id?: number | null;
					source: string;
					xp: number;
				};
				Update: {
					achievement_key?: string | null;
					championship_id?: number | null;
					detail?: NonNullable<Json>;
					driver_guid?: string;
					earned_at?: string;
					ref?: string;
					session_id?: number | null;
					source?: string;
					xp?: number;
				};
				Relationships: [
					{
						foreignKeyName: 'driver_xp_events_championship_id_fkey';
						columns: ['championship_id'];
						isOneToOne: false;
						referencedRelation: 'championships';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'driver_xp_events_session_id_fkey';
						columns: ['session_id'];
						isOneToOne: false;
						referencedRelation: 'sessions';
						referencedColumns: ['id'];
					}
				];
			};
			drivers: {
				Row: {
					first_seen: string;
					guid: string;
					last_seen: string;
					name: string;
					nation: string | null;
					team: string | null;
				};
				ComputedFields: never;
				Insert: {
					first_seen: string;
					guid: string;
					last_seen: string;
					name: string;
					nation?: string | null;
					team?: string | null;
				};
				Update: {
					first_seen?: string;
					guid?: string;
					last_seen?: string;
					name?: string;
					nation?: string | null;
					team?: string | null;
				};
				Relationships: [];
			};
			elo_changes: {
				Row: {
					date: string;
					driver_guid: string;
					elo_change: number;
					id: number;
					platform: string;
					track: string;
				};
				ComputedFields: never;
				Insert: {
					date: string;
					driver_guid: string;
					elo_change: number;
					id: number;
					platform?: string;
					track: string;
				};
				Update: {
					date?: string;
					driver_guid?: string;
					elo_change?: number;
					id?: number;
					platform?: string;
					track?: string;
				};
				Relationships: [];
			};
			events: {
				Row: {
					after_session_end: boolean | null;
					car_id: number | null;
					driver_guid: string | null;
					driver_name: string | null;
					id: number;
					idx: number;
					impact_speed: number | null;
					occurred_at: string | null;
					other_car_id: number | null;
					other_driver_guid: string | null;
					other_driver_name: string | null;
					rel_x: number | null;
					rel_y: number | null;
					rel_z: number | null;
					replay_url: string | null;
					session_id: number;
					timestamp_raw: number | null;
					type: string;
					world_x: number | null;
					world_y: number | null;
					world_z: number | null;
				};
				ComputedFields: never;
				Insert: {
					after_session_end?: boolean | null;
					car_id?: number | null;
					driver_guid?: string | null;
					driver_name?: string | null;
					id?: never;
					idx: number;
					impact_speed?: number | null;
					occurred_at?: string | null;
					other_car_id?: number | null;
					other_driver_guid?: string | null;
					other_driver_name?: string | null;
					rel_x?: number | null;
					rel_y?: number | null;
					rel_z?: number | null;
					replay_url?: string | null;
					session_id: number;
					timestamp_raw?: number | null;
					type: string;
					world_x?: number | null;
					world_y?: number | null;
					world_z?: number | null;
				};
				Update: {
					after_session_end?: boolean | null;
					car_id?: number | null;
					driver_guid?: string | null;
					driver_name?: string | null;
					id?: never;
					idx?: number;
					impact_speed?: number | null;
					occurred_at?: string | null;
					other_car_id?: number | null;
					other_driver_guid?: string | null;
					other_driver_name?: string | null;
					rel_x?: number | null;
					rel_y?: number | null;
					rel_z?: number | null;
					replay_url?: string | null;
					session_id?: number;
					timestamp_raw?: number | null;
					type?: string;
					world_x?: number | null;
					world_y?: number | null;
					world_z?: number | null;
				};
				Relationships: [
					{
						foreignKeyName: 'events_session_id_fkey';
						columns: ['session_id'];
						isOneToOne: false;
						referencedRelation: 'sessions';
						referencedColumns: ['id'];
					}
				];
			};
			laps: {
				Row: {
					ambient_temp: number | null;
					ballast_kg: number | null;
					car_id: number | null;
					car_model: string | null;
					class_id: string | null;
					completed_at: string | null;
					contributed_to_fastest_lap: boolean | null;
					cuts: number;
					driver_guid: string | null;
					driver_name: string | null;
					grip: number | null;
					id: number;
					idx: number;
					lap_number: number;
					lap_time_ms: number;
					rain_intensity: number | null;
					rain_water: number | null;
					rain_wetness: number | null;
					restrictor: number | null;
					road_temp: number | null;
					sectors_ms: number[] | null;
					session_id: number;
					speed_trap_hits: Json | null;
					timestamp_raw: number | null;
					tyre: string | null;
					wind_direction: number | null;
					wind_speed: number | null;
				};
				ComputedFields: never;
				Insert: {
					ambient_temp?: number | null;
					ballast_kg?: number | null;
					car_id?: number | null;
					car_model?: string | null;
					class_id?: string | null;
					completed_at?: string | null;
					contributed_to_fastest_lap?: boolean | null;
					cuts?: number;
					driver_guid?: string | null;
					driver_name?: string | null;
					grip?: number | null;
					id?: never;
					idx: number;
					lap_number: number;
					lap_time_ms: number;
					rain_intensity?: number | null;
					rain_water?: number | null;
					rain_wetness?: number | null;
					restrictor?: number | null;
					road_temp?: number | null;
					sectors_ms?: number[] | null;
					session_id: number;
					speed_trap_hits?: Json | null;
					timestamp_raw?: number | null;
					tyre?: string | null;
					wind_direction?: number | null;
					wind_speed?: number | null;
				};
				Update: {
					ambient_temp?: number | null;
					ballast_kg?: number | null;
					car_id?: number | null;
					car_model?: string | null;
					class_id?: string | null;
					completed_at?: string | null;
					contributed_to_fastest_lap?: boolean | null;
					cuts?: number;
					driver_guid?: string | null;
					driver_name?: string | null;
					grip?: number | null;
					id?: never;
					idx?: number;
					lap_number?: number;
					lap_time_ms?: number;
					rain_intensity?: number | null;
					rain_water?: number | null;
					rain_wetness?: number | null;
					restrictor?: number | null;
					road_temp?: number | null;
					sectors_ms?: number[] | null;
					session_id?: number;
					speed_trap_hits?: Json | null;
					timestamp_raw?: number | null;
					tyre?: string | null;
					wind_direction?: number | null;
					wind_speed?: number | null;
				};
				Relationships: [
					{
						foreignKeyName: 'laps_session_id_fkey';
						columns: ['session_id'];
						isOneToOne: false;
						referencedRelation: 'sessions';
						referencedColumns: ['id'];
					}
				];
			};
			legacy_steam_links: {
				Row: {
					consumed_at: string | null;
					discord_id: string;
					imported_at: string;
					steam_guid: string;
				};
				ComputedFields: never;
				Insert: {
					consumed_at?: string | null;
					discord_id: string;
					imported_at?: string;
					steam_guid: string;
				};
				Update: {
					consumed_at?: string | null;
					discord_id?: string;
					imported_at?: string;
					steam_guid?: string;
				};
				Relationships: [];
			};
			penalties: {
				Row: {
					bop_amount: number | null;
					bop_cleared_in_num_laps: number | null;
					car_id: number | null;
					drive_through_num_laps: number | null;
					driver_guid: string | null;
					driver_name: string | null;
					given_at: string | null;
					given_on_lap: number | null;
					id: number;
					idx: number;
					infraction_type: number | null;
					penalty_type: number | null;
					raw: NonNullable<Json>;
					session_id: number;
					time_penalty_ms: number | null;
				};
				ComputedFields: never;
				Insert: {
					bop_amount?: number | null;
					bop_cleared_in_num_laps?: number | null;
					car_id?: number | null;
					drive_through_num_laps?: number | null;
					driver_guid?: string | null;
					driver_name?: string | null;
					given_at?: string | null;
					given_on_lap?: number | null;
					id?: never;
					idx: number;
					infraction_type?: number | null;
					penalty_type?: number | null;
					raw: NonNullable<Json>;
					session_id: number;
					time_penalty_ms?: number | null;
				};
				Update: {
					bop_amount?: number | null;
					bop_cleared_in_num_laps?: number | null;
					car_id?: number | null;
					drive_through_num_laps?: number | null;
					driver_guid?: string | null;
					driver_name?: string | null;
					given_at?: string | null;
					given_on_lap?: number | null;
					id?: never;
					idx?: number;
					infraction_type?: number | null;
					penalty_type?: number | null;
					raw?: NonNullable<Json>;
					session_id?: number;
					time_penalty_ms?: number | null;
				};
				Relationships: [
					{
						foreignKeyName: 'penalties_session_id_fkey';
						columns: ['session_id'];
						isOneToOne: false;
						referencedRelation: 'sessions';
						referencedColumns: ['id'];
					}
				];
			};
			race_ratings: {
				Row: {
					car_fun: number;
					car_model: string;
					car_quality: number;
					clean_racing: number;
					comment: string | null;
					created_at: string;
					driver_guid: string;
					public: boolean;
					session_id: number;
					track_fun: number;
					track_quality: number;
					updated_at: string;
					user_id: string;
				};
				ComputedFields: never;
				Insert: {
					car_fun: number;
					car_model: string;
					car_quality: number;
					clean_racing: number;
					comment?: string | null;
					created_at?: string;
					driver_guid: string;
					public?: boolean;
					session_id: number;
					track_fun: number;
					track_quality: number;
					updated_at?: string;
					user_id: string;
				};
				Update: {
					car_fun?: number;
					car_model?: string;
					car_quality?: number;
					clean_racing?: number;
					comment?: string | null;
					created_at?: string;
					driver_guid?: string;
					public?: boolean;
					session_id?: number;
					track_fun?: number;
					track_quality?: number;
					updated_at?: string;
					user_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: 'race_ratings_session_id_fkey';
						columns: ['session_id'];
						isOneToOne: false;
						referencedRelation: 'sessions';
						referencedColumns: ['id'];
					}
				];
			};
			race_series: {
				Row: {
					active: boolean;
					aliases: string[];
					created_at: string;
					description: string | null;
					id: number;
					name: string;
					server_id: number | null;
					slug: string;
					sort_order: number;
					start_time: string | null;
					time_zone: string;
					weekday: number | null;
				};
				ComputedFields: never;
				Insert: {
					active?: boolean;
					aliases?: string[];
					created_at?: string;
					description?: string | null;
					id?: number;
					name: string;
					server_id?: number | null;
					slug: string;
					sort_order?: number;
					start_time?: string | null;
					time_zone?: string;
					weekday?: number | null;
				};
				Update: {
					active?: boolean;
					aliases?: string[];
					created_at?: string;
					description?: string | null;
					id?: number;
					name?: string;
					server_id?: number | null;
					slug?: string;
					sort_order?: number;
					start_time?: string | null;
					time_zone?: string;
					weekday?: number | null;
				};
				Relationships: [
					{
						foreignKeyName: 'race_series_server_id_fkey';
						columns: ['server_id'];
						isOneToOne: false;
						referencedRelation: 'servers';
						referencedColumns: ['id'];
					}
				];
			};
			results: {
				Row: {
					ballast_kg: number | null;
					best_lap_ms: number | null;
					car_id: number | null;
					car_model: string | null;
					class_id: string | null;
					consistency_pct: number | null;
					disqualified: boolean;
					driver_guid: string | null;
					driver_name: string | null;
					grid_position: number | null;
					has_penalty: boolean;
					lap_penalty: number;
					num_laps: number;
					penalty_time_ms: number;
					position: number;
					restrictor: number | null;
					session_id: number;
					total_time_ms: number | null;
				};
				ComputedFields: never;
				Insert: {
					ballast_kg?: number | null;
					best_lap_ms?: number | null;
					car_id?: number | null;
					car_model?: string | null;
					class_id?: string | null;
					consistency_pct?: number | null;
					disqualified?: boolean;
					driver_guid?: string | null;
					driver_name?: string | null;
					grid_position?: number | null;
					has_penalty?: boolean;
					lap_penalty?: number;
					num_laps?: number;
					penalty_time_ms?: number;
					position: number;
					restrictor?: number | null;
					session_id: number;
					total_time_ms?: number | null;
				};
				Update: {
					ballast_kg?: number | null;
					best_lap_ms?: number | null;
					car_id?: number | null;
					car_model?: string | null;
					class_id?: string | null;
					consistency_pct?: number | null;
					disqualified?: boolean;
					driver_guid?: string | null;
					driver_name?: string | null;
					grid_position?: number | null;
					has_penalty?: boolean;
					lap_penalty?: number;
					num_laps?: number;
					penalty_time_ms?: number;
					position?: number;
					restrictor?: number | null;
					session_id?: number;
					total_time_ms?: number | null;
				};
				Relationships: [
					{
						foreignKeyName: 'results_session_id_fkey';
						columns: ['session_id'];
						isOneToOne: false;
						referencedRelation: 'sessions';
						referencedColumns: ['id'];
					}
				];
			};
			servers: {
				Row: {
					base_url: string;
					created_at: string;
					enabled: boolean;
					id: number;
					last_scrape_error: string | null;
					last_scraped_at: string | null;
					listed: boolean;
					name: string;
					remote_title: string | null;
					slug: string;
					sort_order: number;
				};
				ComputedFields: never;
				Insert: {
					base_url: string;
					created_at?: string;
					enabled?: boolean;
					id?: number;
					last_scrape_error?: string | null;
					last_scraped_at?: string | null;
					listed?: boolean;
					name: string;
					remote_title?: string | null;
					slug: string;
					sort_order?: number;
				};
				Update: {
					base_url?: string;
					created_at?: string;
					enabled?: boolean;
					id?: number;
					last_scrape_error?: string | null;
					last_scraped_at?: string | null;
					listed?: boolean;
					name?: string;
					remote_title?: string | null;
					slug?: string;
					sort_order?: number;
				};
				Relationships: [];
			};
			session_cars: {
				Row: {
					ballast_kg: number | null;
					car_id: number;
					class_id: string | null;
					driver_guid: string | null;
					driver_guids: string[] | null;
					driver_name: string | null;
					driver_nation: string | null;
					driver_team: string | null;
					idx: number;
					max_ping: number | null;
					min_ping: number | null;
					model: string;
					restrictor: number | null;
					session_id: number;
					skin: string | null;
				};
				ComputedFields: never;
				Insert: {
					ballast_kg?: number | null;
					car_id: number;
					class_id?: string | null;
					driver_guid?: string | null;
					driver_guids?: string[] | null;
					driver_name?: string | null;
					driver_nation?: string | null;
					driver_team?: string | null;
					idx: number;
					max_ping?: number | null;
					min_ping?: number | null;
					model: string;
					restrictor?: number | null;
					session_id: number;
					skin?: string | null;
				};
				Update: {
					ballast_kg?: number | null;
					car_id?: number;
					class_id?: string | null;
					driver_guid?: string | null;
					driver_guids?: string[] | null;
					driver_name?: string | null;
					driver_nation?: string | null;
					driver_team?: string | null;
					idx?: number;
					max_ping?: number | null;
					min_ping?: number | null;
					model?: string;
					restrictor?: number | null;
					session_id?: number;
					skin?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: 'session_cars_session_id_fkey';
						columns: ['session_id'];
						isOneToOne: false;
						referencedRelation: 'sessions';
						referencedColumns: ['id'];
					}
				];
			};
			sessions: {
				Row: {
					car_count: number;
					championship_id: string | null;
					content_hash: string;
					date: string;
					driver_count: number;
					duplicate_of: number | null;
					event_count: number;
					event_name: string;
					file_name: string;
					format_version: number;
					id: number;
					imported_at: string;
					lap_count: number;
					leader_guid: string | null;
					leader_name: string | null;
					race_weekend_id: string | null;
					server_id: number;
					session_config: Json | null;
					track_config: string;
					track_name: string;
					type: string;
					variant: string | null;
				};
				ComputedFields: never;
				Insert: {
					car_count?: number;
					championship_id?: string | null;
					content_hash: string;
					date: string;
					driver_count?: number;
					duplicate_of?: number | null;
					event_count?: number;
					event_name?: string;
					file_name: string;
					format_version: number;
					id?: never;
					imported_at?: string;
					lap_count?: number;
					leader_guid?: string | null;
					leader_name?: string | null;
					race_weekend_id?: string | null;
					server_id: number;
					session_config?: Json | null;
					track_config?: string;
					track_name: string;
					type: string;
					variant?: string | null;
				};
				Update: {
					car_count?: number;
					championship_id?: string | null;
					content_hash?: string;
					date?: string;
					driver_count?: number;
					duplicate_of?: number | null;
					event_count?: number;
					event_name?: string;
					file_name?: string;
					format_version?: number;
					id?: never;
					imported_at?: string;
					lap_count?: number;
					leader_guid?: string | null;
					leader_name?: string | null;
					race_weekend_id?: string | null;
					server_id?: number;
					session_config?: Json | null;
					track_config?: string;
					track_name?: string;
					type?: string;
					variant?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: 'sessions_duplicate_of_fkey';
						columns: ['duplicate_of'];
						isOneToOne: false;
						referencedRelation: 'sessions';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'sessions_server_id_fkey';
						columns: ['server_id'];
						isOneToOne: false;
						referencedRelation: 'servers';
						referencedColumns: ['id'];
					}
				];
			};
			supporters: {
				Row: {
					active: boolean;
					created_at: string;
					display_name: string;
					id: number;
					since: string | null;
					sort_order: number;
					steam_guid: string | null;
					tier: string;
				};
				ComputedFields: never;
				Insert: {
					active?: boolean;
					created_at?: string;
					display_name: string;
					id?: number;
					since?: string | null;
					sort_order?: number;
					steam_guid?: string | null;
					tier: string;
				};
				Update: {
					active?: boolean;
					created_at?: string;
					display_name?: string;
					id?: number;
					since?: string | null;
					sort_order?: number;
					steam_guid?: string | null;
					tier?: string;
				};
				Relationships: [];
			};
			track_game_excluded: {
				Row: {
					circuit_id: string;
					reason: string | null;
				};
				ComputedFields: never;
				Insert: {
					circuit_id: string;
					reason?: string | null;
				};
				Update: {
					circuit_id?: string;
					reason?: string | null;
				};
				Relationships: [];
			};
			track_game_plays: {
				Row: {
					day: string;
					driver_guid: string;
					finished_at: string | null;
					guesses: string[];
					solved: boolean;
					started_at: string;
				};
				ComputedFields: never;
				Insert: {
					day: string;
					driver_guid: string;
					finished_at?: string | null;
					guesses?: string[];
					solved?: boolean;
					started_at?: string;
				};
				Update: {
					day?: string;
					driver_guid?: string;
					finished_at?: string | null;
					guesses?: string[];
					solved?: boolean;
					started_at?: string;
				};
				Relationships: [];
			};
			track_game_puzzles: {
				Row: {
					circuit_id: string;
					country: string;
					created_at: string;
					day: string;
					first_race: string;
					last_winner: string | null;
					latitude: number;
					layout_year: number | null;
					length_m: number | null;
					longitude: number;
					map_url: string;
					name: string;
					number: number;
					opened: number | null;
					preview_url: string;
					races: number;
					round: string;
					track_config: string;
					track_name: string;
				};
				ComputedFields: never;
				Insert: {
					circuit_id: string;
					country: string;
					created_at?: string;
					day: string;
					first_race: string;
					last_winner?: string | null;
					latitude: number;
					layout_year?: number | null;
					length_m?: number | null;
					longitude: number;
					map_url: string;
					name: string;
					number: number;
					opened?: number | null;
					preview_url: string;
					races: number;
					round?: string;
					track_config: string;
					track_name: string;
				};
				Update: {
					circuit_id?: string;
					country?: string;
					created_at?: string;
					day?: string;
					first_race?: string;
					last_winner?: string | null;
					latitude?: number;
					layout_year?: number | null;
					length_m?: number | null;
					longitude?: number;
					map_url?: string;
					name?: string;
					number?: number;
					opened?: number | null;
					preview_url?: string;
					races?: number;
					round?: string;
					track_config?: string;
					track_name?: string;
				};
				Relationships: [];
			};
			track_info: {
				Row: {
					decade: boolean;
					layout: string | null;
					name: string;
					source: string;
					track_config: string;
					track_name: string;
					updated_at: string;
					year: number | null;
				};
				ComputedFields: never;
				Insert: {
					decade?: boolean;
					layout?: string | null;
					name: string;
					source?: string;
					track_config?: string;
					track_name: string;
					updated_at?: string;
					year?: number | null;
				};
				Update: {
					decade?: boolean;
					layout?: string | null;
					name?: string;
					source?: string;
					track_config?: string;
					track_name?: string;
					updated_at?: string;
					year?: number | null;
				};
				Relationships: [];
			};
			wrapped_views: {
				Row: {
					cards_seen: number;
					cards_total: number | null;
					finished_at: string | null;
					first_seen_at: string;
					last_seen_at: string;
					steam_guid: string;
					views: number;
					year: number;
				};
				ComputedFields: never;
				Insert: {
					cards_seen?: number;
					cards_total?: number | null;
					finished_at?: string | null;
					first_seen_at?: string;
					last_seen_at?: string;
					steam_guid: string;
					views?: number;
					year: number;
				};
				Update: {
					cards_seen?: number;
					cards_total?: number | null;
					finished_at?: string | null;
					first_seen_at?: string;
					last_seen_at?: string;
					steam_guid?: string;
					views?: number;
					year?: number;
				};
				Relationships: [];
			};
			xp_rules: {
				Row: {
					key: string;
					label: string;
					sort_order: number;
					value: number;
				};
				ComputedFields: never;
				Insert: {
					key: string;
					label: string;
					sort_order?: number;
					value: number;
				};
				Update: {
					key?: string;
					label?: string;
					sort_order?: number;
					value?: number;
				};
				Relationships: [];
			};
		};
		Views: {
			achievement_stats: {
				Row: {
					key: string;
					share: number | null;
					unlocked: number | null;
				};
				ComputedFields: never;
				Relationships: [];
			};
			car_catalog: {
				Row: {
					acceleration_s: number | null;
					author: string | null;
					bhp: number | null;
					brand: string | null;
					class: string | null;
					country: string | null;
					description: string | null;
					download_url: string | null;
					drivers: number | null;
					drivetrain: string | null;
					image_url: string | null;
					is_mod: boolean;
					laps: number | null;
					last_date: string | null;
					model: string;
					name: string;
					pw_ratio: number | null;
					series: string[];
					server_ids: number[];
					sessions: number | null;
					skin_images: NonNullable<Json>;
					skins: string[];
					specs: Json | null;
					tags: string[];
					top_speed_kmh: number | null;
					torque_nm: number | null;
					transmission: string | null;
					updated_at: string;
					weight_kg: number | null;
					year: number | null;
				};
				ComputedFields: never;
				Relationships: [];
			};
			car_stats: {
				Row: {
					car_model: string | null;
					drivers: number | null;
					first_date: string | null;
					laps: number | null;
					last_date: string | null;
					sessions: number | null;
				};
				ComputedFields: never;
				Relationships: [];
			};
			community_stats: {
				Row: {
					cars: number | null;
					drivers: number | null;
					first_date: string | null;
					id: number | null;
					km: number | null;
					lap_records: number | null;
					laps: number | null;
					nations: number | null;
					races: number | null;
					races_by_weekday: Json | null;
					refreshed_at: string | null;
					sessions: number | null;
					tracks: number | null;
				};
				ComputedFields: never;
				Relationships: [];
			};
			driver_profiles: {
				Row: {
					bio: string | null;
					bluesky: string | null;
					hardware: Json | null;
					pinned_achievements: string[];
					pinned_trophies: number[];
					show_steam: boolean;
					steam_guid: string;
					twitch: string | null;
					youtube: string | null;
				};
				ComputedFields: never;
				Insert: {
					bio?: string | null;
					bluesky?: string | null;
					hardware?: Json | null;
					pinned_achievements?: string[] | null;
					pinned_trophies?: number[] | null;
					show_steam?: boolean | null;
					steam_guid?: string | null;
					twitch?: string | null;
					youtube?: string | null;
				};
				Update: {
					bio?: string | null;
					bluesky?: string | null;
					hardware?: Json | null;
					pinned_achievements?: string[] | null;
					pinned_trophies?: number[] | null;
					show_steam?: boolean | null;
					steam_guid?: string | null;
					twitch?: string | null;
					youtube?: string | null;
				};
				Relationships: [];
			};
			driver_rating_stats: {
				Row: {
					avg_contacts_per_minute: number | null;
					driver_guid: string;
					elo: number;
					last_change: string | null;
					license: string;
					next_license: string | null;
					peak_elo: number | null;
					percentile_rank: number | null;
					range_max: number | null;
					range_min: number | null;
					rank: number | null;
					rated_drivers: number | null;
					rated_races: number | null;
					safety_rating: string | null;
					start_elo: number | null;
					synced_at: string;
				};
				ComputedFields: never;
				Relationships: [];
			};
			driver_stats: {
				Row: {
					car_collisions: number | null;
					clean_laps: number | null;
					env_collisions: number | null;
					first_seen: string | null;
					guid: string;
					laps: number | null;
					last_seen: string | null;
					name: string;
					nation: string | null;
					podiums: number | null;
					poles: number | null;
					races: number | null;
					server_ids: number[] | null;
					sessions: number | null;
					team: string | null;
					wins: number | null;
				};
				ComputedFields: never;
				Relationships: [];
			};
			driver_team_history: {
				Row: {
					driver_guid: string | null;
					first_date: string | null;
					last_date: string | null;
					races: number | null;
					server_ids: number[] | null;
					sessions: number | null;
					team: string | null;
					team_key: string | null;
				};
				ComputedFields: never;
				Relationships: [];
			};
			driver_trophies: {
				Row: {
					championship_id: number;
					class_id: string;
					driver_guid: string;
					driver_name: string;
					model_url: string;
					position: number;
					trophy_id: number;
				};
				ComputedFields: never;
				Relationships: [
					{
						foreignKeyName: 'championship_trophies_championship_id_fkey';
						columns: ['championship_id'];
						isOneToOne: false;
						referencedRelation: 'championships';
						referencedColumns: ['id'];
					}
				];
			};
			lap_record_holders: {
				Row: {
					car_model: string | null;
					date: string;
					driver_guid: string | null;
					driver_name: string | null;
					drivers: number | null;
					file_name: string;
					lap_time_ms: number;
					runner_up_ms: number | null;
					runner_up_name: string | null;
					server_slug: string;
					track_config: string;
					track_name: string;
				};
				ComputedFields: never;
				Relationships: [];
			};
			lap_records: {
				Row: {
					car_model: string | null;
					date: string;
					driver_guid: string | null;
					driver_name: string | null;
					lap_time_ms: number;
					sectors_ms: number[] | null;
					server_id: number;
					session_id: number;
					track_config: string;
					track_name: string;
					tyre: string | null;
				};
				ComputedFields: never;
				Relationships: [
					{
						foreignKeyName: 'laps_session_id_fkey';
						columns: ['session_id'];
						isOneToOne: false;
						referencedRelation: 'sessions';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'sessions_server_id_fkey';
						columns: ['server_id'];
						isOneToOne: false;
						referencedRelation: 'servers';
						referencedColumns: ['id'];
					}
				];
			};
			race_ratings_public: {
				Row: {
					car_fun: number;
					car_model: string | null;
					car_quality: number;
					clean_racing: number;
					comment: string | null;
					driver_guid: string | null;
					driver_name: string | null;
					public: boolean;
					session_id: number;
					track_fun: number;
					track_quality: number;
					updated_at: string | null;
				};
				ComputedFields: never;
				Relationships: [
					{
						foreignKeyName: 'race_ratings_session_id_fkey';
						columns: ['session_id'];
						isOneToOne: false;
						referencedRelation: 'sessions';
						referencedColumns: ['id'];
					}
				];
			};
			team_entries: {
				Row: {
					best_lap_ms: number | null;
					car_model: string;
					date: string;
					disqualified: boolean | null;
					driver_count: number;
					driver_guid: string | null;
					driver_name: string | null;
					event_name: string;
					file_name: string;
					num_laps: number | null;
					position: number | null;
					server_id: number;
					session_id: number;
					team: string | null;
					team_key: string | null;
					track_config: string;
					track_name: string;
					type: string;
					variant: string | null;
				};
				ComputedFields: never;
				Relationships: [
					{
						foreignKeyName: 'session_cars_session_id_fkey';
						columns: ['session_id'];
						isOneToOne: false;
						referencedRelation: 'sessions';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'sessions_server_id_fkey';
						columns: ['server_id'];
						isOneToOne: false;
						referencedRelation: 'servers';
						referencedColumns: ['id'];
					}
				];
			};
			team_stats: {
				Row: {
					drivers: number | null;
					first_date: string | null;
					last_date: string | null;
					name: string | null;
					podiums: number | null;
					races: number | null;
					server_ids: number[] | null;
					sessions: number | null;
					team_key: string | null;
					wins: number | null;
				};
				ComputedFields: never;
				Relationships: [];
			};
			track_catalog: {
				Row: {
					author: string | null;
					circuit: string | null;
					circuit_year: number | null;
					city: string | null;
					country: string | null;
					decade: boolean | null;
					description: string | null;
					download_url: string | null;
					is_mod: boolean;
					laps: number | null;
					last_date: string | null;
					layout: string | null;
					length_m: number | null;
					map_url: string | null;
					name: string;
					pitboxes: number | null;
					preview_url: string | null;
					races: number | null;
					run: string | null;
					server_ids: number[];
					sessions: number | null;
					tags: string[];
					track_config: string;
					track_name: string;
					track_title: string;
					updated_at: string;
					width: string | null;
					year: number | null;
				};
				ComputedFields: never;
				Relationships: [];
			};
			track_lengths: {
				Row: {
					length_m: number | null;
					median_kmh: number | null;
					median_lap_ms: number | null;
					plausible: boolean | null;
					track_config: string;
					track_name: string;
				};
				ComputedFields: never;
				Relationships: [];
			};
			track_game_circuits: {
				Row: {
					aliases: string[] | null;
					circuit_id: string | null;
					country: string | null;
					first_race: string | null;
					latitude: number | null;
					layout_year: number | null;
					length_m: number | null;
					longitude: number | null;
					map_url: string | null;
					name: string | null;
					opened: number | null;
					preview_url: string | null;
					races: number | null;
					track_config: string | null;
					track_name: string | null;
				};
				ComputedFields: never;
				Relationships: [];
			};
			track_game_results: {
				Row: {
					day: string | null;
					driver_guid: string | null;
					finished_at: string | null;
					guesses: number | null;
					points: number | null;
					solved: boolean | null;
					streak: number | null;
					xp: number | null;
				};
				ComputedFields: never;
				Relationships: [];
			};
			track_stats: {
				Row: {
					first_date: string | null;
					laps: number | null;
					last_date: string | null;
					races: number | null;
					server_ids: number[] | null;
					sessions: number | null;
					track_config: string;
					track_name: string;
				};
				ComputedFields: never;
				Relationships: [];
			};
			tracks: {
				Row: {
					decade: boolean | null;
					first_date: string | null;
					laps: number | null;
					last_date: string | null;
					layout: string | null;
					name: string | null;
					races: number | null;
					server_ids: number[] | null;
					sessions: number | null;
					track_config: string;
					track_name: string;
					year: number | null;
				};
				ComputedFields: never;
				Relationships: [];
			};
			upcoming_events: {
				Row: {
					car_models: string[] | null;
					championship_id: number | null;
					description: string | null;
					ends_at: string | null;
					id: number;
					image_url: string | null;
					interested_count: number | null;
					location: string | null;
					name: string;
					series_name: string | null;
					series_slug: string | null;
					starts_at: string;
					status: string;
					title: string;
					track_config: string | null;
					track_name: string | null;
					url: string | null;
				};
				ComputedFields: never;
				Relationships: [
					{
						foreignKeyName: 'calendar_events_championship_id_fkey';
						columns: ['championship_id'];
						isOneToOne: false;
						referencedRelation: 'championships';
						referencedColumns: ['id'];
					}
				];
			};
		};
		Functions: {
			achievement_candidates: {
				Args: Record<PropertyKey, never>;
				Returns: {
					achievement_key: string;
					driver_guid: string;
					value: number;
				}[];
			};
			admin_award_achievements: {
				Args: { p_by: string; p_guids: string[]; p_keys: string[]; p_source: string };
				Returns: number;
			};
			admin_delete_achievement: { Args: { p_by: string; p_key: string }; Returns: boolean };
			admin_revoke_achievement: {
				Args: { p_by: string; p_guid: string; p_key: string };
				Returns: boolean;
			};
			award_achievements: {
				Args: Record<PropertyKey, never>;
				Returns: {
					achievement_key: string;
					driver_guid: string;
				}[];
			};
			can_rate_race: { Args: { p_car_model: string; p_session_id: number }; Returns: boolean };
			current_steam_guid: { Args: Record<PropertyKey, never>; Returns: string };
			rating_is_public: { Args: { p_driver_guid: string; p_session_id: number }; Returns: boolean };
			record_wrapped_progress: {
				Args: { p_card: number; p_guid: string; p_year: number };
				Returns: undefined;
			};
			record_wrapped_view: {
				Args: { p_cards: number; p_guid: string; p_year: number };
				Returns: undefined;
			};
			refresh_driver_xp: { Args: Record<PropertyKey, never>; Returns: number };
			refresh_stats: { Args: Record<PropertyKey, never>; Returns: undefined };
			session_filter_options: {
				Args: Record<PropertyKey, never>;
				Returns: {
					kind: string;
					sessions: number;
					value: string;
				}[];
			};
			team_key: { Args: { team: string }; Returns: string };
			track_cars: {
				Args: { p_config?: string; p_server?: number; p_track: string };
				Returns: {
					best_lap_ms: number;
					car_model: string;
					drivers: number;
				}[];
			};
			track_game_board: {
				Args: { p_from: string | null; p_limit?: number };
				Returns: {
					avg_guesses: number | null;
					best_streak: number;
					current_streak: number;
					driver_guid: string;
					has_page: boolean;
					name: string;
					place: number;
					played: number;
					points: number;
					solved: number;
				}[];
			};
			track_game_change: { Args: { p_circuit: string | null }; Returns: undefined };
			track_game_day: { Args: Record<PropertyKey, never>; Returns: string };
			track_game_guess: {
				Args: { p_circuit: string; p_day: string; p_guid: string };
				Returns: string[];
			};
			track_game_reset: { Args: { p_what: string }; Returns: undefined };
			track_game_today: {
				Args: Record<PropertyKey, never>;
				Returns: Database['public']['Tables']['track_game_puzzles']['Row'][];
			};
			track_leaderboard: {
				Args: {
					p_car?: string;
					p_config?: string;
					p_limit?: number;
					p_server?: number;
					p_track: string;
				};
				Returns: {
					car_model: string;
					date: string;
					driver_guid: string;
					driver_name: string;
					lap_time_ms: number;
					sectors_ms: number[];
					server_id: number;
					session_id: number;
					tyre: string;
				}[];
			};
			xp_level: { Args: { xp: number }; Returns: number };
		};
		Enums: {
			[_ in never]: never;
		};
		CompositeTypes: {
			[_ in never]: never;
		};
	};
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
	DefaultSchemaTableNameOrOptions extends
		| keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
		| { schema: keyof DatabaseWithoutInternals },
	TableName extends (DefaultSchemaTableNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
				DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
		: never) = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
	? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
			DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
			Row: infer R;
		}
		? R
		: never
	: DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
		? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
				Row: infer R;
			}
			? R
			: never
		: never;

export type TablesInsert<
	DefaultSchemaTableNameOrOptions extends
		keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
	TableName extends (DefaultSchemaTableNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
		: never) = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
	? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
			Insert: infer I;
		}
		? I
		: never
	: DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
		? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
				Insert: infer I;
			}
			? I
			: never
		: never;

export type TablesUpdate<
	DefaultSchemaTableNameOrOptions extends
		keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
	TableName extends (DefaultSchemaTableNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
		: never) = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
	? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
			Update: infer U;
		}
		? U
		: never
	: DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
		? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
				Update: infer U;
			}
			? U
			: never
		: never;

export type Enums<
	DefaultSchemaEnumNameOrOptions extends
		keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
	EnumName extends (DefaultSchemaEnumNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
		: never) = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
	? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
	: DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
		? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
		: never;

export type CompositeTypes<
	PublicCompositeTypeNameOrOptions extends
		keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
	CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
		: never) = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
	? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
	: PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
		? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
		: never;

export const Constants = {
	public: {
		Enums: {}
	}
} as const;
