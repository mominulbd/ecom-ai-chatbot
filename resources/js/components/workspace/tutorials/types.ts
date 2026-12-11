/** App\Http\Resources\Workspace\TutorialResource. */
export type Tutorial = {
    id: string;
    slug: string;
    title: string;
    title_bn: string;
    title_en: string;
    description: string;
    category: string;
    video_provider: 'youtube' | 'bunny' | 'url';
    video_url: string;
    embed_url: string;
    thumbnail_url: string | null;
    duration_sec: number;
    position: number;
    placement_key: string | null;
    is_new: boolean;
    progress: {
        position_sec: number;
        percent: number;
        completed: boolean;
        completed_at: string | null;
    };
};
