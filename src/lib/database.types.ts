export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      posts: {
        Row: {
          id: string;
          title: string;
          slug: string;
          content: string | null;
          excerpt: string | null;
          status: "draft" | "published";
          created_at: string;
          mood: string | null;
        };
        Insert: {
          id?: string;
          title: string;
          slug: string;
          content?: string | null;
          excerpt?: string | null;
          status?: "draft" | "published";
          created_at?: string;
          mood?: string | null;
        };
        Update: {
          id?: string;
          title?: string;
          slug?: string;
          content?: string | null;
          excerpt?: string | null;
          status?: "draft" | "published";
          created_at?: string;
          mood?: string | null;
        };
        Relationships: [];
      };
      photography: {
        Row: {
          id: string;
          post_id: string | null;
          title: string | null;
          url_high_res: string;
          url_thumbnail: string;
          url_video: string | null;
          media_type: "image" | "video";
          duration_seconds: number | null;
          aperture: string | null;
          shutter_speed: string | null;
          iso: string | null;
          is_featured: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id?: string | null;
          title?: string | null;
          url_high_res: string;
          url_thumbnail: string;
          url_video?: string | null;
          media_type?: "image" | "video";
          duration_seconds?: number | null;
          aperture?: string | null;
          shutter_speed?: string | null;
          iso?: string | null;
          is_featured?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          post_id?: string | null;
          title?: string | null;
          url_high_res?: string;
          url_thumbnail?: string;
          url_video?: string | null;
          media_type?: "image" | "video";
          duration_seconds?: number | null;
          aperture?: string | null;
          shutter_speed?: string | null;
          iso?: string | null;
          is_featured?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "photography_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "posts";
            referencedColumns: ["id"];
          },
        ];
      };
      site_media: {
        Row: {
          id: string;
          slot: "home_hero" | "home_feature" | "gallery_hero" | "escritos_hero";
          title: string | null;
          alt: string | null;
          url: string;
          width: number | null;
          height: number | null;
          bytes: number | null;
          focus: "center" | "top" | "bottom" | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slot: "home_hero" | "home_feature" | "gallery_hero" | "escritos_hero";
          title?: string | null;
          alt?: string | null;
          url: string;
          width?: number | null;
          height?: number | null;
          bytes?: number | null;
          focus?: "center" | "top" | "bottom" | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slot?: "home_hero" | "home_feature" | "gallery_hero" | "escritos_hero";
          title?: string | null;
          alt?: string | null;
          url?: string;
          width?: number | null;
          height?: number | null;
          bytes?: number | null;
          focus?: "center" | "top" | "bottom" | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      private_profile: {
        Row: {
          user_id: string;
          display_name: string | null;
          bio: string | null;
          avatar_path: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          display_name?: string | null;
          bio?: string | null;
          avatar_path?: string | null;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          display_name?: string | null;
          bio?: string | null;
          avatar_path?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      private_media: {
        Row: {
          id: string;
          owner_id: string;
          title: string | null;
          caption: string | null;
          storage_path: string;
          media_type: "image" | "video";
          mime_type: string | null;
          bytes: number | null;
          width: number | null;
          height: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          title?: string | null;
          caption?: string | null;
          storage_path: string;
          media_type: "image" | "video";
          mime_type?: string | null;
          bytes?: number | null;
          width?: number | null;
          height?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          title?: string | null;
          caption?: string | null;
          storage_path?: string;
          media_type?: "image" | "video";
          mime_type?: string | null;
          bytes?: number | null;
          width?: number | null;
          height?: number | null;
          created_at?: string;
        };
        Relationships: [];
      };
      account_recovery: {
        Row: {
          user_id: string;
          enabled: boolean;
          challenge_type: "riddle" | "lyric" | "pin" | "photo" | "photo_pick" | "audio";
          prompt: string;
          answer_hash: string | null;
          salt: string | null;
          media_paths: string[];
          fail_count: number;
          locked_until: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          enabled?: boolean;
          challenge_type?: "riddle" | "lyric" | "pin" | "photo" | "photo_pick" | "audio";
          prompt?: string;
          answer_hash?: string | null;
          salt?: string | null;
          media_paths?: string[];
          fail_count?: number;
          locked_until?: string | null;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          enabled?: boolean;
          challenge_type?: "riddle" | "lyric" | "pin" | "photo" | "photo_pick" | "audio";
          prompt?: string;
          answer_hash?: string | null;
          salt?: string | null;
          media_paths?: string[];
          fail_count?: number;
          locked_until?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type PhotographyRow = Database["public"]["Tables"]["photography"]["Row"];
export type PostRow = Database["public"]["Tables"]["posts"]["Row"];
export type SiteMediaRow = Database["public"]["Tables"]["site_media"]["Row"];
export type PrivateProfileRow = Database["public"]["Tables"]["private_profile"]["Row"];
export type PrivateMediaRow = Database["public"]["Tables"]["private_media"]["Row"];
export type AccountRecoveryRow = Database["public"]["Tables"]["account_recovery"]["Row"];
