export type CourierCode =
    | 'steadfast'
    | 'pathao'
    | 'carrybee'
    | 'redx'
    | 'paperfly'
    | 'ecourier'
    | 'delivery_tiger'
    | 'own_rider'
    | 'bdcourier';

export type RiskTier = 'safe' | 'caution' | 'risky' | 'hold' | 'new';
export type Zone = 'inside_dhaka' | 'sub_area' | 'outside_dhaka';
export type ConsignmentStatus =
    | 'pending'
    | 'booked'
    | 'picked_up'
    | 'in_transit'
    | 'out_for_delivery'
    | 'hold'
    | 'delivered'
    | 'partial_delivered'
    | 'returned'
    | 'cancelled'
    | 'failed';

export type CourierStats = {
    success_rate: number | null;
    avg_days: number | null;
    month_parcels: number;
    active_parcels: number;
    cod_pending_minor: number;
};

export type CourierAccount = {
    id: string;
    courier: CourierCode;
    name: string;
    status: 'connected' | 'needs_reauth' | 'error' | 'disconnected';
    is_default: boolean;
    is_backup: boolean;
    key_hint: string | null;
    store_id: string | null;
    store_name: string | null;
    usage_label: string | null;
    zones: Zone[];
    cod_sync: boolean;
    stores: { id: string; name: string }[];
    balance_minor: number | null;
    balance_formatted: string | null;
    token_expires_at: string | null;
    last_test: {
        ok: boolean;
        latency_ms: number | null;
        error: string | null;
        tested_at: string;
    } | null;
    webhook_url: string | null;
    stats: CourierStats | null;
    connected_at: string | null;
};

export type RiskCheck = {
    id: string;
    phone: string;
    phone_local: string | null;
    contact_id: string | null;
    provider: string;
    tier: RiskTier;
    tone: string;
    action: string;
    success_rate: number | null;
    total_parcels: number;
    delivered_parcels: number;
    cancelled_parcels: number;
    returned_parcels: number;
    couriers: {
        courier: CourierCode;
        name: string;
        total: number;
        delivered: number;
        cancelled: number;
        rate: number | null;
    }[];
    couriers_with_records: number;
    couriers_checked: number;
    checked_at: string;
    expires_at: string;
    is_fresh: boolean;
};

export type RoutingRule = {
    id: string | null;
    position?: number;
    condition:
        | 'zone'
        | 'district'
        | 'weight_or_value'
        | 'cod_above'
        | 'success_below'
        | 'default';
    params: {
        zones?: Zone[];
        districts?: string[];
        weight_grams_gt?: number | null;
        value_minor_gt?: number | null;
        cod_minor_gt?: number | null;
        rate_lt?: number | null;
    };
    action: 'book' | 'advance_then_book' | 'team_call' | 'hold';
    courier: CourierCode | null;
    backup_courier: CourierCode | null;
    is_active: boolean;
    matched_count?: number;
};

export type CourierRate = {
    courier: CourierCode;
    zone: Zone;
    charge_minor: number;
    charge_formatted: string;
    cod_fee_bps: number;
    pickup_note: string | null;
    pickup_closed: boolean;
    synced_at: string | null;
};

export type CourierSettings = {
    auto_select: boolean;
    auto_book_on_confirm: boolean;
    pickup_address: string | null;
    default_weight_grams: number;
    delivery_note: string | null;
    fallback_enabled: boolean;
    send_tracking_link: boolean;
    risk_check_enabled: boolean;
    new_customer_caution: boolean;
    show_risk_badge: boolean;
    block_reported: boolean;
};

export type CouriersOverview = {
    kpis: {
        success_rate: number | null;
        success_rate_delta: number | null;
        finished_parcels: number;
        avg_days: number | null;
        avg_days_delta: number | null;
        avg_days_inside_dhaka: number | null;
        avg_days_outside_dhaka: number | null;
        cod_pending_minor: number;
        cod_pending_couriers: number;
        cod_pending_delta_minor: number;
        return_rate: number | null;
        return_rate_delta: number | null;
        returned_parcels: number;
    };
    accounts: CourierAccount[];
    available: {
        courier: CourierCode;
        name: string;
        api: boolean;
        verified: boolean;
    }[];
    fraud: {
        account: CourierAccount | null;
        stats: {
            checks_this_month: number;
            check_limit: number;
            risky_caught: number;
            advance_saved_minor: number;
            refusal_rate_before: number | null;
            refusal_rate_after: number | null;
        };
        sample: RiskCheck | null;
    };
    rules: RoutingRule[];
    rates: CourierRate[];
    settings: CourierSettings;
    synced_at: string | null;
};

export type ConsignmentEvent = {
    id: string;
    status: ConsignmentStatus;
    raw_status: string | null;
    note: string | null;
    source: 'booking' | 'webhook' | 'poll' | 'manual';
    occurred_at: string;
};

export type Consignment = {
    id: string;
    order_id: string;
    courier: CourierCode;
    courier_name: string;
    consignment_id: string | null;
    tracking_code: string | null;
    tracking_url: string | null;
    invoice: string | null;
    status: ConsignmentStatus;
    raw_status: string | null;
    is_final: boolean;
    can_cancel: boolean;
    cod_amount_minor: number;
    cod_amount_formatted: string;
    delivery_charge_minor: number | null;
    delivery_charge_formatted: string | null;
    weight_grams: number | null;
    delivery_type: string | null;
    note: string | null;
    error: string | null;
    booked_via: string;
    booked_by?: { id: string; name: string } | null;
    booked_at: string | null;
    delivered_at: string | null;
    cancelled_at: string | null;
    last_synced_at: string | null;
    events?: ConsignmentEvent[];
};

export type CourierOption = {
    courier: CourierCode;
    name: string;
    connected: boolean;
    status: string;
    available: boolean;
    service_area: boolean;
    charge_minor: number | null;
    charge_formatted: string | null;
    cod_fee_bps: number | null;
    eta: string;
    customer_record: { delivered: number; total: number } | null;
    suggested: boolean;
    cheapest: boolean;
    balance_formatted: string | null;
};

export type OrderCourierPanelData = {
    order_id: string;
    zone: Zone;
    cod_minor: number;
    total_minor: number;
    bookable: boolean;
    defaults: {
        weight_grams: number;
        note: string | null;
        send_tracking_link: boolean;
    };
    suggestion: {
        courier: CourierCode | null;
        action: RoutingRule['action'];
        reason: string;
    };
    options: CourierOption[];
    connected_count: number;
    consignments: Consignment[];
    risk: RiskCheck | null;
};
