export type TeamRole = 'owner' | 'admin' | 'agent';

/** TeamMemberResource. */
export type TeamMember = {
    id: string;
    user_id: string;
    name: string | null;
    email: string | null;
    avatar_url: string | null;
    role: TeamRole;
    availability: 'online' | 'away' | 'offline';
    last_active_at: string | null;
    joined_at: string | null;
    is_you: boolean;
    two_factor_enabled: boolean;
    last_login_at: string | null;
    chats_today: number;
};

/** InvitationResource. */
export type TeamInvitation = {
    id: string;
    email: string;
    role: TeamRole;
    status: 'pending' | 'expired' | 'accepted' | 'rejected' | 'canceled';
    expires_at: string;
    created_at: string | null;
    updated_at: string | null;
    inviter?: { id: string; name: string } | null;
};

export type TeamSummary = {
    members: number;
    pending_invitations: number;
    seat_limit: number;
    online: number;
    waiting_human: number;
    two_factor_off: number;
};
