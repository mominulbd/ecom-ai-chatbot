/** Shapes of the Inbox JsonResources (app/Http/Resources/Inbox/*). */
export type MessagingChannel = 'messenger' | 'instagram' | 'whatsapp';

export type UserRef = { id: string; name: string; avatar_url: string | null };

export type Tag = {
    id: string;
    name: string;
    color: string;
    created_at?: string | null;
};

export type MessagingWindow = {
    last_customer_message_at: string | null;
    expires_at: string | null;
    is_open: boolean;
    required_action: 'whatsapp_template' | 'wait_for_customer' | null;
};

export type Conversation = {
    id: string;
    channel_type: MessagingChannel;
    channel?: { id: string; name: string; type: string; status: string };
    contact?: {
        id: string;
        name: string;
        avatar_url: string | null;
        phone: string | null;
    } | null;
    status: 'open' | 'pending' | 'closed';
    ai_mode: 'ai' | 'human';
    ai_paused_reason: string | null;
    handoff_reason: string | null;
    handoff_summary: string | null;
    handoff_at: string | null;
    needs_human: boolean;
    assignee?: UserRef | null;
    tags?: Tag[];
    last_message_preview: string | null;
    last_message_direction: 'inbound' | 'outbound' | null;
    last_message_at: string | null;
    waiting_since: string | null;
    unread_count: number;
    orders_count?: number;
    window: MessagingWindow;
    summary: string | null;
    created_at: string | null;
    closed_at: string | null;
};

export type Attachment = {
    kind: 'image' | 'audio' | 'video' | 'file' | 'sticker';
    media_asset_id?: string | null;
    url: string | null;
    mime_type?: string | null;
    file_name?: string | null;
    size_bytes?: number | null;
    duration_sec?: number | null;
    transcript?: string | null;
};

export type ProductCard = {
    product_id: string;
    variant_id: string | null;
    title: string;
    subtitle: string | null;
    price_minor: number;
    image_url: string | null;
    in_stock: boolean;
};

export type MessageContent =
    | {
          type: 'text';
          text: string;
          quick_replies?: { title: string; payload: string }[];
      }
    | { type: 'media'; text: string | null; attachments: Attachment[] }
    | { type: 'products'; text: string | null; products: ProductCard[] }
    | {
          type: 'order_confirmation';
          text: string;
          order_id: string;
          order_number: number;
          total_minor: number;
          confirmed: boolean;
      }
    | { type: 'template'; name: string; language: string; text: string | null }
    | { type: 'event'; event: string; params?: Record<string, string> }
    | { type: 'postback'; title: string; payload: string }
    | {
          type: 'location';
          latitude: number;
          longitude: number;
          label: string | null;
      }
    | {
          type: 'unsupported';
          provider_type?: string;
          providerType?: string;
          text: string | null;
      };

export type Message = {
    id: string;
    conversation_id: string;
    direction: 'inbound' | 'outbound';
    sender_type: 'customer' | 'ai' | 'agent' | 'system';
    sender?: UserRef | null;
    content: MessageContent;
    text: string | null;
    delivery_status:
        | 'pending'
        | 'queued'
        | 'sent'
        | 'delivered'
        | 'read'
        | 'failed'
        | 'unknown';
    error: { code: string; message: string } | null;
    ai_meta: Record<string, unknown> | null;
    client_message_id: string | null;
    sent_at: string;
    created_at: string | null;
};

export type Note = {
    id: string;
    conversation_id: string;
    body: string;
    author?: UserRef | null;
    created_at: string;
    updated_at: string | null;
};

export type ContactIdentity = {
    id: string;
    channel_type: string;
    channel_id: string;
    channel_name?: string | null;
    external_user_id: string;
    username: string | null;
    last_inbound_at: string | null;
    created_at: string | null;
};

export type Contact = {
    id: string;
    name: string;
    avatar_url: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    district: string | null;
    area: string | null;
    notes: string | null;
    lead_stage: string | null;
    custom_fields: Record<string, string>;
    channels?: string[];
    identities?: ContactIdentity[];
    tags?: Tag[];
    orders_count?: number;
    returned_count?: number;
    delivery_success_rate?: number | null;
    total_spent_minor?: number;
    total_spent_formatted?: string;
    last_seen_at: string | null;
    created_at: string | null;
};

export type ContactOrder = {
    id: string;
    number: number;
    status: string;
    source: string | null;
    total_minor: number;
    total_formatted: string;
    items_summary?: string;
    conversation_id: string | null;
    created_at: string | null;
};

export type Member = {
    id: string;
    user_id: string;
    name: string;
    email: string;
    avatar_url: string | null;
    role: string;
    availability: 'online' | 'away' | 'offline';
    open_count: number;
};

export type ChannelRef = {
    id: string;
    name: string;
    type: string;
    status: string;
};

export type Template = {
    id: string;
    name: string;
    language: string;
    category: string;
    body: string | null;
};

export type InboxCounts = {
    all: number;
    mine: number;
    unassigned: number;
    needs_human: number;
    ai: number;
    pending: number;
    resolved: number;
    unread: number;
    channels: Record<MessagingChannel, number>;
    comments: number;
};

export type Paginated<T> = {
    data: T[];
    links?: { next: string | null; prev: string | null };
    meta: {
        next_cursor: string | null;
        prev_cursor?: string | null;
        per_page: number;
        path?: string;
    };
};

export type InboxFilters = {
    view?: string;
    status?: string;
    channel?: string;
    channel_id?: string;
    assignee_id?: string;
    ai_mode?: string;
    tag_id?: string;
    unread?: boolean | string;
    q?: string;
    sort?: 'recent' | 'waiting';
};

export type Comment = {
    id: string;
    channel_type: 'fb_comments' | 'instagram';
    channel_id: string;
    channel_name?: string | null;
    post: {
        external_id: string;
        permalink: string | null;
        preview: string | null;
        thumbnail_url: string | null;
    };
    external_id: string;
    parent_external_id: string | null;
    author: { external_id: string; name: string; contact_id: string | null };
    text: string;
    intent: string | null;
    is_hidden: boolean;
    public_reply: {
        text: string;
        by: 'ai' | 'agent';
        at: string;
        external_id: string | null;
    } | null;
    private_reply: {
        text: string;
        by: 'ai' | 'agent';
        at: string;
        conversation_id: string | null;
    } | null;
    private_reply_allowed: boolean;
    private_reply_expires_at: string | null;
    error: string | null;
    commented_at: string;
};

export type CommentPost = {
    external_id: string;
    channel_type: string;
    channel_id: string;
    channel_name: string;
    permalink: string | null;
    preview: string | null;
    thumbnail_url: string | null;
    total_comments: number;
    unreplied_comments: number;
    hidden_comments: number;
    last_comment_at: string | null;
};
