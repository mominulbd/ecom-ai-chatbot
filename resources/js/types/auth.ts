/** `auth.user` shared by HandleInertiaRequests. */
export type User = {
    id: string;
    name: string;
    email: string;
    avatar_url: string | null;
    locale: 'bn' | 'en';
    is_platform_admin: boolean;
    email_verified?: boolean;
    two_factor_enabled?: boolean;
    current_workspace_id?: string | null;
    created_at?: string | null;
    [key: string]: unknown;
};

export type Auth = {
    user: User | null;
};

export type Passkey = {
    id: number;
    name: string;
    authenticator: string | null;
    created_at_diff: string;
    last_used_at_diff: string | null;
};

export type TwoFactorSetupData = {
    svg: string;
    url: string;
};

export type TwoFactorSecretKey = {
    secretKey: string;
};
