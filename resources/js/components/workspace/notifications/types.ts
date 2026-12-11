export type NotificationKind =
    | 'handoff'
    | 'order'
    | 'channel_reauth'
    | 'invite_accepted'
    | (string & {});

/** NotificationResource. */
export type AppNotification = {
    id: string;
    kind: NotificationKind;
    title: string;
    body: string;
    url: string | null;
    meta: Record<string, unknown>;
    workspace_id: string | null;
    read: boolean;
    read_at: string | null;
    created_at: string | null;
};
