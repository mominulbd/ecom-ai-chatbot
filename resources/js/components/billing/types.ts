/** Billing domain types — mirror app/Http/Resources/Billing/*. Money is in poisha (`*_minor`). */
export type SubscriptionStatus =
    | 'trialing'
    | 'active'
    | 'grace'
    | 'expired'
    | 'free';
export type PaymentStatus =
    | 'pending'
    | 'pending_verification'
    | 'paid'
    | 'failed'
    | 'cancelled'
    | 'refunded';
export type CheckoutMethod = 'bkash' | 'nagad' | 'card' | 'rocket' | 'manual';

export type Plan = {
    id: string;
    key: string;
    name: string;
    tagline: string | null;
    price_minor: number;
    price_formatted: string;
    annual_price_minor: number | null;
    annual_price_formatted: string | null;
    ai_replies: number;
    limits: Record<string, number | null>;
    features: Record<string, boolean | string>;
    sort: number;
    is_active: boolean;
    is_public: boolean;
};

export type BillingDetails = {
    name?: string | null;
    bin?: string | null;
    address?: string | null;
    email?: string | null;
};

export type Subscription = {
    id: string;
    plan_key: string;
    status: SubscriptionStatus;
    billing_cycle: 'monthly' | 'annual';
    current_period_start: string;
    current_period_end: string;
    ends_at: string | null;
    trial_ends_at: string | null;
    grace_ends_at: string | null;
    days_left: number;
    ai_replies_quota: number;
    credit_balance: number;
    addons: Record<string, number>;
    billing_details: BillingDetails;
    last_payment_method: string | null;
    last_payment_label: string | null;
    ai_active: boolean;
};

export type BillingSummary = {
    subscription: Subscription;
    plan: Plan | null;
    ai_active: boolean;
    ai_replies_remaining: number | null;
    plan_replies_left: number;
    credits: number;
    usage_percent: number;
    usage: Record<string, { used: number; limit: number | null }>;
    voice_notes: number;
    entitlements: Record<string, boolean>;
};

export type Payment = {
    id: string;
    tran_id: string;
    purpose: 'plan' | 'topup' | 'order_advance';
    gateway: 'sslcommerz' | 'bkash' | 'manual';
    method: CheckoutMethod | null;
    status: PaymentStatus;
    amount_minor: number;
    amount_formatted: string;
    discount_minor: number;
    plan_key: string | null;
    billing_cycle: 'monthly' | 'annual' | null;
    credits: number | null;
    order_id: string | null;
    gateway_trx_id: string | null;
    payer_label: string | null;
    redirect_url: string | null;
    failure_reason: string | null;
    invoice_id?: string | null;
    paid_at: string | null;
    created_at: string;
};

export type Invoice = {
    id: string;
    number: string;
    status: 'paid' | 'failed' | 'refunded';
    description: string;
    period_start: string | null;
    period_end: string | null;
    quantity: number;
    subtotal_minor: number;
    vat_minor: number;
    total_minor: number;
    vat_rate_bp: number;
    buyer: BillingDetails & { contact?: string | null };
    seller: { name?: string; bin?: string; address?: string };
    payment?: {
        method: string | null;
        gateway: string;
        payer_label: string | null;
        gateway_trx_id: string | null;
        paid_at: string | null;
    } | null;
    issued_at: string;
};

export type LedgerEntry = {
    id: string;
    type:
        | 'topup'
        | 'usage'
        | 'voice'
        | 'adjustment'
        | 'plan_grant'
        | 'expiry_check';
    delta: number;
    balance_after: number;
    description: string;
    reference: string;
    occurred_at: string;
};

export type Pack = {
    credits: number;
    price_minor: number;
    per_reply_minor: number;
    saving_percent: number;
    badge: string | null;
};

export type Quote = {
    description: string;
    list_minor: number;
    discount_minor: number;
    total_minor: number;
    subtotal_minor: number;
    vat_minor: number;
    coupon_status: 'applied' | 'invalid' | null;
    total_formatted: string;
};

/** Laravel resource collection (length-aware). */
export type ResourcePage<T> = {
    data: T[];
    meta: {
        current_page: number;
        last_page: number;
        from: number | null;
        to: number | null;
        total: number;
        per_page: number;
    };
    links: { prev: string | null; next: string | null };
};

/** Raw Laravel paginator (admin `->through()`). */
export type RawPage<T> = {
    data: T[];
    current_page: number;
    last_page: number;
    from: number | null;
    to: number | null;
    total: number;
};

export type PaymentMethodKey =
    | 'cod'
    | 'bkash'
    | 'nagad'
    | 'rocket'
    | 'bank'
    | 'card';
export type PaymentSettings = {
    methods: Record<
        PaymentMethodKey,
        Record<string, unknown> & {
            enabled: boolean;
            connected: boolean;
            share_percent: number | null;
        }
    >;
    rules: {
        advance_mode: 'never' | 'outside_dhaka' | 'all';
        fraud_threshold_enabled: boolean;
        fraud_threshold: number;
        advance_amount: 'delivery_charge' | 'percent_10' | 'full';
        auto_verify: boolean;
        manual_verify_roles: string[];
        reminder_2h: boolean;
    };
    gateways: { bkash: boolean; sslcommerz: boolean };
};
